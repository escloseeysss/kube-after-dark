const test = require("node:test");
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const path = require("node:path");
const {JSDOM} = require("jsdom");

const read = file => readFileSync(path.join(__dirname, "../docs", file), "utf8");

function load(t, route = "") {
  const {window} = new JSDOM(read("index.html"), {
    runScripts: "outside-only", url: "https://example.org/kube-after-dark/" + route
  });
  t.after(() => window.close());
  window.HTMLElement.prototype.scrollIntoView ??= () => {};
  window.matchMedia = () => ({matches: true});
  const observers = new Map();
  window.IntersectionObserver = class {
    constructor(fn) { this.fn = fn; }
    observe(el) { observers.set(el, this.fn); }
    disconnect() { observers.clear(); }
  };
  const {document} = window;
  window.eval(Array.from(document.scripts, script => read(script.getAttribute("src"))).join("\n"));
  const $ = selector => document.querySelector(selector);
  const showResults = () => observers.get($(".result-art"))([{isIntersecting: true}]);
  return {$, showResults, window};
}

test("only the selected scene loads before the summary approaches the viewport", t => {
  const {$, showResults} = load(t, "#rollout-2");
  assert.equal($("#terrain img[src]:not(.active)"), null);
  assert.equal($("#terrain img.active").getAttribute("src"), "assets/rollout.webp");
  assert.equal($("#dispatch-art").src, $("#terrain img.active").src);
  assert.equal($(".result-art img[src]"), null);
  showResults();
  assert.equal($(".result-art img").getAttribute("src"), "assets/worker.webp");
});

test("a late image load cannot supersede a later incident selection", t => {
  const {$, window} = load(t);
  const active = () => $("#terrain img.active").getAttribute("src");
  assert.equal(active(), "assets/checkout.webp");
  $('[data-case="1"]').click();
  $('[data-case="2"]').click();
  assert.equal(active(), "assets/checkout.webp");
  for (const scene of ["rollout", "worker"]) {
    $('#terrain img[src="assets/' + scene + '.webp"]').dispatchEvent(new window.Event("load"));
    assert.equal(active(), "assets/rollout.webp");
  }
});
