const test = require("node:test");
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const context = vm.createContext({});
for (const name of ["game", "cases/ledger", "shell", "cluster", "releases", "telemetry", "senior", "interview-core"]) {
  const file = path.join(__dirname, "../docs/assets", name + ".js");
  vm.runInContext(readFileSync(file, "utf8"), context, {filename: file});
}
const {interviewCore, SeniorShift, pairs} = vm.runInContext("({interviewCore, SeniorShift, pairs})", context);
const {duration, start, remaining, expire, finish, answer, restore, score} = interviewCore;
const ids = ["ledger-1", "ledger-2", "checkout-1"];
const now = Date.parse("2026-12-19T23:59:00Z");
const deadline = now + duration;
const attempt = () => start(ids, "", now, () => 0);

test("the draw skips the last incident and gives every other incident a turn", () => {
  for (const previous of ids) {
    const eligible = ids.filter(id => id !== previous);
    assert.equal(start(ids, previous, now, () => 0).id, eligible[0]);
    assert.equal(start(ids, previous, now, () => 0.999).id, eligible[1]);
  }
});

test("a single deadline survives midnight and blocks a late answer or manual stop", () => {
  assert.equal(duration, 900000);
  for (const action of [expire, finish, (state, time) => answer(state, 1, time)]) {
    const state = attempt();
    assert.ok(answer(state, 0, deadline - 1));
    assert.equal(remaining(state, deadline - 1), 1);
    assert.equal(expire(state, deadline - 1), false);
    assert.equal(action(state, deadline), action === expire);
    assert.equal(state.reason, "timeout");
    assert.equal(state.endedAt, deadline);
    assert.equal(state.answers.length, 1);
    assert.equal(remaining(state, deadline + 500), 0);
    assert.equal(expire(state, deadline + 500), false);
  }
});

test("only valid answers commit and results stay frozen after completion or an early stop", () => {
  for (const reason of ["complete", "stopped"]) {
    const state = attempt();
    for (const bad of [false, "1", 1.5, -1, 3, null]) assert.equal(answer(state, bad, now), false);
    assert.ok(answer(state, 0, now));
    assert.equal(state.endedAt, null);
    assert.ok(reason === "complete" ? answer(state, 2, now + 50) : finish(state, now + 50));
    assert.equal(answer(state, 1, now + 51), false);
    assert.equal(finish(state, now + 51), false);
    assert.equal(expire(state, deadline), false);
    assert.equal(remaining(state, deadline + 1000), duration - 50);
    assert.equal(state.reason, reason);
    assert.deepEqual(restore(state, ids, deadline + 1000), state);
  }
});

test("restore strips extra fields, copies answers and expires a suspended tab at the original deadline", () => {
  const raw = {...attempt(), answers: [1], total: 100};
  const active = restore(raw, ids, now + 250);
  assert.equal(remaining(active, now + 250), duration - 250);
  assert.equal(active.total, undefined);
  answer(active, 2, now + 300);
  assert.deepEqual(raw.answers, [1]);
  const timed = restore(raw, ids, deadline + 10000);
  assert.equal(timed.endedAt, deadline);
  assert.equal(timed.reason, "timeout");
  assert.deepEqual(restore(timed, ids, deadline + 10000), timed);
});

test("restore rejects invalid cases, forged timestamps and contradictory results", () => {
  assert.equal(restore(null, ids, now), null);
  for (const patch of [
    {id: "missing"}, {startedAt: deadline + 1}, {startedAt: null}, {startedAt: -1}, {answers: null},
    {answers: [1, 0]}, {answers: [3]}, {answers: ["1"]}, {answers: [0, 1, 2]}, {answers: Array(1)},
    {reason: "complete", endedAt: now}, {reason: "stopped", endedAt: now - 1}, {reason: "stopped"},
    {reason: "stopped", endedAt: deadline}, {reason: "timeout", endedAt: deadline - 1}, {endedAt: now},
    {reason: "complete", answers: [0, 1], endedAt: deadline}, {reason: "unknown", endedAt: now}
  ]) assert.equal(restore({...attempt(), ...patch}, ids, deadline), null, JSON.stringify(patch));
});

test("the rubric scores Senior evidence, unique wrong changes, recovery checks and both follow-ups", () => {
  const questions = [{correct: 0}, {correct: 2}];
  for (const wrong of [false, true]) {
    const shift = new SeniorShift(pairs[0], 0);
    const state = attempt();
    const result = () => score(state, shift, questions);
    const change = "helm upgrade ledger ./chart --reuse-values --set ";
    shift.execute("k get svc");
    shift.execute("k get svc");
    assert.equal(result().diagnosis, 10);
    shift.execute("k logs deploy/ledger");
    if (wrong) for (let i = 0; i < 2; i++) shift.execute(change + "replicaCount=6");
    assert.equal(result().total, 20);
    shift.execute(change + "database.host=postgres");
    shift.execute("metrics");
    shift.execute("metrics");
    assert.equal(result().verification, 10);
    shift.execute("k exec deploy/ledger -- pg_isready");
    const points = wrong ? 15 : 20;
    assert.deepEqual({...result()}, {diagnosis: 20, change: points, verification: 20,
      discussion: 0, total: 40 + points, passed: false});
    answer(state, 0, now);
    assert.equal(result().passed, false);
    answer(state, 1, now);
    assert.equal(result().total, 60 + points);
    assert.equal(result().passed, !wrong);
    const full = attempt();
    answer(full, 0, now);
    answer(full, 2, now);
    assert.equal(score(full, shift, questions).total, 80 + points);
  }
});

test("follow-up orders are independent of the incident, validated and stable on restore", () => {
  const draw = (...values) => start(ids, "", now, () => values.shift());
  const original = draw(0, 0, 0, .99, .99);
  const next = draw(0, .99, .99, 0, 0);
  assert.equal(original.id, next.id);
  assert.notDeepEqual(original.optionOrder[0], next.optionOrder[0]);
  assert.notDeepEqual(original.optionOrder[1], next.optionOrder[1]);
  assert.notDeepEqual(original.optionOrder[0], original.optionOrder[1]);
  const saved = restore(original, ids, now);
  original.optionOrder[0].reverse();
  assert.deepEqual(saved.optionOrder[0], next.optionOrder[1]);
  for (const order of [null, [[0,1,2]], [[2,1,0],[1,1,2]], [[1,0,3],[2,0,1]], ["abc","xyz"]]) {
    assert.equal(restore({...next, optionOrder: order}, ids, now), null);
  }
  delete saved.optionOrder;
  assert.deepEqual(restore(saved, ids, now), saved);
});
