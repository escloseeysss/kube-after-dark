const test = require("node:test");
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const path = require("node:path");
const {JSDOM} = require("jsdom");

const read = file => readFileSync(path.join(__dirname, "..", "docs", file), "utf8");
const html = read("index.html");
const {tickets, community, total, maximum} = require("./roster.cjs");
const compact = text => text.replace(/\s+/g, " ").trim();

function load(t, url = "http://localhost/?lang=ru", storage = {}, now) {
  const {window} = new JSDOM(html, {runScripts: "outside-only", url});
  if (now) window.Date.now = now;
  t.after(() => window.close());
  const {document, HTMLElement, HTMLDialogElement} = window;
  HTMLElement.prototype.scrollIntoView ??= () => {};
  HTMLDialogElement.prototype.showModal ??= function () { this.open = true; };
  HTMLDialogElement.prototype.close ??= function () { this.open = false; };
  window.matchMedia ??= () => ({matches: false});
  if (storage === null) {
    Object.defineProperty(window, "localStorage", {get() { throw new Error("blocked"); }});
  } else {
    for (const [key, value] of Object.entries(storage)) window.localStorage.setItem(key, value);
  }

  const scripts = Array.from(document.scripts, el => read(el.getAttribute("src")));
  const pairs = window.eval(scripts.join("\n") + "\n;pairs");
  const $ = selector => {
    const el = document.querySelector(selector);
    assert.ok(el, selector);
    return el;
  };

  function open(index, night) {
    $(`#journal button[data-night="${night}"]`).click();
    const row = document.querySelectorAll("#journal article")[index];
    const toggle = row.querySelector(".event-toggle");
    if (toggle.getAttribute("aria-expanded") !== "true") toggle.click();
    assert.equal(toggle.getAttribute("aria-expanded"), "true");
    const link = row.querySelector("a.cta");
    assert.equal(link.hash, "#terminal");
    link.click();
    assert.equal($("#terminal").dataset.phase, "inspect");
  }

  const input = $("#command");
  function type(value) {
    input.value = value;
    input.dispatchEvent(new window.Event("input", {bubbles: true}));
  }
  function submit(value = input.value) {
    type(value);
    $("#command-form").requestSubmit();
  }
  const key = key => input.dispatchEvent(new window.KeyboardEvent("keydown", {key, bubbles: true, cancelable: true}));
  const hasOutput = output => compact($("#console-log").textContent).includes(compact(output));
  const snapshot = () => ({...window.localStorage});
  const reopen = (url = window.location.href) => load(t, url, snapshot(), now);
  return {$, pairs, open, input, type, submit, key, hasOutput, window, snapshot, reopen};
}

function assertReport($, pair, night, lang) {
  const report = $("#postmortem");
  assert.equal(report.hidden, false);
  const content = compact(report.textContent);
  const expected = [night.cause[lang], pair.fixes[night.fix][lang], night.prevent[lang],
    night.recovered, ...night.evidence.map(i => night.outputs[i])];
  for (const value of expected) assert.ok(content.includes(compact(value)), value);
  assert.equal($("#pm-docs").href, night.docs);
  const link = $("#pm-save");
  assert.ok(link.download.endsWith("-" + lang + ".md"));
  const markdown = decodeURIComponent(link.href.split(",")[1]);
  for (const value of [...expected, night.docs]) assert.ok(markdown.includes(value), value);
  assert.doesNotMatch(markdown, /undefined/);
}

test("Prometheus verifies only the latest executed service query and records it after the cluster check", t => {
  const app = load(t, seniorURL);
  const {$, submit, window} = app;
  for (const cmd of [...dailyCommands.slice(0, 3), "k get ep checkout"]) submit(cmd);
  $('#terminal a[href="#monitoring"]').click();
  $("#monitor-primary .view-query").click();
  const verify = $("#monitor-verify");
  const input = $("#promql-input");
  const runQuery = expr => {
    input.value = expr;
    input.dispatchEvent(new window.Event("input"));
    assert.ok(verify.disabled);
    $("#promql-form").requestSubmit();
  };
  assert.equal($("#monitor-verification").hidden, false);
  assert.equal(verify.disabled, false);
  assert.match(verify.textContent, /Проверить в терминале/);
  for (const expr of ["checkout_requests_1m", "avg_over_time(checkout_http_503_percent[5m])",
    'checkout_http_503_percent{app="unknown"}', "sum("]) {
    runQuery(expr);
    assert.ok(verify.disabled, expr);
    verify.click();
    assert.equal($("#result-hints").textContent, "01");
  }
  const expr = 'avg(checkout_http_503_percent{namespace="shop"})';
  runQuery(expr);
  assert.equal($("#query-results td:last-child").textContent, "0%");
  assert.equal($("#terminal").dataset.phase, "verify");
  const range = $("#query-graph input");
  range.value = range.min;
  range.dispatchEvent(new window.Event("input"));
  assert.ok(verify.disabled);
  range.value = range.max;
  range.dispatchEvent(new window.Event("input"));
  assert.equal(verify.disabled, false);
  assert.equal($("#monitor-verify-info").textContent, "promql " + expr);
  verify.click();
  assert.equal(window.location.hash, "#postmortem");
  assert.equal($("#result-hints").textContent, "02");
  const report = decodeURIComponent(app.reopen().$("#pm-save").href);
  assert.ok(report.includes("$ promql " + expr));
  assert.ok(report.indexOf("$ k get ep checkout") < report.indexOf("$ promql " + expr));
});

test("Grafana submits one Daily command, keeps the draft and never submits comparison or past samples", t => {
  const app = load(t, dailyURL + "#terminal", {}, firstDay);
  const {$, submit, window} = app;
  for (const cmd of dailyCommands.slice(0, 3)) submit(cmd);
  app.type("k get ep");
  $('#terminal a[href="#monitoring"]').click();
  const verify = $("#monitor-verify");
  assert.match(verify.textContent, /\+1 команда/);
  $('#monitoring [data-lang="en"]').click();
  assert.match(verify.textContent, /Verify in terminal · \+1 command/);
  $("#monitor-markers button").click();
  assert.ok(verify.disabled);
  $("#monitor-play").click();
  assert.ok(verify.disabled);
  $("#monitor-markers button:last-child").click();
  assert.equal(verify.disabled, false);
  assert.equal($("#daily-count").textContent, "03");
  verify.click();
  verify.click();
  assert.equal(window.location.hash, "#terminal");
  assert.equal($("#command").value, "k get ep");
  assert.equal($("#daily-count").textContent, "04");
  $('#terminal a[href="#monitoring"]').click();
  assert.ok($("#monitor-verification").hidden);
  const next = app.reopen();
  assert.ok(next.$("#monitor-verification").hidden);
  next.$(".return-shell").click();
  next.submit("k get ep checkout");
  assert.equal(next.window.location.hash, "#postmortem");
  assert.equal(next.$("#daily-count").textContent, "05");
  assert.equal(next.$("#daily-steps").childElementCount, 5);
});

test("dashboard verification is unavailable before a Senior change and while comparing nights", t => {
  const {$, submit} = load(t, seniorURL);
  $('#terminal a[href="#monitoring"]').click();
  assert.ok($("#monitor-verification").hidden);
  $(".return-shell").click();
  for (const cmd of dailyCommands.slice(0, 3)) submit(cmd);
  $('#terminal a[href="#monitoring"]').click();
  $("#monitor-compare").click();
  assert.ok($("#monitor-verify").disabled);
  $("#monitor-compare").click();
  assert.equal($("#monitor-verify").disabled, false);
  $("#monitor-verify").click();
  assert.equal($("#result-hints").textContent, "01");
});

test("a dashboard check left open at UTC midnight cannot charge the new Daily", t => {
  let now = firstDay();
  const {$, submit} = load(t, dailyURL + "#terminal", {}, () => now);
  for (const cmd of dailyCommands.slice(0, 3)) submit(cmd);
  $('#terminal a[href="#monitoring"]').click();
  now += 1000;
  $("#monitor-verify").click();
  assert.equal($("#dispatch-id").textContent, "INC-002");
  assert.equal($("#daily-count").textContent, "00");
  assert.equal($("#command").value, "");
});

for (const [index, id] of ["checkout", "worker", "rollout", "ledger"].entries()) {
  for (const number of [1, 2]) {
    test(`${id} night ${number} recovers through the terminal and leaves the other night clean`, t => {
      const {$, pairs, open, submit, hasOutput} = load(t);
      const pair = pairs.find(p => p.id === id);
      const night = pair.nights[number - 1];
      const [first, second] = night.evidence;
      open(index, number);
      assert.ok($("#postmortem").hidden);
      assert.ok(hasOutput(night.outputs[0]), "initial diagnostic");

      submit(`kubectl -n ${pair.namespace} ${pair.commands[first].cmd}`);
      assert.ok(hasOutput(night.outputs[first]), "typed diagnostic");
      assert.equal($("#terminal").dataset.phase, "inspect");
      $(`#terminal [data-check="${second}"]`).click();
      assert.ok(hasOutput(night.outputs[second]), "button diagnostic");

      $("#choose-fix").click();
      assert.ok($("#remedy").open);
      $(`#remedy [data-fix="${night.fix}"]`).click();
      assert.equal($("#terminal").dataset.phase, "verify");
      assert.ok($("#postmortem").hidden, "fix alone must not unlock the postmortem");
      assert.ok(!hasOutput(night.recovered), "verification is still required");
      $("#verify-command").click();
      assert.equal($("#terminal").dataset.phase, "done");
      assert.ok(hasOutput(night.recovered), "healthy output");
      assertReport($, pair, night, "ru");

      open(index, 3 - number);
      assert.ok($("#postmortem").hidden, "report leaked between nights");
      assert.ok(hasOutput(night.outputs[0]));
      assert.ok(!hasOutput(night.outputs[first]), "diagnostic leaked between nights");
      assert.ok(!hasOutput(night.recovered), "recovery leaked between nights");
    });
  }
}

test("Workers comparison and CSV stay aligned when changing nights or services", t => {
  const {$, window} = load(t, "http://localhost/?lang=ru&mode=senior&case=worker-1#monitoring");
  const choose = (id, value) => {
    $(id).value = value;
    $(id).dispatchEvent(new window.Event("change"));
  };
  const csv = () => decodeURIComponent($("#monitor-csv").href.split(",")[1]).trim().split("\r\n");
  assert.equal($("#monitoring").hidden, false);
  $('#monitoring [data-window="5"]').click();
  $("#monitor-compare").click();
  const usage = csv().filter(line => line.includes("worker_memory_mib") && line.includes("usage"));
  assert.equal(usage.length, 12);
  assert.match(usage[5], /^1,03:42,.*500,MiB,/);
  assert.match(usage[11], /^2,03:42,.*101,MiB,/);
  choose("#monitor-night", "2");
  assert.match(csv()[1], /^2,03:37,invoice_queue_depth,/);
  choose("#monitor-service", "0");
  assert.equal(window.location.search, "?lang=ru&mode=senior&case=checkout-2");
  assert.match(csv()[1], /^2,02:12,checkout_http_503_percent,/);
  assert.equal($("#monitor-compare").getAttribute("aria-pressed"), "true");
  assert.equal($("#clue-count").textContent, "00");
  assert.equal($("#terminal").dataset.phase, "inspect");
});

