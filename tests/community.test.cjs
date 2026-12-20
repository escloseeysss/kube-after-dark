const test = require("node:test");
const assert = require("node:assert/strict");
const {createHash} = require("node:crypto");
const {readFileSync, readdirSync} = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const read = file => readFileSync(path.join(__dirname, "..", file), "utf8");
const simulation = vm.createContext({});
for (const asset of ["game", "community", "shell", "cluster", "releases", "telemetry", "senior", "findings", "interview-questions"]) {
  vm.runInContext(read("docs/assets/" + asset + ".js"), simulation, {filename: asset + ".js"});
}
const {pairs, SeniorShift, findings, interviewQuestions} =
  vm.runInContext("({pairs, SeniorShift, findings, interviewQuestions})", simulation);

test("checked-in scenarios are built from the current YAML and generator", () => {
  const hash = createHash("sha256").update(read("scripts/incidents.mjs")).update(read("scripts/incident-validation.cjs"));
  const names = readdirSync(path.join(__dirname, "../incidents")).filter(name => name.endsWith(".yaml")).sort();
  for (const name of names) hash.update(name).update(read("incidents/" + name));
  assert.equal(pairs.length, names.length);
  assert.ok(read("docs/assets/community.js").split("\n")[0].endsWith(hash.digest("hex")), "Run bun run incidents");
});

test("Practice offers a distinct, bilingual distractor per pair while Senior keeps its scaling command", () => {
  for (const lang of ["en", "ru"]) {
    const decoys = new Set();
    for (const pair of pairs) {
      const {index, fix, feedback} = pair.extra.scale;
      const decoy = pair.fixes[index][lang];
      assert.notEqual(decoy, fix[lang]);
      decoys.add(decoy);
      for (const [i, night] of pair.nights.entries()) {
        assert.notEqual(night.fix, index);
        assert.notEqual(night.feedback[index][lang], feedback[lang]);
        const run = new SeniorShift(pair, i);
        const change = "helm upgrade " + pair.id + " ./chart --reuse-values --set replicaCount=4";
        assert.equal(run.read(change).fix, index);
      }
    }
    assert.equal(decoys.size, pairs.length);
  }
});

for (const pair of pairs) {
  for (const [index, night] of pair.nights.entries()) {
    const id = pair.id + "-" + (index + 1);
    test(id + " service logs show recovery without running or crediting the end-to-end probe", () => {
      const shift = new SeniorShift(pair, index);
      const {key, desired} = pair.extra.settings[index];
      const logs = "k logs deploy/" + pair.id;
      const loki = 'loki {app="' + pair.id + '"}';
      for (const i of night.evidence) assert.ok(shift.execute("k " + pair.commands[i].cmd));
      assert.ok(shift.execute("helm upgrade " + pair.id + " ./chart --reuse-values --set " + key + "=" + desired));
      assert.ok(shift.execute("metrics"));
      const events = night.recoveryLog.split("\n");
      for (const event of events) {
        assert.match(event, /^\d\d:\d\d:\d\d INFO \S/);
        assert.ok(event.length <= 76);
      }
      assert.doesNotMatch(night.recoveryLog, /\bPASS\b|probe=| ERROR /);
      for (const command of [logs, loki, loki + ' |= "INFO"', logs + " --tail=1"]) {
        const result = shift.read(command);
        assert.equal(result.output, command.endsWith("--tail=1") ? events.at(-1) : night.recoveryLog);
        assert.equal(result.check, undefined);
        assert.ok(shift.execute(command));
        assert.equal(shift.proofs.length, 1);
        assert.equal(shift.proofs[0].kind, "signal");
        assert.equal(shift.phase, "verify");
      }
      assert.equal(shift.read(loki + ' |= "PASS"').output, "(no matching lines)");
      assert.ok(shift.execute("k " + pair.commands[night.verify].cmd));
      assert.equal(shift.phase, "done");
      assert.equal(shift.proofs[1].output, night.recovered);
      assert.equal(shift.read(logs).output, night.recoveryLog);
    });

    test(id + " has distinct evidence, a working chart change and two independent recovery checks", () => {
      const shift = new SeniorShift(pair, index);
      const command = i => "k -n " + pair.namespace + " " + pair.commands[i].cmd;
      const probe = command(night.verify);
      const logs = "k logs deploy/" + pair.id;
      const chart = "helm get values " + pair.id;
      const setting = pair.extra.settings[index];
      const helm = "helm upgrade " + pair.id + " ./chart --reuse-values --set " + setting.key + "=" + setting.desired;
      assert.match(shift.read(probe).output, /\nFAIL$/);
      assert.ok(shift.read(chart).output.includes(": " + setting.broken));
      assert.ok(shift.read(chart + " --revision 16").output.includes(": " + setting.desired));
      assert.equal(shift.read(logs + " --tail=0").check, undefined);
      assert.equal(shift.read('loki {app="' + pair.id + '"} |= "INFO"').check, undefined);
      assert.equal(shift.read(logs + " --tail=1").check, 3);
      assert.equal(shift.read("k -n " + pair.namespace + "-other get pods"), null);
      const other = pair.nights[1 - index];
      shift.execute(command(other.evidence[0]));
      assert.equal(shift.clues, 0);
      assert.notEqual(shift.read(command(index + 1)).output, other.outputs[index + 1]);
      for (const i of night.evidence) {
        assert.ok(shift.execute(command(i)));
        assert.ok(findings[id].evidence[i].ru && findings[id].evidence[i].en);
      }
      assert.ok(shift.execute(helm));
      assert.equal(shift.phase, "verify");
      assert.ok(shift.read(chart).output.includes(": " + setting.desired));
      const recovered = shift.read(probe).output;
      assert.match(recovered, /\nPASS$/);
      if (pair.id === "report") {
        assert.match(shift.read("k get jobs").output, /export-0555\s+Complete\s+1\/1/);
        assert.match(recovered, /Job\/export-0555 Complete 1\/1\n.*latest=05:55 copies=1 checksum=OK/);
      } else if (pair.id === "disk") {
        assert.match(shift.read("k describe pvc media").output, /Capacity: 40Gi/);
        assert.match(shift.read("k describe resourcequota volumes").output, /40Gi\s+80Gi/);
      } else if (pair.id === "pager") {
        assert.match(shift.read("k logs deploy/alertmanager").output, /receiver=oncall\nPOST \/v2\/notify: HTTP 202/);
      }
      assert.ok(shift.execute(probe));
      assert.equal(shift.phase, "verify");
      assert.ok(shift.execute("promql " + pair.id + "_failure_percent"));
      assert.equal(shift.phase, "done");
      assert.equal(shift.score, 100);
      assert.equal(interviewQuestions[id].length, 2);
      for (const q of interviewQuestions[id]) for (const lang of ["en", "ru"]) {
        assert.ok(q.prompt[lang] && q.why[lang] && q.options[q.correct][lang]);
        assert.equal(new Set(q.options.map(o => o[lang])).size, 3);
      }
    });
  }
}
