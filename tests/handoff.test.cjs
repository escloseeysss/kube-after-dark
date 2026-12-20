const test = require("node:test");
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const path = require("node:path");
const {JSDOM} = require("jsdom");

const read = file => readFileSync(path.join(__dirname, "..", "docs", file), "utf8");
const html = read("index.html");
const site = "https://escloseeysss.github.io/kube-after-dark/";
const link = site + "?mode=handoff&v=1&case=checkout-2&notes=01&level=practice&lang=en";
const shared = link.replace(site, site + "handoff/checkout/");

function load(t, url, saved = {}) {
  const dom = new JSDOM(html, {runScripts: "outside-only", url});
  const {window} = dom;
  t.after(() => window.close());
  const {document, HTMLElement, HTMLDialogElement} = window;
  HTMLElement.prototype.scrollIntoView ??= () => {};
  HTMLDialogElement.prototype.showModal ??= function () { this.open = true; };
  HTMLDialogElement.prototype.close ??= function () { this.open = false; };
  window.matchMedia ??= () => ({matches: false});
  if (window.location.protocol === "file:") {
    // jsdom rejects history changes on opaque origins. Only the fragment may change.
    window.history.pushState = window.history.replaceState = (_, title, next) => {
      assert.equal(next.href.split("#")[0], url.split("#")[0]);
      dom.reconfigure({url: next.href});
    };
  }
  if (!saved) Object.defineProperty(window, "localStorage", {get() { throw new Error("blocked"); }});
  else for (const [key, value] of Object.entries(saved)) window.localStorage.setItem(key, value);
  const scripts = Array.from(document.scripts, el => read(el.getAttribute("src")));
  const state = window.eval(scripts.join("\n") + "\n;({pairs,findings,handoffEntries,parseHandoff})");
  const $ = selector => document.querySelector(selector);
  function solve(index, pair = state.pairs[0]) {
    const problem = pair.nights[index];
    for (const check of problem.evidence) $(`#terminal [data-check="${check}"]`).click();
    $("#choose-fix").click();
    $(`#remedy [data-fix="${problem.fix}"]`).click();
    $("#verify-command").click();
    assert.equal($("#terminal").dataset.phase, "done");
  }
  function send(...indices) {
    $("#pm-handoff").click();
    assert.ok($("#handoff-setup").open);
    for (const i of indices) $(`#handoff-choices [value="${i}"]`).click();
    return $("#handoff-url").value;
  }
  function submit(commands) {
    for (const command of commands) {
      $("#command").value = command;
      $("#command-form").requestSubmit();
    }
  }
  return {...state, $, window, solve, submit, send};
}

test("a verified first night sends exactly two preset notes to another engineer", async t => {
  const sender = load(t, site + "?secret=hidden#checkout-1");
  const {$, window} = sender;
  assert.ok($("#pm-handoff").hidden);
  sender.solve(0);
  assert.ok(!$("#pm-handoff").hidden);
  assert.equal(sender.send(0), "");
  assert.ok($("#handoff-copy").disabled);
  $("#handoff-choices [value='1']").click();
  assert.ok($("#handoff-choices [value='2']").disabled);
  assert.equal($("#handoff-url").value, shared);
  await $("#handoff-copy").onclick();
  assert.equal($("#handoff-url").selectionEnd, shared.length);
  $("#handoff-choices [value='0']").click();
  assert.equal($("#handoff-url").value, "");
  $("#handoff-choices [value='3']").click();
  const url = $("#handoff-url").value;
  assert.equal(url, shared.replace("notes=01", "notes=13"));
  let copied;
  Object.defineProperty(window.navigator, "clipboard", {value: {writeText: value => { copied = value; }}});
  await $("#handoff-copy").onclick();
  assert.equal(copied, url);

  const receiver = load(t, url);
  const panel = receiver.$("#handoff-notes");
  assert.ok(!panel.hidden && panel.open);
  assert.equal(panel.querySelectorAll("dd").length, 2);
  assert.match(panel.textContent, /label app=checkout/);
  assert.match(panel.textContent, /HTTP 201/);
  assert.doesNotMatch(panel.textContent, /targetPort|8081|8080/);
  assert.ok(receiver.$("#handoff-compare").hidden);
  assert.equal(receiver.$("#clue-count").textContent, "0/2");
  receiver.solve(1);
  const comparison = receiver.$("#handoff-compare");
  assert.ok(!comparison.hidden && receiver.$("#pm-handoff").hidden);
  for (const n of [1, 2]) assert.ok(comparison.textContent.includes(sender.findings["checkout-" + n].headline.en));
  comparison.querySelector("button").click();
  assert.equal(receiver.$("#dialog-contents").querySelectorAll(".pm-comparison").length, 2);
  assert.ok(Object.keys(receiver.window.localStorage).every(key => key.startsWith("kad:handoff:v1:")));
});

