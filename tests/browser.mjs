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
    if (!/^(file|data):/.test(request.url())) errors.push(request.url());
  });
  const page = await context.newPage();
  page.on("pageerror", error => errors.push(error.message));
  page.setDefaultTimeout(5000);
  const el = selector => page.locator(selector);
  const click = selector => mobile ? el(selector).tap() : el(selector).click();
  const lastOutput = () => el("#console-log pre").last().textContent();

  async function checkLayout(stage) {
    const overflow = await page.evaluate(() => {
      const root = document.documentElement;
      return root.scrollWidth - root.clientWidth;
    });
    assert.ok(overflow <= 1, `${name} ${stage} overflows by ${overflow}px`);
    assert.deepEqual(errors, []);
  }

  await page.goto(home + "?lang=en");
  await el("#title").waitFor();
  await page.evaluate(async () => { await document.fonts.ready; });
  assert.equal(await el("html").getAttribute("lang"), "en");
  assert.equal(await el("#start span").textContent(), "Start shift");
  await checkLayout("hero");
  await page.screenshot({path: join(tests, name + ".png"), animations: "disabled"});

  if (mobile) {
    await click("#top a[href='#journal']");
    await page.waitForURL(/#journal$/);
    await checkLayout("journal");
    await click("#entries .event-body:not([hidden]) a.cta");
  } else {
    await click("#start");
  }

  let lang = "en";
  for (const [index, { pair, night, id }] of cases.entries()) {
    await page.waitForURL(/#terminal$/);
    assert.equal(await el("#active-ns").textContent(), pair.namespace);
    assert.equal(await lastOutput(), night.outputs[0]);
    const [first, second] = night.evidence;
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
    assert.ok(await el("#postmortem").isHidden());
    await click("#verify-command");
    await page.waitForURL(/#postmortem$/);
    assert.equal(await lastOutput(), night.recovered);
    assert.equal(await el("#postmortem").getAttribute("data-shift"), id);
    assert.equal(await el("#pm-cause").textContent(), night.cause[lang]);
    assert.equal(await el("#pm-docs").getAttribute("href"), night.docs);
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
  }
  await page.waitForURL(/#results$/);
  assert.equal(await el("#result-count").textContent(), "6/6");
  assert.equal(await el("#result-total").textContent(), "480");
  await checkLayout("summary");

  await page.goto(home + "?lang=ru#worker-2");
  await page.waitForURL(/#terminal$/);
  assert.equal(await el("html").getAttribute("lang"), "ru");
  assert.equal(await el("#dispatch-id").textContent(), "INC-005");
  assert.equal(await el("#active-ns").textContent(), "jobs");
  await checkLayout("legacy link");
  await context.close();
  assert.deepEqual(errors, []);
  console.log(name + " passed all six incidents offline");
}

const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  await play(browser, "desktop", { width: 1360, height: 825 });
  await play(browser, "mobile", { width: 390, height: 844 });
} finally {
  await browser.close();
}
