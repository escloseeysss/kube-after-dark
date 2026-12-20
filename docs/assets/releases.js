"use strict";

// This lab compares the Git manifests with the live platform chart. Auto-sync is off.
const releaseCharts = {
  checkout: {
    name: "checkout", deployed: "02:13", patched: "02:18",
    baseline: () => ["service.selector.app=checkout-api", "service.targetPort=8081", "replicaCount=3"],
    changes: ["service.selector.app=checkout", "service.targetPort=8080", "replicaCount=6"],
    policy: {
      ru: "service.selector.app — checkout или checkout-api. service.targetPort — 8080 или 8081 (TCP). replicaCount — 3 или 6 подов.",
      en: "service.selector.app takes checkout or checkout-api. service.targetPort accepts TCP 8080 or 8081. replicaCount allows 3 or 6 pods."
    },
    values: (index, revision) => `replicaCount: 3
service:
  selector:
    app: ${revision === 18 && index === 0 ? "checkout" : "checkout-api"}
  targetPort: ${revision === 18 && index === 1 ? 8080 : 8081}`
  },
  worker: {
    name: "worker", deployed: "03:36", patched: "03:43",
    baseline: () => ["replicaCount=2", "batchSize=64", "startupProbe.budgetSeconds=0"],
    changes: ["replicaCount=6", "batchSize=8", "startupProbe.budgetSeconds=90"],
    policy: {
      ru: "replicaCount — 2 или 6 подов. batchSize — 8 или 64 задачи на воркер. startupProbe.budgetSeconds — 0 (отключено) или 90 секунд.",
      en: "replicaCount allows 2 or 6 pods. batchSize accepts 8 or 64 jobs per worker. startupProbe.budgetSeconds takes 0 (off) or 90 seconds."
    },
    values: (index, revision) => `replicaCount: 2
batchSize: ${revision === 16 || (revision === 18 && index === 0) ? 8 : 64}
startupProbe:
  budgetSeconds: ${revision === 16 || (revision === 18 && index === 1) ? 90 : 0}`
  },
  rollout: {
    name: "rates", deployed: "04:40", patched: "04:54",
    baseline: index => ["quota.cpu=" + (index ? 8 : 7), "resources.requests.cpu=1500m", "nodePool.size=" + (index ? 3 : 4)],
    changes: ["quota.cpu=8", "resources.requests.cpu=1000m", "nodePool.size=4"],
    policy: {
      ru: "quota.cpu — 7 или 8 ядер на namespace. resources.requests.cpu — 1000m или 1500m для приложения. nodePool.size — 3 или 4 узла.",
      en: "quota.cpu allows 7 or 8 cores per namespace. resources.requests.cpu accepts 1000m or 1500m for the app. nodePool.size allows 3 or 4 nodes."
    },
    values: (index, revision) => `quota:
  cpu: ${revision === 18 || index === 1 ? 8 : 7}
resources:
  requests:
    cpu: 1500m
nodePool:
  size: ${revision === 18 || index === 0 ? 4 : 3}`
  },
  ledger: {
    name: "ledger", deployed: "05:23", patched: "05:29",
    baseline: index => ["database.host=" + (index ? "postgres" : "postgre"),
      "networkPolicy.dbPort=" + (index ? 6432 : 5432), "replicaCount=3"],
    changes: ["database.host=postgres", "networkPolicy.dbPort=5432", "replicaCount=6"],
    policy: {
      ru: "database.host — имя Service. networkPolicy.dbPort — исходящий TCP-порт к подам PostgreSQL. replicaCount — 3 или 6 реплик ledger.",
      en: "database.host is the Service name. networkPolicy.dbPort is the egress TCP port to PostgreSQL pods. replicaCount allows 3 or 6 ledger replicas."
    },
    values: (index, revision) => `replicaCount: 3
database:
  host: ${revision === 17 && index === 0 ? "postgre" : "postgres"}
  port: 5432
networkPolicy:
  dbPort: ${revision === 17 && index === 1 ? 6432 : 5432}`
  }
};

function scenarioChart(pair) {
  const {settings, order} = pair.extra;
  const clock = delta => {
    const date = new Date("2026-12-19T" + pair.time + ":00Z");
    date.setUTCMinutes(date.getUTCMinutes() + delta);
    return date.toISOString().slice(11, 16);
  };
  const values = index => settings.map(({key, desired, broken}, n) => [key, n === index ? broken : desired]);
  const changes = [...values(-1).map(row => row.join("=")), "replicaCount=4"];
  const keys = settings.map(({key}) => key).join(", ");
  return {
    name: pair.id, deployed: clock(-5), patched: clock(1),
    changes: order.map(i => changes[i]),
    baseline: index => [...values(index).map(row => row.join("=")), "replicaCount=2"],
    policy: {
      en: "Chart keys · " + keys + ", replicaCount (2 or 4). Compare revisions 16 and 17. The chart reconciles dependent resources.",
      ru: "Ключи чарта · " + keys + ", replicaCount (2 или 4). Сравни ревизии 16 и 17. Чарт применяет изменения к зависимым ресурсам."
    },
    values: (index, revision) => {
      const groups = new Map();
      for (const [key, value] of values(revision === 17 ? index : -1)) {
        const [section, field] = key.split(".");
        if (!groups.has(section)) groups.set(section, []);
        groups.get(section).push("  " + field + ": " + value);
      }
      return ["replicaCount: 2", ...Array.from(groups, ([key, rows]) => key + ":\n" + rows.join("\n"))].join("\n");
    }
  };
}

