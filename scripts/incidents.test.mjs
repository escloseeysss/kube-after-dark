import {test} from "bun:test";
import assert from "node:assert/strict";
import {cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {runInNewContext} from "node:vm";

const root = join(import.meta.dir, "..");
const output = "docs/assets/community.js";
const cache = "incidents/cache.yaml";
const queue = "incidents/queue.yaml";

function project(name, check) {
  test(name, () => {
    const cwd = mkdtempSync(join(tmpdir(), "kad-incidents-"));
    try {
      const copy = file => cpSync(join(root, file), join(cwd, file), {recursive: true});
      for (const file of ["scripts", "docs/assets/shell.js", output]) copy(file);
      // Start at the published v1 roster even if later contributors add cache or queue.
      for (const id of ["report", "tls", "pipeline", "disk", "pager", "access"]) copy("incidents/" + id + ".yaml");

      const read = file => readFileSync(join(cwd, file), "utf8");
      const write = (file, data) => writeFileSync(join(cwd, file), data);
      const run = (...args) => Bun.spawnSync([process.execPath, "scripts/incidents.mjs", ...args], {cwd});
      function ok(...args) {
        const result = run(...args);
        assert.equal(result.exitCode, 0, result.stderr.toString());
      }
      function fail(pattern, ...args) {
        const result = run(...args);
        assert.equal(result.exitCode, 1, args.join(" "));
        assert.match(result.stderr.toString(), pattern);
      }
      check({ok, fail, read, write});
    } finally {
      rmSync(cwd, {recursive: true, force: true});
    }
  });
}

project("a new draft builds two playable nights without overwriting existing work", ({ok, fail, read, write}) => {
  const before = read(output);
  ok("--new", "cache");
  assert.equal(read(output), before);
  const draft = "# Work in progress\n" + read(cache);
  write(cache, draft);
  fail(/cache\.yaml already exists/, "--new", "cache");
  assert.equal(read(cache), draft);

  ok();
  ok("--check");
  const pairs = [];
  runInNewContext(read(output), {registerPair: pair => pairs.push(pair)});
  const pair = pairs.at(-1);
  assert.equal(pair.id, "cache");
  assert.equal(pair.extra.ticket, 21);
  assert.equal(pair.nights.length, 2);
  assert.notEqual(pair.nights[0].fix, pair.nights[1].fix);
  assert.ok(pair.commands.some(({cmd}) => cmd === "exec deploy/cache -- probe"));
});

project("--check detects stale generated code even with an intact source digest", ({ok, fail, read, write}) => {
  ok();
  ok("--check");
  const stale = read(output).replace("registerPair(", "ignoredPair(");
  write(output, stale);
  fail(/community\.js is stale/, "--check");
  assert.equal(read(output), stale);
});

project("invalid drafts identify the YAML field and leave the build unchanged", ({ok, fail, read, write}) => {
  ok("--new", "cache");
  const before = read(output);
  const draft = Bun.YAML.parse(read(cache));
  write(cache, Bun.YAML.stringify({...draft, docs: "https://redis.io/docs/"}, null, 2));
  fail(/cache\.yaml\.docs/);
  delete draft.nights[1].hint.ru;
  write(cache, Bun.YAML.stringify(draft, null, 2));
  fail(/cache\.yaml\.nights\[1\]\.hint\.ru .*missing field/);
  assert.equal(read(output), before);
});

project("--renumber resolves a ticket collision without changing comments or published IDs", ({ok, fail, read, write}) => {
  ok("--new", "cache");
  ok("--new", "queue");
  const first = read(cache);
  const incoming = "# Incoming pair\n" + read(queue).replace(/^ticket: 23$/m, "ticket: 21  # assigned locally");
  write(queue, incoming);
  fail(/Ticket 21 .*cache.*queue.*--renumber/);
  ok("--renumber", "queue");
  assert.equal(read(queue), incoming.replace("ticket: 21", "ticket: 23"));
  assert.equal(read(cache), first);
  ok("--check");

  const report = "incidents/report.yaml";
  const published = read(report);
  fail(/published pair.*report/, "--renumber", "report");
  assert.equal(read(report), published);
  write(report, published.replace(/^ticket: 9$/m, "ticket: 25"));
  fail(/report\.yaml .*published ticket 9/);
});

test("the loopback preview recompiles drafts, shows validation errors and only serves docs", async () => {
  const {serve} = await import("./incident-preview.mjs");
  let invalid = false;
  const server = serve(0, () => {
    if (invalid) throw new Error("cache.yaml.docs — test error");
    return "registerPair({id:'cache'});";
  });
  const get = (file, options) => fetch(new URL(file, server.url), options);
  try {
    const page = await get("/community/");
    assert.equal(page.status, 200);
    assert.match(await page.text(), /workshop\.js/);
    const bundle = await get("/assets/community.js");
    assert.equal(bundle.headers.get("cache-control"), "no-store");
    assert.match(await bundle.text(), /id:'cache'/);
    invalid = true;
    const error = await (await get("/assets/community.js")).text();
    assert.match(error, /cache\.yaml\.docs/);
    assert.doesNotMatch(error, /registerPair/);
    const redirect = await get("/?lang=ru", {redirect:"manual"});
    assert.equal(redirect.status, 302);
    assert.match(redirect.headers.get("location"), /\/community\/\?lang=ru$/);
    invalid = false;
    assert.match(await (await get("/assets/community.js")).text(), /id:'cache'/);
    assert.equal((await get("/incidents/report.yaml")).status, 404);
    assert.equal((await get("/..%2Fpackage.json")).status, 404);
    assert.equal((await get("/", {method:"POST"})).status, 405);
  } finally {
    server.stop(true);
  }
});
