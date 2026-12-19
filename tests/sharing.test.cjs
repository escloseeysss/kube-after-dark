const test = require("node:test");
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const {runInNewContext} = require("node:vm");
const path = require("node:path");
const {JSDOM} = require("jsdom");

const root = "https://escloseeysss.github.io/kube-after-dark/";
const read = file => readFileSync(path.join(__dirname, "../docs", file), "utf8");

function load(t, route) {
  const {window} = new JSDOM(read("index.html"), {url: root + route, runScripts: "outside-only"});
  t.after(() => window.close());
  const {document, navigator, HTMLDialogElement, HTMLCanvasElement} = window;
  const $ = selector => document.querySelector(selector);
  window.matchMedia = () => ({matches: false});
  window.HTMLElement.prototype.scrollIntoView ??= () => {};
  HTMLDialogElement.prototype.showModal ??= function () { this.open = true; };
  HTMLDialogElement.prototype.close ??= function () { this.open = false; };
  window.Math.random = () => 0;
  window.Image.prototype.decode = async () => {};
  window.Path2D = class {};
  window.URL.createObjectURL = () => "blob:result";
  window.URL.revokeObjectURL = () => {};
  HTMLCanvasElement.prototype.getContext = () => new Proxy({measureText: () => ({width: 100})},
    {get: (target, key) => target[key] || (() => {})});
  HTMLCanvasElement.prototype.toBlob = fn => fn(new window.Blob(["mock"], {type: "image/png"}));
  const code = Array.from(document.scripts, script => read(script.getAttribute("src"))).join("\n");
  const api = window.eval(code + "\n;({navigate, slotById, interviewQuestions})");
  const generate = window.kadQRCode;
  let encoded;
  window.kadQRCode = (...args) => {
    const qr = generate(...args);
    const add = qr.addData;
    qr.addData = value => { encoded = value; add(value); };
    return qr;
  };
  function solveCheckout() {
    for (const cmd of ["k describe svc checkout", "k get pods --show-labels",
      "helm upgrade checkout ./chart --reuse-values --set service.selector.app=checkout",
      "k logs deploy/gateway", "metrics"]) {
      $("#command").value = cmd;
      $("#command-form").requestSubmit();
    }
  }
  return {$, navigator, api, solveCheckout, qr: () => encoded};
}

test("shift links, victory QR and native PNG sharing use a resolved incident even after a new selection", async t => {
  const {$, api, solveCheckout, navigator, qr} = load(t, "?lang=ru&mode=senior#checkout-1");
  solveCheckout();
  assert.equal($("#pm-victory").hidden, false);
  api.navigate("results", api.slotById("worker-2"));
  let copy, sent;
  navigator.clipboard = {writeText: async msg => { copy = msg; }};
  navigator.canShare = data => data.files[0].type === "image/png";
  navigator.share = async data => { sent = data; };
  await $("#result-copy").onclick();
  assert.ok(copy.endsWith(root + "?lang=ru&mode=senior#checkout-1"));
  await $("#result-card").onclick();
  assert.ok(copy.endsWith(qr()));
  $("#card-preview").close();
  await $("#result-victory").onclick();
  await $("#card-share").onclick();
  assert.equal(sent.url, qr());
  assert.match(sent.url, /\/duel\/\?mode=friend&v=1&case=checkout-1&day=[0-9-]+&par=5&points=100&lang=ru$/);
  assert.equal(sent.files[0].name, "kube-after-dark-win-checkout-1-ru.png");
  assert.doesNotMatch(sent.text, /worker|selector|gateway|helm/);
  assert.match(sent.text, /100\/100/);
  navigator.canShare = () => false;
  await $("#card-share").onclick();
  assert.equal(sent.files, undefined);
  navigator.share = async () => { throw new DOMException("Cancelled", "AbortError"); };
  copy = null;
  await $("#card-share").onclick();
  assert.equal(copy, null);
  navigator.share = async () => { throw new Error("blocked"); };
  await $("#card-share").onclick();
  assert.ok(copy.endsWith(qr()));
});

test("interview exports omit the task, answers, timer state and commands when sharing manually", async t => {
  const {$, api, solveCheckout, qr} = load(t, "?mode=interview");
  $("#start").click();
  solveCheckout();
  for (const q of api.interviewQuestions["checkout-1"]) {
    $('#interview-options input[value="' + q.correct + '"]').click();
    $("#interview-confirm").click();
  }
  assert.equal($("#iv-star").parentElement.hidden, false);
  assert.equal($("#interview-score").textContent, "100");
  await $("#interview-card").onclick();
  assert.equal(qr(), root + "interview/?mode=interview");
  assert.equal($("#card-share").hidden, true);
  await $("#card-copy").onclick();
  const manual = $("#card-manual");
  assert.equal(manual.hidden, false);
  assert.equal(manual.selectionEnd, manual.value.length);
  assert.match(manual.value, /Passed · 100\/100/);
  assert.ok(manual.value.endsWith(qr()));
  assert.doesNotMatch(manual.value + $("#card-image").alt, /checkout|selector|gateway|kubectl|helm|startedAt|case=/i);
});

test("static Pages links have unique public previews and preserve only playable parameters", t => {
  const images = new Set(), titles = new Set();
  const challenge = "mode=friend&v=1&case=worker-2&day=2026-01-01&par=6&points=80&lang=ru";
  const cases = [
    ["duel", "?" + challenge, "?" + challenge],
    ["daily", "?lang=ru&mode=daily&day=2026-01-01&v=1", "?mode=daily&lang=ru&day=2026-01-01&v=1"],
    ["ledger", "?mode=senior#ledger-2", "?mode=senior#ledger-2"],
    ["interview", "?case=worker-2&redirect=//example.com", "?mode=interview"]
  ];
  for (const [name, query, expected] of cases) {
    const {window} = new JSDOM(read(name + "/index.html"), {url: root + name + "/" + query});
    t.after(() => window.close());
    const {document, location} = window;
    const og = key => document.querySelector('meta[property="og:' + key + '"]').content;
    assert.equal(og("image"), root + name + "/preview.jpg");
    const jpeg = readFileSync(path.join(__dirname, "../docs", name, "preview.jpg"));
    assert.equal(jpeg.readUInt16BE(0), 0xffd8);
    images.add(og("image"));
    titles.add(og("title"));
    let redirected;
    runInNewContext(read("assets/preview.js"), {document, URL, URLSearchParams,
      location: {search: location.search, hash: location.hash, replace: href => { redirected = href; }}});
    assert.equal(redirected, root + expected);
    const offline = new JSDOM(read(name + "/index.html"), {url: "file:///offline/" + name + "/index.html" + query});
    runInNewContext(read("assets/preview.js"), {document: offline.window.document, URL, URLSearchParams,
      location: {search: location.search, hash: location.hash, replace: href => { redirected = href; }}});
    assert.equal(redirected, "file:///offline/index.html" + expected);
    offline.window.close();
  }
  assert.equal(images.size, cases.length);
  assert.equal(titles.size, cases.length);
});
