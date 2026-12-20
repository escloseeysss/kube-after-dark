import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import vm from "node:vm";
import { chromium } from "playwright-core";

const tests = fileURLToPath(new URL(".", import.meta.url));
const docs = join(tests, "../docs");
const home = pathToFileURL(join(docs, "index.html")).href;
// Published ticket numbers stay stable as new pairs join the journal.
import roster from "./roster.cjs";
const {tickets, total, maximum} = roster;
const cases = [];
for (const name of ["cases/checkout", "cases/worker", "cases/rollout", "cases/ledger", "community"]) {
  const script = readFileSync(join(docs, "assets", name + ".js"), "utf8");
  vm.runInNewContext(script, {
    registerPair(pair) {
      for (const [index, night] of pair.nights.entries()) {
        cases.push({ pair, night, id: pair.id + "-" + (index + 1) });
      }
    }
  });
}
assert.equal(cases.length, total);
assert.deepEqual(new Set(cases.map(item => item.id)), new Set(tickets));

async function play(browser, name, viewport) {
  const mobile = name === "mobile";
  const context = await browser.newContext({
    viewport, isMobile: mobile, hasTouch: mobile, offline: true,
    reducedMotion: "reduce", locale: "en-US"
  });
  const errors = [];
  context.on("request", request => {
    if (!/^(file|data|blob):/.test(request.url())) errors.push(request.url());
  });
  context.on("weberror", event => errors.push(event.error().stack || event.error().message));
  context.setDefaultTimeout(5000);
  const page = await context.newPage();
  const el = selector => page.locator(selector);
  const click = selector => mobile ? el(selector).tap() : el(selector).click();
  const section = (id, tab = page) => tab.waitForURL(url => url.hash.split("/")[0] === "#" + id);
  const lastOutput = () => el("#console-log pre").last().textContent();
  const journalAction = "#entries .event-body:not([hidden]) a.cta";

  async function visibleAction(selector) {
    const box = await el(selector).boundingBox();
    assert.ok(box && box.y >= 0 && box.y + box.height <= page.viewportSize().height,
      `${name} ${selector} should fit the viewport without scrolling`);
  }

  async function checkLayout(stage) {
    const overflow = await page.evaluate(() => {
      const root = document.documentElement;
      return root.scrollWidth - root.clientWidth;
    });
    assert.ok(overflow <= 1, `${name} ${stage} overflows by ${overflow}px`);
    assert.deepEqual(errors, []);
  }

  async function checkStar(selector, label = "GitHub") {
    const link = el(selector).and(page.getByRole("link", {name: label}));
    assert.ok(await link.isVisible(), `${selector} should expose "${label}"`);
    assert.equal(await link.getAttribute("href"), "https://github.com/escloseeysss/kube-after-dark");
    assert.equal(await link.getAttribute("target"), "_blank");
    assert.match(await link.getAttribute("rel"), /\bnoopener\b/);
    if (selector === ".nav-github") {
      assert.ok(await link.evaluate(anchor => {
        const {x, y, width, height} = anchor.getBoundingClientRect();
        return anchor.contains(document.elementFromPoint(x + width / 2, y + height / 2));
      }), "GitHub link is reachable in the header");
    }
  }

  async function openDashboard(expected) {
    await click('#terminal a[href="#monitoring"]');
    await section("monitoring");
    await el("#grafana-view").waitFor();
    assert.equal(await el("#monitor-service option").count(), cases.length / 2);
    assert.equal(await el("#grafana-view .monitor-panel").count(), 4);
    assert.equal((await el("#metric-value").innerText()).replace(/\s/g, ""), expected);
    await checkLayout("Grafana");
  }

  async function backToShell() {
    await click('#monitoring a[href="#terminal"]');
    await section("terminal");
  }

  async function openScorecard(button = "#result-card") {
    await page.evaluate(async () => { await document.fonts.ready; });
    await click(button);
    await el("#card-preview[open]").waitFor();
    await el("#card-download[href]").waitFor({timeout: 10000});
  }

  async function checkMonitoring() {
    await openDashboard("100%");
    const capture = async suffix => {
      await el("#monitoring").evaluate(panel => panel.scrollIntoView({block: "start", behavior: "instant"}));
      await page.screenshot({path: join(tests, name + "-" + suffix + ".png"), animations: "disabled"});
    };
    await capture("monitoring");
    const cursors = el("#grafana-view .monitor-panel input[type=range]");
    assert.equal(await cursors.count(), 4);
    const end = await cursors.first().inputValue();
    await cursors.first().press("ArrowLeft");
    const values = await cursors.evaluateAll(inputs => inputs.map(input => input.value));
    assert.notEqual(values[0], end);
    assert.ok(values.every(value => value === values[0]), "dashboard cursors stay in sync");
    await cursors.first().press("End");
    await click('#monitoring [data-window="5"]');
    assert.equal(await el('#monitoring [data-window="5"]').getAttribute("aria-pressed"), "true");
    await click("#monitor-play");
    assert.equal(await el("#monitor-play").getAttribute("aria-pressed"), "true");
    assert.notEqual(await cursors.first().inputValue(), end);
    await click("#monitor-play");
    assert.equal(await el("#monitor-play").getAttribute("aria-pressed"), "false");
    await cursors.first().press("End");
    const [csv] = await Promise.all([page.waitForEvent("download"), click("#monitor-csv")]);
    const samples = readFileSync(await csv.path(), "utf8").trim().split("\r\n");
    assert.equal(samples.length, 37);
    assert.match(samples[1], /^1,02:12,checkout_http_503_percent,/);
    await click('#monitoring [data-window="all"]');
    await el("#grafana-view .panel-expand").first().click();
    await checkLayout("expanded chart");
    await page.keyboard.press("Escape");
    await click("#monitor-compare");
    assert.equal(await el("#monitor-compare").getAttribute("aria-pressed"), "true");
    await checkLayout("night comparison");
    await click("#monitor-compare");
    await click('#monitoring [data-lang="ru"]');
    assert.equal(await el("html").getAttribute("lang"), "ru");
    await checkLayout("Russian dashboard");
    if (mobile) {
      await page.setViewportSize({width: 320, height: 700});
      await checkLayout("compact dashboard");
      await page.setViewportSize(viewport);
    }
    await click('#monitoring [data-lang="en"]');

    const [file] = await Promise.all([page.waitForEvent("download"), click("#grafana-json")]);
    assert.equal(await file.failure(), null);
    const dashboard = JSON.parse(readFileSync(await file.path(), "utf8"));
    assert.ok(dashboard.panels.length >= 4);
    assert.ok(dashboard.panels.some(panel => panel.targets?.some(target => target.expr.includes("checkout_http_503_percent"))));
    assert.match(JSON.stringify(dashboard), /prometheus/i);

    await click('#monitoring [data-board="prometheus"]');
    await el("#prometheus-view").waitFor();
    const query = el("#promql-input");
    await query.fill("sum(");
    await query.press("Enter");
    await el("#query-error").waitFor();
    await query.fill("sum(checkout_requests_1m)");
    await query.press("Enter");
    await el("#query-error").waitFor({state: "hidden"});
    assert.match(await el("#query-results").innerText(), /\b60\b/);
    await checkLayout("PromQL");
    await capture("promql");
    await click('#monitoring [data-board="grafana"]');
    await el("#grafana-view").waitFor();
    await el("#monitor-service").selectOption("1");
    await el("#monitor-night").selectOption("2");
    assert.equal(await el("#monitor-ticket").textContent(), "INC-005");
    assert.equal(await el("#metric-value").textContent(), "840");
    await click("#monitor-compare");
    await checkLayout("worker comparison");
    await capture("comparison");
    await click("#monitor-compare");
    await el("#monitor-service").selectOption("3");
    for (const night of ["2", "1"]) {
      await el("#monitor-night").selectOption(night);
      assert.equal(await el("#monitor-ticket").textContent(), night === "2" ? "INC-008" : "INC-007");
      assert.equal(await el("#metric-value").textContent(), "100%");
      if (night === "2") {
        assert.match(await el("#monitor-markers").textContent(), /NetworkPolicy/);
        await click("#monitor-compare");
        await checkLayout("ledger comparison");
        await capture("ledger-comparison");
        await click("#monitor-compare");
      }
      await click('#monitoring [data-board="prometheus"]');
      assert.equal(await query.inputValue(), "ledger_db_errors_percent");
      for (const [metric, affected] of [["ledger_dns_nxdomain_1m", "1"], ["ledger_tcp_timeouts_1m", "2"]]) {
        await query.fill(metric + '{namespace="payments"}');
        await query.press("Enter");
        const value = await el("#query-results tbody td:last-child").textContent();
        assert.equal(parseFloat(value), night === affected ? 100 : 0, metric);
      }
      await click('#monitoring [data-board="grafana"]');
    }
    await el("#monitor-service").selectOption("0");
    await click("#monitor-compare");
    await click('#monitoring [data-window="15"]');
    await el("#monitor-seek").press("ArrowLeft");
    const instant = await el("#monitor-instant").textContent();
    await backToShell();
    await click('#terminal a[href="#monitoring"]');
    await section("monitoring");
    assert.equal(await el("#monitor-instant").textContent(), instant);
    assert.equal(await el("#metric-time").textContent(), instant);
    assert.equal(await el("#monitor-compare").getAttribute("aria-pressed"), "true");
    assert.equal(await el('[data-window="15"]').getAttribute("aria-pressed"), "true");
    await checkLayout("restored comparison");
    await click("#monitor-latest");
    await click("#monitor-compare");
    await click('#monitoring [data-window="all"]');
    await backToShell();
    assert.equal(await el("#clue-count").textContent(), "0/2");
    assert.equal(await lastOutput(), cases[0].night.outputs[0]);
  }

  await page.goto(home + "?lang=en");
  await el("#title").waitFor();
  await page.evaluate(async () => { await document.fonts.ready; });
  assert.equal(await el("html").getAttribute("lang"), "en");
  assert.equal(await el("#start span").textContent(), "Start night 01");
  assert.equal(await el("#hero-ticket").textContent(), "INC-001");
  await click('[data-hero-night="2"]');
  assert.equal(await el("#hero-ticket").textContent(), "INC-004");
  assert.equal(await el("#start span").textContent(), "Start night 02");
  await el('[data-hero-night="2"]').press("ArrowLeft");
  assert.equal(await el("#dispatch-id").textContent(), "INC-001");
  await checkLayout("hero");
  await checkStar(".nav-github");
  for (const selector of ["#pm-star", "#result-star", "#daily-star"]) assert.ok(await el(selector).isHidden(), selector);
  await el("#terrain img.active").evaluate(img => img.decode());
  assert.equal(await page.evaluate(() => document.getAnimations().length), 0, "reduced motion");
  await page.screenshot({path: join(tests, name + ".png"), animations: "disabled"});
  if (mobile) {
    await page.setViewportSize({ width: 320, height: 700 });
    await checkLayout("compact hero");
    await checkStar(".nav-github");
    await click('#top [data-lang="ru"]');
    for (const button of await el(".scenarios button").all()) {
      await button.tap();
      const scene = await el(".visual").boundingBox();
      const header = await el(".upper").boundingBox();
      const label = await el(".reading").boundingBox();
      const tag = await button.innerText();
      assert.ok(label.x >= scene.x && label.x + label.width <= scene.x + scene.width, tag + " metric fits");
      assert.ok(label.y > header.y + header.height, tag + " metric clears the night selector");
    }
    await page.setViewportSize(viewport);
    await click('#top [data-case="0"]');
    await click('#top [data-lang="en"]');
  }
  await el("#signal-seek").press("Home");
  assert.equal(await el("#clock").textContent(), "01:54 UTC");
  assert.equal(await el("#value").textContent(), "0%");
  assert.equal(await el("#entries .event-body:not([hidden]) input[type=range]").inputValue(), "1");
  await el("#signal-seek").press("End");
  assert.equal(await el("#value").textContent(), "100%");
  await click("#play-signal");
  await el("#play-signal.playing").waitFor();
  await click("#play-signal");
  assert.equal(await el("#play-signal").getAttribute("aria-label"), "Play signal history");
  await el("#signal-seek").press("Escape");
  assert.equal(await el("#signal-seek").inputValue(), "24");

  await click('#top [data-case="9"]');
  await click('[data-hero-night="2"]');
  await click("#top .jump-link");
  await section("journal");
  await visibleAction("#journal-title");
  await el("#journal-current").waitFor();
  await visibleAction("#journal-current");
  assert.equal(await el("#journal-current .current-ticket").textContent(), "INC-020");
  await click("#journal-current");
  async function checkCurrentEntry() {
    await section("journal");
    await el("#journal-current").waitFor({state: "hidden"});
    const toggle = '#entries [aria-controls="report-access"]';
    assert.ok(await el(toggle).evaluate(button => button === document.activeElement));
    await visibleAction(toggle);
    await visibleAction("#report-access a.cta");
    await checkLayout("current incident");
  }
  await checkCurrentEntry();
  await click(journalAction);
  await section("terminal");
  await page.goBack();
  await checkCurrentEntry();
  await page.goForward();
  await section("terminal");
  await click('#terminal a[href="#journal"]');
  await checkCurrentEntry();
  await click("#report-access .back-to-nights");
  await visibleAction("#journal-title");
  await click('#journal [data-night="1"]');
  await click('#journal .log-end a[href="#top"]');
  await section("top");

  await click('#top [data-case="3"]');
  assert.equal(await el("#service").textContent(), "ledger");
  assert.equal(await el("#value").textContent(), "100%");
  if (mobile) {
    await page.setViewportSize({width: 320, height: 740});
    const ns = await el("#namespace").boundingBox();
    const replay = await el("#play-signal").boundingBox();
    assert.ok(ns.x + ns.width <= replay.x, "Ledger namespace must not overlap replay");
    await page.setViewportSize(viewport);
  }
  await click("#top .jump-link");
  await section("journal");
  assert.equal(await el("#report-ledger .ticket").textContent(), "INC-007");
  await click('#journal [data-night="2"]');
  assert.equal(await el("#report-ledger .ticket").textContent(), "INC-008");
  await checkLayout("ledger journal");
  await click(journalAction);
  await section("terminal");
  assert.equal(await el("#active-ns").textContent(), "payments");
  await click('#terminal a[href="#journal"]');
  await click('#journal [data-night="1"]');
  await click('#entries [aria-controls="report-checkout"]');
  await click('#journal .log-end a[href="#top"]');
  await section("top");
  if (mobile) {
    await page.setViewportSize({ width: 360, height: 800 });
    await el("#top .jump-link svg").waitFor();
    await click("#top .jump-link");
    await section("journal");
    await checkLayout("narrow journal");
    await page.setViewportSize(viewport);
    await checkLayout("journal");
    await click(journalAction);
  } else {
    await click("#start");
  }

  let lang = "en";
  for (const [index, { pair, night, id }] of cases.entries()) {
    await section("terminal");
    assert.equal(await el("#dispatch-id").textContent(), "INC-" + String(tickets.indexOf(id) + 1).padStart(3, "0"));
    assert.equal(await el("#active-ns").textContent(), pair.namespace);
    assert.equal(await lastOutput(), night.outputs[0]);
    const [first, second] = night.evidence;
    if (index === 0) {
      await checkMonitoring();
      await submit("k get svc");
      assert.match(await lastOutput(), /checkout\s+ClusterIP/);
      await submit("k get pods -o wide");
      assert.match(await lastOutput(), /IP\s+NODE/);
      await checkLayout("wide pod list");
      await el("#command").fill("k get");
      assert.equal(await el("#command-options .candidate").count(), 2);
      await click("#candidate-1");
      assert.equal(await el("#command").inputValue(), "kubectl get pods -L app");
      assert.equal(await el("#clue-count").textContent(), "0/2");
      await el("#command").fill("");
    }
    if (mobile) {
      if (index === 1) await page.setViewportSize({ width: 360, height: 640 });
      await click(`#quick-checks [data-check="${first}"]`);
    } else {
      const line = el("#command");
      const cmd = "kubectl " + pair.commands[first].cmd;
      await line.fill(index === 0 ? "kubectl desc" : cmd);
      if (index === 0) {
        await line.press("Tab");
        assert.equal(await line.inputValue(), cmd);
      }
      await line.press("Enter");
      await line.press("ArrowUp");
      assert.equal(await line.inputValue(), cmd);
      await line.fill("");
    }
    lang = lang === "en" ? "ru" : "en";
    await click(`#terminal [data-lang="${lang}"]`);
    assert.equal(await el("html").getAttribute("lang"), lang);
    assert.equal(await lastOutput(), night.outputs[first]);
    await click(`#quick-checks [data-check="${second}"]`);
    assert.equal(await lastOutput(), night.outputs[second]);
    assert.equal(await el("#clue-count").textContent(), "2/2");
    await checkLayout(id + " evidence");
    if (mobile) await visibleAction("#choose-fix");

    if (index === 0) {
      await click("#expand");
      await visibleAction("#console-fix");
      await click("#console-fix");
    } else await click("#choose-fix");
    const clues = el("#remedy .fix-evidence");
    assert.equal(await clues.count(), 2);
    if (index === 0) {
      await click("#remedy .fix-evidence:first-of-type summary");
      assert.equal(await clues.first().locator("pre").innerText(), night.outputs[first]);
    }
    const wrongIndex = (night.fix + 1) % pair.fixes.length;
    const wrong = `#remedy [data-fix="${wrongIndex}"]`;
    await click(wrong);
    assert.ok(await el("#remedy").isVisible());
    assert.ok(await el(wrong).isDisabled());
    if (index === 0) assert.ok(await clues.first().locator("pre").isVisible());
    assert.equal(await el(".wrong-choice").textContent(), night.feedback[wrongIndex][lang]);
    await checkLayout(id + " feedback");
    await click(`#remedy [data-fix="${night.fix}"]`);
    await el("#remedy").waitFor({state: "hidden"});
    const verify = index === 0 ? "#console-verify" : "#verify-command";
    if (mobile || index === 0) await visibleAction(verify);
    if (index === 1) {
      if (mobile) await page.setViewportSize(viewport);
      await page.reload();
      assert.equal(await el("#dispatch-id").textContent(), "INC-004");
      assert.equal(await el("#clue-count").textContent(), "2/2");
      assert.ok(await el("#verify-command").isVisible());
      assert.equal(await el("#result-count").textContent(), "1/" + total);
      assert.equal(await el("#result-total").textContent(), "80");
    }
    assert.ok(await el("#postmortem").isHidden());
    await click(verify);
    await section("postmortem");
    assert.equal(await lastOutput(), night.recovered);
    assert.equal(await el("#postmortem").getAttribute("data-shift"), id);
    assert.equal(await el("#pm-cause").textContent(), night.cause[lang]);
    if (index === 0) await visibleAction("#pm-pair button");
    assert.equal(await el("#pm-docs").getAttribute("href"), night.docs);
    if (index === 0) await checkStar("#pm-star", "Поставить звезду на GitHub");
    else assert.ok(await el("#pm-star").isHidden());
    if (index < cases.length - 1) assert.ok(await el("#result-star").isHidden());
    const moment = '#pm-readout [aria-hidden="false"] code';
    assert.equal(await el(moment).textContent(), "kubectl " + pair.commands[night.verify].cmd);
    await click('#pm-track input[value="1"]');
    assert.equal(await el(moment).textContent(), "kubectl " + pair.commands[first].cmd);
    assert.ok(await el("#pm-window").isVisible());
    assert.ok(await el(".pm-plot .sample").isHidden());
    assert.match(await el("#pm-sample-time").textContent(), /^\d\d:\d\d–\d\d:\d\d UTC$/);
    await el('#pm-track input:checked').press("ArrowRight");
    assert.equal(await el(moment).textContent(), "kubectl " + pair.commands[second].cmd);
    await checkLayout(id + " diagnostic interval");
    if (id === "worker-2") {
      for (const [step, time, count] of [[0, "03:42", "840"], [3, "03:43", "960"], [4, "03:47", "12"]]) {
        await click(`#pm-track input[value="${step}"]`);
        assert.equal(await el("#pm-sample-time").textContent(), time + " UTC");
        assert.equal(await el(".pm-plot .reading-value").textContent(), count);
        assert.ok(await el("#pm-window").isHidden());
      }
    }
    await click("#pm-evidence summary");
    assert.deepEqual(await el("#pm-evidence pre").allTextContents(),
      [night.outputs[first], night.outputs[second]]);
    await checkLayout(id + " postmortem");

    if (index % 2 === 1) {
      await click("#pm-compare");
      await el("#remedy").waitFor();
      assert.deepEqual(await el(".pm-comparison p").allTextContents(),
        [...pair.nights].map(problem => problem.cause[lang]));
      await checkLayout(id + " comparison");
      await click("#remedy button[type=submit]");
    }
    await click(index === 0 ? "#pm-pair button" : "#pm-next");
    if (index === 0) {
      await section("terminal");
      assert.equal(await el("#dispatch-id").textContent(), "INC-004");
      await page.goBack();
      await section("postmortem");
      await el("#postmortem").waitFor();
      assert.equal(await el("#pm-ticket").textContent(), "INC-001");
      assert.equal(await el("#pm-cause").textContent(), night.cause[lang]);
      await page.goForward();
      await section("terminal");
      await el("#command").waitFor();
      assert.equal(await el("#dispatch-id").textContent(), "INC-004");
    }
  }
  await section("results");
  await page.reload();
  assert.equal(await el("#result-count").textContent(), total + "/" + total);
  assert.equal(await el("#result-total").textContent(), String(80 * total));
  await checkLayout("summary");
  await checkStar("#result-star", "Star on GitHub");
  const summaryActions = ["#result-continue", "#result-card", "#result-victory", "#result-file", "#result-copy"];
  for (const action of summaryActions) await visibleAction(action);
  for (const target of ["second-night", "first-night"]) {
    await click(`.result-caption [aria-controls="${target}"]`);
    await visibleAction("#" + target);
    assert.ok(await el("#" + target).evaluate(title => title === document.activeElement));
    if (!mobile) {
      for (const action of summaryActions) await visibleAction(action);
    }
  }
  await openScorecard();
  const dimensions = await el("#card-image").evaluate(async img => {
    await img.decode();
    return [img.naturalWidth, img.naturalHeight];
  });
  assert.deepEqual(dimensions, [1200, 630]);
  const [png] = await Promise.all([page.waitForEvent("download"), click("#card-download")]);
  assert.equal(png.suggestedFilename(), "kube-after-dark-" + (80 * total) + "-en.png");
  assert.equal(await png.failure(), null);
  const bytes = readFileSync(await png.path());
  assert.equal(bytes.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  await click("#card-preview form button");
  await el("#card-preview").waitFor({state: "hidden"});
  await checkLayout("scorecard");

  async function changeMode(mode) {
    await click("#results .result-nav a");
    await section("journal");
    await click('#journal .log-end a[href="#top"]');
    await section("top");
    const button = `[data-mode="${mode}"]`;
    await click(button);
    assert.equal(await el(button).getAttribute("aria-pressed"), "true");
    await checkLayout(mode + " hero");
    await click("#journal .to-results");
    await section("results");
  }

  async function submit(command) {
    const line = el("#command");
    await line.fill(command);
    if (mobile) await click("#execute");
    else await line.press("Enter");
    assert.equal(await line.inputValue(), "", command);
  }

  await changeMode("senior");
  assert.equal(await el("#result-count").textContent(), "0/" + total);
  assert.ok(await el("#result-star").isHidden());
  const settings = {
    "checkout-1": "service.selector.app=checkout", "checkout-2": "service.targetPort=8080",
    "worker-1": "batchSize=8", "worker-2": "startupProbe.budgetSeconds=90",
    "rollout-1": "quota.cpu=8", "rollout-2": "nodePool.size=4",
    "ledger-1": "database.host=postgres", "ledger-2": "networkPolicy.dbPort=5432"
  };
  const signals = {
    checkout: "checkout_http_503_percent", worker: "invoice_queue_depth",
    rollout: "rates_fresh_quotes_percent", ledger: "ledger_db_errors_percent"
  };
  for (const {id, pair, night} of cases) {
    if (!pair.extra) continue;
    const {key, desired} = pair.extra.settings[pair.nights.indexOf(night)];
    settings[id] = key + "=" + desired;
    signals[pair.id] = pair.id + "_failure_percent";
  }
  const filters = {"checkout-2": "HTTP listening", "ledger-1": "NXDOMAIN", "ledger-2": "i/o timeout"};
  for (const [index, {pair, night, id}] of cases.entries()) {
    await click(`#results [data-result="${id}"]`);
    await section("terminal");
    assert.equal(await el("#active-ns").textContent(), pair.namespace);
    assert.ok(await el("#senior-station").isVisible());
    for (const selector of ["#quick-checks", "#get-hint", "#choose-fix"]) assert.ok(await el(selector).isHidden());
    if (index === 0) {
      await el(".senior-welcome").waitFor();
      await el("#dispatch-art").evaluate(img => img.decode());
      await el("#terminal").evaluate(panel => panel.scrollIntoView({block: "start", behavior: "instant"}));
      await page.screenshot({path: join(tests, name + "-senior.png"), animations: "disabled"});
      await el("#command").fill("k get");
      assert.ok(await el("#completions").isHidden());
      assert.equal(await el("#command").getAttribute("aria-expanded"), "false");
      await el("#command").fill("");
      await click("#commands");
      await el("#remedy .shell-reference").waitFor();
      assert.match(await el("#remedy").textContent(), /helm upgrade/);
      assert.equal(await el("#remedy [data-run], #remedy [data-fix]").count(), 0);
      await checkLayout("senior CLI reference");
      await click("#remedy button[type=submit]");
      await el("#remedy").waitFor({state: "hidden"});
    }
    lang = lang === "en" ? "ru" : "en";
    await click(`#terminal [data-lang="${lang}"]`);
    assert.equal(await el("html").getAttribute("lang"), lang);
    const release = pair.id === "rollout" ? "rates" : pair.id;
    await submit("argocd app history " + release);
    await submit("helm get values " + release);
    for (const check of night.evidence) {
      const fromLogs = check === 3 && pair.id !== "rollout";
      const filter = filters[id] ? ' |= "' + filters[id] + '"' : "";
      await submit(fromLogs ? `loki {app="${release}"}` + filter : "k " + pair.commands[check].cmd);
      if (fromLogs && filter) assert.ok((await lastOutput()).includes(filters[id]));
    }
    if (pair.id === "ledger") {
      assert.equal(await el("#senior-stages li:first-child code").textContent(), "2/2");
      await submit("k -n payments exec deploy/ledger -- nslookup " + (id === "ledger-1" ? "postgre" : "postgres"));
      assert.match(await lastOutput(), id === "ledger-1" ? /NXDOMAIN/ : /10\.96\.14\.64/);
      if (id === "ledger-2") {
        await submit("k get events");
        assert.match(await lastOutput(), /PolicyUpdated/);
      }
    }
    await submit(`helm upgrade ${release} ./chart --reuse-values --set ${settings[id]}`);
    assert.equal(await el("#terminal").getAttribute("data-phase"), "verify");
    assert.ok(await el("#verify-command").isHidden());
    if (pair.id === "ledger") {
      await submit("k get pods");
      assert.equal(await el("#senior-stages .passed").count(), 2, "healthy pods alone cannot prove DB recovery");
    }
    const cluster = pair.id === "checkout" ? 'loki {app="gateway"} |= "201"' : "k " + pair.commands[night.verify].cmd;
    const metric = index % 2 ? "metrics" : `promql avg(${signals[pair.id]})`;
    const [first, second] = index % 2 ? [metric, cluster] : [cluster, metric];
    await submit(first);
    if (index < 2) await page.reload();
    await openDashboard(pair.extra ? "0%" : {checkout: "0%", worker: "12", rollout: "100%", ledger: "0%"}[pair.id]);
    await page.reload();
    await el("#grafana-view").waitFor();
    assert.equal(await el("#monitor-verification").isVisible(), index % 2 === 0);
    await backToShell();
    assert.equal(await el("#terminal").getAttribute("data-phase"), "verify");
    assert.equal(await el('[data-mode="senior"]').getAttribute("aria-pressed"), "true");
    assert.equal(await el("#senior-stages .passed").count(), 3);
    assert.ok(await el("#postmortem").isHidden());
    await checkLayout("senior " + id + " verification");
    if (index === 0) {
      await click('#terminal a[href="#monitoring"]');
      await click("#monitor-primary .view-query");
      await click("#monitor-verify");
    } else await submit(second);
    await section("postmortem");
    assert.equal(await el("#pm-cause").textContent(), night.cause[lang]);
    if (pair.id === "ledger") {
      assert.match(await el("#pm-check").textContent(), /postgres:5432 - accepting connections/);
      assert.ok((await el("#pm-evidence").textContent()).includes(filters[id]));
      assert.equal(await el("#db-path .failed strong").textContent(), id === "ledger-1" ? "NXDOMAIN" : "timeout");
      await click("#db-path button:last-child");
      assert.deepEqual(await el("#db-path strong").allTextContents(), ["postgres", "10.96.14.64", "OK"]);
    }
    if (index === 0) await checkStar("#pm-star", "Поставить звезду на GitHub");
    await checkLayout("senior " + id + " postmortem");
    await click(index === cases.length - 1 ? "#pm-next" : "#pm-results");
    await section("results");
  }
  await page.reload();
  assert.equal(await el("#result-count").textContent(), total + "/" + total);
  assert.equal(await el("#result-total").textContent(), String(maximum));
  await checkLayout("senior summary");
  await checkStar("#result-star", "Star on GitHub");
  assert.equal(await el("#result-hints").textContent(), String(2 * total));
  await openScorecard();
  assert.match(await el("#card-download").getAttribute("download"), new RegExp("^kube-after-dark-senior-" + maximum + "-"));
  assert.equal(await el("#card-image").evaluate(async img => { await img.decode(); return img.naturalWidth; }), 1200);
  await click("#card-preview form button");
  await changeMode("practice");
  assert.equal(await el("#result-count").textContent(), total + "/" + total);
  assert.equal(await el("#result-total").textContent(), String(80 * total));

  await click("#results .result-nav a");
  await section("journal");
  const ticket = await el("#entries .event-body:not([hidden]) .ticket").textContent();
  await click(journalAction);
  await section("postmortem");
  assert.equal(await el("#pm-ticket").textContent(), ticket);
  await click("#pm-next");
  await section("results");
  await click("#result-continue");
  await click("#remedy .restart-confirm");
  await section("terminal");

  await page.goto(home + "?lang=ru#worker-2");
  await section("terminal");
  assert.equal(await el("html").getAttribute("lang"), "ru");
  assert.equal(await el("#dispatch-id").textContent(), "INC-005");
  assert.equal(await el("#active-ns").textContent(), "jobs");
  assert.equal(await el("#result-count").textContent(), "0/" + total);
  await checkLayout("legacy link");
  await click('#terminal [data-lang="en"]');
  const shared = page.url();
  await page.goto(home + "?lang=ru#checkout-1");
  await section("terminal");
  assert.equal(await el("#dispatch-id").textContent(), "INC-001");
  const reader = await context.newPage();
  await reader.goto(shared);
  await section("terminal", reader);
  assert.equal(await reader.locator("html").getAttribute("lang"), "en");
  assert.equal(await reader.locator("#dispatch-id").textContent(), "INC-005");
  assert.ok(await reader.locator("#command").isVisible());
  await reader.goto(home + "?example=checkout-1#postmortem");
  assert.equal(await reader.locator("#pm-state").textContent(), "Example");
  assert.ok(await reader.locator("#pm-star").isHidden());
  await reader.goto(home + "?example=summary#results");
  await reader.locator("#results").waitFor();
  assert.equal(await reader.locator("#result-total").textContent(), String(maximum - 50));
  assert.equal(await reader.locator("#result-maximum").textContent(), String(maximum));
  assert.ok(await reader.locator("#result-star").isHidden());
  await reader.close();

  // Keep one UTC assignment even if the test spans midnight.
  const today = new Date();
  await page.clock.setFixedTime(today);
  await page.goto(home + "?lang=en");
  await click('[data-mode="daily"]');
  assert.equal(await el('[data-mode="daily"]').getAttribute("aria-pressed"), "true");
  for (const selector of ["#journal", ".switcher", "#results"]) assert.ok(await el(selector).isHidden(), selector);
  const captureScreen = async (section, suffix) => {
    await page.evaluate(async () => { await document.fonts.ready; });
    await el(section).evaluate(root => root.scrollIntoView({block: "start", behavior: "instant"}));
    await checkLayout(suffix);
    await page.screenshot({path: join(tests, name + "-" + suffix + ".png"), animations: "disabled"});
  };
  await el("#terrain img[src]").evaluateAll(images => Promise.all(images.map(img => img.decode())));
  await captureScreen("#top", "daily");
  await click('#top [data-lang="ru"]');
  await captureScreen("#top", "daily-ru");
  await checkStar(".nav-github");
  assert.ok(await el("#daily-star").isHidden());
  await click('#top [data-lang="en"]');
  await click("#start");
  await section("terminal");
  const dailyTicket = await el("#dispatch-id").textContent();
  const slot = Number(dailyTicket.slice(4)) - 1;
  assert.ok(slot >= 0 && slot < cases.length);
  const {pair, night, id} = cases.find(item => item.id === tickets[slot]);
  assert.equal(await el("#active-ns").textContent(), pair.namespace);
  assert.ok(await el("#restart").isHidden());
  await click('#terminal [data-lang="ru"]');
  await submit("help");
  await captureScreen("#terminal", "daily-terminal-ru");
  assert.equal(await el("#daily-count").textContent(), "00");
  const [a, b] = night.evidence;
  await submit("k " + pair.commands[a].cmd);
  await checkLayout("daily Russian terminal");
  await page.reload();
  assert.equal(await el("#dispatch-id").textContent(), dailyTicket);
  assert.equal(await el("#daily-count").textContent(), "01");
  await openDashboard({checkout: "100%", worker: "840", rollout: "0%", ledger: "100%"}[pair.id]);
  assert.ok(await el("#monitor-service").isDisabled());
  assert.ok(await el("#monitor-night").isDisabled());
  await backToShell();
  await click('#terminal [data-lang="en"]');
  await submit("k " + pair.commands[b].cmd);
  const release = pair.id === "rollout" ? "rates" : pair.id;
  await submit(`helm upgrade ${release} ./chart --reuse-values --set ${settings[id]}`);
  await submit("k " + pair.commands[night.verify].cmd);
  await click('#terminal a[href="#monitoring"]');
  assert.match(await el("#monitor-verify").innerText(), /\+1 command/);
  assert.equal(await el("#daily-count").textContent(), "04");
  await click("#monitor-verify");
  await section("postmortem");
  assert.equal(await el("#daily-count").textContent(), "05");
  assert.ok(await el("#pm-star").isHidden());
  await click("#pm-next");
  await section("daily");
  assert.ok(await el("#results").isHidden());
  await checkStar("#daily-star", "Star on GitHub");
  await click("#daily-steps button:nth-child(3)");
  assert.match(await el("#daily-line").textContent(), /helm upgrade/);
  await click('#daily [data-lang="ru"]');
  await captureScreen("#daily", "daily-result-ru");
  await checkStar("#daily-star", "Поставить звезду на GitHub");
  if (mobile) {
    await page.setViewportSize({width: 320, height: 700});
    await captureScreen("#daily", "daily-compact");
    await page.setViewportSize(viewport);
  }
  await click('#daily [data-lang="en"]');
  await captureScreen("#daily", "daily-result");
  await page.reload();
  assert.equal(await el("#daily-score").textContent(), "100");
  await openScorecard("#daily-card");
  const cardImage = el("#card-image");
  await cardImage.evaluate(img => img.decode());
  await cardImage.screenshot({path: join(tests, name + "-daily-card.png")});
  assert.equal(await el("#card-download").getAttribute("download"),
    `kube-after-dark-daily-${today.toISOString().slice(0, 10)}-en.png`);
  await click("#card-preview form button");
  await click('#daily a[href="#top"]');
  await section("top");
  assert.equal(await el("#start").getAttribute("href"), "#daily");
  const yesterday = new Date(today.getTime() - 86400000).toISOString().slice(0, 10);
  await page.goto(home + "?lang=ru&mode=daily&day=" + yesterday + "&v=1");
  assert.ok(await el("#daily-strip .replay-note").isVisible());
  assert.ok(await el("#daily-strip .daily-clock").isHidden());
  assert.ok(await el(".day-mobile-streak").isHidden());
  await checkLayout("archived Daily");
  await click("#start");
  await submit("helm list");
  await page.reload();
  assert.equal(await el("#daily-count").textContent(), "01");
  assert.equal(await el("#phase-title").textContent(), "Архив Daily");
  await click("#daily-strip [data-today]");
  assert.ok(await el("#daily-strip .replay-note").isHidden());
  assert.equal(await el("#start").getAttribute("href"), "#daily");
  assert.equal(await el("#daily-count").textContent(), "05");
  await click('[data-mode="practice"]');
  assert.ok(await el("#results").isVisible());
  assert.ok(await el("#daily").isHidden());

  const locale = mobile ? "ru" : "en";
  await page.goto(home + "?lang=" + locale);
  await click('[data-mode="friend"]');
  assert.equal(await el('[data-mode="friend"]').getAttribute("aria-pressed"), "true");
  await checkLayout("friend hero");
  await click("#friend-invite");
  await el("#friend-setup[open]").waitFor();
  const invitation = async () => new URL(await el("#friend-url").inputValue());
  await el("#friend-case").selectOption("worker-2");
  assert.equal((await invitation()).searchParams.get("case"), "worker-2");
  for (const id of ["ledger-1", "ledger-2"]) {
    await el("#friend-case").selectOption(id);
    assert.equal((await invitation()).searchParams.get("case"), id);
    assert.equal(await el("#friend-caption").textContent(), (id === "ledger-1" ? "INC-007" : "INC-008") + " / payments / 05:28 UTC");
  }
  await el("#friend-case").selectOption("checkout-1");
  const initial = Number((await invitation()).searchParams.get("par"));
  await click("#friend-more");
  const invite = await invitation();
  assert.equal(invite.origin + invite.pathname, "https://escloseeysss.github.io/kube-after-dark/duel/checkout/");
  assert.deepEqual(Object.fromEntries(invite.searchParams), {
    mode: "friend", v: "1", case: "checkout-1", lang: locale,
    day: today.toISOString().slice(0, 10), par: String(initial + 1)
  });
  await checkLayout("friend setup");
  await click("#friend-play");
  await section("terminal");
  assert.equal(await el("#dispatch-id").textContent(), "INC-001");
  assert.equal(Number(await el("#daily-par").textContent()), initial + 1);

  await page.goto(home + "?" + invite.searchParams);
  assert.equal(await el("html").getAttribute("lang"), locale);
  await click("#start");
  await section("terminal");
  assert.equal(await el("#dispatch-id").textContent(), "INC-001");
  assert.equal(Number(await el("#daily-par").textContent()), initial + 1);
  assert.equal(await el("#daily-count").textContent(), "00");
  await submit("k describe svc checkout");
  await page.reload();
  assert.equal(await el("#daily-count").textContent(), "01");
  await submit("k get pods --show-labels");
  await submit("helm upgrade checkout ./chart --reuse-values --set " + settings["checkout-1"]);
  await submit("k logs deploy/gateway");
  await submit("metrics");
  await section("postmortem");
  assert.equal(await el("#daily-count").textContent(), "05");
  await click("#pm-next");
  await el("#daily #friend-verdict").waitFor();
  assert.equal(await el("#daily-score").textContent(), "100");
  await checkLayout("friend result");
  await openScorecard("#daily-card");
  assert.equal(await cardImage.evaluate(async img => { await img.decode(); return img.naturalWidth; }), 1200);
  await click("#card-preview form button");
  await click("#friend-reply");
  await el("#friend-setup[open]").waitFor();
  const reply = await invitation();
  assert.deepEqual(Object.fromEntries(reply.searchParams), {
    ...Object.fromEntries(invite.searchParams), par: "5", points: "100"
  });
  assert.equal(reply.hash, "");
  await checkLayout("friend reply");
  await click("#friend-close");
  await page.goto(home + "?" + reply.searchParams);
  await click("#start");
  await section("terminal");
  assert.equal(await el("#daily-count").textContent(), "00", "the scored rematch has its own progress");

  await page.goto(home + "?lang=" + locale);
  await click('[data-mode="interview"]');
  assert.equal(await el("#interview-face time").textContent(), "15:00");
  assert.ok(await el("#terminal").isHidden());
  await click("#interview-rules");
  await el("#guide[open]").waitFor();
  assert.match(await el("#guide").textContent(), /80/);
  await click("#guide form button");
  await captureScreen("#top", "interview");
  await click("#start");
  await section("terminal");
  const interviewTicket = await el("#dispatch-id").textContent();
  const task = cases.find(item => item.id === tickets[Number(interviewTicket.slice(4)) - 1]);
  assert.ok(task);
  assert.equal(await el("#interview-timer").textContent(), "15:00");
  await page.clock.setFixedTime(new Date(today.getTime() + 61000));
  await page.reload();
  assert.equal(await el("#interview-timer").textContent(), "13:59");
  assert.equal(await el("#dispatch-id").textContent(), interviewTicket);
  await click("#expand");
  assert.ok(await el("#interview-timer").isVisible());
  await click("#expand");
  const command = i => "k " + task.pair.commands[i].cmd;
  for (const clue of task.night.evidence) await submit(command(clue));
  const chart = task.pair.id === "rollout" ? "rates" : task.pair.id;
  await submit("helm upgrade " + chart + " ./chart --reuse-values --set " + settings[task.id]);
  await submit(command(task.night.verify));
  await click(".dispatch .monitor-link");
  await section("monitoring");
  assert.equal(await el("#iv-monitor time").textContent(), "13:59");
  assert.ok(await el("#monitor-service").isDisabled());
  await click("#monitor-verify");
  await section("interview");
  const bank = vm.runInNewContext(readFileSync(join(docs, "assets/interview-questions.js"), "utf8") + ";interviewQuestions", {pairs: cases.filter(c => c.id.endsWith("-1")).map(c => c.pair)});
  for (const question of bank[task.id]) {
    assert.equal(await el("#interview-question").textContent(), question.prompt[locale]);
    assert.ok(await el("#postmortem").isHidden());
    assert.ok(await el("#interview-confirm").isDisabled());
    await click('#interview-options label:has(input[value="' + question.correct + '"])');
    await checkLayout("interview question");
    await click("#interview-confirm");
  }
  assert.equal(await el("#interview-score").textContent(), "100");
  assert.ok(decodeURIComponent(await el("#interview-save").getAttribute("href")).includes(bank[task.id][1].why[locale]));
  await captureScreen("#interview", "interview-score");
  await click("#iv-postmortem");
  await section("postmortem");
  await click("#pm-next");
  await click("#interview-retry");
  assert.notEqual(await el("#dispatch-id").textContent(), interviewTicket);
  await click("#commands");
  await page.clock.setFixedTime(new Date(today.getTime() + 961000));
  await el("#interview-result").waitFor();
  assert.ok(await el("#remedy").isHidden());
  assert.equal(await el("#interview-score").textContent(), "0");
  await click("#iv-practice");
  await section("terminal");
  assert.equal(await el('[data-mode="practice"]').getAttribute("aria-pressed"), "true");
  await checkLayout("return from interview");
  await context.close();
  assert.deepEqual(errors, []);
  console.log(name + " passed all " + total + " incidents in practice and senior modes plus Daily, Duel and Interview offline");
}

const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  await play(browser, "desktop", { width: 1360, height: 825 });
  await play(browser, "mobile", { width: 390, height: 844 });
} finally {
  await browser.close();
}