test("opening the panel query and fixing an empty selector restores playback and CSV", t => {
  const {$} = load(t, "http://localhost/?lang=ru&case=checkout-1#monitoring");
  $("#monitor-secondary .view-query").click();
  assert.equal($("#promql-input").value, "checkout_requests_1m");
  $("#promql-input").value = 'checkout_requests_1m{code="404"}';
  $("#promql-form").requestSubmit();
  assert.equal($("#query-results").hidden, true);
  assert.equal($("#monitor-csv").hidden, true);
  assert.equal($("#monitor-play").disabled, true);
  assert.equal($("#promql-input").getAttribute("aria-invalid"), "false");
  $("#promql-input").value = "sum(checkout_requests_1m)";
  $("#promql-form").requestSubmit();
  assert.equal($("#query-results").hidden, false);
  assert.equal($("#monitor-csv").hidden, false);
  assert.equal($("#monitor-play").disabled, false);
  assert.match(decodeURIComponent($("#monitor-csv").href), /60,\/min,"sum\(checkout_requests_1m\)"/);
});

test("postmortem preserves cleared evidence and failed fix feedback in both languages until restart", t => {
  const {$, pairs, submit, hasOutput} = load(t);
  const pair = pairs.find(p => p.id === "checkout");
  const night = pair.nights[0];
  for (const i of night.evidence) submit("kubectl " + pair.commands[i].cmd);
  submit("clear");
  for (const i of night.evidence) assert.ok(!hasOutput(night.outputs[i]));
  $("#choose-fix").click();
  const wrong = night.feedback.findIndex(Boolean);
  $(`#remedy [data-fix="${wrong}"]`).click();
  $(`#remedy [data-fix="${night.fix}"]`).click();
  submit("kubectl " + pair.commands[night.verify].cmd);
  for (const lang of ["ru", "en"]) {
    if (lang === "en") $('#postmortem [data-lang="en"]').click();
    assertReport($, pair, night, lang);
    assert.ok($("#postmortem").textContent.includes(night.feedback[wrong][lang]));
  }
  $("#restart").click();
  $(".restart-confirm").click();
  assert.ok($("#postmortem").hidden);
});

test("Tab cycles suggestions without running them and history restores a draft", t => {
  const {$, input, key, type, submit} = load(t);
  type("k get po");
  assert.equal(key("Tab"), false);
  assert.equal(input.value, "kubectl get pods");
  key("Tab");
  assert.equal(input.value, "kubectl get pods -L app");
  assert.equal($("#clue-count").textContent, "0/2");
  submit();
  assert.equal($("#clue-count").textContent, "1/2");
  type("k desc");
  key("ArrowUp");
  assert.equal(input.value, "kubectl get pods -L app");
  key("ArrowDown");
  assert.equal(input.value, "k desc");
});

test("unsupported input leaves the log unchanged and clear retains clues and history", t => {
  const {$, submit, hasOutput} = load(t);
  submit("k describe service checkout");
  const before = $("#console-log").textContent;
  submit("kubectl get pods -n other");
  assert.match($("#console-tip").textContent, /help/);
  assert.equal($("#console-log").textContent, before);
  submit("clear");
  assert.match($("#console-tip").textContent, /Одна улика/);
  assert.equal($("#clue-count").textContent, "1/2");
  assert.ok(!hasOutput("checkout"));
  submit("history");
  assert.ok(hasOutput("k describe service checkout"));
  assert.ok(!hasOutput("other"));
  submit("help");
  $('#console-log [data-run="2"]').click();
  assert.equal($("#clue-count").textContent, "2/2");
});

test("expanded terminal keeps its controls and clues across language changes", t => {
  const {$, submit, key} = load(t);
  $("#expand").click();
  submit("k describe svc checkout");
  submit("k get po -L app");
  assert.match($("#console-tip").textContent, /Сверни терминал/);
  $('#terminal [data-lang="en"]').click();
  assert.equal($("#expand").getAttribute("aria-label"), "Collapse terminal");
  assert.equal($("#clue-count").textContent, "2/2");
  key("Escape");
  assert.equal($("#expand").getAttribute("aria-pressed"), "false");
  assert.equal($("#expand").getAttribute("aria-label"), "Expand terminal");
  assert.match($("#console-tip").textContent, /Choose a fix/);
});

test("hints and failed fixes cost points once and reset only affects the selected night", t => {
  const {$, open, submit, pairs} = load(t);
  const night = pairs.find(pair => pair.id === "checkout").nights[0];
  $("#choose-fix").click();
  assert.ok($("#remedy .fix-choice").disabled);
  $("#remedy").close();
  for (let i = 0; i < 2; i++) {
    $("#get-hint").click();
    assert.equal($("#points").textContent, "85 баллов");
    $("#remedy").close();
  }
  for (const index of night.evidence) $(`[data-check="${index}"]`).click();
  $("#choose-fix").click();
  const wrong = night.feedback.findIndex(Boolean);
  const option = `#remedy [data-fix="${wrong}"]`;
  $(option).click();
  assert.ok($(option).disabled);
  assert.equal($(".wrong-choice").textContent, night.feedback[wrong].ru);
  $(option).click();
  assert.equal($("#points").textContent, "65 баллов");
  $("#remedy").close();
  open(0, 2);
  submit("k describe svc checkout");
  open(0, 1);
  $('#terminal [data-lang="en"]').click();
  assert.equal($("#points").textContent, "65 pts");
  assert.equal($("#clue-count").textContent, "2/2");
  assert.equal($("#phase-title").textContent, "Investigate");
  $("#restart").click();
  $(".restart-confirm").click();
  assert.equal($("#points").textContent, "100 pts");
  assert.equal($("#clue-count").textContent, "0/2");
  open(0, 2);
  assert.equal($("#clue-count").textContent, "1/2");
});

test("an explicit example shows a report without completing a night", t => {
  const {$, pairs} = load(t, "http://localhost/?lang=ru&example=worker-2#postmortem");
  const pair = pairs.find(pair => pair.id === "worker");
  assertReport($, pair, pair.nights[1], "ru");
  assert.equal($("#pm-state").textContent, "Пример");
  assert.equal($("#terminal").dataset.phase, "inspect");
  assert.equal($("#clue-count").textContent, "0/2");
  assert.ok($("#pm-compare").hidden);
  $("#pm-next").click();
  assert.equal($("#terminal").ownerDocument.location.hash, "#terminal");
});

test("evidence retains the typed aliases and their order, comparison requires two recoveries", t => {
  const {$, pairs, submit} = load(t);
  const pair = pairs.find(pair => pair.id === "checkout");
  const finish = problem => {
    $("#choose-fix").click();
    $(`[data-fix="${problem.fix}"]`).click();
    $("#verify-command").click();
  };
  submit("k get po -L app");
  submit("k describe svc checkout");
  submit("clear");
  finish(pair.nights[0]);
  const md = decodeURIComponent($("#pm-save").href.split(",")[1]);
  assert.match(md, /k get po -L app[\s\S]*k describe svc checkout/);
  assert.ok($("#pm-compare").hidden);
  $("#pm-next").click();
  assert.ok($("#postmortem").hidden);
  assert.equal($("#dispatch-night").textContent, "Ночь 02");
  for (const i of pair.nights[1].evidence) $(`[data-check="${i}"]`).click();
  finish(pair.nights[1]);
  assert.ok(!$("#pm-compare").hidden);
  $("#pm-compare").click();
  for (const problem of pair.nights) assert.ok($("#remedy").textContent.includes(problem.cause.ru));
  $("#remedy").close();
  $("#pm-next").click();
  assert.equal($("#active-ns").textContent, "jobs");
  assert.ok($("#postmortem").hidden);
});

function assertResults($, closed, score, hints = 0, misses = 0) {
  assert.equal($("#results").hidden, false);
  assert.equal($("#result-count").textContent.replace(/\s/g, ""), closed + "/" + total);
  for (const [id, value] of Object.entries({total: score, hints, misses})) {
    assert.equal(parseInt($("#result-" + id).textContent, 10), value, id);
  }
}

test("only verified nights count, and the final score links back to each postmortem", t => {
  const {$, pairs} = load(t, "http://localhost/#results");
  const {location} = $("#results").ownerDocument;
  assertResults($, 0, 0);
  assert.equal($("#results").querySelectorAll("button[data-result]").length, total);
  for (const pair of pairs) {
    for (const [index, problem] of pair.nights.entries()) {
      $(`[data-result="${pair.id}-${index + 1}"]`).click();
      assert.equal(location.hash, "#terminal");
      assert.equal($("#active-ns").textContent, pair.namespace);
      if (pair.id === "checkout") {
        $("#get-hint").click();
        $("#remedy").close();
      }
      for (const check of problem.evidence) $(`[data-check="${check}"]`).click();
      $("#choose-fix").click();
      const first = pair.id === "checkout" && index === 0;
      if (first) $(`#remedy [data-fix="${problem.feedback.findIndex(Boolean)}"]`).click();
      $(`#remedy [data-fix="${problem.fix}"]`).click();
      if (first) assertResults($, 0, 0);
      $("#verify-command").click();
      if (first) assertResults($, 1, 65, 1, 1);
    }
  }
  $("#pm-next").click();
  assert.equal(location.hash, "#results");
  assertResults($, total, maximum - 50, 2, 1);
  $('#results [data-lang="en"]').click();
  assertResults($, total, maximum - 50, 2, 1);
  $('[data-result="checkout-1"]').click();
  assert.equal(location.hash, "#postmortem");
  assertReport($, pairs[0], pairs[0].nights[0], "en");
  $("#restart").click();
  $(".restart-confirm").click();
  assertResults($, total - 1, maximum - 115, 1, 0);
});

test("starting a real shift from example results leaves all nights unsolved", t => {
  const {$} = load(t, "http://localhost/?example=summary#results");
  assertResults($, total, maximum - 50, 2, 1);
  $("#result-continue").click();
  assert.equal($("#terminal").ownerDocument.location.search, "?case=checkout-1");
  assert.equal($("#terminal").ownerDocument.location.hash, "#terminal");
  assert.equal($("#terminal").dataset.phase, "inspect");
  assertResults($, 0, 0);
});

