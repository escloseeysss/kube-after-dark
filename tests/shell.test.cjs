const test = require("node:test");
const assert = require("node:assert/strict");
const {readFileSync, readdirSync} = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const docs = path.join(__dirname, "../docs/assets");
const cases = {};
const context = vm.createContext({registerPair(pair) { cases[pair.id] = pair; }});
function load(file) {
  vm.runInContext(readFileSync(path.join(docs, file), "utf8"), context, {filename: file});
}
load("shell.js");
for (const name of readdirSync(path.join(docs, "cases"))) {
  if (name.endsWith(".js")) load("cases/" + name);
}
const {lookupCommand: lookup, completeCommand: complete} = context;
const {checkout, worker, rollout, ledger} = cases;

test("every menu entry round-trips with and without a namespace", () => {
  for (const pair of Object.values(cases)) {
    const all = [...complete(pair, "")];
    assert.deepEqual(all, Array.from(pair.commands, c => "kubectl " + c.cmd));
    pair.commands.forEach(({cmd}, index) => {
      for (const raw of [cmd, all[index], "k -n " + pair.namespace + " " + cmd,
        cmd.includes(" -- ") ? cmd.replace(" -- ", " --namespace=" + pair.namespace + " -- ") : cmd + " --namespace=" + pair.namespace]) {
        assert.equal(lookup(pair, raw), index, raw);
      }
    });
  }
});

test("ledger probes are exact recordings with a strict kubectl argument boundary", () => {
  assert.equal(lookup(ledger, "describe networkpolicy/ledger-egress"), 2);
  assert.equal(lookup(ledger, "k -n payments exec deployment/ledger -- pg_isready"), 4);
  assert.equal(lookup(ledger, "exec deploy/ledger --namespace payments -- nslookup postgres"), 5);
  for (const cmd of ["exec deploy/ledger -- pg_isready -n payments", "exec deploy/ledger pg_isready",
    "exec pg_isready deploy/ledger", "exec deploy/other -- pg_isready", "exec deploy/ledger -- bash",
    "exec deploy/ledger -- pg_isready && id", "exec deploy/ledger -- nslookup postgres --namespace payments"]) {
    assert.equal(lookup(ledger, cmd), -1, cmd);
  }
  assert.deepEqual([...complete(ledger, "k exec deployment/ledger -- pg")], ["kubectl exec deploy/ledger -- pg_isready"]);
  assert.deepEqual([...complete(ledger, "k describe networkpol")], ["kubectl describe netpol ledger-egress"]);
});

test("resource shortcuts, names, selectors and column flags stay distinct", () => {
  assert.equal(lookup(checkout, "  k get\tpo --namespace shop  "), 0);
  assert.equal(lookup(checkout, "describe service/checkout"), 1);
  assert.equal(lookup(checkout, "get pod --label-columns=app"), 2);
  assert.equal(lookup(checkout, "get pods -l app"), -1);
  assert.equal(lookup(worker, "get po --selector=app=worker"), 0);
  assert.equal(lookup(worker, "get pod -l=app=rabbit"), 2);
  assert.equal(lookup(worker, "get pods"), 5);
  assert.equal(lookup(rollout, "k -n billing get po"), 6);
  assert.equal(lookup(rollout, "get replicasets -l app=rates"), 1);
  assert.equal(lookup(rollout, "events --types Warning"), 2);
  assert.equal(lookup(rollout, "get deployment/rates --output=yaml"), 4);
  assert.equal(lookup(rollout, "top node"), 5);
});

