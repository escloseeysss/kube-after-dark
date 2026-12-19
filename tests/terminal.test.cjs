const test = require("node:test");
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const path = require("node:path");
const {JSDOM} = require("jsdom");

const read = file => readFileSync(path.join(__dirname, "..", "docs", file), "utf8");
const html = read("index.html");
const compact = text => text.replace(/\s+/g, " ").trim();

function load(t, url = "http://localhost/?lang=ru") {
  const {window} = new JSDOM(html, {runScripts: "outside-only", url});
  t.after(() => window.close());
  const {document, HTMLElement, HTMLDialogElement} = window;
  HTMLElement.prototype.scrollIntoView ??= () => {};
  HTMLDialogElement.prototype.showModal ??= function () { this.open = true; };
  HTMLDialogElement.prototype.close ??= function () { this.open = false; };
  window.matchMedia ??= () => ({matches: false});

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
  return {$, pairs, open, input, type, submit, key, hasOutput};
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
  assert.equal($("#terminal").ownerDocument.location.search, "");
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
