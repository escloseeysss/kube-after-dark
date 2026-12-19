const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const pairs = {};
const context = vm.createContext({registerPair(pair) { pairs[pair.id] = pair; }});
for (const file of ["shell", "telemetry", "cluster", "cases/checkout", "cases/worker", "cases/rollout"]) {
  vm.runInContext(readFileSync(path.join(__dirname, "../docs/assets", file + ".js"), "utf8"), context);
}
const {checkout, worker, rollout} = pairs;
const command = (pair, index, phase = "inspect") => {
  const shift = Object.freeze({pair, index, night: pair.nights[index], phase});
  return raw => context.clusterCommand(shift, raw);
};

test("Senior reads preserve every recorded diagnostic and recovery command across all six nights", () => {
  for (const pair of Object.values(pairs)) {
    const guide = context.clusterGuide(pair);
    for (const lang of ["ru", "en"]) assert.ok(guide[lang].includes(pair.namespace));
    for (const [index, night] of pair.nights.entries()) {
      const inspect = command(pair, index);
      const verify = command(pair, index, "verify");
      for (const [i, {cmd}] of pair.commands.entries()) {
        const result = inspect("k -n " + pair.namespace + " " + cmd);
        assert.equal(result.check, i, cmd);
        assert.equal(result.output, night.outputs[i], cmd);
      }
      const {cmd} = pair.commands[night.verify];
      const result = verify("kubectl " + cmd + " --namespace=" + pair.namespace);
      assert.equal(result.check, night.verify, cmd);
      assert.equal(result.output, night.recovered, cmd);
    }
  }
});

test("namespace inventories work with shortcuts, placement columns and label filters", () => {
  for (const pair of Object.values(pairs)) {
    for (const index of [0, 1]) {
      const inspect = command(pair, index);
      for (const cmd of ["k get po -o wide", "get deployments", "get service", "get rs", "get node"]) {
        assert.match(inspect(cmd).output, /^NAME /, cmd);
      }
      assert.match(inspect("k get po --output=wide").output, /IP +NODE/);
    }
  }
  const checkoutLabels = command(checkout, 0)("k get po -l app=checkout -o wide --show-labels");
  assert.equal(checkoutLabels.check, 2);
  assert.doesNotMatch(checkoutLabels.output, /gateway/);
  assert.match(checkoutLabels.output, /10.2.3.9 +worker-c +app=checkout/);
  const wrongApp = command(checkout, 0)("k get po -l app=checkout-api --show-labels");
  assert.equal(wrongApp.check, undefined);
  assert.match(wrongApp.output, /No resources/);
});

test("healthy checkout pods alone do not prove that the gateway can reach them", () => {
  for (const index of [0, 1]) {
    const inspect = command(checkout, index);
    const verify = command(checkout, index, "verify");
    const port = index ? 8080 : 8081;
    assert.equal(inspect("get service/checkout -o yaml").check, 1);
    assert.equal(inspect("describe deployment/checkout").check, 2);
    assert.doesNotMatch(inspect("get deployment gateway").output, /checkout/);
    assert.match(inspect("get endpoints").output, index ? /:8081/ : /<none>/);
    assert.equal(inspect("logs deploy/checkout --tail=1").check, undefined);
    assert.equal(inspect("logs checkout-76d8f6cd9b-4rj7n --tail 30").check, 3);
    assert.equal(verify("get pods").check, undefined);
    assert.equal(verify("rollout status deploy/checkout").check, undefined);
    assert.equal(verify("get ep checkout").check, 4);
    assert.ok(verify("describe svc/checkout").output.includes("10.2.1.7:" + port));
    const proof = verify("logs pod/gateway-67655894d9-w9f6p --tail=2");
    assert.equal(proof.check, 4);
    assert.match(proof.output, /POST \/checkout 201/);
    assert.doesNotMatch(proof.output, /503/);
  }
});