test("namespace pod lists reflect both nights without replacing evidence or verification", () => {
  for (const pair of [worker, rollout]) {
    const index = lookup(pair, "kubectl get pods");
    assert.equal(lookup(pair, "k get po -n " + pair.namespace), index);
    assert.equal(lookup(pair, "k get pods -n shop"), -1);
    assert.equal(pair.commands[index].quick, false);
    for (const [number, night] of pair.nights.entries()) {
      const output = night.outputs[index];
      assert.ok(!night.evidence.includes(index));
      assert.notEqual(index, night.verify);
      if (pair === worker) {
        assert.equal(output.match(/CrashLoopBackOff/g).length, 2);
        assert.equal(output.match(/rabbit-\d +1\/1 +Running/g).length, 3);
      } else {
        assert.equal(output.match(/rates-6866964589-\w+ +1\/1 +Running/g).length, 3);
        assert.equal(output.includes("rates-758f89b698-r7cmz"), number === 1);
        assert.equal(output.includes("Pending"), number === 1);
      }
    }
  }
});

test("checkout shows a LABELS column only for --show-labels", () => {
  assert.deepEqual([...complete(checkout, "k get po --show-l")], ["kubectl get pods --show-labels"]);
  for (const [number, night] of checkout.nights.entries()) {
    const app = number ? "checkout-api" : "checkout";
    for (const cmd of ["k get po --show-labels", "kubectl get --show-labels=true pods -n shop"]) {
      const output = context.diagnosticOutput(night, lookup(checkout, cmd), cmd);
      assert.match(output, /AGE +LABELS\n/);
      assert.equal(output.split("\n").filter(row => row.endsWith("app=" + app)).length, 3);
      assert.match(output, /app=gateway$/);
    }
    const column = context.diagnosticOutput(night, 2, "k get pods -L app");
    assert.match(column, /AGE +APP\n/);
    assert.doesNotMatch(column, /app=/);
  }
});

test("EndpointSlice completion accepts singular resources, full API groups and selector aliases", () => {
  const command = "get endpointslices -l kubernetes.io/service-name=checkout";
  for (const prefix of ["k get endpointslice", "get endpointslices.discovery.k8s.io --selector=kubernetes.io/",
    "kubectl get -l kubernetes.io/service-name=checkout endpoint"]) {
    assert.deepEqual([...complete(checkout, prefix, [{cmd: command}])], ["kubectl " + command]);
  }
});

test("log shortcuts preserve the resource, previous flag and requested tail", () => {
  const name = worker.commands[1].cmd.split(" ").at(-1);
  assert.equal(lookup(worker, "logs pod/" + name + " -p"), 3);
  assert.equal(lookup(worker, "logs " + name), -1);
  assert.equal(lookup(worker, "events --for=po/" + name), 4);
  assert.equal(lookup(checkout, "logs deployment/gateway --tail 3"), 4);
  assert.equal(lookup(checkout, "logs deploy/gateway"), 4);
  assert.equal(lookup(checkout, "logs deploy/gateway --tail=4"), -1);
  const two = {commands: [{cmd: "logs api --tail=4"}, {cmd: "logs api --tail=8"}]};
  assert.equal(lookup(two, "logs api"), -1);
  assert.equal(lookup(two, "logs api --tail 8"), 1);
});

test("reject other namespaces, extra commands and unsupported input", () => {
  for (const raw of ["", null, "k", "get", "get pods -n", "get pods -n jobs",
    "get pods -n shop -n jobs", "get pods --all-namespaces", "get pods --namespace=",
    "delete pods", "get pods | cat", "get pods; pwd", "get pods\nget pods", "get pods $(id)"]) {
    assert.equal(lookup(checkout, raw), -1, raw);
  }
});

test("completions return canonical menu order and never guess on enter", () => {
  assert.deepEqual([...complete(checkout, "k -n shop get po")],
    ["kubectl get pods", "kubectl get pods -L app"]);
  assert.deepEqual([...complete(checkout, "kubectl logs deploy/g")],
    ["kubectl logs deploy/gateway --tail=3"]);
  assert.equal(complete(checkout, "get po -n jobs").length, 0);
  assert.equal(complete(checkout, "delete").length, 0);
  assert.equal(lookup(checkout, "kubectl logs deploy/g"), -1);
});

