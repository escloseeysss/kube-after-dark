const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const assets = path.join(__dirname, "../docs/assets");
const read = file => fs.readFileSync(path.join(assets, file), "utf8");
const pairs = [];
const context = vm.createContext({pairs, registerPair(pair) { pairs.push(pair); }});
for (const file of fs.readdirSync(path.join(assets, "cases")).filter(name => name.endsWith(".js"))) {
  vm.runInContext(read("cases/" + file), context);
}
vm.runInContext(read("community.js"), context);
const ids = pairs.flatMap(pair => pair.nights.map((_, i) => pair.id + "-" + (i + 1)));
const {bank, legacy} = vm.runInContext(read("interview-questions.js") +
  "\n;({bank: interviewQuestions, legacy: legacyInterviewQuestions})", context);

test("every incident has two distinct follow-ups in both languages", () => {
  assert.deepEqual(Object.keys(bank).sort(), ids.slice().sort());
  for (const lang of ["ru", "en"]) {
    const prompts = new Set();
    for (const id of ids) {
      assert.equal(bank[id].length, 2, id);
      for (const {prompt, options, why} of bank[id]) {
        assert.equal(options.length, 3, id);
        assert.equal(new Set(options.map(item => item[lang])).size, 3, id);
        for (const item of [prompt, ...options, why]) {
          const value = item[lang];
          assert.equal(typeof value, "string", id);
          assert.match(value, lang === "ru" ? /[а-яё]/i : /[a-z]/i, id);
          assert.equal(value, value.trim());
          assert.ok(value.length <= (item === prompt ? 165 : item === why ? 200 : 105), value);
        }
        assert.ok(!prompts.has(prompt[lang]), prompt[lang]);
        prompts.add(prompt[lang]);
      }
    }
  }
});

test("each correct index still selects the intended decision after translation or reordering", () => {
  const decisions = {
    "checkout-1": [/Git/, /всем шаблонам|all pod templates/],
    "checkout-2": [/http/, /80 сервиса|80 of the checkout Service/],
    "worker-1": [/старейшей|oldest/, /пик памяти|peak memory/],
    "worker-2": [/startupProbe до 120|startup probe budget to 120/, /подписку|queue consumer/],
    "rollout-1": [/9 ядер|9 cores/, /FailedCreate/],
    "rollout-2": [/maxUnavailable=1/, /без app=rates|without app=rates/],
    "ledger-1": [/postgres\.payments/, /PGHOST/],
    "ledger-2": [/Убрать временное|Remove the temporary/, /заблокирован 6432|blocks 6432/],
    "report-1": [/Только запуск за 05:55|Only the 05:55 run/, /файла за 05:55|file for the 05:55/],
    "report-2": [/ровно один|exactly one/, /атомарно|atomically/i],
    "tls-1": [/Извне|From outside/, /тестовую выдачу|test issuance/],
    "tls-2": [/SNI/, /отпечатки|fingerprints/],
    "pipeline-1": [/env\/prod/, /digest/],
    "pipeline-2": [/targetRevision/, /манифест Application|Application manifest/],
    "disk-1": [/allowVolumeExpansion/, /\/media/],
    "disk-2": [/25 ГиБ|25 GiB/, /requests\.storage/],
    "pager-1": [/набор получателей|receiver set/, /labels/],
    "pager-2": [/POST/, /подтверждения от дежурного|acknowledgment from the engineer/],
    "access-1": [/serviceAccountName/, /каждого пода|each pod/],
    "access-2": [/vault-auth/, /TokenReview/]
  };
  for (const id of Object.keys(decisions)) {
    bank[id].forEach(({correct, options}, i) => {
      assert.ok(Number.isInteger(correct) && correct >= 0 && correct < options.length, id);
      for (const lang of ["ru", "en"]) {
        const expected = options.filter(option => decisions[id][i].test(option[lang]));
        assert.equal(expected.length, 1, id);
        assert.equal(expected[0], options[correct], id);
      }
    });
  }
});

test("v1 interviews keep the original questions and grading after the new bank ships", () => {
  const original = {
    report: [[0, 2], [1, 1]], tls: [[2, 0], [0, 2]], pipeline: [[1, 1], [2, 0]],
    disk: [[0, 2], [1, 1]], pager: [[2, 0], [0, 2]], access: [[1, 1], [2, 0]]
  };
  for (const pair of pairs) {
    pair.nights.forEach((night, i) => {
      const id = pair.id + "-" + (i + 1);
      if (!pair.extra) return assert.deepEqual(legacy[id], bank[id]);
      if (!original[pair.id]) return;
      const [observation, prevention] = legacy[id];
      assert.deepEqual([observation.correct, prevention.correct], original[pair.id][i]);
      assert.equal(observation.options[observation.correct], night.report.evidence[i + 1]);
      assert.equal(prevention.options[prevention.correct], night.prevent);
      for (const lang of ["ru", "en"]) {
        assert.notEqual(bank[id][0].prompt[lang], observation.prompt[lang]);
        assert.notEqual(bank[id][1].prompt[lang], prevention.prompt[lang]);
      }
    });
  }
});

test("a future generated pair gets bilingual questions without needing a hand-written entry", () => {
  const pair = structuredClone(pairs.find(pair => pair.id === "report"));
  pair.id = "cache";
  pair.extra.ticket = 21;
  const generated = vm.runInNewContext(read("interview-questions.js") + "\n;interviewQuestions", {pairs: [pair]});
  pair.nights.forEach((night, i) => {
    const id = pair.id + "-" + (i + 1);
    const [diagnosis, recovery] = generated[id];
    assert.equal(diagnosis.options[diagnosis.correct], night.report.evidence[i + 1]);
    assert.equal(recovery.options[recovery.correct], pair.fixes[night.fix]);
    for (const lang of ["ru", "en"]) {
      for (const q of [diagnosis, recovery]) {
        assert.ok(q.prompt[lang].includes(id));
        assert.equal(new Set(q.options.map(option => option[lang])).size, 3);
        assert.ok(q.why[lang]);
      }
    }
  });
});