test("handoff progress survives reload, language and monitoring without changing regular shifts", t => {
  const original = load(t, link);
  original.$('#terminal [data-check="1"]').click();
  original.$('#terminal [data-lang="ru"]').click();
  original.$('.dispatch-meta a[href="#monitoring"]').click();
  assert.equal(original.window.location.hash, "#monitoring");
  const {$, window} = load(t, original.window.location.href, {...original.window.localStorage});
  assert.match($("#handoff-notes").textContent, /меткой app=checkout/);
  assert.equal($("#clue-count").textContent, "1/2");
  $(".dispatch-meta a").click();
  assert.equal(window.location.hash, "");
  assert.equal(new URL(window.location).searchParams.get("lang"), "ru");
  assert.doesNotMatch(window.location.search, /handoff|notes|level/);
  assert.ok($("#handoff-notes").hidden);
  assert.equal($("#clue-count").textContent, "0/2");
  const other = load(t, link.replace("notes=01", "notes=02"), {...window.localStorage});
  assert.equal(other.$("#clue-count").textContent, "0/2");
});

test("INC-009 hands every pair of report notes to INC-010 without giving away the second cause", t => {
  const sender = load(t, site + "?lang=ru#report-1");
  const report = sender.pairs.find(pair => pair.id === "report");
  assert.equal(sender.$("#dispatch-id").textContent, "INC-009");
  sender.solve(0, report);
  const entries = sender.handoffEntries(report);
  const receiver = load(t, site);
  const {$, window} = receiver;
  for (const notes of ["01", "02", "03", "12", "13", "23"]) {
    const url = sender.send(...notes);
    assert.equal(new URL(url).pathname, "/kube-after-dark/handoff/report/");
    sender.$("#handoff-toggle").click();
    assert.match(sender.$("#handoff-destination").textContent, /INC-010 .*Ночь 02 .*06:00 UTC/);
    assert.equal(sender.$("#handoff-toggle").getAttribute("aria-expanded"), "true");
    assert.equal(sender.$("#handoff-choices").hidden, true);
    assert.equal(sender.$("#handoff-preview").hidden, false);
    assert.ok(!sender.$("#handoff-preview").textContent.includes(report.nights[1].cause.ru));
    sender.$("#handoff-close").click();
    assert.equal(new URL(url).searchParams.get("notes"), notes);
    window.history.pushState(null, "", url);
    window.dispatchEvent(new window.PopStateEvent("popstate"));
    assert.equal($("#dispatch-id").textContent, "INC-010");
    const received = Array.from($("#handoff-notes").querySelectorAll("dd"), dd => dd.textContent);
    assert.deepEqual(received, Array.from(notes, i => entries[i][1]));
    assert.equal(sender.$("#handoff-preview dl").textContent, $("#handoff-notes dl").textContent);
    assert.equal(sender.$("#handoff-preview h3").textContent, $("#incident-name").textContent);
    assert.equal(sender.$("#handoff-preview p").textContent, $("#dispatch-brief").textContent);
    assert.ok(!$("#handoff-notes").textContent.includes(report.nights[1].cause.ru));
    assert.equal($("#clue-count").textContent, "0/2");
  }
  receiver.solve(1, report);
  for (const night of report.nights) assert.ok($("#handoff-compare").textContent.includes(night.report.headline.ru));
});

