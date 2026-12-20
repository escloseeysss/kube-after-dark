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

const simulation = vm.runInNewContext([
  "game", "cases/checkout", "community", "shell", "cluster", "releases", "telemetry", "senior", "progress"
].map(load).join("\n") + "\n;({pairs, SeniorShift, readSenior, readShift})", {window: {addEventListener() {}}});

function replay(run) {
  return simulation.readSenior(run.pair, run.index, {
    count: run.commandCount, phase: run.phase, milestones: run.milestones, history: run.history, log: run.log
  }, 100);
}

test("storefront and the platform chart have independent Argo CD history and matching Kubernetes evidence", () => {
  const pair = simulation.pairs.find(p => p.id === "pipeline");
  const get = "argocd app get storefront";
  const describe = "kubectl -n delivery describe applications.argoproj.io/storefront";
  for (const index of [0, 1]) {
    const shift = new simulation.SeniorShift(pair, index);
    const history = () => shift.read("argocd app history storefront").output;
    const before = history();
    const list = shift.read("argocd app list");
    assert.match(list.output, /pipeline +delivery +Synced +Degraded\nstorefront +delivery +Synced +Healthy/);
    assert.equal(list.check, undefined);
    assert.equal(shift.read("argocd app history storefront").check, undefined);
    assert.match(before, index ? /release-41 \(\w+\)$/ : /main \(\w+\)$/);
    assert.match(shift.read(get).output, index ? /Target Revision: release-41/ : /Target Revision: main/);
    assert.ok(shift.read(get).output.includes(shift.read(describe).output));
    for (const invalid of [get + " -n delivery", "argocd app sync storefront", "argocd app get unknown"]) {
      assert.equal(shift.execute(invalid), false);
    }
    assert.ok(shift.execute(get));
    assert.ok(shift.execute(describe));
    assert.equal(shift.clues, index);
    if (!index) assert.ok(shift.execute("k logs job/promote"));
    assert.ok(shift.execute("k logs deploy/pipeline"));
    assert.equal(shift.clues, 2);
    const change = index ? "storefront.targetRevision=main" : "promotion.overlay=prod";
    assert.ok(shift.execute("helm upgrade pipeline ./chart --reuse-values --set " + change));
    assert.equal(shift.phase, "verify");
    assert.match(shift.read("argocd app list").output, /pipeline +delivery +OutOfSync +Healthy\nstorefront +delivery +Synced +Healthy/);
    assert.ok(shift.read(get).output.includes(shift.read(describe).output));
    assert.match(shift.read(get).output, /Target Revision: main\nSync Status: Synced/);
    assert.ok(history().startsWith(before + "\n"));
    assert.match(history(), /main \(\w+\)$/);
    assert.ok(shift.execute("metrics"));
    assert.ok(shift.execute(get));
    assert.equal(shift.proofs.length, 1);
    assert.ok(shift.execute("k exec deploy/pipeline -- probe"));
    const restored = replay(shift);
    assert.equal(restored.phase, "done");
    assert.equal(restored.score, 100);
    assert.equal(restored.commandCount, shift.commandCount);
    if (index) {
      assert.equal(restored.commands.get(2), get);
      assert.match(restored.read(get, false).output, /release-41/);
    }
    assert.match(restored.read(get).output, /Target Revision: main/);
  }
  const checkout = new simulation.SeniorShift(simulation.pairs[0], 0);
  assert.equal(checkout.read(get), null);
});

test("EndpointSlice evidence survives replay and Practice still requires the gateway verification", () => {
  const get = "k get endpointslices -l kubernetes.io/service-name=checkout";
  const logs = "k logs deploy/checkout";
  const slot = {scene: {id: "checkout"}, number: 2};
  for (const command of [get, "k get ep checkout"]) {
    const practice = simulation.readShift(slot, {
      phase: "verify", commands: [command, logs], misses: [], history: [command, logs, command],
      log: [{command, check: 1}, {command: logs, check: 3}, {applied: 1}, {command, after: true}]
    });
    assert.equal(practice.clues, 2);
    assert.equal(practice.commands.get(1), command);
    assert.equal(practice.read(command).check, undefined);
    assert.equal(practice.read("k logs deploy/gateway").check, practice.night.verify);
  }
  const senior = new simulation.SeniorShift(simulation.pairs[0], 1);
  for (const cmd of [get, logs, "helm upgrade checkout ./chart --reuse-values --set service.targetPort=8080",
    get, "metrics"]) assert.ok(senior.execute(cmd), cmd);
  const restored = replay(senior);
  assert.equal(restored.phase, "done");
  assert.equal(restored.commandCount, 5);
  assert.match(restored.read(get, false).output, /8081/);
  assert.match(restored.proofs[0].output, /8080/);
});