test("both worker pods and deployment logs allow investigation without guessing a pod suffix", () => {
  for (const index of [0, 1]) {
    const inspect = command(worker, index);
    const verify = command(worker, index, "verify");
    const previous = inspect("k logs deploy/worker --previous");
    assert.equal(previous.check, 3);
    assert.match(previous.output, index ? /SIGTERM/ : /rss=500MiB/);
    assert.equal(inspect("k logs deployment/worker -p --tail=1").check, undefined);
    assert.equal(inspect("k logs deploy/worker").check, undefined);
    assert.equal(inspect("k events").check, 4);
    assert.equal(inspect("k get events").check, 4);
    for (const name of ["worker-5cc8d48976-p4lxn", "worker-5cc8d48976-8vwxl"]) {
      assert.equal(inspect("describe po/" + name).check, 1);
      assert.equal(inspect("logs -p " + name).check, 3);
      assert.ok(inspect("events --for pod/" + name).output.includes(name));
    }
    assert.match(verify("get pods").output, /rabbit-2/);
    assert.equal(verify("get po -l app=rabbit").check, undefined);
    for (const query of ["get pods", "get po -o wide", "get pods -l app=worker", "get pods --selector=app=worker"]) {
      const proof = verify(query);
      assert.equal(proof.check, 0, query);
      assert.equal(proof.output.match(/worker-\w+-\w+/g).length, 2);
      assert.doesNotMatch(proof.output, /CrashLoopBackOff/);
    }
    assert.doesNotMatch(verify("events").output, /Killing|BackOff/);
    assert.match(verify("logs deploy/worker").output, /invoice processed/);
    assert.match(verify("describe deploy worker").output, /2 available/);
    assert.equal(verify("describe deploy worker").output.includes("Startup:"), Boolean(index));
  }
});

test("rates exposes admission and scheduling separately and verifies a fully rolled-out revision", () => {
  for (const index of [0, 1]) {
    const inspect = command(rollout, index);
    const verify = command(rollout, index, "done");
    const events = inspect("k get events --sort-by=.lastTimestamp");
    assert.equal(events.check, 2);
    assert.match(events.output, index ? /FailedScheduling/ : /FailedCreate/);
    assert.match(inspect("get quota").output, index ? /6 +8/ : /6 +7/);
    assert.equal(inspect("get nodes").output.split("\n").length, index ? 4 : 5);
    assert.equal(inspect("describe rs").check, 3);
    assert.equal(inspect("get deploy -o yaml").check, 4);
    assert.match(inspect("logs deploy/rates").output, /price=stale/);
    assert.equal(verify("get rs").check, 1);
    assert.equal(verify("get rs --selector=app=rates").check, 1);
    assert.equal(verify("rollout status deployment/rates").check, 1);
    assert.match(verify("rollout status deploy rates").output, /successfully/);
    assert.match(verify("logs deploy/rates").output, /price=fresh/);
    assert.match(verify("get nodes").output, /worker-d/);
    assert.doesNotMatch(verify("get po -o wide").output, /6866964589|Pending/);
    assert.doesNotMatch(verify("describe deployment rates").output, /ProgressDeadlineExceeded/);
  }
});

test("malformed input, unknown workloads and other namespaces never produce evidence", () => {
  for (const phase of ["inspect", "verify"]) {
    const read = command(worker, 1, phase);
    for (const raw of [null, 42, "", "k", "k delete pods", "get pods; echo", "k logs deploy/worker | grep",
      "k get pods -n shop", "k get pods -n jobs -n jobs", "logs deploy/rates", "logs worker -p",
      "k get pods --all-namespaces", "k get pods -o wide -o yaml", "get pods --show-labels=false", "get pods\n",
      "k logs deploy/worker --tail=-20", "get po -l", "get service/checkout", "describe pod unknown",
      "k get pods" + " ".repeat(160)]) assert.equal(read(raw), null, String(raw));
  }
});
