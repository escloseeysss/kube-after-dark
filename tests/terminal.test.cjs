const test = require("node:test");
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const path = require("node:path");
const {JSDOM} = require("jsdom");

const read = file => readFileSync(path.join(__dirname, "..", "docs", file), "utf8");
const html = read("index.html");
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

for (const [index, id] of ["checkout", "worker", "rollout"].entries()) {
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
  assert.equal($("#result-count").textContent.replace(/\s/g, ""), closed + "/6");
  for (const [id, value] of Object.entries({total: score, hints, misses})) {
    assert.equal(parseInt($("#result-" + id).textContent, 10), value, id);
  }
}

test("only verified nights count, and the final score links back to each postmortem", t => {
  const {$, pairs} = load(t, "http://localhost/#results");
  const {location} = $("#results").ownerDocument;
  assertResults($, 0, 0);
  assert.equal($("#results").querySelectorAll("button[data-result]").length, 6);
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
  assertResults($, 6, 550, 2, 1);
  $('#results [data-lang="en"]').click();
  assertResults($, 6, 550, 2, 1);
  $('[data-result="checkout-1"]').click();
  assert.equal(location.hash, "#postmortem");
  assertReport($, pairs[0], pairs[0].nights[0], "en");
  $("#restart").click();
  $(".restart-confirm").click();
  assertResults($, 5, 485, 1, 0);
});

test("starting a real shift from example results leaves all six nights unsolved", t => {
  const {$} = load(t, "http://localhost/?example=summary#results");
  assertResults($, 6, 550, 2, 1);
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
  assert.match(md, /100\/600/);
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
  assertResults($, 6, 600);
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
  assert.match(message, /550\/600/);
  assert.match(message, /github\.io\/kube-after-dark\/.*#checkout-1/);
  assert.doesNotMatch(message, /localhost|targetPort|startupProbe/);
});

test("public drill links reach the right night in both languages", t => {
  for (const [id, ns] of [["checkout", "shop"], ["worker", "jobs"], ["rollout", "billing"]]) {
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
  assert.match($("#remedy").textContent, /100\/600/);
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
  assert.equal(done.$("#start").hash, "#postmortem");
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
  assertResults(demo.$, 6, 550, 2, 1);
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
  $("#start").click();
  assert.equal(window.location.hash, "#postmortem");
  first.$("#restart").click();
  first.$(".restart-confirm").click();
  share();
  assert.equal(window.location.hash, "#terminal");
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
  assert.equal($(".shift-tally").textContent, "01 / 06");
  assert.equal($(".shift-bars i").className, "closed");
  const selected = () => $('.pm-moment[aria-hidden="false"] code').textContent;
  $('#pm-track input[value="1"]').click();
  assert.equal(selected(), "k describe svc checkout");
  $('#postmortem [data-lang="en"]').click();
  assert.equal(selected(), "k describe svc checkout");
  $('#pm-track input[value="2"]').click();
  assert.equal(selected(), "k get po --show-labels");
  assert.equal($(".shift-link").getAttribute("aria-label"), "Shift summary. Resolved 1/6");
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
  assert.equal(app.$("#result-count").textContent, "0/6");
  assert.equal(app.$("#postmortem").hidden, true);
  app.$("#start").click();
  app.submit("helm list");
  app.submit("k describe service checkout");
  app.$(".copy-link").click();
  await Promise.resolve();
  assert.equal(app.$(".manual-copy").value, "https://escloseeysss.github.io/kube-after-dark/?lang=ru&mode=senior#checkout-1");
  app.$('[data-mode="practice"]').click();
  assert.equal(app.$("#result-count").textContent, "1/6");
  assert.ok(!app.window.location.search.includes("mode="));
  assert.equal(app.$("#start").hash, "#postmortem");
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
  assert.equal($("#result-count").textContent, "0/6");
  assert.equal($(".shift-link").hash, "#results");
  assert.equal($(".shift-bars").childElementCount, 6);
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
  assert.match(copied, /\?lang=ru&mode=daily$/);
  assert.doesNotMatch(copied, /checkout|replicaCount|INC-|helm|case=/);
  for (const key of Object.keys(final.snapshot())) assert.ok(key.startsWith("kad:daily:v1:"), key);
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

test("a full six-day cycle includes both nights of each service and keeps the streak on reload", t => {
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