if (typeof pairs !== "undefined") {
  for (const pair of pairs) if (pair.extra) releaseCharts[pair.id] = scenarioChart(pair);
}

function releasePolicy(pair) {
  return releaseCharts[pair.id].policy;
}

function argoRead(pair, index, chart, fixed, command) {
  const {name, deployed} = chart;
  const sync = fixed ? "OutOfSync" : "Synced";
  const health = fixed || ["checkout", "ledger"].includes(pair.id) ? "Healthy" : "Degraded";
  const storefront = pair.id === "pipeline";
  if (command === "argocd app list") {
    const row = (app, status, state) => app.padEnd(14) + pair.namespace.padEnd(12) + status.padEnd(12) + state;
    const rows = ["NAME          NAMESPACE   STATUS      HEALTH", row(name, sync, health)];
    if (storefront) rows.push(row("storefront", "Synced", "Healthy"));
    return {output: rows.join("\n")};
  }
  if (storefront && command === "argocd app get storefront") {
    // The app can be healthy and synced to the wrong revision.
    const check = pair.commands.findIndex(c => c.cmd === "describe application storefront");
    const details = fixed ? pair.extra.after[check - 1] : pair.nights[index].outputs[check];
    const output = "Name: storefront\nNamespace: " + pair.namespace + "\n" + details + "\nHealth Status: Healthy";
    return fixed ? {output} : {output, check};
  }
  if (storefront && command === "argocd app history storefront") {
    const {broken, desired} = pair.extra.settings.find(s => s.key === "storefront.targetRevision");
    const before = index ? broken + " (a681c0b)" : desired + " (b9d0216)";
    const after = desired + (index ? " (b9d0216)" : " (c08da34)");
    const history = "ID   DATE (UTC)     REVISION\n41   Dec 19 " + deployed + "   " + before;
    return {output: fixed ? history + "\n42   Dec 19 " + chart.patched + "   " + after : history};
  }
  if (command === "argocd app get " + name) {
    return {output: `Name:           ${name}
Namespace:      ${pair.namespace}
Sync Policy:    Manual
Sync Status:    ${sync} from main (b9d0216)
Health Status:  ${health}`};
  }
  if (command === "argocd app history " + name) {
    return {output: `ID   DATE (UTC)     REVISION
39   Nov 27 18:32   main (a681c0b)
40   Nov 28 00:55   main (845ef67)
41   Nov 28 01:00   main (a681c0b)
42   Dec 19 ${deployed}   main (b9d0216)`};
  }
  return null;
}

function releaseCommand({pair, index, phase}, raw) {
  if (typeof raw !== "string" || raw.length > 160 || /[^a-zA-Z0-9._=/ \t-]/.test(raw)) return null;
  const words = raw.trim().split(/[ \t]+/);
  const chart = releaseCharts[pair.id];
  const fixed = phase === "verify" || phase === "done";
  if (words[0] === "argocd") return argoRead(pair, index, chart, fixed, words.join(" "));
  if (words.shift() !== "helm") return null;

  const args = [];
  const flags = new Map();
  while (words.length) {
    const token = words.shift();
    if (!token.startsWith("-")) {
      args.push(token);
      continue;
    }
    const flag = token.match(/^(--reuse-values|--set|--revision|--namespace|-n)(?:=(.+))?$/) ||
      token.match(/^(-n)([a-z][a-z0-9-]*)$/);
    if (!flag) return null;
    const key = flag[1] === "-n" ? "--namespace" : flag[1];
    const value = flag[2] ?? (key === "--reuse-values" ? "true" : words.shift());
    if (!value || flags.has(key)) return null;
    flags.set(key, value);
  }
  if (flags.has("--namespace") && flags.get("--namespace") !== pair.namespace) return null;
  flags.delete("--namespace");

  const command = args.join(" ");
  const {name, deployed, patched, changes} = chart;
  const current = fixed ? 18 : 17;
  if (command === "upgrade " + name + " ./chart") {
    if (flags.size !== 2 || flags.get("--reuse-values") !== "true") return null;
    const setting = flags.get("--set");
    if (!fixed && chart.baseline(index).includes(setting)) return {output: "No change. Value already set in revision 17."};
    const fix = changes.indexOf(setting);
    return fix < 0 ? null : {fix};
  }
  if (command === "get values " + name) {
    const revision = flags.get("--revision") ?? String(current);
    flags.delete("--revision");
    if (flags.size || !/^(16|17|18)$/.test(revision) || Number(revision) > current) return null;
    const values = chart.values(index, Number(revision));
    return {output: `USER-SUPPLIED VALUES:
image:
  tag: ${revision === "16" ? "v1" : "v2"}
${values}`};
  }
  if (flags.size) return null;
  if (command === "list" || command === "ls") {
    return {output: `NAME        NAMESPACE  REVISION  UPDATED (UTC)  STATUS    CHART
${name.padEnd(12)}${pair.namespace.padEnd(11)}${current}        Dec 19 ${fixed ? patched : deployed}   deployed  platform-1.4.0`};
  }
  if (command === "history " + name) {
    const status = fixed ? "superseded" : "deployed  ";
    const history = `REVISION  UPDATED (UTC)  STATUS      CHART           APP  DESCRIPTION
16        Nov 28 01:00   superseded  platform-1.3.0  v1   Rollback to 14
17        Dec 19 ${deployed}   ${status}  platform-1.4.0  v2   Upgrade complete`;
    const hotfix = `18        Dec 19 ${patched}   deployed    platform-1.4.0  v2   Upgrade complete`;
    return {output: fixed ? history + "\n" + hotfix : history};
  }
  return null;
}