test("partial summary resumes pending verification and excludes unsolved causes from export", t => {
  const {$, pairs, open} = load(t);
  for (const [i, pair] of pairs.slice(0, 2).entries()) {
    open(i, 1);
    const problem = pair.nights[0];
    for (const n of problem.evidence) $(`[data-check="${n}"]`).click();
    $("#choose-fix").click();
    $(`[data-fix="${problem.fix}"]`).click();
    if (!i) $("#verify-command").click();
  }
  assertResults($, 1, 100);
  const md = decodeURIComponent($("#result-file").href.split(",")[1]);
  assert.ok(md.includes(pairs[0].nights[0].cause.ru));
  assert.ok(!md.includes(pairs[1].nights[0].cause.ru));
  assert.match(md, new RegExp("100/" + maximum));
  $('[data-result="checkout-1"]').click();
  $("#result-continue").click();
  assert.equal($("#active-ns").textContent, "jobs");
  assert.equal($("#terminal").dataset.phase, "verify");
  $("#verify-command").click();
  assertResults($, 2, 200);
});

test("full reset asks first, then clears reports and opens the first incident", t => {
  const {$, pairs, open} = load(t);
  for (const [i, pair] of pairs.entries()) {
    for (const [n, problem] of pair.nights.entries()) {
      open(i, n + 1);
      for (const k of problem.evidence) $(`[data-check="${k}"]`).click();
      $("#choose-fix").click();
      $(`[data-fix="${problem.fix}"]`).click();
      $("#verify-command").click();
    }
  }
  $("#result-continue").click();
  assert.ok($("#remedy").open);
  $("#remedy").close();
  assertResults($, total, maximum);
  $("#result-continue").click();
  $(".restart-confirm").click();
  assertResults($, 0, 0);
  assert.ok($("#postmortem").hidden);
  assert.ok($("#result-file").hidden);
  assert.equal($("#dispatch-id").textContent, "INC-001");
});

