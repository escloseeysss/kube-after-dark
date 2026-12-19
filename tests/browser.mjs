import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import vm from "node:vm";
import { chromium } from "playwright-core";

const tests = fileURLToPath(new URL(".", import.meta.url));
const docs = join(tests, "../docs");
const home = pathToFileURL(join(docs, "index.html")).href;
const cases = [];
for (const name of ["checkout", "worker", "rollout"]) {
  const script = readFileSync(join(docs, "assets", "cases", name + ".js"), "utf8");
  vm.runInNewContext(script, {
    registerPair(pair) {
      for (const [index, night] of pair.nights.entries()) {
        cases.push({ pair, night, id: pair.id + "-" + (index + 1) });
      }
    }
  });
}
assert.equal(cases.length, 6);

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
  context.on("weberror", event => errors.push(event.error().message));
  context.setDefaultTimeout(5000);
  const page = await context.newPage();
  const el = selector => page.locator(selector);
  const click = selector => mobile ? el(selector).tap() : el(selector).click();
  const section = (id, tab = page) => tab.waitForURL(url => url.hash.split("/")[0] === "#" + id);
  const lastOutput = () => el("#console-log pre").last().textContent();
  const journalAction = "#entries .event-body:not([hidden]) a.cta";

  async function checkLayout(stage) {
    const overflow = await page.evaluate(() => {
      const root = document.documentElement;
      return root.scrollWidth - root.clientWidth;
    });
    assert.ok(overflow <= 1, `${name} ${stage} overflows by ${overflow}px`);
    assert.deepEqual(errors, []);
  }

  async function openDashboard(expected) {
    await click('#terminal a[href="#monitoring"]');
    await section("monitoring");
    await el("#grafana-view").waitFor();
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
    await el("#monitor-night").selectOption("1");
    await el("#monitor-service").selectOption("0");
    await backToShell();
    assert.equal(await el("#clue-count").textContent(), "0/2");
    assert.equal(await lastOutput(), cases[0].night.outputs[0]);
  }

  await page.goto(home + "?lang=en");
  await el("#title").waitFor();
  await page.evaluate(async () => { await document.fonts.ready; });
  assert.equal(await el("html").getAttribute("lang"), "en");
  assert.equal(await el("#start span").textContent(), "Start shift");
  await checkLayout("hero");
  await el("#terrain img.active").evaluate(img => img.decode());
  assert.equal(await page.evaluate(() => document.getAnimations().length), 0, "reduced motion");
  await page.screenshot({path: join(tests, name + ".png"), animations: "disabled"});
  await el("#signal-seek").press("Home");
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
    assert.equal(await el("#active-ns").textContent(), pair.namespace);
    assert.equal(await lastOutput(), night.outputs[0]);
    const [first, second] = night.evidence;
    if (index === 0) {
      await checkMonitoring();
      await el("#command").fill("k get");
      assert.equal(await el("#command-options .candidate").count(), 2);
      await click("#candidate-1");
      assert.equal(await el("#command").inputValue(), "kubectl get pods -L app");
      assert.equal(await el("#clue-count").textContent(), "0/2");
      await el("#command").fill("");
    }
    if (mobile) {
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

    await click("#choose-fix");
    const wrongIndex = (night.fix + 1) % pair.fixes.length;
    const wrong = `#remedy [data-fix="${wrongIndex}"]`;
    await click(wrong);
    assert.ok(await el("#remedy").isVisible());
    assert.ok(await el(wrong).isDisabled());
    assert.equal(await el(".wrong-choice").textContent(), night.feedback[wrongIndex][lang]);
    await checkLayout(id + " feedback");
    await click(`#remedy [data-fix="${night.fix}"]`);
    await el("#remedy").waitFor({state: "hidden"});
    if (index === 1) {
      await page.reload();
      assert.equal(await el("#dispatch-id").textContent(), "INC-004");
      assert.equal(await el("#clue-count").textContent(), "2/2");
      assert.ok(await el("#verify-command").isVisible());
      assert.equal(await el("#result-count").textContent(), "1/6");
      assert.equal(await el("#result-total").textContent(), "80");
    }
    assert.ok(await el("#postmortem").isHidden());
    await click("#verify-command");
    await section("postmortem");
    assert.equal(await lastOutput(), night.recovered);
    assert.equal(await el("#postmortem").getAttribute("data-shift"), id);
    assert.equal(await el("#pm-cause").textContent(), night.cause[lang]);
    assert.equal(await el("#pm-docs").getAttribute("href"), night.docs);
    const moment = '#pm-readout [aria-hidden="false"] code';
    assert.equal(await el(moment).textContent(), "kubectl " + pair.commands[night.verify].cmd);
    await click('#pm-track input[value="1"]');
    assert.equal(await el(moment).textContent(), "kubectl " + pair.commands[first].cmd);
    await el('#pm-track input:checked').press("ArrowRight");
    assert.equal(await el(moment).textContent(), "kubectl " + pair.commands[second].cmd);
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
    await click("#pm-next");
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
  assert.equal(await el("#result-count").textContent(), "6/6");
  assert.equal(await el("#result-total").textContent(), "480");
  await checkLayout("summary");
  await openScorecard();
  const dimensions = await el("#card-image").evaluate(async img => {
    await img.decode();
    return [img.naturalWidth, img.naturalHeight];
  });
  assert.deepEqual(dimensions, [1200, 630]);
  const [png] = await Promise.all([page.waitForEvent("download"), click("#card-download")]);
  assert.equal(png.suggestedFilename(), "kube-after-dark-480-en.png");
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
  assert.equal(await el("#result-count").textContent(), "0/6");
  const settings = {
    "checkout-1": "service.selector.app=checkout", "checkout-2": "service.targetPort=8080",
    "worker-1": "batchSize=8", "worker-2": "startupProbe.budgetSeconds=90",
    "rollout-1": "quota.cpu=8", "rollout-2": "nodePool.size=4"
  };
  const signals = {checkout: "checkout_http_503_percent", worker: "invoice_queue_depth", rollout: "rates_fresh_quotes_percent"};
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
      await submit(fromLogs ? `loki {app="${release}"}` : "k " + pair.commands[check].cmd);
    }
    await submit(`helm upgrade ${release} ./chart --reuse-values --set ${settings[id]}`);
    assert.equal(await el("#terminal").getAttribute("data-phase"), "verify");
    assert.ok(await el("#verify-command").isHidden());
    const cluster = pair.id === "checkout" ? 'loki {app="gateway"} |= "201"' : "k " + pair.commands[night.verify].cmd;
    const metric = index % 2 ? "metrics" : `promql avg(${signals[pair.id]})`;
    const [first, second] = index % 2 ? [metric, cluster] : [cluster, metric];
    await submit(first);
    if (index < 2) await page.reload();
    await openDashboard({checkout: "0%", worker: "12", rollout: "100%"}[pair.id]);
    await page.reload();
    await el("#grafana-view").waitFor();
    await backToShell();
    assert.equal(await el("#terminal").getAttribute("data-phase"), "verify");
    assert.equal(await el('[data-mode="senior"]').getAttribute("aria-pressed"), "true");
    assert.equal(await el("#senior-stages .passed").count(), 3);
    assert.ok(await el("#postmortem").isHidden());
    await checkLayout("senior " + id + " verification");
    await submit(second);
    await section("postmortem");
    assert.equal(await el("#pm-cause").textContent(), night.cause[lang]);
    await checkLayout("senior " + id + " postmortem");
    await click(index === cases.length - 1 ? "#pm-next" : "#pm-results");
    await section("results");
  }
  await page.reload();
  assert.equal(await el("#result-count").textContent(), "6/6");
  assert.equal(await el("#result-total").textContent(), "600");
  await checkLayout("senior summary");
  assert.equal(await el("#result-hints").textContent(), "12");
  await openScorecard();
  assert.match(await el("#card-download").getAttribute("download"), /^kube-after-dark-senior-600-/);
  assert.equal(await el("#card-image").evaluate(async img => { await img.decode(); return img.naturalWidth; }), 1200);
  await click("#card-preview form button");
  await changeMode("practice");
  assert.equal(await el("#result-count").textContent(), "6/6");
  assert.equal(await el("#result-total").textContent(), "480");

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
  assert.equal(await el("#result-count").textContent(), "0/6");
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

  // Keep one UTC assignment even if the test spans midnight.
  const today = new Date();
  await page.clock.setFixedTime(today);
  await page.goto(home + "?lang=en");
  await click('[data-mode="daily"]');
  assert.equal(await el('[data-mode="daily"]').getAttribute("aria-pressed"), "true");
  for (const selector of ["#journal", ".switcher", "#results"]) assert.ok(await el(selector).isHidden(), selector);
  const captureDaily = async (section, suffix) => {
    await page.evaluate(async () => { await document.fonts.ready; });
    await el(section).evaluate(root => root.scrollIntoView({block: "start", behavior: "instant"}));
    await checkLayout(suffix);
    await page.screenshot({path: join(tests, name + "-" + suffix + ".png"), animations: "disabled"});
  };
  await el("#terrain img[src]").evaluateAll(images => Promise.all(images.map(img => img.decode())));
  await captureDaily("#top", "daily");
  await click('#top [data-lang="ru"]');
  await captureDaily("#top", "daily-ru");
  await click('#top [data-lang="en"]');
  await click("#start");
  await section("terminal");
  const dailyTicket = await el("#dispatch-id").textContent();
  const slot = Number(dailyTicket.slice(4)) - 1;
  assert.ok(slot >= 0 && slot < cases.length);
  const {pair, night, id} = cases[(slot % 3) * 2 + Math.floor(slot / 3)];
  assert.equal(await el("#active-ns").textContent(), pair.namespace);
  assert.ok(await el("#restart").isHidden());
  await click('#terminal [data-lang="ru"]');
  await submit("help");
  await captureDaily("#terminal", "daily-terminal-ru");
  assert.equal(await el("#daily-count").textContent(), "00");
  const [a, b] = night.evidence;
  await submit("k " + pair.commands[a].cmd);
  await checkLayout("daily Russian terminal");
  await page.reload();
  assert.equal(await el("#dispatch-id").textContent(), dailyTicket);
  assert.equal(await el("#daily-count").textContent(), "01");
  await openDashboard({checkout: "100%", worker: "840", rollout: "0%"}[pair.id]);
  assert.ok(await el("#monitor-service").isDisabled());
  assert.ok(await el("#monitor-night").isDisabled());
  await backToShell();
  await click('#terminal [data-lang="en"]');
  await submit("k " + pair.commands[b].cmd);
  const release = pair.id === "rollout" ? "rates" : pair.id;
  await submit(`helm upgrade ${release} ./chart --reuse-values --set ${settings[id]}`);
  await submit("k " + pair.commands[night.verify].cmd);
  await submit("metrics");
  await section("postmortem");
  assert.equal(await el("#daily-count").textContent(), "05");
  await click("#pm-next");
  await section("daily");
  assert.ok(await el("#results").isHidden());
  await click("#daily-steps button:nth-child(3)");
  assert.match(await el("#daily-line").textContent(), /helm upgrade/);
  await click('#daily [data-lang="ru"]');
  await captureDaily("#daily", "daily-result-ru");
  if (mobile) {
    await page.setViewportSize({width: 320, height: 700});
    await captureDaily("#daily", "daily-compact");
    await page.setViewportSize(viewport);
  }
  await click('#daily [data-lang="en"]');
  await captureDaily("#daily", "daily-result");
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
  await click('[data-mode="practice"]');
  assert.ok(await el("#results").isVisible());
  assert.ok(await el("#daily").isHidden());
  await context.close();
  assert.deepEqual(errors, []);
  console.log(name + " passed all six incidents in practice and senior modes plus Daily Challenge offline");
}

const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  await play(browser, "desktop", { width: 1360, height: 825 });
  await play(browser, "mobile", { width: 390, height: 844 });
} finally {
  await browser.close();
}
