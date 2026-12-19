const {readFileSync} = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const assert = require("node:assert/strict");

const tickets = ["checkout-1", "worker-1", "rollout-1", "checkout-2", "worker-2", "rollout-2", "ledger-1", "ledger-2"];
const community = [];
vm.runInNewContext(readFileSync(path.join(__dirname, "../docs/assets/community.js"), "utf8"), {
  registerPair(pair) {
    assert.equal(pair.extra.ticket, tickets.length + 1);
    community.push(pair);
    tickets.push(pair.id + "-1", pair.id + "-2");
  }
});
assert.deepEqual(community.slice(0, 6).map(pair => pair.id), ["report", "tls", "pipeline", "disk", "pager", "access"]);
module.exports = {tickets, community, total: tickets.length, maximum: tickets.length * 100};
