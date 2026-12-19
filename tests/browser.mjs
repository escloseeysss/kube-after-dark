import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import vm from "node:vm";
import { chromium } from "playwright-core";

const tests = fileURLToPath(new URL(".", import.meta.url));
const docs = join(tests, "../docs");
const cases = [];
for (const name of ["checkout", "worker", "rollout"]) {
  const script = readFileSync(join(docs, "cases", name + ".js"), "utf8");
  vm.runInNewContext(script, {
    registerPair(pair) {
      for (const night of pair.nights) cases.push({ pair, night });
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
  const action = (area, key) => `#${area} [data-action="${key}"]`;
  const lastOutput = () => el("#screen pre").last().textContent();

  async function checkLayout(stage) {
    const overflow = await page.evaluate(() => {
      const root = document.documentElement;
      return root.scrollWidth - root.clientWidth;
    });
    assert.ok(overflow <= 1, `${name} ${stage} overflows by ${overflow}px`);
    assert.deepEqual(errors, []);
  }

  await page.goto(pathToFileURL(join(docs, "index.html")).href);
  await el("#title").waitFor();
  await page.evaluate(async () => { await document.fonts.ready; });
  assert.equal(await el("#title").textContent(), cases[0].pair.title.en);
  await checkLayout("initial");
  await page.screenshot({path: join(tests, name + ".png"), fullPage: true, animations: "disabled"});

  let lang = "en";
  for (const [index, { pair, night }] of cases.entries()) {
    if (index) {
      await click("#picker");
      await click(action("dialog", "go-" + index));
      await el("#dialog").waitFor({state: "hidden"});
      await el("#prompt").waitFor();
    }
    assert.equal(await el("#title").textContent(), pair.title[lang]);
    assert.equal(await lastOutput(), night.outputs[0]);
    const [first, second] = night.evidence;
    if (mobile) {
      await click(action("play", "check-" + first));
    } else {
      const line = el("#prompt #line");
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
    await click("#language");
    lang = lang === "en" ? "ru" : "en";
    assert.equal(await el("#title").textContent(), pair.title[lang]);
    assert.equal(await lastOutput(), night.outputs[first]);
    await click(action("play", "check-" + second));
    assert.equal(await lastOutput(), night.outputs[second]);
    await checkLayout(pair.id + " evidence");

    await click(action("play", "fix"));
    const wrong = action("dialog", "apply-" + ((night.fix + 1) % pair.fixes.length));
    await click(wrong);
    assert.ok(await el("#dialog").isVisible());
    assert.ok(await el(wrong).isDisabled());
    await checkLayout(pair.id + " feedback");
    await click(action("dialog", "apply-" + night.fix));
    await el("#dialog").waitFor({state: "hidden"});
    await click(`#play .primary[data-action="check-${night.verify}"]`);
    assert.equal(await lastOutput(), night.recovered);
    assert.equal(await el("#play #stage").textContent(), lang === "en" ? "Postmortem" : "Разбор");
    assert.equal(await el("#play a[href]").getAttribute("href"), night.docs);
    await checkLayout(pair.id + " postmortem");

    if (index % 2 === 1) {
      await click(action("play", "diff"));
      await el("#dialog").waitFor();
      await checkLayout(pair.id + " comparison");
      await click("#close");
    }
  }
  assert.equal(await el("#picker b").textContent(), "6/6");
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