test("a Senior handoff retains manual diagnosis and separate verification", t => {
  const first = load(t, site + "?mode=senior#checkout-1");
  const change = "helm upgrade checkout ./chart --reuse-values --set ";
  first.submit(["k describe svc checkout", "k get pods --show-labels", change + "service.selector.app=checkout",
    "k logs deploy/gateway", "metrics"]);
  assert.equal(first.send(1, 2), shared.replace("practice", "senior").replace("notes=01", "notes=12"));
  first.$("#handoff-toggle").click();
  assert.match(first.$("#handoff-preview .handoff-heading").textContent, /Senior DevOps/);
  first.$("#handoff-play").click();
  assert.ok(first.$("#quick-checks").hidden);
  assert.match(first.$("#handoff-notes").textContent, /Senior DevOps/);
  first.submit(["k describe svc checkout", 'loki {app="checkout"} |= "HTTP listening"', change + "service.targetPort=8080",
    "k get ep checkout", "metrics"]);
  assert.ok(!first.$("#handoff-compare").hidden);
  const again = load(t, first.window.location.href, {...first.window.localStorage});
  assert.ok(!again.$("#handoff-compare").hidden);
  again.$(".pm-journal").click();
  assert.equal(new URL(again.window.location).searchParams.get("mode"), "senior");
  assert.equal(again.$("#terminal").dataset.phase, "done");
  assert.equal(again.$("#dispatch-night").textContent, "Night 01");
});

