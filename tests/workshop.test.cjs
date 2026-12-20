const test = require("node:test");
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const path = require("node:path");
const {JSDOM} = require("jsdom");
const {community} = require("./roster.cjs");

const read = file => readFileSync(path.join(__dirname, "../docs/community", file), "utf8");
const base = "https://example.org/kube-after-dark/";
function workshop(t, url = base + "community/?pair=report&lang=ru", local) {
  const {window} = new JSDOM(read("index.html"), {url, runScripts:"outside-only"});
  t.after(() => window.close());
  const $ = selector => window.document.querySelector(selector);
  window.localIncidents = local;
  window.matchMedia = query => ({matches:query === "(prefers-reduced-motion: reduce)"});
  window.Element.prototype.animate = () => assert.fail("reduced motion should skip the cluster animation");
  const scripts = Array.from(window.document.scripts, node => {
    const src = node.getAttribute("src");
    return local?.error && src.endsWith("community.js") ? "" : read(src);
  });
  window.eval(scripts.join("\n"));
  const change = (selector, value, type = "input") => {
    const el = $(selector);
    el.value = value;
    el.dispatchEvent(new window.Event(type, {bubbles:true}));
  };
  return {$, window, change};
}

test("the workshop launches every YAML pair, in both modes and languages, under a Pages subpath", t => {
  const {$, window, change} = workshop(t);
  assert.equal($("#pair").length, community.length);
  assert.equal($("#reload").hidden, true);
  for (const pair of community) {
    change("#pair", pair.id, "change");
    for (const lang of ["en", "ru"]) {
      $('[data-lang="' + lang + '"]').click();
      assert.equal($("#pair-title").textContent, pair.title[lang]);
      assert.equal($("#alert").textContent, pair.alert[lang]);
      for (const mode of ["practice", "senior"]) {
        $('[data-mode="' + mode + '"]').click();
        const query = "?lang=" + lang + (mode === "senior" ? "&mode=senior" : "");
        assert.equal(new URL(window.location).searchParams.get("pair"), pair.id);
        Array.from(window.document.querySelectorAll(".trial")).forEach((link, i) => {
          assert.equal(link.href, base + query + "#" + pair.id + "-" + (i + 1));
          assert.equal(link.querySelector("code").textContent, "kubectl " + pair.commands[i + 1].cmd);
          assert.equal(link.querySelector(".micro").textContent, "INC-" + String(pair.extra.ticket + i).padStart(3, "0"));
        });
      }
    }
  }
  assert.equal(window.localStorage.length, 0);
});

test("the offline workshop keeps the entry file and a valid pair when the ID is unknown", t => {
  const {$} = workshop(t, "file:///offline/community/index.html?pair=unknown&mode=senior");
  assert.equal($("#pair").value, "report");
  assert.equal($(".trial").href, "file:///offline/index.html?lang=en&mode=senior#report-1");
  assert.equal($("#back").href, "file:///offline/index.html?lang=en#journal");
});

test("invalid local YAML hides stale links and renders field errors as text", t => {
  const error = "cache.yaml.nights[0].fix.ru — <invalid>";
  const {$} = workshop(t, base + "community/?pair=cache", {error});
  assert.equal($("#playable").hidden, true);
  assert.equal($("#failure pre").textContent, error);
  assert.equal($("#failure pre").childElementCount, 0);
  assert.equal($(".trial[href]"), null);
  assert.equal($("#reload").hidden, false);
  assert.equal($("#service").value, "cache");
  assert.equal($("#steps").hidden, true);
});

test("the guide keeps command input safe and skips creation for an existing file", t => {
  const {$, change} = workshop(t);
  $('[data-path="build"]').click();
  assert.equal($("#build").hidden, false);
  for (const id of ["1", "a", "Bad", "a/b", "checkout", "ledger", "ab$(touch)", "a".repeat(12)]) {
    change("#service", id);
    assert.equal($("#steps").hidden, true, id);
  }
  change("#service", "report");
  assert.equal($("#create-cmd").hidden, true);
  change("#service", "tryit2");
  assert.equal($("#steps").hidden, false);
  assert.equal($("#create-cmd").textContent, "bun run incidents --new tryit2");
  assert.equal($("#preview-cmd").textContent, "bun run preview tryit2");
});

