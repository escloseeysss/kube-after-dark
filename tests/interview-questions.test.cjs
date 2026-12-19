const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const assets = path.join(__dirname, "../docs/assets");
const read = file => fs.readFileSync(path.join(assets, file), "utf8");
const ids = [];
const context = vm.createContext({
  registerPair(pair) {
    pair.nights.forEach((_, i) => ids.push(pair.id + "-" + (i + 1)));
  }
});
for (const file of fs.readdirSync(path.join(assets, "cases")).filter(name => name.endsWith(".js"))) {
  vm.runInContext(read("cases/" + file), context);
}
const bank = vm.runInContext(read("interview-questions.js") + "\n;interviewQuestions", context);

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
    "ledger-2": [/Убрать временное|Remove the temporary/, /заблокирован 6432|blocks 6432/]
  };
  for (const id of ids) {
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
