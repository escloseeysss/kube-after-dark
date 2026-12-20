const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const {validateDocs} = require("../scripts/incident-validation.cjs");

const languages = ["en", "ru"];
const dir = path.join(__dirname, "../docs/assets/cases");
const files = fs.readdirSync(dir).filter(name => name.endsWith(".js")).sort();
const pairs = [];
const context = vm.createContext({registerPair: pair => pairs.push(pair)});

// Classic scripts share one scope in the browser.
for (const filename of files) {
  const count = pairs.length;
  vm.runInContext(fs.readFileSync(path.join(dir, filename), "utf8"), context, {filename});
  assert.equal(pairs.length, count + 1, `${filename} must register one pair`);
}

const originalCount = pairs.length;
vm.runInContext(fs.readFileSync(path.join(dir, "../community.js"), "utf8"), context);

function text(value, field, max = Infinity) {
  assert.equal(typeof value, "string", field);
  assert.ok(value.trim(), `${field} is blank`);
  assert.ok(value.length <= max, `${field} exceeds ${max} characters`);
}

function bilingual(value, field, max) {
  for (const lang of languages) text(value?.[lang], `${field}.${lang}`, max);
}

function terminal(output, field) {
  text(output, field);
  if (field.endsWith(" -- pg_isready")) {
    assert.match(output, /^postgres?:5432 - (accepting connections|no response\ncommand terminated with exit code 2)$/);
    return;
  }
  const lines = output.trimEnd().split("\n");
  assert.ok(lines.length >= 3 && lines.length <= 10, `${field} must have 3–10 lines`);
  for (const line of lines) assert.ok(line.length <= 76, `${field} overflows the terminal: ${line}`);
}

function index(value, items, field) {
  assert.ok(Number.isInteger(value) && value >= 0 && value < items.length, `Invalid ${field} index ${value}`);
}

test("documentation requires an approved HTTPS host and a path", () => {
  validateDocs("https://kubernetes.io/docs/concepts/#pods", "case.docs");
  for (const url of [
    "http://kubernetes.io/docs", "https://kubernetes.io/", "https://kubernetes.io/docs?q=pods",
    "https://other.kubernetes.io/docs", "https://kubernetes.io.example.org/docs",
    "https://example.org@kubernetes.io/docs", "https://kubernetes.io:8443/docs"
  ]) assert.throws(() => validateDocs(url, "case.docs"), /case\.docs .*kubernetes\.io.*developer\.hashicorp\.com/);
});

test("case files register distinct pairs", () => {
  assert.ok(files.length, "No cases found");
  for (const pair of pairs) text(pair.id, "id");
  assert.equal(originalCount, files.length);
  assert.equal(new Set(pairs.map(pair => pair.id)).size, pairs.length);
});

for (const pair of pairs) {
  const {id, commands, fixes, nights, metric} = pair;

  test(`${id} has a bilingual page, readable signal and distinct choices`, () => {
    bilingual(pair.title, "title", 38);
    bilingual(pair.alert, "alert", 145);
    text(pair.namespace, "namespace");
    assert.match(pair.time, /^(?:[01]\d|2[0-3]):[0-5]\d$/);
    assert.ok(["SEV1", "SEV2"].includes(pair.severity));
    bilingual(metric.label, "metric.label");
    text(metric.value, "metric.value", 8);
    text(metric.normal, "metric.normal", 8);
    assert.equal(metric.samples.length, 24);
    for (const n of metric.samples) assert.ok(Number.isFinite(n) && n >= 0);

    const quick = commands.filter(command => command.quick !== false);
    assert.ok(quick.length === 5 || quick.length === 6);
    assert.deepEqual(commands.slice(0, quick.length), quick, "Quick checks must keep their keyboard numbers");
    assert.equal(new Set(commands.map(c => c.cmd)).size, commands.length, "Duplicate command");
    for (const {cmd, label} of commands) {
      text(cmd, "cmd", 64);
      assert.match(cmd, /^(?:(?:get|describe|logs|top|events|rollout (?:status|history)|auth can-i)\s|exec deploy\/ledger -- (?:pg_isready|nslookup postgres)$|exec deploy\/[a-z0-9]+ -- probe$)/);
      assert.doesNotMatch(cmd, /[|;&\r\n]/);
      bilingual(label, cmd, 23);
    }
    assert.equal(fixes.length, 3);
    for (const fix of fixes) bilingual(fix, "fix", 89);
    for (const lang of languages) {
      assert.equal(new Set(fixes.map(f => f[lang])).size, fixes.length, `Duplicate ${lang} fix`);
    }
  });

  test(`${id} starts identically but evidence distinguishes the two causes`, () => {
    assert.equal(nights.length, 2);
    const [a, b] = nights;
    assert.equal(a.outputs[0], b.outputs[0]);
    assert.notEqual(a.fix, b.fix);
    for (const lang of languages) assert.notEqual(a.cause[lang], b.cause[lang]);
    for (const {evidence} of nights) {
      assert.equal(evidence.length, 2);
      assert.equal(new Set(evidence).size, evidence.length);
      for (const i of evidence) {
        index(i, commands, "evidence");
        assert.notEqual(i, 0, "The initial command is shared");
      }
      assert.ok(evidence.some(i => a.outputs[i] !== b.outputs[i]), "The clues must distinguish the nights");
    }
  });

  for (const [i, night] of nights.entries()) {
    test(`${id} night ${i + 1} has complete diagnostics, feedback and recovery`, () => {
      assert.equal(night.outputs.length, commands.length);
      for (const [j, output] of night.outputs.entries()) terminal(output, commands[j].cmd);
      if (night.allLabels) terminal(night.allLabels, "get pods --show-labels");
      index(night.fix, fixes, "fix");
      assert.equal(night.feedback.length, fixes.length);
      for (const [j, message] of night.feedback.entries()) {
        if (j === night.fix) assert.equal(message, null);
        else bilingual(message, `feedback[${j}]`, 125);
      }
      index(night.verify, commands, "verify");
      terminal(night.recovered, "recovered " + commands[night.verify].cmd);
      assert.notEqual(night.outputs[night.verify].trim(), night.recovered.trim());
      bilingual(night.hint, "hint", 105);
      bilingual(night.cause, "cause", 200);
      bilingual(night.prevent, "prevent", 139);
      validateDocs(night.docs, id + ".nights[" + i + "].docs");
    });
  }
}