test("copy fallback provides a public challenge link, no answers or local URL", async t => {
  const {$} = load(t, "http://localhost/?example=summary#results");
  await $("#result-copy").onclick();
  const message = $(".result-manual").value;
  assert.match(message, new RegExp((maximum - 50) + "/" + maximum));
  assert.match(message, /github\.io\/kube-after-dark\/.*#checkout-1/);
  assert.doesNotMatch(message, /localhost|targetPort|startupProbe/);
});

test("sharing a shift preserves the selected incident, night, mode and language", async t => {
  const {$, submit} = load(t, "http://localhost/?lang=ru&mode=senior#checkout-2");
  for (const command of [
    "k describe svc checkout", 'loki {app="checkout"} |= "HTTP listening"',
    "helm upgrade checkout ./chart --reuse-values --set service.targetPort=8080",
    "k get ep checkout", "metrics"
  ]) submit(command);
  assert.equal($("#terminal").dataset.phase, "done");
  $("#pm-results").click();
  await $("#result-copy").onclick();
  const message = $(".result-manual").value;
  assert.ok(message.endsWith("https://escloseeysss.github.io/kube-after-dark/?lang=ru&mode=senior#checkout-2"));
  assert.doesNotMatch(message, /targetPort|HTTP listening|helm/);
});

test("public drill links reach the right night in both languages", t => {
  for (const [id, ns] of [["checkout", "shop"], ["worker", "jobs"], ["rollout", "billing"], ["ledger", "payments"], ...community.map(p => [p.id, p.namespace])]) {
    for (const night of [1, 2]) {
      const lang = night === 1 ? "en" : "ru";
      const query = lang === "en" ? "" : "?lang=ru";
      const {$} = load(t, "https://escloseeysss.github.io/kube-after-dark/" + query + "#" + id + "-" + night);
      const doc = $("#terminal").ownerDocument;
      assert.equal(doc.documentElement.lang, lang);
      assert.equal(doc.location.hash, "#terminal");
      assert.equal($("#active-ns").textContent, ns);
      assert.equal(doc.defaultView.history.state.night, night);
    }
  }
});

test("stored best scores do not add points to a new shift", t => {
  const {$, pairs} = load(t);
  const {localStorage} = $("#terminal").ownerDocument.defaultView;
  localStorage.setItem("kad:checkout-1", "100");
  assertResults($, 0, 0);
  $("#get-hint").click();
  $("#remedy").close();
  for (const index of pairs[0].nights[0].evidence) $(`[data-check="${index}"]`).click();
  $("#choose-fix").click();
  $('[data-fix="0"]').click();
  $("#verify-command").click();
  assertResults($, 1, 85, 1);
  assert.equal(localStorage.getItem("kad:checkout-1"), "100");
  $("#score-info").click();
  assert.match($("#remedy").textContent, new RegExp("100/" + maximum));
});

test("get pods works from either namespace and stays out of the numbered checks", t => {
  for (const [id, count] of [["worker", 5], ["rollout", 6]]) {
    const {$, submit, pairs} = load(t, "http://localhost/#" + id + "-2");
    const pair = pairs.find(pair => pair.id === id);
    const command = "k get po -n " + pair.namespace;
    submit(command);
    assert.equal($("#console-log .record:last-child pre").textContent, pair.nights[1].outputs[count]);
    assert.equal($("#quick-checks").childElementCount, count);
    assert.equal($("#clue-count").textContent, "0/2");
    submit("history");
    assert.ok($("#console-log .record:last-child pre").textContent.includes(command));
  }
});

test("checkout preserves the original label command and output through clear and report export", t => {
  const {$, submit} = load(t);
  const command = "k get --show-labels=true pods -n shop";
  submit(command);
  const output = $("#console-log .record:last-child pre").textContent;
  assert.match(output, /AGE +LABELS\n/);
  submit("k get pods -L app");
  assert.equal($("#clue-count").textContent, "1/2");
  submit("k describe svc checkout");
  submit("clear");
  $("#choose-fix").click();
  $('[data-fix="0"]').click();
  $("#verify-command").click();
  assert.equal($("#pm-evidence pre").textContent, output);
  const markdown = decodeURIComponent($("#pm-save").href.split(",")[1]);
  assert.ok(markdown.includes("$ " + command + "\n" + output));
});

function solveCheckout(app, verify = true) {
  app.submit("k get po --show-labels");
  app.submit("k describe svc checkout");
  app.$("#choose-fix").click();
  app.$('[data-fix="0"]').click();
  if (verify) app.$("#verify-command").click();
}

test("practice accepts --tail=5 with the complete proof and keeps earlier observations on reload", t => {
  const app = load(t);
  solveCheckout(app, false);
  app.submit("k logs deploy/gateway --tail=2");
  assert.equal(app.$("#terminal").dataset.phase, "verify");
  const storage = app.snapshot();
  const key = "kad:shift:v1:checkout-1";
  const data = JSON.parse(storage[key]);
  const command = "kubectl -n shop logs deploy/gateway --tail=5";
  data.log.push({command, after: true});
  storage[key] = JSON.stringify(data);
  const pending = load(t, app.window.location.href, storage);
  assert.equal(pending.$("#terminal").dataset.phase, "verify");
  pending.submit(command);
  assert.equal(pending.window.location.hash, "#postmortem");
  const restored = pending.reopen();
  assert.equal(restored.$("#terminal").dataset.phase, "done");
  assert.equal(restored.$("#pm-check code").textContent, command);
  assert.equal(restored.$("#pm-save").href, pending.$("#pm-save").href);
});

test("the report compares the alert with recovery and offers night two on both entry points", t => {
  const app = load(t);
  solveCheckout(app);
  const {$} = app;
  assert.equal($(".pm-plot .reading-value").textContent, "0%");
  assert.equal($("#pm-alert strong").textContent, "100%");
  assert.equal($("#pm-recovery strong").textContent, "0%");
  $("#pm-alert").click();
  assert.equal($(".pm-plot .reading-value").textContent, "100%");
  assert.equal($("#pm-sample-time").textContent, "02:17 UTC");
  $('#postmortem [data-lang="en"]').click();
  assert.equal($("#pm-alert span").textContent, "At alert");
  assert.equal($("#pm-alert").getAttribute("aria-pressed"), "true");
  $("#pm-recovery").click();
  assert.equal($("#pm-sample-time").textContent, "02:18 UTC");
  assert.equal($(".pm-plot .reading-value").textContent, "0%");
  assert.equal($("#pm-pair").hidden, false);
  $("#pm-pair button").click();
  assert.equal($("#dispatch-id").textContent, "INC-004");
  const landing = app.reopen("http://localhost/?lang=ru");
  assert.equal(landing.$("#last-review").hidden, false);
  assert.equal(landing.$("#start span").textContent, "Начать ночь 02");
  landing.$("#last-review").click();
  assert.equal(landing.window.location.hash, "#postmortem");
  landing.$("#start").click();
  assert.equal(landing.window.location.hash, "#terminal");
  assert.equal(landing.$("#dispatch-id").textContent, "INC-004");
  assert.equal(landing.$("#last-review").hidden, true);
});

test("reload retains accepted commands, hints, wrong choices, verification and the exact report", t => {
  const first = load(t);
  first.$("#start").click();
  first.submit("k get po --show-labels");
  first.submit("not-a-real-command");
  first.$("#get-hint").click();
  first.$("#remedy").close();
  assert.doesNotMatch(JSON.stringify(first.snapshot()), /not-a-real-command/);
  const second = first.reopen();
  assert.equal(second.$("#points").textContent, "85 баллов");
  assert.equal(second.$("#clue-count").textContent, "1/2");
  assert.match(second.$("#start").textContent, /Продолжить/);
  assert.match(second.$(".event-status").textContent, /В работе/);
  second.key("ArrowUp");
  assert.equal(second.input.value, "k get po --show-labels");
  second.submit("k describe svc checkout");
  second.submit("clear");
  second.$("#choose-fix").click();
  second.$('[data-fix="1"]').click();
  const third = second.reopen();
  assert.ok(third.$(".empty-log"));
  assert.equal(third.$("#clue-count").textContent, "2/2");
  third.$("#choose-fix").click();
  assert.ok(third.$('[data-fix="1"]').disabled);
  third.$('[data-fix="0"]').click();
  const pending = third.reopen();
  assertResults(pending.$, 0, 0);
  assert.equal(pending.$("#terminal").dataset.phase, "verify");
  assert.equal(pending.$("#points").textContent, "65 баллов");
  pending.submit("k logs deploy/gateway");
  const done = pending.reopen();
  assertResults(done.$, 1, 65, 1, 1);
  assert.equal(done.$("#pm-save").href, pending.$("#pm-save").href);
  assert.match(done.$("#pm-evidence pre").textContent, /LABELS/);
  assert.equal(done.$("#last-review").hash, "#postmortem");
  assert.equal(done.$("#start").hash, "#terminal");
  assert.equal(done.$(".event-body a.cta").hash, "#postmortem");
  assert.match(done.$(".event-status").textContent, /65\/100/);
  done.$("#pm-journal, .pm-journal").click();
  done.$(".event-body a.cta").click();
  assert.equal(done.window.location.hash, "#postmortem");
  assert.equal(done.$("#pm-ticket").textContent, "INC-001");
});

test("a fresh home page resumes the last active case and an explicit shared URL overrides it", t => {
  const app = load(t);
  solveCheckout(app);
  app.open(1, 2);
  app.submit("k describe pod worker-5cc8d48976-8vwxl");
  const landing = app.reopen("http://localhost/?lang=ru");
  assert.equal(landing.$("#dispatch-id").textContent, "INC-005");
  assert.equal(landing.$("#start span").textContent, "Продолжить смену");
  landing.$("#start").click();
  assert.equal(landing.window.location.hash, "#terminal");
  assertResults(landing.$, 1, 100);
  const explicit = landing.reopen("http://localhost/?lang=ru#rollout-1");
  assert.equal(explicit.$("#dispatch-id").textContent, "INC-003");
  explicit.$('#terminal [data-lang="en"]').click();
  const address = explicit.window.location.href;
  const reader = load(t, address);
  assert.equal(reader.$("#dispatch-id").textContent, "INC-003");
  assert.equal(reader.window.document.documentElement.lang, "en");
  assertResults(reader.$, 0, 0);
  assert.doesNotMatch(address, /score|hint|evidence|command/);
});

test("Back and Forward restore the correct case, night and section", async t => {
  const app = load(t);
  const {window, $} = app;
  const move = direction => new Promise(resolve => {
    window.addEventListener("popstate", resolve, {once: true});
    window.history[direction]();
  });
  $("#start").click();
  solveCheckout(app);
  $("#pm-next").click();
  assert.equal($("#dispatch-id").textContent, "INC-004");
  await move("back");
  assert.equal(window.location.hash, "#postmortem");
  assert.equal($("#postmortem").hidden, false);
  assert.equal($("#pm-ticket").textContent, "INC-001");
  await move("forward");
  assert.equal(window.location.hash, "#terminal");
  assert.equal($("#dispatch-id").textContent, "INC-004");
  assert.equal($("#postmortem").hidden, true);
});

test("examples are read-only even with a completed case and a pending real verification", t => {
  const app = load(t);
  solveCheckout(app);
  app.$("#pm-next").click();
  for (const check of app.pairs[0].nights[1].evidence) app.$('[data-check="' + check + '"]').click();
  app.$("#choose-fix").click();
  app.$('[data-fix="1"]').click();
  const before = app.snapshot();
  const demo = app.reopen("http://localhost/?example=summary#results");
  assertResults(demo.$, total, maximum - 50, 2, 1);
  demo.$('[data-result="checkout-1"]').click();
  assert.equal(demo.$("#pm-state").textContent, "Example");
  demo.$("#pm-next").click();
  demo.$("#result-continue").click();
  assert.equal(demo.window.location.search.includes("example"), false);
  assert.equal(demo.$("#dispatch-id").textContent, "INC-004");
  assert.equal(demo.$("#terminal").dataset.phase, "verify");
  assertResults(demo.$, 1, 100);
  const report = demo.reopen("http://localhost/?example=worker-2#postmortem");
  report.$("#pm-next").click();
  assert.ok(!report.window.location.search.includes("example"));
  assert.deepEqual(report.snapshot(), before);
});

test("restarting one incident persists without removing another or the best score", t => {
  const app = load(t);
  solveCheckout(app);
  app.open(1, 2);
  app.submit("k get po");
  app.$('[data-result="checkout-1"]').click();
  app.$("#restart").click();
  app.$(".restart-confirm").click();
  const reset = app.reopen();
  assertResults(reset.$, 0, 0);
  assert.equal(reset.$("#clue-count").textContent, "0/2");
  assert.equal(reset.snapshot()["kad:checkout-1"], "100");
  reset.$('[data-result="worker-2"]').click();
  assert.ok(reset.hasOutput("k get po"));
});

test("corrupt case data is isolated and storage restrictions do not block play", t => {
  const app = load(t);
  solveCheckout(app);
  const restored = load(t, "http://localhost/#results", {
    ...app.snapshot(), "kad:shift:v1:worker-1": "{", "kad:shift:v1:rollout-1": '{"phase":"done","score":100}'
  });
  assertResults(restored.$, 1, 100);
  const blocked = load(t, "http://localhost/", null);
  solveCheckout(blocked);
  assertResults(blocked.$, 1, 100);
  assert.match(blocked.$("#save-notice").textContent, /cannot save/);
  const quota = load(t);
  quota.window.Storage.prototype.setItem = () => { throw new Error("full"); };
  solveCheckout(quota);
  assertResults(quota.$, 1, 100);
  assert.match(quota.$("#save-notice").textContent, /не может сохранить/);
});

test("another tab can finish and reset an incident without leaving stale controls", t => {
  const first = load(t);
  const second = load(t);
  const {window, $} = second;
  const key = "kad:shift:v1:checkout-1";
  const share = () => {
    const newValue = first.window.localStorage.getItem(key);
    if (newValue === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, newValue);
    window.dispatchEvent(new window.StorageEvent("storage", {key, newValue, storageArea: window.localStorage}));
  };
  $("#choose-fix").click();
  solveCheckout(first);
  share();
  assertResults($, 1, 100);
  assert.ok(!$("#remedy").open);
  assert.ok($("#command-form").hidden);
  assert.equal($("#last-review").hidden, false);
  $("#last-review").click();
  assert.equal(window.location.hash, "#postmortem");
  first.$("#restart").click();
  first.$(".restart-confirm").click();
  share();
  assert.equal(window.location.hash, "#terminal");
  assert.equal($("#last-review").hidden, true);
  assertResults($, 0, 0);
  assert.equal($("#terminal").dataset.phase, "inspect");
  assert.equal($("#postmortem").hidden, true);
});

test("the completion list inserts with arrows or a tap without issuing the command", t => {
  const {$, input, type, key, submit} = load(t);
  input.focus();
  type("k desc");
  assert.equal(key("Enter"), false);
  assert.equal(input.value, "kubectl describe svc checkout");
  assert.equal(key("Enter"), true);
  type("k get");
  assert.equal(input.getAttribute("aria-expanded"), "true");
  assert.equal($("#command-options").getAttribute("aria-label"), "Команды");
  assert.equal($("#command-options").childElementCount, 2);
  assert.equal(key("ArrowDown"), false);
  assert.equal(key("ArrowDown"), false);
  assert.equal(input.getAttribute("aria-activedescendant"), $("#command-options [aria-selected=true]").id);
  assert.equal(key("Enter"), false);
  assert.equal(input.value, "kubectl get pods -L app");
  assert.equal(input.getAttribute("aria-expanded"), "false");
  assert.ok(!input.hasAttribute("aria-activedescendant"));
  assert.equal($("#clue-count").textContent, "0/2");
  submit();
  assert.equal($("#clue-count").textContent, "1/2");
  type("kubectl desc");
  $("#command-options code").click();
  assert.equal(input.ownerDocument.activeElement, input);
  assert.equal(input.value, "kubectl describe svc checkout");
  assert.equal($("#clue-count").textContent, "1/2");
  assert.ok($("#completions").hidden);
  submit();
  assert.equal($("#clue-count").textContent, "2/2");
});

test("Escape dismisses suggestions before fullscreen and Tab can leave the prompt", t => {
  const {$, input, type, key} = load(t);
  $("#expand").click();
  type("k");
  assert.ok(!$("#completions").hidden);
  assert.equal(key("Escape"), false);
  assert.ok($("#completions").hidden);
  assert.equal($("#expand").getAttribute("aria-pressed"), "true");
  assert.equal(input.value, "k");
  assert.equal(key("Tab"), true);
  key("Escape");
  assert.equal($("#expand").getAttribute("aria-pressed"), "false");
  input.focus();
  type("k log");
  input.blur();
  assert.ok($("#completions").hidden);
  input.focus();
  assert.ok(!$("#completions").hidden);
  type("kubectl get secrets");
  assert.ok($("#completions").hidden);
});

test("English verification offers only the recovery command and does not run it on Tab", t => {
  const app = load(t, "http://localhost/?lang=en");
  const {$, input, type, key, submit} = app;
  solveCheckout(app, false);
  type("k");
  assert.equal($("#command-options").getAttribute("aria-label"), "Commands");
  assert.equal($("#command-options").childElementCount, 1);
  assert.equal(key("Tab"), false);
  assert.equal(input.value, "kubectl logs deploy/gateway --tail=3");
  assert.equal($("#terminal").dataset.phase, "verify");
  assert.ok($("#completions").hidden);
  submit();
  assert.equal($("#terminal").dataset.phase, "done");
});

test("the hero and log share each incident's sample position in both directions", t => {
  const {$, window} = load(t);
  const seek = $("#signal-seek");
  const log = $("#journal article input[type=range]");
  const move = (input, value) => {
    input.value = value;
    input.dispatchEvent(new window.Event("input", {bubbles: true}));
  };
  move(seek, 7);
  assert.equal(log.value, "7");
  assert.equal($("#value").textContent, $("#journal article .reading-value").textContent);
  move(log, 19);
  assert.equal(seek.value, "19");
  assert.equal($("#signal-state").textContent, "Замер 19/24");
  $('[data-case="1"]').click();
  assert.equal(seek.value, "24");
  $('[data-case="0"]').click();
  assert.equal(seek.value, "19");
  seek.dispatchEvent(new window.KeyboardEvent("keydown", {key: "Escape"}));
  assert.equal(log.value, "24");
  assert.equal($("#signal-state").textContent, "Алерт");
});

test("clearing and reloading retain the order of discoveries and the shift tally", t => {
  const app = load(t);
  app.$("#start").click();
  app.submit("k describe svc checkout");
  app.submit("clear");
  app.submit("k get po --show-labels");
  assert.equal(app.$(".shift-bars i").className, "working");
  app.$("#choose-fix").click();
  app.$('[data-fix="0"]').click();
  app.$("#verify-command").click();
  const {$} = app.reopen();
  assert.equal($(".shift-tally").textContent, "01 / " + total);
  assert.equal($(".shift-bars i").className, "closed");
  const selected = () => $('.pm-moment[aria-hidden="false"] code').textContent;
  $('#pm-track input[value="1"]').click();
  assert.equal(selected(), "k describe svc checkout");
  $('#postmortem [data-lang="en"]').click();
  assert.equal(selected(), "k describe svc checkout");
  $('#pm-track input[value="2"]').click();
  assert.equal(selected(), "k get po --show-labels");
  assert.equal($(".shift-link").getAttribute("aria-label"), "Shift summary. Resolved 1/" + total);
});

const seniorURL = "http://localhost/?lang=ru&mode=senior#checkout-1";
const changeCheckout = "helm upgrade checkout ./chart --reuse-values --set ";
const correctChange = changeCheckout + "service.selector.app=checkout";

test("Senior blocks guided shortcuts, early changes, unverified fixes and duplicate penalties", t => {
  const {$, window, submit, type, snapshot} = load(t, seniorURL);
  type("k get");
  assert.ok($("#completions").hidden);
  window.document.dispatchEvent(new window.KeyboardEvent("keydown", {key: "2", bubbles: true}));
  $("#get-hint").click();
  $("#choose-fix").click();
  $("#verify-command").click();
  assert.equal($("#remedy").open, false);
  assert.equal($("#console-log").querySelectorAll(".record").length, 0);
  submit("help");
  submit("help helm");
  assert.match($("#console-log").textContent, /helm upgrade/);
  assert.equal($("#console-log").querySelector("button[data-run]"), null);
  submit(correctChange);
  assert.equal($("#terminal").dataset.phase, "inspect");
  assert.equal($("#points").textContent, "100 баллов");
  submit("k describe service checkout");
  submit("k describe svc checkout");
  submit("k get pods --show-labels");
  submit(changeCheckout + "service.targetPort=8081");
  assert.match($("#console-log").textContent, /No change/);
  assert.equal($("#points").textContent, "100 баллов");
  submit(changeCheckout + "replicaCount=6");
  submit(changeCheckout + "replicaCount=6");
  assert.equal($("#points").textContent, "80 баллов");
  submit("metrics");
  submit(correctChange);
  assert.equal($("#service-value").textContent, "0%");
  assert.equal($("#terminal").dataset.phase, "verify");
  submit("k get pods");
  submit("promql checkout_requests_1m");
  assert.equal($("#result-hints").textContent, "00");
  submit("k get ep checkout");
  submit("k logs deploy/gateway");
  submit(correctChange);
  assert.equal($("#result-hints").textContent, "01");
  assert.ok($("#postmortem").hidden);
  submit("metrics");
  assert.equal($("#terminal").dataset.phase, "done");
  assert.equal($("#result-total").textContent, "80");
  assert.equal(snapshot()["kad:senior:best:checkout-1"], "80");
  assert.equal(snapshot()["kad:checkout-1"], undefined);
});

test("Senior postmortem preserves actual commands, proof order and score across clear, reload and language change", t => {
  const app = load(t, "http://localhost/?mode=senior#worker-1");
  const change = "helm upgrade worker ./chart -n jobs --reuse-values --set batchSize=8";
  const commands = ['loki {app="worker"}', "k describe pod worker-5cc8d48976-p4lxn",
    change, "promql avg(invoice_queue_depth)", "k get po -o wide"];
  commands.slice(0, 4).forEach(cmd => app.submit(cmd));
  app.submit("clear");
  const next = app.reopen();
  assert.equal(next.$("#terminal").dataset.phase, "verify");
  assert.equal(next.$("#result-hints").textContent, "01");
  next.submit(commands[4]);
  const {$} = next.reopen();
  assert.equal($("#postmortem").hidden, false);
  $('#postmortem [data-lang="ru"]').click();
  assert.equal($("#pm-track").childElementCount, 6);
  const report = decodeURIComponent($("#pm-save").href);
  let index = -1;
  for (const cmd of commands) {
    assert.ok(report.indexOf("$ " + cmd) > index, cmd);
    index = report.indexOf("$ " + cmd);
  }
  assert.match(report, /Senior DevOps/);
  assert.match(report, /NODE/);
  assert.match(report, /\{\} 12/);
  assert.match(decodeURIComponent($("#result-file").href), /batchSize=8/);
  assert.equal($("#result-total").textContent, "100");
});

test("switching modes, resets and shared URLs isolate the two shifts on the same device", async t => {
  const app = load(t);
  app.$("#start").click();
  solveCheckout(app);
  app.$('[data-mode="senior"]').click();
  assert.equal(app.$("#result-count").textContent, "0/" + total);
  assert.equal(app.$("#postmortem").hidden, true);
  app.$("#start").click();
  app.submit("helm list");
  app.submit("k describe service checkout");
  app.$(".copy-link").click();
  await Promise.resolve();
  assert.equal(app.$(".manual-copy").value, "https://escloseeysss.github.io/kube-after-dark/?lang=ru&mode=senior#checkout-1");
  app.$('[data-mode="practice"]').click();
  assert.equal(app.$("#result-count").textContent, "1/" + total);
  assert.ok(!app.window.location.search.includes("mode="));
  assert.equal(app.$("#last-review").hash, "#postmortem");
  assert.equal(app.$("#start").hash, "#terminal");
  app.$('[data-mode="senior"]').click();
  assert.match(app.$("#console-log").textContent, /app=checkout-api/);
  app.$("#restart").click();
  app.$(".restart-confirm").click();
  assert.equal(app.snapshot()["kad:senior:v1:checkout-1"], undefined);
  assert.equal(app.reopen("http://localhost/").$("#result-total").textContent, "100");
});

test("a corrupt Senior milestone cannot award credit or expose a report", t => {
  const app = load(t, seniorURL);
  app.submit("k describe service checkout");
  const data = app.snapshot();
  const key = "kad:senior:v1:checkout-1";
  const state = JSON.parse(data[key]);
  data[key] = JSON.stringify({...state, phase: "done", milestones: [...state.milestones, correctChange, "metrics"]});
  const {$} = load(t, seniorURL, data);
  assert.equal($("#terminal").dataset.phase, "inspect");
  assert.ok($("#postmortem").hidden);
  assert.equal($("#result-total").textContent, "0");
});

test("Senior mode keeps active sessions in memory when storage is unavailable", t => {
  const app = load(t, seniorURL, null);
  app.submit("k describe svc checkout");
  app.$('[data-mode="practice"]').click();
  app.$('[data-mode="senior"]').click();
  assert.match(app.$("#console-tip").textContent, /1\/2/);
  assert.match(app.$("#save-notice").textContent, /не может сохранить/);
});

const dailyURL = "http://localhost/?lang=ru&mode=daily";
const firstDay = () => Date.parse("2026-01-01T23:59:59Z");
const dailyCommands = ["k describe svc checkout", "k get pods --show-labels", correctChange, "k logs deploy/gateway", "metrics"];

test("daily ignores case overrides and keeps command usage and progress separate across all modes", t => {
  const app = load(t, dailyURL + "&case=worker-1&example=summary#rollout-2", {}, firstDay);
  const {$, submit, window} = app;
  assert.equal($("#dispatch-id").textContent, "INC-001");
  assert.equal($("#daily-par").textContent, "07");
  assert.equal(window.location.href, dailyURL + "#terminal");
  assert.equal($(".countdown").textContent, "00:00:01");
  assert.equal($("#restart").hidden, true);
  assert.equal($("#results").hidden, true);
  for (const cmd of ["help kubectl", "history", "clear", "foo"]) submit(cmd);
  assert.equal($("#daily-count").textContent, "00");
  for (const cmd of [dailyCommands[0], dailyCommands[0], "clear"]) submit(cmd);
  $("#restart").click();
  assert.equal($("#remedy").open, false);
  $('[data-case="2"]').click();
  $('[data-night="2"]').click();
  assert.equal($("#dispatch-id").textContent, "INC-001");
  assert.equal($("#daily-count").textContent, "02");
  $('[data-mode="senior"]').click();
  assert.equal($("#results").hidden, false);
  assert.equal($("#restart").hidden, false);
  assert.equal($("#result-count").textContent, "0/" + total);
  assert.equal($(".shift-link").hash, "#results");
  assert.equal($(".shift-bars").childElementCount, total);
  assert.match($("#console-tip").textContent, /0\/2/);
  submit("helm list");
  $('[data-mode="practice"]').click();
  submit("k describe svc checkout");
  $('[data-mode="daily"]').click();
  assert.equal($("#daily-count").textContent, "02");
  const next = app.reopen();
  assert.equal(next.$("#daily-count").textContent, "02");
  assert.equal(next.$("#start").hash, "#terminal");
  assert.match(next.$("#console-tip").textContent, /1\/2/);
  assert.equal(next.$(".shift-tally").textContent, "00 / 01");
  for (const prefix of ["shift", "senior"]) assert.ok(next.snapshot()["kad:" + prefix + ":v1:checkout-1"]);
});

test("daily keeps excess reads free, penalizes each wrong change once and copies a spoiler-free result", async t => {
  const app = load(t, dailyURL, {}, firstDay);
  app.$("#start").click();
  const wrong = changeCheckout + "replicaCount=6";
  for (const cmd of [...dailyCommands.slice(0, 2), wrong, wrong, "metrics", "helm list", correctChange, "clear"]) app.submit(cmd);
  const next = app.reopen();
  assert.equal(next.$("#terminal").dataset.phase, "verify");
  assert.equal(next.$("#daily-count").textContent, "07");
  next.submit("metrics");
  assert.ok(next.$("#daily").hidden);
  next.submit("k logs deploy/gateway");
  assert.ok(next.window.location.href.endsWith("#postmortem"));
  next.$("#pm-next").click();
  const final = next.reopen();
  const {$, window} = final;
  assert.equal(window.location.href, dailyURL + "#daily");
  assert.equal($("#daily").hidden, false);
  assert.equal($("#daily-count").textContent, "09");
  assert.equal($("#daily-score").textContent, "80");
  assert.equal($("#daily-total").textContent, "01");
  assert.equal($("#daily-steps").childElementCount, 6);
  $("#daily-steps button:nth-child(3)").click();
  assert.equal($("#daily-line").textContent, wrong);
  assert.equal($("#daily-goal").textContent, "Сверх цели · +2");
  assert.match(decodeURIComponent($("#pm-save").href), /Daily Challenge · 2026-01-01 UTC/);
  assert.equal($("#start").hash, "#daily");
  assert.equal($("#pm-compare").hidden, true);
  let copied;
  window.navigator.clipboard = {writeText: async text => { copied = text; }};
  $("#daily-copy").click();
  await Promise.resolve();
  assert.match(copied, /Daily Challenge · 2026-01-01 UTC/);
  assert.match(copied, /80\/100.*9\/7/);
  assert.match(copied, /\?lang=ru&mode=daily&day=2026-01-01&v=1$/);
  assert.doesNotMatch(copied, /checkout|replicaCount|INC-|helm|case=/);
  for (const key of Object.keys(final.snapshot())) assert.ok(key.startsWith("kad:daily:v1:"), key);
});

test("a shared day keeps its incident and target after midnight without affecting the live attempt or streak", async t => {
  const tomorrow = () => firstDay() + 1000;
  const source = load(t, dailyURL, {}, firstDay);
  for (const cmd of dailyCommands) source.submit(cmd);
  source.$("#pm-next").click();
  let message;
  source.window.navigator.clipboard = {writeText: async value => { message = value; }};
  source.$("#daily-copy").click();
  const link = message.split("\n").at(-1);
  const live = load(t, dailyURL, source.snapshot(), tomorrow);
  live.submit("helm list");
  assert.equal(live.$("#dispatch-id").textContent, "INC-002");
  const before = live.snapshot();
  const replay = load(t, link, before, tomorrow);
  assert.ok(replay.window.document.body.classList.contains("daily-replay"));
  assert.equal(replay.$("#dispatch-id").textContent, "INC-001");
  assert.equal(replay.$("#daily-par").textContent, "07");
  assert.equal(replay.$("#daily-count").textContent, "00");
  assert.ok(replay.$("#daily-remaining").hidden);
  replay.$("#start").click();
  replay.submit(dailyCommands[0]);
  const resumed = replay.reopen();
  assert.equal(resumed.$("#daily-count").textContent, "01");
  for (const cmd of dailyCommands.slice(1)) resumed.submit(cmd);
  resumed.$("#pm-next").click();
  assert.equal(resumed.$("#daily-score").textContent, "100");
  assert.equal(resumed.$("#daily-date").textContent, "2026-01-01 UTC");
  resumed.window.navigator.clipboard = {writeText: async value => { message = value; }};
  resumed.$("#daily-copy").click();
  assert.equal(message.split("\n").at(-1), link);
  assert.doesNotMatch(message, /undefined|Дней подряд|Streak/);
  for (const [key, value] of Object.entries(before)) assert.equal(resumed.snapshot()[key], value);
  resumed.$("#daily [data-today]").click();
  assert.ok(!resumed.window.document.body.classList.contains("daily-replay"));
  assert.equal(resumed.window.location.search, "?lang=ru&mode=daily");
  assert.equal(resumed.$("#dispatch-id").textContent, "INC-002");
  assert.equal(resumed.$("#daily-count").textContent, "01");
  assert.equal(resumed.$(".streak").textContent, "01");
});

test("the dated link uses today's run until midnight and then isolates the archived drill", t => {
  let now = firstDay();
  const app = load(t, dailyURL, {}, () => now);
  app.submit(dailyCommands[0]);
  const pinned = app.reopen(dailyURL + "&day=2026-01-01&v=1#terminal");
  assert.equal(pinned.$("#daily-count").textContent, "01");
  const stored = pinned.snapshot();
  now += 1000;
  pinned.submit("helm list");
  assert.ok(pinned.window.document.body.classList.contains("daily-replay"));
  assert.equal(pinned.$("#dispatch-id").textContent, "INC-001");
  assert.equal(pinned.$("#daily-count").textContent, "00");
  assert.deepEqual(pinned.snapshot(), stored);
  pinned.$('#top [data-lang="en"]').click();
  assert.equal(pinned.$("#daily-title").textContent, "Daily replay");
  pinned.$('[data-mode="daily"]').click();
  assert.equal(pinned.window.location.search, "?lang=en&mode=daily");
  assert.equal(pinned.$("#dispatch-id").textContent, "INC-002");
});

test("invalid, future and unknown calendar dates cannot choose a different scored scenario", t => {
  for (const params of ["day=2026-01-03", "day=2025-02-29", "day=bad", "day=2025-12-31&v=9"]) {
    const app = load(t, dailyURL + "&" + params + "&case=worker-2&par=99", {}, firstDay);
    assert.equal(app.$("#dispatch-id").textContent, "INC-001");
    assert.equal(app.$("#daily-par").textContent, "07");
    assert.ok(!app.window.document.body.classList.contains("daily-replay"));
  }
});

test("the expanded Daily calendar rolls into both Ledger nights and preserves legacy links", async t => {
  let now = Date.parse("2026-12-19T23:59:59Z");
  const app = load(t, dailyURL + "#terminal", {}, () => now);
  const {$, window} = app;
  assert.equal($("#dispatch-id").textContent, "INC-006");
  now += 1000;
  window.dispatchEvent(new window.Event("pageshow"));
  assert.equal($("#dispatch-id").textContent, "INC-007");
  assert.equal($("#daily-par").textContent, "08");
  const change = "helm upgrade ledger ./chart --reuse-values --set ";
  const probe = "k exec deploy/ledger -- pg_isready";
  const logs = "k logs deploy/ledger";
  const metric = "promql ledger_db_errors_percent";
  for (const cmd of ["k get svc", logs, change + "database.host=postgres", probe, metric]) app.submit(cmd);
  $("#pm-next").click();
  assert.equal($("#daily-score").textContent, "100");
  assert.equal($("#daily-count").textContent, "05");
  let text;
  window.navigator.clipboard = {writeText: async value => { text = value; }};
  await $("#daily-copy").onclick();
  const link = text.split("\n").at(-1);
  assert.equal(new URL(link).search, "?lang=ru&mode=daily&day=2026-12-20&v=2");
  const legacy = app.reopen(link.replace("v=2", "v=1"));
  assert.ok(legacy.window.document.body.classList.contains("daily-replay"));
  assert.equal(legacy.$("#dispatch-id").textContent, "INC-004");
  legacy.submit("helm list");
  assert.equal(legacy.reopen(link).$("#daily-count").textContent, "05");
  now += 4 * 86400000;
  const replay = app.reopen(link);
  assert.ok(replay.window.document.body.classList.contains("daily-replay"));
  assert.equal(replay.$("#dispatch-id").textContent, "INC-007");
  assert.equal(replay.$("#daily-count").textContent, "00");
  const next = replay.reopen(dailyURL);
  assert.equal(next.$("#dispatch-id").textContent, "INC-008");
  for (const cmd of ["k describe netpol ledger-egress", logs, change + "networkPolicy.dbPort=5432", metric, probe]) next.submit(cmd);
  next.$("#pm-next").click();
  assert.equal(next.$("#daily-score").textContent, "100");
  assert.equal(next.$("#daily-total").textContent, "02");
});

test("v3 opens report-1 at UTC midnight and isolates same-day v2 progress", async t => {
  let now = Date.parse("2026-12-27T23:59:59Z");
  const app = load(t, dailyURL, {}, () => now);
  assert.equal(app.$("#dispatch-id").textContent, "INC-006");
  now += 1000;
  app.window.dispatchEvent(new app.window.Event("pageshow"));
  assert.equal(app.$("#dispatch-id").textContent, "INC-009");
  assert.equal(app.$("#daily-par").textContent, "08");
  app.submit("k describe cronjob export");
  const date = dailyURL + "&day=2026-12-28";
  const legacy = app.reopen(date + "&v=2#terminal");
  assert.ok(legacy.window.document.body.classList.contains("daily-replay"));
  assert.equal(legacy.$("#dispatch-id").textContent, "INC-004");
  assert.equal(legacy.$("#daily-count").textContent, "00");
  legacy.submit("helm list");
  const live = legacy.reopen(date + "&v=3#terminal");
  assert.ok(!live.window.document.body.classList.contains("daily-replay"));
  assert.equal(live.$("#dispatch-id").textContent, "INC-009");
  assert.equal(live.$("#daily-count").textContent, "01");
  assert.match(live.$("#console-tip").textContent, /1\/2/);
  for (const cmd of ["k logs deploy/report", "helm upgrade report ./chart --reuse-values --set cron.suspend=false",
    "k exec deploy/report -- probe", "metrics"]) live.submit(cmd);
  live.$("#pm-next").click();
  assert.equal(live.$("#daily-score").textContent, "100");
  let copied;
  live.window.navigator.clipboard = {writeText: async value => { copied = value; }};
  await live.$("#daily-copy").onclick();
  assert.equal(new URL(copied.split("\n").at(-1)).search, "?lang=ru&mode=daily&day=2026-12-28&v=3");
});

test("Ledger postmortems distinguish failed DNS from blocked TCP, with a localized recovery view", t => {
  for (const night of [1, 2]) {
    const app = load(t, "http://localhost/?lang=ru&example=ledger-" + night + "#postmortem");
    const {$} = app;
    assert.equal($("#db-path").hidden, false);
    const values = () => Array.from($("#db-path").querySelectorAll("strong"), el => el.textContent);
    const outage = night === 1 ? ["postgre", "NXDOMAIN", "—"] : ["postgres", "10.96.14.64", "timeout"];
    assert.deepEqual(values(), outage);
    assert.equal($("#db-path .failed strong").textContent, outage[night]);
    $("#db-path button:last-child").click();
    assert.deepEqual(values(), ["postgres", "10.96.14.64", "OK"]);
    $("#postmortem [data-lang=en]").click();
    assert.equal($("#db-path [aria-pressed=true]").textContent, "After fix");
    $("#db-path button").click();
    assert.deepEqual(values(), outage);
  }
  assert.ok(load(t, "http://localhost/?example=worker-2#postmortem").$("#db-path").hidden);
});

test("daily rotates at UTC midnight without executing an old command against the new service", t => {
  let now = firstDay();
  const app = load(t, dailyURL + "#terminal", {}, () => now);
  app.submit("helm list");
  assert.equal(app.$("#daily-count").textContent, "01");
  now += 1000;
  app.submit("metrics");
  assert.equal(app.$("#dispatch-id").textContent, "INC-002");
  assert.equal(app.$("#daily-count").textContent, "00");
  assert.equal(app.$("#daily-par").textContent, "08");
  assert.equal(app.$(".countdown").textContent, "24:00:00");
  assert.equal(app.$("#command").value, "");
  assert.equal(app.window.location.href, dailyURL);
  app.submit("k get pods");
  const restored = app.reopen();
  assert.equal(restored.$("#daily-count").textContent, "01");
  assert.equal(restored.$("#dispatch-id").textContent, "INC-002");
});

test("daily streak survives reload and a background midnight, then resets after a missed day", t => {
  let now = firstDay();
  const recent = {"2025-12-30": [100, 5], "2025-12-31": [80, 8], "invalid": [100, 5]};
  const app = load(t, dailyURL + "#daily", {"kad:daily:v1:days": JSON.stringify(recent)}, () => now);
  assert.equal(app.$("#daily").hidden, true);
  assert.equal(app.$(".streak").textContent, "02");
  dailyCommands.forEach(cmd => app.submit(cmd));
  app.$("#pm-next").click();
  const next = app.reopen();
  assert.equal(next.$("#daily-best").textContent, "03");
  assert.equal(next.$(".streak").textContent, "03");
  assert.equal(next.$(".daily-week").querySelectorAll(".solved").length, 3);
  now += 1000;
  next.window.dispatchEvent(new next.window.Event("pageshow"));
  assert.equal(next.$("#daily").hidden, true);
  assert.equal(next.$("#postmortem").hidden, true);
  assert.equal(next.$(".streak").textContent, "03");
  now += 86400000;
  next.window.dispatchEvent(new next.window.Event("pageshow"));
  assert.equal(next.$(".streak").textContent, "00");
  assert.equal(next.$(".daily-week").querySelectorAll(".solved").length, 3);
});

test("daily memory fallback retains progress across mode switches and rejects corrupt milestones", t => {
  const app = load(t, dailyURL, null, firstDay);
  assert.equal(app.$("#daily-save").hidden, false);
  app.submit(dailyCommands[0]);
  app.$('[data-mode="senior"]').click();
  app.$('[data-mode="daily"]').click();
  assert.equal(app.$("#daily-count").textContent, "01");
  for (const cmd of dailyCommands.slice(1)) app.submit(cmd);
  assert.equal(app.$(".streak").textContent, "01");
  const corrupted = {"kad:daily:v1:run": JSON.stringify({day: "2026-01-01", id: "checkout-1", phase: "done",
    count: 5, milestones: [correctChange, "metrics"], history: [], log: []}), "kad:daily:v1:days": '{"2026-01-01":[100,5]}'};
  const other = load(t, dailyURL + "#daily", corrupted, firstDay);
  assert.equal(other.$("#daily").hidden, true);
  assert.equal(other.$(".streak").textContent, "00");
  assert.equal(other.$("#daily-count").textContent, "00");
});

test("a legacy six-day cycle includes both nights of each service and keeps the streak on reload", t => {
  let now = firstDay();
  const app = load(t, dailyURL, {}, () => now);
  const changes = ["service.selector.app=checkout", "batchSize=8", "quota.cpu=8",
    "service.targetPort=8080", "startupProbe.budgetSeconds=90", "nodePool.size=4"];
  for (const [i, change] of changes.entries()) {
    app.window.dispatchEvent(new app.window.Event("pageshow"));
    const pair = app.pairs[i % 3];
    const incident = pair.nights[Math.floor(i / 3)];
    assert.equal(app.$("#dispatch-id").textContent, "INC-00" + (i + 1));
    app.$("#start").click();
    for (const check of incident.evidence) app.submit("k " + pair.commands[check].cmd);
    const release = pair.id === "rollout" ? "rates" : pair.id;
    app.submit("helm upgrade " + release + " ./chart --reuse-values --set " + change);
    app.submit("k " + pair.commands[incident.verify].cmd);
    app.submit("metrics");
    app.$("#pm-next").click();
    assert.equal(app.window.location.hash, "#daily");
    assert.equal(app.$("#daily-count").textContent, "05");
    assert.equal(app.$("#daily-score").textContent, "100");
    assert.equal(app.$("#daily-total").textContent, "0" + (i + 1));
    if (i !== changes.length - 1) now += 86400000;
  }
  const final = app.reopen();
  assert.equal(final.$(".streak").textContent, "06");
  assert.equal(final.$("#daily-best").textContent, "06");
  assert.equal(final.$(".daily-week").querySelectorAll(".solved").length, 6);
  assert.equal(Object.keys(final.snapshot()).length, 2);
});

test("Practice inventory reads stay free, resumable and separate from the numbered checks", t => {
  const app = load(t, "http://localhost/?lang=ru#checkout-1");
  const {$, input, type, key, submit} = app;
  type("k get sv");
  assert.equal($("#command-options code").textContent, "kubectl get svc");
  key("Tab");
  assert.equal(input.value, "kubectl get svc");
  type("k get svc");
  assert.equal(key("Enter"), true);
  submit();
  assert.match($("#console-log .record:last-child pre").textContent, /checkout +ClusterIP/);
  type("k get pods -o w");
  key("Tab");
  assert.equal(input.value, "kubectl get pods -o wide");
  submit("k get pods -o wide");
  const wide = $("#console-log .record:last-child pre").textContent;
  assert.match(wide, /AGE +IP +NODE/);
  assert.match(wide, /10\.2\.1\.7 +worker-a/);
  assert.equal($("#quick-checks").childElementCount, 6);
  assert.equal($("#clue-count").textContent, "0/2");
  assert.equal($("#points").textContent, "100 баллов");
  const next = app.reopen("http://localhost/?lang=en");
  assert.equal(next.$("#start span").textContent, "Resume shift");
  assert.equal(next.$("#console-log .record:last-child pre").textContent, wide);
  next.submit("history");
  assert.match(next.$("#console-log .record:last-child pre").textContent, /k get svc\n02 +k get pods -o wide/);
  next.submit("help");
  const item = [...next.$("#console-log .command-list").children].find(el => el.textContent === "kubectl get svc");
  item.click();
  assert.match(next.$("#console-log .record:last-child pre").textContent, /checkout +ClusterIP/);
  assert.equal(next.$("#clue-count").textContent, "0/2");
});

test("Practice shows the actual command output in reports and still requires guided verification", t => {
  const app = load(t, "http://localhost/#checkout-1");
  const labels = "k -nshop get pods -o wide --show-labels";
  app.submit(labels);
  const original = app.$("#console-log .record:last-child pre").textContent;
  assert.match(original, /NODE +LABELS/);
  app.submit("k get pods -L app");
  assert.equal(app.$("#clue-count").textContent, "1/2");
  app.submit("k get svc checkout -o yaml");
  app.submit("clear");
  const next = app.reopen();
  assert.equal(next.$("#clue-count").textContent, "2/2");
  next.$("#choose-fix").click();
  next.$('[data-fix="0"]').click();
  next.submit("k get endpoints");
  assert.equal(next.$("#terminal").dataset.phase, "verify");
  const proof = next.$("#console-log .record:last-child pre").textContent;
  assert.match(proof, /10\.2\.1\.7:8081/);
  const pending = next.reopen();
  assert.equal(pending.$("#console-log .record:last-child pre").textContent, proof);
  pending.submit("k logs deploy/gateway");
  const done = pending.reopen();
  assert.equal(done.$("#terminal").dataset.phase, "done");
  assert.equal(done.$("#pm-evidence pre").textContent, original);
  assert.ok(decodeURIComponent(done.$("#pm-save").href).includes("$ " + labels + "\n" + original));
});

test("Practice suggests a nearby read without accepting unsupported commands or changing namespaces", t => {
  const {$, submit, snapshot} = load(t, "http://localhost/#worker-1");
  submit("k get services -n jobs");
  assert.match($("#console-log .record:last-child pre").textContent, /rabbit +ClusterIP/);
  const before = snapshot();
  submit("k get svc -o json");
  assert.match($("#console-tip").textContent, /Try kubectl get svc/);
  for (const invalid of ["k get svc -n shop", "get pods -o wide -A", "helm list", "k delete pods"]) submit(invalid);
  assert.deepEqual(snapshot(), before);
  $('#terminal [data-lang="ru"]').click();
  submit("k get pods -o json");
  assert.match($("#console-tip").textContent, /Попробуй kubectl get pods/);
  assert.equal($("#clue-count").textContent, "0/2");
});

const duelURL = "https://escloseeysss.github.io/kube-after-dark/?mode=friend&v=1&case=checkout-1&day=2026-01-01&par=8&lang=ru";

test("a friend invite selects any night, bounds the target, and copies only the playable URL", async t => {
  const {$, window} = load(t, "https://escloseeysss.github.io/kube-after-dark/?lang=ru&name=alice#worker-2", {}, firstDay);
  $('[data-mode="friend"]').click();
  $("#friend-invite").click();
  assert.equal($("#friend-case").value, "worker-2");
  assert.equal($("#friend-case").options.length, total);
  $("#friend-case").value = "rollout-1";
  $("#friend-case").dispatchEvent(new window.Event("change"));
  for (let i = 0; i < 20; i++) $("#friend-less").click();
  assert.equal($("#friend-par").textContent, "05");
  for (let i = 0; i < 25; i++) $("#friend-more").click();
  assert.equal($("#friend-par").textContent, "20");
  await $("#friend-copy").onclick();
  assert.equal($("#friend-url").selectionEnd, $("#friend-url").value.length);
  assert.match($("#friend-status").textContent, /вручную/);
  let copied;
  window.navigator.clipboard = {writeText: async value => { copied = value; }};
  await $("#friend-copy").onclick();
  assert.equal(copied, duelURL.replace("/?mode", "/duel/?mode").replace("checkout-1", "rollout-1").replace("par=8&lang=ru", "par=20&lang=ru"));
  $("#friend-play").click();
  assert.equal($("#dispatch-id").textContent, "INC-003");
  assert.equal($("#daily-par").textContent, "20");
  assert.equal(window.location.href, copied.replace("/duel/", "/") + "#terminal");
});

test("a scored friend match survives UTC rollover and language switches without using a Daily attempt", async t => {
  let now = firstDay();
  const app = load(t, dailyURL, {}, () => now);
  app.submit("helm list");
  const dailySave = app.snapshot();
  const duel = load(t, duelURL + "&points=100&example=summary#rollout-2", dailySave, () => now);
  assert.equal(duel.$("#dispatch-id").textContent, "INC-001");
  for (const cmd of ["help", "history", "clear", "typo", ...dailyCommands.slice(0, 2)]) duel.submit(cmd);
  now += 1000;
  duel.window.dispatchEvent(new duel.window.Event("pageshow"));
  duel.$('#terminal [data-lang="en"]').click();
  const resumed = duel.reopen();
  assert.equal(resumed.$("#daily-count").textContent, "02");
  assert.equal(resumed.$("#daily-par").textContent, "08");
  assert.match(resumed.window.location.href, /day=2026-01-01.*points=100&lang=en/);
  for (const cmd of dailyCommands.slice(2)) resumed.submit(cmd);
  resumed.$("#pm-next").click();
  const final = resumed.reopen();
  assert.equal(final.window.location.hash, "#challenge");
  assert.equal(final.$("#friend-verdict").textContent, "You win");
  assert.equal(final.$("#friend-my-count").textContent, "05");
  assert.equal(final.$("#friend-their-count").textContent, "08");
  assert.equal(final.$("#daily-date").textContent, "2026-01-01 UTC");
  assert.match(final.$("#pm-save").download, /^friend-2026-01-01-/);
  await final.$("#daily-copy").onclick();
  const message = final.$(".result-manual").value;
  assert.match(message, /100\/100.*5 commands/);
  assert.doesNotMatch(message, /helm|selector|gateway|summary|history/);
  final.$("#remedy").close();
  final.$("#friend-reply").click();
  assert.ok(message.endsWith(final.$("#friend-url").value));
  const reply = final.reopen(final.$("#friend-url").value);
  assert.equal(reply.$("#daily-count").textContent, "00");
  assert.equal(reply.$("#daily-par").textContent, "05");
  for (const cmd of dailyCommands) reply.submit(cmd);
  assert.equal(reply.$("#friend-verdict").textContent, "Draw");
  reply.$("#friend-again").click();
  reply.$(".restart-confirm").click();
  assert.equal(reply.$("#daily-count").textContent, "00");
  assert.equal(reply.reopen(final.window.location.href).$("#friend-verdict").textContent, "You win");
  const otherSaves = Object.entries(reply.snapshot()).filter(([key]) => !key.startsWith("kad:friend:"));
  assert.deepEqual(Object.fromEntries(otherSaves), dailySave);
});

test("a real Senior score includes repeated commands, can be removed, and never uses incomplete old counts", t => {
  const app = load(t, seniorURL, {}, firstDay);
  for (const command of ["help", "helm list", "helm list", "clear", ...dailyCommands]) app.submit(command);
  const saved = app.reopen();
  saved.$("#pm-invite").click();
  const query = () => new URL(saved.$("#friend-url").value).searchParams;
  assert.equal(query().get("points"), "100");
  assert.equal(query().get("par"), "7");
  assert.equal(saved.$("#friend-more").disabled, true);
  saved.$("#friend-use-score").click();
  saved.$("#friend-less").click();
  assert.equal(query().get("points"), null);
  assert.equal(query().get("par"), "6");
  saved.$("#friend-use-score").click();
  assert.equal(query().get("par"), "7");
  const old = app.snapshot();
  const key = "kad:senior:v1:checkout-1";
  const record = JSON.parse(old[key]);
  delete record.count;
  old[key] = JSON.stringify(record);
  const legacy = load(t, app.window.location.href, old, firstDay);
  assert.equal(legacy.$("#terminal").dataset.phase, "done");
  legacy.$("#pm-invite").click();
  assert.equal(legacy.$("#friend-use-score").hidden, true);
  assert.equal(new URL(legacy.$("#friend-url").value).searchParams.get("points"), null);
});

test("friend scores compare points before commands, even when a friend needed more commands", t => {
  const app = load(t, duelURL + "&points=100", null, firstDay);
  const wrong = changeCheckout + "replicaCount=6";
  for (const cmd of [...dailyCommands.slice(0, 2), wrong, ...dailyCommands.slice(2)]) app.submit(cmd);
  assert.equal(app.$("#friend-verdict").textContent, "Победа друга");
  assert.equal(app.$("#daily-score").textContent, "80");
  assert.equal(app.$("#daily-count").textContent, "06");
  app.$('[data-mode="daily"]').click();
  app.$('[data-mode="friend"]').click();
  assert.equal(app.$("#daily-save").hidden, false);
  assert.equal(app.$("#daily-count").textContent, "06");
  app.$("#friend-reply").click();
  assert.match(app.$("#friend-url").value, /par=6&points=80/);
});

test("a Daily invitation uses the actual score and does not write to the streak on another play", t => {
  const daily = load(t, dailyURL, {}, firstDay);
  for (const cmd of dailyCommands) daily.submit(cmd);
  daily.$("#day-invite").click();
  const url = new URL(daily.$("#friend-url").value);
  assert.equal(url.searchParams.get("mode"), "friend");
  assert.equal(url.searchParams.get("par"), "5");
  assert.equal(url.searchParams.get("points"), "100");
  const before = daily.snapshot();
  const duel = daily.reopen(url.href);
  duel.submit("helm list");
  for (const cmd of dailyCommands) duel.submit(cmd);
  assert.equal(duel.$("#friend-verdict").textContent, "Победа друга");
  for (const [key, value] of Object.entries(before)) assert.equal(duel.snapshot()[key], value);
});

test("an invalid friend link gives an explicit recovery path instead of silently starting another challenge", t => {
  const app = load(t, duelURL + "&par=5#terminal", {}, firstDay);
  assert.equal(app.$("#remedy").open, true);
  assert.match(app.$("#dialog-caption").textContent, /недействительна/);
  assert.deepEqual(app.snapshot(), {});
  app.$(".restart-confirm").click();
  assert.equal(app.$("#friend-setup").open, true);
  assert.equal(app.$("#friend-url").value, duelURL.replace("/?mode", "/duel/?mode"));
});

test("the Duel tab resumes the last played invitation, including on a fresh visit", t => {
  const app = load(t, duelURL.replace("checkout-1", "worker-2") + "&points=80", {}, firstDay);
  app.submit("helm list");
  const home = app.reopen("https://escloseeysss.github.io/kube-after-dark/");
  home.$('[data-mode="friend"]').click();
  assert.equal(home.$("#dispatch-id").textContent, "INC-005");
  assert.equal(home.$("#daily-count").textContent, "01");
  assert.equal(home.$("#daily-par").textContent, "08");
  assert.match(home.$("#summary").textContent, /80\/100/);
  assert.equal(home.window.document.documentElement.lang, "en");
});

const interviewURL = "http://localhost/?lang=ru&mode=interview";
const interviewSave = "kad:interview:v1:run";

function interviewTask(app) {
  const readConstant = (file, name) => require("node:vm").runInNewContext(read("assets/" + file + ".js") + "\n;" + name, {pairs: app.pairs});
  const id = tickets[Number(app.$("#dispatch-id").textContent.slice(4)) - 1];
  const [service, number] = id.split("-");
  const pair = app.pairs.find(item => item.id === service);
  const night = pair.nights[number - 1];
  const chart = readConstant("releases", "releaseCharts")[service];
  const check = i => "k " + pair.commands[i].cmd;
  const change = "helm upgrade " + chart.name + " ./chart --reuse-values --set " + chart.changes[night.fix];
  return {
    commands: [...night.evidence.map(check), change, check(night.verify), "metrics"],
    questions: readConstant("interview-questions", "interviewQuestions")[id]
  };
}

test("Interview starts explicitly, resumes the timed discussion and grades both answers after recovery", t => {
  let now = firstDay();
  const app = load(t, interviewURL + "#terminal", {}, () => now);
  assert.equal(app.snapshot()[interviewSave], undefined);
  assert.notEqual(app.window.location.hash, "#terminal");
  app.$("#start").click();
  const ticket = app.$("#dispatch-id").textContent;
  assert.equal(app.window.location.hash, "#terminal");
  assert.equal(app.$("#interview-timer").textContent, "15:00");
  const {commands, questions} = interviewTask(app);
  for (const command of commands.slice(0, -1)) app.submit(command);
  now += 73000;
  const verified = app.reopen();
  assert.equal(verified.$("#dispatch-id").textContent, ticket);
  assert.equal(verified.$("#interview-timer").textContent, "13:47");
  assert.equal(verified.$("#terminal").dataset.phase, "verify");
  verified.submit(commands.at(-1));
  assert.equal(verified.window.location.hash, "#interview");
  assert.ok(verified.$("#postmortem").hidden);
  assert.ok(verified.$("#interview-result").hidden);
  const answer = (page, q, lang) => {
    assert.equal(page.$("#interview-question").textContent, q.prompt[lang]);
    assert.ok(page.$("#interview-confirm").disabled);
    page.$(`#interview-options input[value="${q.correct}"]`).click();
    assert.equal(page.$("#interview-confirm").disabled, false);
    page.$("#interview-confirm").click();
  };
  answer(verified, questions[0], "ru");
  const resumed = verified.reopen();
  assert.ok(resumed.$("#interview-result").hidden);
  assert.equal(resumed.$("#interview-question").textContent, questions[1].prompt.ru);
  resumed.$('#interview [data-lang="en"]').click();
  answer(resumed, questions[1], "en");
  assert.equal(resumed.$("#interview-result").hidden, false);
  assert.equal(resumed.$("#interview-score").textContent, "100");
  assert.deepEqual(Object.keys(resumed.snapshot()), [interviewSave]);
  now += 16 * 60000;
  const final = resumed.reopen();
  assert.equal(final.$("#interview-score").textContent, "100");
  final.$("#interview-retry").click();
  assert.notEqual(final.$("#dispatch-id").textContent, ticket);
  assert.equal(final.$("#interview-timer").textContent, "15:00");
  assert.equal(final.$("#terminal").dataset.phase, "inspect");
});

test("an Interview command at the deadline earns no credit and the attempt stays separate from Daily", t => {
  let now = firstDay();
  const daily = load(t, dailyURL, {}, () => now);
  daily.submit("helm list");
  const previous = daily.snapshot();
  const app = daily.reopen(interviewURL);
  app.$("#start").click();
  const {commands} = interviewTask(app);
  app.submit(commands[0]);
  now += 15 * 60000;
  app.submit(commands[1]);
  assert.equal(app.$("#interview-result").hidden, false);
  assert.equal(app.$("#interview-score").textContent, "10");
  assert.equal(app.reopen().$("#interview-score").textContent, "10");
  const saved = app.snapshot();
  delete saved[interviewSave];
  assert.deepEqual(saved, previous);
});

test("stopping an Interview needs confirmation and keeps partial credit for an unverified fix", t => {
  const app = load(t, interviewURL, {}, firstDay);
  app.$("#start").click();
  const {commands} = interviewTask(app);
  for (const cmd of commands.slice(0, 3)) app.submit(cmd);
  app.$("#interview-stop").click();
  assert.ok(app.$("#remedy").open);
  assert.ok(app.$("#interview-result").hidden);
  app.$("#interview-finish").click();
  assert.equal(app.$("#remedy").open, false);
  assert.equal(app.$("#interview-score").textContent, "40");
  assert.ok(app.$("#postmortem").hidden);
  const final = app.reopen();
  final.submit("metrics");
  assert.equal(final.$("#interview-score").textContent, "40");
});

test("Interview time advances in another mode even without storage and feedback opens the same case in Practice", t => {
  let now = firstDay();
  const app = load(t, interviewURL, null, () => now);
  const {$} = app;
  $("#start").click();
  const ticket = $("#dispatch-id").textContent;
  app.submit(interviewTask(app).commands[0]);
  $(".dispatch-meta a").click();
  $('[data-mode="practice"]').click();
  now += 300000;
  $('[data-mode="interview"]').click();
  $("#start").click();
  assert.equal($("#dispatch-id").textContent, ticket);
  assert.equal($("#interview-timer").textContent, "10:00");
  assert.match($("#points").textContent, /10 \/ 60/);
  now += 600000;
  app.window.dispatchEvent(new app.window.Event("pageshow"));
  assert.equal($("#interview-score").textContent, "10");
  $("#iv-practice").click();
  assert.equal($("#dispatch-id").textContent, ticket);
  assert.equal($("#clue-count").textContent, "0/2");
  assert.equal($("#interview-timer").hidden, true);
});

test("Interview rejects a late answer and preserves only the first confirmed choice in the report", t => {
  let now = firstDay();
  const app = load(t, interviewURL, {}, () => now);
  const {$} = app;
  $("#start").click();
  const {commands, questions} = interviewTask(app);
  for (const command of commands) app.submit(command);
  $('#interview-options input[value="' + questions[0].correct + '"]').click();
  $("#interview-confirm").click();
  $('#interview-options input[value="' + questions[1].correct + '"]').click();
  now += 900000;
  $("#interview-confirm").click();
  assert.equal($("#interview-score").textContent, "80");
  assert.equal($("#iv-heading").textContent, "Время вышло");
  assert.match($("#iv-feedback").textContent, /Нет ответа/);
  assert.ok(decodeURIComponent($("#interview-save").href).includes(questions[1].why.ru));
  assert.equal(app.reopen().$("#interview-score").textContent, "80");
});

test("corrupt Interview progress cannot unlock questions or affect a fresh attempt", t => {
  const app = load(t, interviewURL, {}, firstDay);
  app.$("#start").click();
  const raw = JSON.parse(app.snapshot()[interviewSave]);
  for (const patch of [{answers: [1]}, {shift: null}, {shift: {...raw.shift, milestones: ["invalid"]}}]) {
    const data = {[interviewSave]: JSON.stringify({...raw, ...patch})};
    const next = load(t, interviewURL + "#interview", data, firstDay);
    assert.ok(next.$("#interview").hidden);
    next.$("#start").click();
    assert.equal(next.$("#interview-timer").textContent, "15:00");
    assert.equal(next.$("#terminal").dataset.phase, "inspect");
  }
});
