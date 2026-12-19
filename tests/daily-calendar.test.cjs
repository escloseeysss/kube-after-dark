const test = require("node:test");
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const file = path.join(__dirname, "../docs/assets/daily-calendar.js");
const calendar = readFileSync(file, "utf8") + "\ndailyCalendar";
const {day, next, assignment, versionFor, stats} = vm.runInNewContext(calendar, {}, {filename: file});

test("the next UTC reset is strictly in the future, including leap day and New Year", () => {
  for (const date of ["2026-01-01", "2028-02-29", "2028-03-01"]) {
    const midnight = Date.parse(date + "T00:00:00Z");
    assert.notEqual(day(midnight - 1), date);
    assert.equal(day(midnight), date);
    assert.equal(next(midnight - 1), midnight);
    assert.equal(next(midnight), midnight + 86400000);
  }
  assert.equal(day(Date.parse("2026-01-01T03:30:00+04:00")), "2025-12-31");
});

test("legacy v1 links keep all six incidents, with different services and command targets on adjacent days", () => {
  const ids = ["checkout-1", "worker-1", "rollout-1", "checkout-2", "worker-2", "rollout-2"];
  const targets = new Map(ids.map(id => [id, new Set()]));
  let previous;
  for (let block = -60; block < 180; block++) {
    const cases = new Set();
    for (let i = 0; i < 6; i++) {
      const date = day(Date.UTC(2026, 0, 1 + block * 6 + i));
      const {id, par} = assignment(date, "1");
      assert.ok(targets.has(id), date);
      assert.notEqual(id.split("-")[0], previous?.id.split("-")[0], date);
      assert.notEqual(par, previous?.par, date);
      targets.get(id).add(par);
      cases.add(id);
      previous = {id, par};
    }
    assert.equal(cases.size, 6);
  }
  for (const values of targets.values()) assert.deepEqual(values, new Set([7, 8, 9, 10]));
  assert.deepEqual({...assignment("2026-01-01")}, {id: "checkout-1", par: 7});
  assert.deepEqual({...assignment("2026-12-19")}, {id: "rollout-2", par: 9});
});

test("legacy v2 rotates eight incidents without repeating a service or target on adjacent days", () => {
  const ids = ["checkout", "worker", "rollout", "ledger"].flatMap(id => [id + "-1", id + "-2"]);
  const targets = new Map(ids.map(id => [id, new Set()]));
  let previous = assignment("2026-12-19");
  for (let block = 0; block < 125; block++) {
    const seen = new Set();
    for (let offset = 0; offset < 8; offset++) {
      const date = day(Date.UTC(2026, 11, 20 + 8 * block + offset));
      const {id, par} = assignment(date, "2");
      assert.notEqual(id.split("-")[0], previous.id.split("-")[0], date);
      assert.notEqual(par, previous.par, date);
      targets.get(id).add(par);
      seen.add(id);
      previous = {id, par};
    }
    assert.deepEqual(seen, new Set(ids));
  }
  for (const values of targets.values()) assert.deepEqual(values, new Set([7, 8, 9, 10]));
  assert.deepEqual({...assignment("2026-12-20")}, {id: "ledger-1", par: 8});
  assert.deepEqual({...assignment("2026-12-24")}, {id: "ledger-2", par: 8});
  assert.deepEqual({...assignment("2026-12-28", "2")}, {id: "checkout-2", par: 10});
});

test("v3 covers all 20 incidents in each block with no adjacent service or target repeats", () => {
  const services = ["checkout", "worker", "rollout", "ledger", "report", "tls", "pipeline", "disk", "pager", "access"];
  const ids = services.flatMap(name => [name + "-1", name + "-2"]);
  const targets = new Map(ids.map(id => [id, new Set()]));
  let previous = assignment("2026-12-27");
  assert.equal(versionFor("2026-12-27"), "2");
  assert.equal(versionFor("2026-12-28"), "3");
  assert.deepEqual({...assignment("2026-12-28")}, {id: "report-1", par: 8});
  for (let block = 0; block < 125; block++) {
    const seen = new Set();
    for (let i = 0; i < ids.length; i++) {
      const date = day(Date.UTC(2026, 11, 28 + ids.length * block + i));
      const {id, par} = assignment(date);
      assert.notEqual(id.split("-")[0], previous.id.split("-")[0], date);
      assert.notEqual(par, previous.par, date);
      targets.get(id).add(par);
      seen.add(id);
      previous = {id, par};
    }
    assert.deepEqual(seen, new Set(ids));
  }
  for (const targetsForId of targets.values()) assert.deepEqual(targetsForId, new Set([7, 8, 9, 10]));
});

test("at the v3 UTC reset, older links replay without allowing future or premature assignments", () => {
  class Clock extends Date {
    static now() { return Date.parse("2026-12-28T00:00:00Z"); }
  }
  const {sharedDay} = vm.runInNewContext(calendar, {Date: Clock}, {filename: file});
  for (const version of ["1", "2", "3"]) assert.equal(sharedDay("2026-12-28", version), "2026-12-28");
  assert.equal(sharedDay("2026-12-19", "2"), "");
  assert.equal(sharedDay("2026-12-27", "3"), "");
  assert.equal(sharedDay("2026-12-29", "3"), "");
  assert.equal(sharedDay("2026-12-28", "4"), "");
});

test("unfinished today preserves yesterday's streak but a missed day breaks it", () => {
  const dates = ["2027-01-01", "2026-12-30", "2026-12-31", "2027-01-03", "2027-01-04"];
  assert.equal(stats("2027-01-04", dates).streak, 2);
  const current = stats("2027-01-05", dates);
  assert.equal(current.streak, 2);
  assert.equal(current.best, 3);
  assert.equal(current.total, 5);
  assert.equal(stats("2027-01-06", dates).streak, 0);
  assert.equal(stats("2027-01-06", dates).best, 3);
  assert.equal(stats("2027-01-06", []).streak, 0);
});

test("the seven days ending today ignore duplicate, invalid and future entries", () => {
  const data = ["2028-03-02", "2028-02-29", "2028-02-29", "2028-02-28",
    "2028-02-30", "2028/02/27", "2028-13-19", "2028-03-01T00:00:00Z", null, {}, 0];
  const {week, total, streak} = stats("2028-03-01", data);
  assert.equal(total, 2);
  assert.equal(streak, 2);
  assert.deepEqual(Array.from(week, cell => cell.day),
    ["2028-02-24", "2028-02-25", "2028-02-26", "2028-02-27", "2028-02-28", "2028-02-29", "2028-03-01"]);
  assert.deepEqual(Array.from(week, cell => cell.done), [false, false, false, false, true, true, false]);
});