test("file URLs remain playable with blocked storage and export a portable Pages link", t => {
  const first = load(t, "file:///tmp/docs/index.html#terminal/checkout-1/ru", null);
  first.solve(0);
  assert.equal(first.send(0, 1), shared.replace("lang=en", "lang=ru"));
  first.$("#handoff-play").click();
  assert.match(first.window.location.hash, /^#terminal\/checkout-2\/ru\/handoff\//);
  const second = load(t, first.window.location.href, null);
  assert.equal(second.$("#dispatch-night").textContent, "Ночь 02");
  second.solve(1);
  assert.ok(!second.$("#handoff-compare").hidden);
});

test("preview reports cannot send notes, malformed links fail safely and all pairs support both languages", t => {
  const demo = load(t, site + "?case=checkout-1&example=checkout-1#postmortem");
  assert.ok(demo.$("#pm-handoff").hidden);
  for (const lang of ["en", "ru"]) {
    demo.$('#postmortem [data-lang="' + lang + '"]').click();
    for (const pair of demo.pairs) {
      const notes = demo.handoffEntries(pair);
      assert.equal(notes.length, 4);
      assert.ok(notes.every(([label, value]) => label && value));
      assert.equal(notes[3][1], demo.findings[pair.id + "-1"].restored[lang]);
      const params = new URL(link.replace("checkout-2", pair.id + "-2")).searchParams;
      assert.equal(demo.parseHandoff(params).id, pair.id + "-2");
    }
  }
  for (const bad of [link.replace("v=1", "v=2"), link.replace("checkout-2", "checkout-1"),
    link.replace("checkout-2", "bogus-2"), link.replace("notes=01", "notes=11"),
    link.replace("notes=01", "notes=24"), link.replace("notes=01", "notes=text"), link + "&notes=03",
    link.replace("practice", "daily"), link + "&example=summary", link + "&custom=raw"]) {
    assert.ok(!demo.parseHandoff(new URL(bad).searchParams));
  }
  const invalid = load(t, site + "?mode=handoff&lang=ru");
  assert.ok(invalid.$("#remedy").open && invalid.$("#handoff-notes").hidden);
  assert.match(invalid.$("#dialog-caption").textContent, /Смена не найдена/);
  assert.doesNotMatch(invalid.window.location.href, /handoff/);
});

test("a teammate preview can be edited without starting the recipient's shift or persisting discarded notes", t => {
  const first = load(t, "http://127.0.0.1:8590/game/?utm_source=post#checkout-1");
  const {$, window} = first;
  first.solve(0);
  const saved = {...window.localStorage};
  const current = window.location.href;
  const preview = $("#handoff-preview");
  const toggle = $("#handoff-toggle");
  first.send(0);
  assert.ok(toggle.disabled && preview.hidden);
  $("#handoff-choices [value='2']").click();
  assert.ok(!toggle.disabled);
  toggle.click();
  assert.equal($("#handoff-count").textContent, "Teammate view");
  assert.equal($("#handoff-url").value, link.replace(site, "http://127.0.0.1:8590/game/").replace("01", "02"));
  assert.equal(preview.querySelectorAll("dd")[1].textContent, first.handoffEntries(first.pairs[0])[2][1]);
  toggle.click();
  assert.equal(toggle.getAttribute("aria-expanded"), "false");
  assert.equal($("#handoff-choices").querySelectorAll(":checked").length, 2);
  assert.ok(preview.hidden && !$("#handoff-choices").hidden);
  $("#handoff-choices [value='2']").click();
  assert.ok(toggle.disabled && $("#handoff-copy").disabled && $("#handoff-play").disabled);
  assert.equal($("#handoff-url").value, "");
  $("#handoff-choices [value='3']").click();
  toggle.click();
  assert.equal(preview.querySelectorAll("dd")[1].textContent, first.handoffEntries(first.pairs[0])[3][1]);
  assert.equal(window.location.href, current);
  assert.deepEqual({...window.localStorage}, saved);
  $("#handoff-close").click();
  first.send();
  assert.ok(toggle.disabled && preview.hidden && !$("#handoff-choices").hidden);
  assert.equal($("#handoff-choices").querySelectorAll(":checked").length, 0);
});

test("campaign tags are discarded while both notes and the original handoff progress survive", t => {
  const plain = link.replace("checkout-2", "report-2").replace("lang=en", "lang=ru");
  const tagged = plain + "&utm_source=post&utm_medium=chat&fbclid=x&gclid=y&yclid=z";
  const app = load(t, tagged);
  const {$, window} = app;
  assert.equal(window.location.href, plain + "#terminal");
  assert.ok(!$("#remedy").open && !$("#handoff-notes").hidden);
  assert.equal($("#dispatch-id").textContent, "INC-010");
  assert.equal($("#handoff-notes").querySelectorAll("dd").length, 2);
  assert.match($("#handoff-notes dl").textContent, /suspend=true/);
  app.submit(["k get jobs"]);
  assert.equal($("#clue-count").textContent, "1/2");
  const restored = load(t, plain, {...window.localStorage});
  assert.equal(restored.$("#clue-count").textContent, "1/2");
  assert.equal(restored.$("#handoff-notes dl").textContent, $("#handoff-notes dl").textContent);
  for (const extra of ["&utm_campaign=launch&utm_source=b", "&utm_content=a&utm_id=5", "&msclkid=x&ttclid=v"]) {
    assert.equal(app.parseHandoff(new URL(tagged + extra).searchParams).id, "report-2");
  }
  const spec = new URL(tagged);
  for (const [key, value] of new URL(plain).searchParams) {
    const duplicate = new URLSearchParams(spec.search);
    duplicate.append(key, value);
    assert.equal(app.parseHandoff(duplicate), undefined);
    duplicate.delete(key);
    assert.equal(app.parseHandoff(duplicate), undefined);
  }
  for (const extra of ["&custom=raw", "&utm_notes=10", "&case=checkout-2", "&%6eotes=02"]) {
    assert.equal(app.parseHandoff(new URL(tagged + extra).searchParams), undefined);
  }
  for (const bad of [null, undefined, {}, "invalid"]) assert.equal(app.parseHandoff(bad), undefined);
});
