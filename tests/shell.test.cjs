const test = require("node:test");
const assert = require("node:assert/strict");
const {readFileSync, readdirSync} = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const docs = path.join(__dirname, "../docs");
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
const {checkout, worker, rollout} = cases;

test("every menu entry round-trips with and without a namespace", () => {
  for (const pair of Object.values(cases)) {
    const all = [...complete(pair, "")];
    assert.deepEqual(all, Array.from(pair.commands, c => "kubectl " + c.cmd));
    pair.commands.forEach(({cmd}, index) => {
      for (const raw of [cmd, all[index], "k -n " + pair.namespace + " " + cmd,
        cmd + " --namespace=" + pair.namespace]) {
        assert.equal(lookup(pair, raw), index, raw);
      }
    });
  }
});

test("resource shortcuts, names, selectors and column flags stay distinct", () => {
  assert.equal(lookup(checkout, "  k get\tpo --namespace shop  "), 0);
  assert.equal(lookup(checkout, "describe service/checkout"), 1);
  assert.equal(lookup(checkout, "get pod --label-columns=app"), 2);
  assert.equal(lookup(checkout, "get pods -l app"), -1);
  assert.equal(lookup(worker, "get po --selector=app=worker"), 0);
  assert.equal(lookup(worker, "get pod -l=app=rabbit"), 2);
  assert.equal(lookup(worker, "get pods"), -1);
  assert.equal(lookup(rollout, "get replicasets -l app=rates"), 1);
  assert.equal(lookup(rollout, "events --types Warning"), 2);
  assert.equal(lookup(rollout, "get deployment/rates --output=yaml"), 4);
  assert.equal(lookup(rollout, "top node"), 5);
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
