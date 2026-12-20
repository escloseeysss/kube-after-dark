const test = require("node:test");
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ids = ["checkout-1", "worker-1", "rollout-1", "checkout-2", "worker-2", "rollout-2", "ledger-1", "ledger-2"];
const base = "https://example.org/kube-after-dark/";
const spec = {id: "checkout-1", day: "2028-02-29", par: 8, points: 100};
const read = file => readFileSync(path.join(__dirname, "../docs/assets", file), "utf8");
function load(today) {
  const context = {URL, URLSearchParams, slotById: id => ids.includes(id), today};
  return vm.runInNewContext([read("daily-calendar.js"), read("friend-link.js"),
    'Date.now = () => Date.parse(today + "T23:59:59Z");', "friendLink"].join("\n"), context);
}
const {parse, url, key, outcome} = load(spec.day);

test("invites keep the incident, UTC day and target across midnight, without leaking the sender's route", () => {
  const source = new URL(base + "?example=summary&name=player&history=help&mode=daily#postmortem");
  const tomorrow = load("2028-03-01");
  for (const id of ids) {
    for (const points of [null, 60, 80, 100]) {
      const invite = {...spec, id, points};
      const link = url(source, invite, "ru");
      assert.equal(link.href, base + "?mode=friend&v=1&case=" + id + "&day=2028-02-29&par=8" +
        (points === null ? "" : "&points=" + points) + "&lang=ru");
      assert.deepEqual({...parse(link)}, invite);
      assert.deepEqual({...tomorrow.parse(link)}, invite);
    }
  }
  assert.equal(source.hash, "#postmortem");
  assert.equal(source.searchParams.get("mode"), "daily");
});

test("only unambiguous v1 challenges with valid dates and achievable results open", () => {
  const invalid = {
    mode: ["daily", ""], v: ["2", "01"], case: ["worker-3", "checkout", "constructor"],
    day: ["2027-02-29", "2028-03-01", "2028-02-29T00:00:00Z", "2028-2-9"],
    par: ["", "4", "10000", "-5", "05", "5.0", "5e1", "+5", " 5"], points: ["", "90", "080", "1e2"],
    lang: ["", "fr"]
  };
  for (const [field, values] of Object.entries(invalid)) {
    const link = url(base, spec, "en");
    link.searchParams.append(field, link.searchParams.get(field));
    assert.equal(parse(link), null, field);
    link.searchParams.delete(field);
    if (!["points", "lang"].includes(field)) assert.equal(parse(link), null, field);
    for (const value of values) {
      link.searchParams.set(field, value);
      assert.equal(parse(link), null, link.href);
    }
  }
  for (const [points, par] of [[null, 5], [100, 5], [80, 6], [60, 7]]) {
    assert.equal(parse(url(base, {...spec, points, par: par - 1})), null);
    assert.equal(parse(url(base, {...spec, points, par})).par, par);
  }
  assert.equal(parse(url(base, {...spec, par: 9999})).par, 9999);
});

test("progress is isolated by incident, day, goal and score but shared across languages", () => {
  const invites = [spec, {...spec, par: 9}, {...spec, day: "2028-02-28"}, {...spec, id: "checkout-2"},
    {...spec, points: 80}, {...spec, points: null}];
  assert.equal(new Set(invites.map(key)).size, invites.length);
  const link = url(base, spec, "en");
  link.searchParams.set("extra", "ignored");
  assert.equal(key(parse(link)), key(parse(url(base, spec, "ru"))));
});

test("a target counts commands only, while a duel ranks points first and commands second", () => {
  const goal = {...spec, points: null};
  assert.equal(outcome(goal, 60, 8), "met");
  assert.equal(outcome(goal, 100, 9), "over");
  const duel = {...spec, points: 80};
  assert.equal(outcome(duel, 100, 12), "win");
  assert.equal(outcome(duel, 60, 7), "loss");
  assert.equal(outcome(duel, 80, 7), "win");
  assert.equal(outcome(duel, 80, 8), "draw");
  assert.equal(outcome(duel, 80, 9), "loss");
});

test("rounds preserve legacy v1 keys and reject malformed or ambiguous rematch ids", () => {
  const round = "abc123456def";
  const next = {...spec, round};
  assert.equal(key(spec), "v1:2028-02-29:checkout-1:8:100");
  const link = url(base, next, "ru");
  assert.deepEqual({...parse(link)}, next);
  assert.equal(key(next), key(spec) + ":" + round);
  assert.notEqual(key(next), key({...next, round: "abc123456de0"}));
  link.searchParams.append("round", round);
  assert.equal(parse(link), null);
  for (const value of ["", "ABC123456DEF", "abcdef", "abc123456deg", "abc123456def0", "abc123:56def"]) {
    link.searchParams.set("round", value);
    assert.equal(parse(link), null);
  }
});
