const test = require("node:test");
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const load = name => readFileSync(path.join(__dirname, "../docs/assets", name + ".js"), "utf8");
const {Shift, pairs, releaseCommand, releasePolicy} = vm.runInNewContext([
  "game", "cases/checkout", "cases/worker", "cases/rollout", "cases/ledger", "releases"
].map(load).join("\n") + "\n;({Shift, pairs, releaseCommand, releasePolicy})");

const changes = {
  checkout: ["service.selector.app=checkout", "service.targetPort=8080", "replicaCount=6"],
  worker: ["replicaCount=6", "batchSize=8", "startupProbe.budgetSeconds=90"],
  ledger: ["database.host=postgres", "networkPolicy.dbPort=5432", "replicaCount=6"],
  rates: ["quota.cpu=8", "resources.requests.cpu=1000m", "nodePool.size=4"]
};

for (const pair of pairs) {
  const name = pair.id === "rollout" ? "rates" : pair.id;
  test(name + " accepts only scoped, single-field upgrades", () => {
    const shift = new Shift(pair, 0);
    const {ru, en} = releasePolicy(pair);
    for (const [i, setting] of changes[name].entries()) {
      const key = setting.split("=")[0];
      assert.ok(ru.includes(key) && en.includes(key));
      for (const command of [
        `helm upgrade ${name} ./chart --reuse-values --set ${setting}`,
        `helm --namespace=${pair.namespace} upgrade --set=${setting} ${name} --reuse-values ./chart`,
        `helm upgrade -n ${pair.namespace} --reuse-values ${name} ./chart --set ${setting}`
      ]) {
        const result = releaseCommand(shift, command);
        if ((name === "rates" && setting === "nodePool.size=4") || (name === "ledger" && setting === "networkPolicy.dbPort=5432")) assert.match(result.output, /No change/);
        else assert.equal(result?.fix, i, command);
      }
    }
    assert.equal(shift.phase, "inspect");
    assert.equal(shift.misses.size, 0);
  });

  for (const [i, night] of pair.nights.entries()) {
    test(name + "-" + (i + 1) + " separates Git history from the live Helm revision", () => {
      const shift = new Shift(pair, i);
      const read = raw => releaseCommand(shift, raw)?.output;
      const values = "helm get values " + name;
      const before = read(values);
      const history = read("argocd app history " + name);
      assert.match(history, /b9d0216/);
      assert.match(read("argocd app list"), /Synced/);
      assert.match(read("argocd app get " + name), /Synced from main \(b9d0216\)/);
      assert.match(read("helm list -n" + pair.namespace), /17 +.*deployed/);
      assert.match(read("helm history " + name), /17 +.*deployed/);
      assert.match(read(values + " --revision 16"), /tag: v1/);
      assert.match(before, /tag: v2/);
      assert.equal(releaseCommand(shift, values + " --revision 18"), null);
      const change = changes[name][night.fix];
      night.evidence.forEach(check => shift.inspect(check));
      shift.apply(releaseCommand(shift, `helm upgrade ${name} ./chart --reuse-values --set ${change}`).fix);
      assert.equal(shift.phase, "verify");
      const applied = read(values);
      assert.notEqual(applied, before);
      assert.ok(applied.includes(change.split(".").at(-1).replace("=", ": ")));
      assert.equal(read(values + " --revision=17"), before);
      assert.match(read("helm history " + name), /17 +.*superseded.*\n18 +.*deployed/);
      assert.match(read("helm ls"), /18 +.*deployed/);
      assert.match(read("argocd app list"), /OutOfSync +Healthy/);
      assert.equal(read("argocd app history " + name), history);
      shift.inspect(night.verify);
      assert.equal(read(values), applied);
      assert.equal(read(values + " --revision 18"), applied);
    });
  }
}

test("unrecognized targets, flags, revisions and chained input cannot change releases", () => {
  const shift = new Shift(pairs[0], 0);
  const upgrade = "helm upgrade checkout ./chart --reuse-values --set replicaCount=6";
  for (const raw of [null, "", "helm list -n jobs", "helm list --namespace=shop -nshop",
    "helm get values checkout --revision=17 --revision 16", "helm get values checkout --revision 017",
    "helm history checkout --set replicaCount=6", "argocd app get worker", "argocd app sync checkout",
    upgrade + " -n jobs", upgrade + " --force", upgrade + " --set replicaCount=6",
    upgrade + "; id", upgrade + "\nhelm list", upgrade + " | cat", " ".repeat(160) + upgrade,
    upgrade.replace("checkout", "worker"), upgrade.replace("6", "7"), upgrade.replace("./chart", "."),
    upgrade.replace("--reuse-values", ""), upgrade.replace("--reuse-values", "--reuse-values=false")
  ]) assert.equal(releaseCommand(shift, raw), null, raw);
});
