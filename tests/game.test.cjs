const test = require("node:test");
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");

const load = file => readFileSync(path.join(__dirname, "../docs/assets", file + ".js"), "utf8");
const {Shift, pairs} = vm.runInNewContext([
  "game", "cases/checkout", "cases/worker", "cases/rollout", "cases/ledger", "community"
].map(load).join("\n") + "\n;({Shift,pairs})");

for (const pair of pairs) {
  pair.nights.forEach((night, index) => {
    const shift = () => new Shift(pair, index);

    test(shift().id + " requires evidence, a fix and verification in sequence", () => {
      const session = shift();
      session.inspect(night.evidence[0]);
      session.inspect(night.evidence[0]);
      session.apply(night.fix);
      assert.equal(session.clues, 1);
      assert.equal(session.phase, "inspect");
      session.inspect(night.evidence[1]);
      session.apply(night.fix);
      assert.equal(session.phase, "verify");
      assert.equal(session.inspect((night.verify + 1) % pair.commands.length), false);
      assert.equal(session.inspect(night.verify), true);
      assert.equal(session.phase, "done");
      assert.equal(session.score, 100);
      assert.equal(session.inspect(night.verify), false);
    });

    test(shift().id + " charges each hint and incorrect intervention once", () => {
      const session = shift();
      night.evidence.forEach(i => session.inspect(i));
      const wrong = (night.fix + 1) % pair.fixes.length;
      session.hint = true;
      session.apply(wrong);
      session.apply(wrong);
      assert.equal(session.phase, "inspect");
      assert.equal(session.score, 65);
      assert.equal(shift().score, 100);
      session.apply(night.fix);
      session.inspect(night.verify);
      assert.equal(session.phase, "done");
    });
  });
}