test("an idea maps to the GitHub form and survives language and path switches", async t => {
  const {$, window, change} = workshop(t);
  const form = $("#idea");
  assert.equal(form.action, "https://github.com/escloseeysss/kube-after-dark/issues/new");
  assert.equal(form.method, "get");
  assert.equal(form.checkValidity(), false);
  $("#load-example").click();
  const submit = new window.Event("submit", {cancelable:true});
  assert.equal(form.dispatchEvent(submit), true);
  const fields = Object.fromEntries(new window.FormData(form));
  assert.equal(fields.title, "[Incident pair] " + fields.alert);
  assert.equal(fields.template, "incident-pair.yml");
  assert.match(fields.alert, /Pending/);
  assert.match(fields.causes, /CPU[\s\S]*taint/);
  assert.ok(fields.clues && fields.recovery && form.checkValidity());
  for (const name of ["alert","causes","clues","recovery"]) {
    assert.ok(read("../../.github/ISSUE_TEMPLATE/incident-pair.yml").includes("id: " + name + "\n"));
  }
  $('[data-lang="en"]').click();
  assert.match(form.elements.alert.value, /10 minutes/);
  change('[name="alert"]', "  ");
  assert.equal(form.dispatchEvent(new window.Event("submit", {cancelable:true})), false);
  change('[name="alert"]', "A fictional alert");
  $('[data-path="build"]').click();
  $("#pitch").click();
  $('[data-lang="ru"]').click();
  assert.equal(form.elements.alert.value, "A fictional alert");
  assert.equal($("#load-example").disabled, true);
  assert.ok(!window.location.href.includes("fictional"));
  await $("#copy").onclick();
  assert.equal($("#manual").hidden, false);
  assert.match($("#manual").value, /### Общий алерт\n\nA fictional alert/);
  change('[name="clues"]', "");
  assert.equal($("#manual").hidden, true);
  let markdown;
  window.navigator.clipboard = {writeText: async value => { markdown = value; }};
  await $("#copy").onclick();
  assert.ok(!markdown.includes("Улики"));
  assert.equal($("#copied").textContent, "Скопировано");
});

test("case arrows wrap around the roster and keep the signal, artwork and launch links in sync", t => {
  const {$, window} = workshop(t);
  const start = $("#fault-marker").getAttribute("transform");
  $('[data-mode="senior"]').click();
  $("#prev-pair").click();
  const last = community.at(-1);
  assert.equal($("#pair").value, last.id);
  assert.equal($("#measure").textContent, last.metric.label.ru);
  assert.equal($("#reading").textContent, last.metric.value);
  assert.match($(".trial").href, new RegExp("mode=senior#" + last.id + "-1$"));
  $("#next-pair").click();
  assert.equal($("#pair").value, "report");
  assert.equal($("#fault-marker").getAttribute("transform"), start);
  $("#next-pair").click();
  assert.equal($("#pair").value, "tls");
  assert.notEqual($("#fault-marker").getAttribute("transform"), start);
  assert.equal(window.document.querySelectorAll("#modules use").length, 47);
  assert.equal(new URL(window.location).searchParams.get("pair"), "tls");
  assert.equal($(".return-log").href, $("#back").href);
});

test("the YAML shortcut and copy controls use only the selected command and preserve the idea", async t => {
  const {$, window, change} = workshop(t);
  $("#load-example").click();
  const draft = $("#idea").elements.alert.value;
  $("#author").click();
  assert.equal($("#build").hidden, false);
  change("#service", "orders");
  let copied;
  window.navigator.clipboard = {writeText: async text => { copied = text; }};
  const button = $('[aria-controls="preview-cmd"]');
  await button.onclick();
  assert.equal(copied, "bun run preview orders");
  assert.ok(button.classList.contains("copied"));
  change("#service", "settlement");
  assert.ok(!button.classList.contains("copied"));
  window.navigator.clipboard.writeText = async () => { throw new Error("denied"); };
  await button.onclick();
  assert.equal(window.getSelection().toString(), "bun run preview settlement");
  $("#pitch").click();
  assert.equal($("#idea").elements.alert.value, draft);
  assert.equal($("#load-example").getAttribute("aria-pressed"), "true");
});

test("the sample selector reads each recorded percentage and restores the latest value on blur", t => {
  const {$, window, change} = workshop(t);
  for (const pair of community) {
    change("#pair", pair.id, "change");
    const series = pair.metric.samples;
    assert.equal($("#reading-index").valueAsNumber, series.length);
    for (let i = 0; i < series.length; i++) {
      change("#reading-index", i + 1);
      assert.equal($("#reading").textContent, series[i] + "%");
      assert.match($("#reading-index").getAttribute("aria-valuetext"), new RegExp("Замер " + (i + 1) + " / " + series.length));
    }
    change("#reading-index", 1);
    $("#reading-index").dispatchEvent(new window.Event("blur"));
    assert.equal($("#reading").textContent, pair.metric.value);
  }
  $('[data-lang="en"]').click();
  assert.match($("#reading-index").getAttribute("aria-valuetext"), /^Sample 24/);
});

test("keyboard focus and pointer previews identify the linked night without altering the launch mode", t => {
  const {$, window} = workshop(t);
  const label = $(".module-label text");
  assert.equal(label.textContent, community[0].extra.tag);
  const [one, two] = window.document.querySelectorAll(".trial");
  one.focus();
  assert.equal(label.textContent, "INC-009");
  two.focus();
  assert.equal(label.textContent, "INC-010");
  two.blur();
  assert.equal(label.textContent, community[0].extra.tag);
  two.dispatchEvent(new window.Event("pointerenter"));
  assert.equal(label.textContent, "INC-010");
  two.dispatchEvent(new window.Event("pointerleave"));
  assert.equal(label.textContent, community[0].extra.tag);
  assert.equal(two.href, base + "?lang=ru#report-2");
});

test("direct author links, rejected long IDs and draft counters reflect the active editor", t => {
  const {$, change} = workshop(t, base + "community/?lang=ru#build");
  assert.equal($("#build").hidden, false);
  assert.equal($("#service").hasAttribute("maxlength"), false);
  change("#service", "a".repeat(12));
  assert.equal($("#steps").hidden, true);
  assert.equal($("#service").getAttribute("aria-invalid"), "true");
  change("#service", "queue");
  assert.equal($("#service").getAttribute("aria-invalid"), "false");
  $("#pitch").click();
  change('[name="alert"]', "123");
  const counter = $('[name="alert"]').nextElementSibling;
  assert.equal(counter.textContent, "3 / 115");
  assert.equal(counter.hasAttribute("data-limit"), false);
  change('[name="alert"]', "x".repeat(115));
  assert.equal(counter.hasAttribute("data-limit"), true);
  assert.equal($('[name="alert"]').value.length, 115);
});
