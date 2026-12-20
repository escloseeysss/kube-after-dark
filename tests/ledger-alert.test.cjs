const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {JSDOM} = require("jsdom");
const {cycle, step, exposition} = require("../monitoring/lab.cjs");

const read = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
const root = "https://example.org/game/ledger/alert/";
const challenge = "monitoring/challenges/ledger/";
function load(t, url = root, saved = {}) {
  const {window} = new JSDOM(read("docs/ledger/alert/index.html"), {url, runScripts: "outside-only"});
  t.after(() => window.close());
  const $ = selector => window.document.querySelector(selector);
  if (url.startsWith("https:")) Object.assign(window.localStorage, saved);
  const scripts = Array.from(window.document.scripts, script =>
    read("docs/ledger/alert/" + script.getAttribute("src")));
  window.eval(scripts.join("\n"));
  const choose = metric => $('input[value="' + metric + '"]').click();
  const slide = i => {
    $("#time").value = i;
    $("#time").dispatchEvent(new window.Event("input"));
  };
  const states = () => [...window.document.querySelectorAll(".lab-states strong")].map(el => el.textContent);
  return {window, $, choose, slide, states};
}

test("all 180 browser readings and the promtool replay fixture match the actual exporter", t => {
  const {window, $, slide, choose, states} = load(t);
  const options = [...window.document.querySelectorAll("#conditions input")];
  const fixture = read(challenge + "test.yml").split("    alert_rule_test:")[0];
  const series = new Map([...fixture.matchAll(/series: '([^']+)'\s+values: '([^']+)'/g)]
    .map(([, key, data]) => [key, data.split(" ").map(Number)]));
  assert.equal(series.size, 6);
  assert.equal(options.length, 3);
  assert.equal(+$("#time").max + 1, cycle);
  const frames = Array.from({length: cycle}, (_, i) => exposition(i * step));
  for (const radio of options) {
    choose(radio.value);
    for (let i = 0; i < cycle; i++) {
      slide(i);
      const expected = [];
      for (let n = 1; n <= 2; n++) {
        const name = radio.value + '{app="ledger",namespace="payments",night="' + n + '"}';
        const value = series.get(name)[i];
        assert.ok(frames[i].includes(name + " " + value + "\n"));
        const label = radio.closest("label").children[n];
        assert.equal(label.textContent, value + (name.includes("percent") ? "%" : "/min"));
        expected.push(value > 0 ? "Firing" : "Inactive");
      }
      assert.deepEqual(states(), expected);
      assert.equal($("#sample").textContent, "/ " + i * step / 1000 + "s");
    }
  }
});

test("evaluation spans the whole trace, with one correct rule and an exact YAML export", t => {
  const {$, choose, states, slide} = load(t, root + "?lang=ru");
  assert.equal($("#time").value, "23");
  assert.deepEqual(states(), ["Firing", "Firing"]);
  $("#check").click();
  assert.equal($("#score").textContent, "02 / 03");
  assert.equal($("#assertions li.miss").textContent, "× TCP исключён");
  assert.equal($("#rule-yaml").hasAttribute("href"), false);
  choose("ledger_tcp_timeouts_1m");
  assert.deepEqual(states(), ["Inactive", "Firing"]);
  $('[data-frame="25"]').click();
  assert.deepEqual(states(), ["Inactive", "Inactive"]);
  $("#check").click();
  assert.equal($("#score").textContent, "01 / 03");
  choose("ledger_dns_nxdomain_1m");
  assert.ok($("#assertions").hidden);
  $("#check").click();
  assert.equal($("#score").textContent, "03 / 03");
  assert.equal($("#rule-yaml").download, "alerts.yml");
  assert.equal(decodeURIComponent($("#rule-yaml").href.split(",")[1]), read(challenge + "solution/alerts.yml"));
  for (let i = 0; i < cycle; i++) {
    slide(i);
    assert.deepEqual(states(), [i >= 18 && i <= 24 ? "Firing" : "Inactive", "Inactive"]);
  }
  choose("ledger_db_errors_percent");
  assert.ok($("#rule-yaml").hidden);
  assert.equal($("#rule-yaml").hasAttribute("href"), false);
});

test("the alert exercise persists separately, localizes in place, resets only itself and runs offline", t => {
  const game = {"kad:shift:v1:last":"ledger-2", "kad:friend:last":"unrelated"};
  const first = load(t, root, game);
  first.choose("ledger_dns_nxdomain_1m");
  first.$("#check").click();
  first.slide(24);
  first.$('[data-lang="ru"]').click();
  assert.equal(first.$("#time").value, "24");
  assert.equal(first.$("#percent").textContent, "25%");
  assert.match(first.$("#verdict").textContent, /DNS/);
  assert.equal(first.window.location.search, "?lang=ru");
  const next = load(t, first.window.location.href, {...first.window.localStorage});
  assert.equal(next.$("#score").textContent, "03 / 03");
  next.$("#reset").click();
  assert.deepEqual({...next.window.localStorage}, game);
  assert.equal(next.$("#conditions :checked").value, "ledger_db_errors_percent");
  const offline = load(t, "file:///game/ledger/alert/index.html?lang=ru");
  offline.choose("ledger_dns_nxdomain_1m");
  offline.$("#check").click();
  offline.$('[data-lang="en"]').click();
  assert.equal(offline.$("#score").textContent, "03 / 03");
  assert.equal(offline.$("#ledger-link").href, "file:///game/ledger/index.html?lang=en#ledger-1");
  assert.equal(offline.$('a[download="ledger.zip"]').href, "file:///game/ledger/alert/ledger.zip");
});

test("playback uses all 30 frames, pauses, resumes and stops when leaving", t => {
  const {$, window, slide} = load(t);
  let tick;
  window.setInterval = cb => { tick = cb; return 1; };
  window.clearInterval = () => { tick = null; };
  $("#play").click();
  assert.equal($("#time").value, "0");
  tick();
  $("#play").click();
  assert.equal(tick, null);
  $("#play").click();
  assert.equal($("#time").value, "1");
  for (let i = 2; i < cycle; i++) tick();
  assert.equal($("#time").value, "29");
  assert.equal(tick, null);
  $("#play").click();
  slide(23);
  assert.equal(tick, null);
  $("#play").click();
  tick();
  assert.equal($("#percent").textContent, "25%");
  window.dispatchEvent(new window.Event("pagehide"));
  assert.equal(tick, null);
});