test("checkout accepts equivalent reads with flags before or after the target", () => {
  for (const [command, slot] of [
    ["kubectl -nshop describe service/checkout", 1],
    ["k describe services checkout -n=shop", 1],
    ["get po --show-labels", 2],
    ["kubectl get --show-labels=true pods --namespace=shop", 2],
    ["get po -Lapp", 2],
    ["logs deploy/checkout", 3],
    ["logs deployment/checkout", 3],
    ["k logs --tail 4 deployments/checkout -n shop", 3],
    ["logs deployment/checkout --tail=4", 3],
    ["logs --tail=3 deploy/gateway", 4]
  ]) assert.equal(lookup(checkout, command), slot, command);
});

test("worker and rollout keep their own flag values and namespaces", () => {
  const name = worker.commands[1].cmd.split(" ").at(-1);
  assert.equal(lookup(worker, "k get -lapp=worker po -njobs"), 0);
  assert.equal(lookup(worker, "get --selector=app=rabbit pods"), 2);
  assert.equal(lookup(worker, "logs -p pod/" + name), 3);
  assert.equal(lookup(worker, "logs " + name + " --previous=true"), 3);
  assert.equal(lookup(worker, "events --for=pods/" + name + " -n jobs"), 4);
  assert.equal(lookup(rollout, "get --selector app=rates rs --namespace billing"), 1);
  assert.equal(lookup(rollout, "get -oyaml deployment/rates -nbilling"), 4);
  assert.equal(lookup(rollout, "get deploy rates --output yaml"), 4);
  assert.equal(lookup(rollout, "get deployments --output=yaml rates"), 4);
  assert.equal(lookup(rollout, "top no"), 5);
});

test("unknown targets, missing options and unsupported output formats never match", () => {
  for (const raw of ["logs checkout", "logs pod/checkout", "logs deployment",
    "logs deploy/checkout --tail", "logs deploy/checkout --tail=3", "logs -p deploy/checkout",
    "get po --show-labels=false", "get po --show-labels -L app", "get po --selector app=checkout",
    "get pods -o wide", "get pods -nshop -nshop", "get pods --namespace=", "get pods -njobs",
    "get pods -A", "describe service/gateway", "get pods && echo ok", "kubectl get pods >out"]) {
    assert.equal(lookup(checkout, raw), -1, raw);
  }
  assert.equal(lookup(worker, "get po --show-labels"), -1);
  assert.equal(lookup(worker, "get po -l app=worker --namespace=shop"), -1);
  assert.equal(lookup(rollout, "get deployment/rates -o json"), -1);
  assert.equal(lookup(rollout, "events --types=Normal"), -1);
  const duplicate = {commands: [{cmd: "get pods"}, {cmd: "get pod"}]};
  assert.equal(lookup(duplicate, "get po"), -1);
});

test("tab expands partial aliases and flags into runnable canonical commands", () => {
  for (const [pair, prefix, slots] of [
    [checkout, "kube", [0, 1, 2, 3, 4, 5]],
    [checkout, "k describe serv", [1]],
    [checkout, "get po --label-co", [2]],
    [checkout, "kubectl -n shop logs deployment/", [3, 4]],
    [checkout, "logs deployment/ch", [3]],
    [checkout, "logs deploy/gateway --ta", [4]],
    [worker, "get pods --sel", [0, 2]],
    [worker, "get po -l app=ra", [2]],
    [worker, "logs -p pod/worker-", [3]],
    [rollout, "get deployment/rates --out", [4]],
    [rollout, "get rs -n shop", []],
    [worker, "get po --show-l", []],
    [checkout, "logs pod/checkout", []],
    [checkout, "k\n", []]
  ]) {
    const matches = [...complete(pair, prefix)];
    assert.deepEqual(matches, slots.map(i => "kubectl " + pair.commands[i].cmd), prefix);
    assert.deepEqual(matches.map(raw => lookup(pair, raw)), slots, prefix);
  }
});
