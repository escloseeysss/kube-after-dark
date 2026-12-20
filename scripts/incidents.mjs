import {readFileSync, readdirSync, writeFileSync} from "node:fs";
import {strict as assert} from "node:assert";
import vm from "node:vm";
import {createHash} from "node:crypto";
import {validateDocs, validatePresentation} from "./incident-validation.cjs";

const shell = vm.runInNewContext(readFileSync("docs/assets/shell.js", "utf8") + "\n;({lookupCommand, diagnosticForms})");
const newId = /^[a-z][a-z0-9]{1,10}$/;
const reserved = new Set(["checkout", "worker", "rollout", "ledger", "rates", "gateway", "rabbit", "postgres", "constructor"]);
// These tickets are part of v1 links and saved shifts.
const published = ["report", "tls", "pipeline", "disk", "pager", "access"];
const ticketAt = i => 9 + 2 * i;
const output = "docs/assets/community.js";
const field = (path, value, pattern, message) =>
  assert(typeof value === "string" && pattern.test(value), path + " — " + message);
function schema(obj, path, strings, translations, other = []) {
  const fields = [...strings, ...translations, ...other];
  assert(obj && typeof obj === "object" && !Array.isArray(obj), path + " — expected a mapping");
  for (const name of fields) assert(Object.hasOwn(obj, name), path + "." + name + " — missing field");
  for (const name of Object.keys(obj)) assert(fields.includes(name), path + "." + name + " — unexpected field");
  for (const name of strings) {
    field(path + "." + name, obj[name], /^(?!\s*$)[^<>\x00-\x09\x0b-\x1f]{1,420}$/, "expected plain text");
  }
  for (const key of translations) schema(obj[key], path + "." + key, ["en", "ru"], []);
}
function validate(data, file) {
  schema(data, file, ["id","namespace","time","severity","terrain","tag","fail","pass","docs"],
    ["title","alert","metric","restored","decoy","feedback","scale"], ["ticket","nights"]);
  const {id, ticket, nights} = data;
  assert(newId.test(id) && !reserved.has(id) && file === id + ".yaml", file + ".id — invalid or reserved ID");
  assert(Number.isSafeInteger(ticket) && ticket >= 9 && ticket <= 997 && ticket % 2, file + ".ticket — expected an odd number between 9 and 997");
  field(file + ".namespace", data.namespace, /^[a-z][a-z0-9-]{0,18}[a-z0-9]$/, "invalid namespace");
  field(file + ".time", data.time, /^(?:0[1-9]|1\d|2[0-2]):[0-5]\d$/, "use HH:MM between 01:00 and 22:59 UTC");
  field(file + ".tag", data.tag, /^[A-Za-z0-9-]{2,12}$/, "invalid short label");
  field(file + ".severity", data.severity, /^SEV[12]$/, "use SEV1 or SEV2");
  field(file + ".terrain", data.terrain, /^(worker|ledger|rollout|checkout)$/, "unknown terrain");
  validateDocs(data.docs, file + ".docs");
  assert(data.fail !== data.pass, file + ".pass — must differ from fail");
  assert(Array.isArray(nights) && nights.length === 2, file + ".nights — expected two nights");
  for (const [index, night] of nights.entries()) {
    const path = file + ".nights[" + index + "]";
    assert(night && typeof night === "object", path + " — expected a mapping");
    night.after ??= night.healthy;
    schema(night, path, ["after","cmd","healthy","fault","log","recoveryLog","signal","key","broken","desired"],
      ["label","fix","clue","impact","headline","cause","prevent","hint"]);
    field(path + ".cmd", night.cmd, /^(?:(?:describe|get) [a-z]+ [a-z0-9-]+|get jobs|logs (?:deploy|job)\/[a-z0-9-]+)$/, "unsupported diagnostic");
    assert(night.cmd !== "logs deploy/" + id, path + ".cmd — service logs are already included");
    assert(night.healthy.trimEnd() !== night.fault.trimEnd(), path + ".fault — must differ from healthy");
    field(path + ".signal", night.signal, /^[a-z][a-z_]{1,30}$/, "invalid metric suffix");
    field(path + ".key", night.key, /^[a-zA-Z]\w*\.[a-zA-Z]\w*$/, "expected section.field");
    for (const name of ["broken", "desired"]) field(path, night[name], /^[a-zA-Z0-9./_-]{1,36}$/, "expected a Helm scalar string");
    assert(night.broken !== night.desired, path + ".desired — must differ from broken");
    assert(!night.log.includes("\n"), path + ".log — expected a single line");
    field(path + ".recoveryLog", night.recoveryLog, /^[^\n]{1,62}(?:\n[^\n]{1,62})?$/, "expected one or two recovery events");
    assert(!/\bPASS\b/.test(night.recoveryLog) && !night.recoveryLog.includes(data.pass),
      path + ".recoveryLog — keep the probe result out of service logs");
    assert(!["failure_percent","ready_replicas"].includes(night.signal), path + ".signal — reserved metric");
    assert(!["image","replicaCount","constructor"].includes(night.key.split(".")[0]), path + ".key — reserved chart key");
  }
  for (const key of ["cmd","signal","log","key"]) assert(nights[0][key] !== nights[1][key], file + ".nights[1]." + key + " — must differ from the first night");
  validatePresentation(data, file);
}
function build(data) {
  const {id, namespace, title, alert, time, severity, ticket, terrain, tag, nights, restored} = data;
  const tr = (en, ru) => ({en, ru});
  const offset = Math.floor(ticket / 2) % 3;
  const order = [0, 1, 2].map(i => (i + offset) % 3);
  const commands = [
    {cmd:"get pods", label:tr("Pod health","Состояние подов")},
    ...nights.map(({cmd, label}) => ({cmd, label})),
    {cmd:"logs deploy/" + id, label:tr("Service logs","Логи сервиса")},
    {cmd:"exec deploy/" + id + " -- probe", label:tr("End-to-end probe","Сквозная проба")},
    {cmd:"get events", label:tr("Recent events","События")}
  ];
  const pair = {id, namespace, commands};
  for (const [i, {cmd}] of commands.entries()) {
    for (const form of shell.diagnosticForms(pair, cmd)) {
      assert.equal(shell.lookupCommand(pair, form), i, id + " — conflicting command " + form);
    }
  }
  const pods = ["NAME                         READY   STATUS    RESTARTS   AGE",
    ...["x8kd7","s9rbt"].map(s => (id + "-859f79fb-" + s).padEnd(29) + "1/1     Running   0          5m")].join("\n");
  const events = "LAST SEEN   TYPE     REASON              OBJECT\n5m          Normal   ScalingReplicaSet   deployment/" + id +
    "\n5m          Normal   Started             pod/" + id + "-859f79fb-x8kd7";
  const probe = (body, ok) => ["probe=" + id + " namespace=" + namespace, body, ok ? "PASS" : "FAIL"].join("\n");
  const reading = (item, failed) => {
    const value = failed ? item.fault : item.healthy;
    return value.trimEnd().split("\n").length < 3 ? "# " + item.cmd + "\n" + value : value;
  };
  const fixes = [...nights.map(n => n.fix), data.decoy];
  // Senior and older Practice attempts use this slot for a replica change.
  const scale = {index:order.indexOf(2), feedback:data.scale,
    fix:tr("Double the replicas of " + id + ".", "Удвоить число реплик " + id + ".")};
  for (const lang of ["en", "ru"]) {
    assert(data.decoy[lang] !== scale.fix[lang], id + ".yaml.decoy." + lang + " — avoid the Senior scaling command");
  }
  const changedAt = new Date(Date.parse("2026-12-19T" + time + ":00Z") + 60000).toISOString().slice(11, 16);
  const samples = Array(19).fill(0).concat([[20,45,70,100,100],[100,100,100,100,100],[10,30,80,96,100]][offset]);
  const settings = nights.map(({key,broken,desired}) => ({key,broken,desired}));
  return {
    id, namespace, title, alert, time, severity,
    metric:{label:data.metric, value:"100%", normal:"0%", samples},
    commands, fixes:order.map(i => fixes[i]),
    nights:nights.map((n, index) => {
      const log = time + ":00 INFO replica ready\n" + time + ":03 WARN probe failed\n" + time + ":04 ERROR " + n.log;
      const outputs = [pods, ...nights.map((m, i) => reading(m, i === index)), log, probe(data.fail, false), events];
      const recoveryLog = n.recoveryLog.split("\n").map((line, i) => changedAt + ":0" + (i + 1) + " INFO " + line).join("\n");
      const feedback = order.map(i => i === index ? null : i === 2 ? data.feedback : tr(
        "Already set to " + nights[i].desired + ". " + n.impact.en, "Уже задано " + nights[i].desired + ". " + n.impact.ru));
      return {outputs, evidence:[index + 1, 3], hint:n.hint, fix:order.indexOf(index), feedback,
        verify:4, recovered:probe(data.pass, true), recoveryLog, cause:n.cause, prevent:n.prevent, docs:data.docs,
        report:{headline:n.headline, evidence:{[index + 1]:n.clue, 3:n.impact}, restored}};
    }),
    extra:{ticket, terrain, tag, settings, order, scale, after:nights.map(n => n.after), signals:nights.map(n => n.signal)}
  };
}

function parse(file, raw) {
  assert(raw.length < 32768, file + " — file too large");
  let data;
  try { data = Bun.YAML.parse(raw); }
  catch (error) { throw new Error(file + " — " + error.message); }
  validate(data, file);
  return data;
}

function loadSources() {
  const files = readdirSync("incidents").filter(name => name.endsWith(".yaml")).sort();
  return new Map(files.map(file => [file, readFileSync("incidents/" + file, "utf8")]));
}

function compile(sources) {
  const hash = createHash("sha256").update(readFileSync(import.meta.filename))
    .update(readFileSync(new URL("incident-validation.cjs", import.meta.url)));
  const records = [...sources].map(([file, raw]) => {
    hash.update(file).update(raw);
    return parse(file, raw);
  }).sort((a,b) => a.ticket - b.ticket);
  for (const [i, id] of published.entries()) {
    assert(records.some(r => r.id === id && r.ticket === ticketAt(i)),
      id + ".yaml — keep published ticket " + ticketAt(i));
  }
  const decoys = {en: new Map(), ru: new Map()};
  for (const [i, record] of records.entries()) {
    const {id, ticket} = record;
    const previous = records[i - 1];
    if (previous?.ticket === ticket) {
      throw new Error("Ticket " + ticket + " belongs to both " + previous.id + " and " + id +
        ". Run bun run incidents --renumber <your-new-id> for the incoming file only.");
    }
    assert(ticket === ticketAt(i), id + ".yaml.ticket — expected " + ticketAt(i) + ", found " + ticket);
    for (const [lang, seen] of Object.entries(decoys)) {
      const value = record.decoy[lang];
      assert(!seen.has(value), id + ".yaml.decoy." + lang + " — already used in " + seen.get(value) + ".yaml");
      seen.set(value, id);
    }
  }
  const banner = "// Generated by bun run incidents. Source digest " + hash.digest("hex") + "\n";
  const code = banner + records.map(data => "registerPair(" + JSON.stringify(build(data), null, 2) + ");\n").join("");
  return {records, code};
}

function renumber(sources, id) {
  const file = id + ".yaml";
  assert(sources.has(file), "No such pair: " + id);
  assert(!published.includes(id), "Cannot renumber a published pair: " + id);
  const raw = sources.get(file);
  const current = parse(file, raw);
  const others = new Map(sources);
  others.delete(file);
  const {records} = compile(others);
  const ticket = ticketAt(records.length);
  assert(current.ticket !== ticket, file + " already uses ticket " + ticket);
  // Keep the contributor's YAML comments, quoting and line breaks.
  const updated = raw.replace(/^(ticket:[ \t]*)\d+([ \t]*(?:#.*)?)$/m, (_, prefix, note) => prefix + ticket + note);
  assert.deepEqual(parse(file, updated), {...current, ticket}, "Edit the top-level ticket in " + file + " to " + ticket);
  sources.set(file, updated);
  const result = compile(sources);
  writeFileSync("incidents/" + file, updated);
  console.log(file + " — ticket " + current.ticket + " → " + ticket);
  return result;
}

function starter(example, id, ticket) {
  assert(newId.test(id) && !reserved.has(id), "Use a service ID of 2–11 lowercase letters or digits, starting with a letter.");
  const nights = example.nights.map(({after, ...night}) => after === night.healthy ? night : {...night, after});
  return {...example, id, ticket, nights,
    title: {en: "Missing " + id + " report", ru: "Нет отчёта " + id},
    decoy: {en: "Raise the retry limit on the " + id + " export Job.",
      ru: "Увеличить лимит повторов Job экспорта " + id + "."}};
}

function links(base, id) {
  console.log("Workshop  " + base + "/community/?pair=" + id + "&lang=en");
  for (const night of [1, 2]) console.log("Night " + night + "   " + base + "/?lang=en#" + id + "-" + night);
}

async function main() {
  const [action, id, extra] = process.argv.slice(2);
  assert(!extra && [undefined, "--new", "--renumber", "--check", "--preview"].includes(action),
    "Use bun run incidents [--new <id> | --renumber <id> | --check] or bun run preview [id]");
  if (action === "--new" || action === "--renumber") assert(id, "Supply a service ID after " + action);
  if (action === "--check") assert(!id, "Use bun run incidents --check");
  const port = Number(action === "--check" ? 8080 : process.env.PORT || 8080);
  assert(Number.isInteger(port) && port >= 1 && port <= 65535, "Use a port between 1 and 65535.");
  const base = "http://127.0.0.1:" + port;
  if (action === "--preview") {
    const {serve} = await import("./incident-preview.mjs");
    const sources = loadSources();
    let selected = id;
    if (!selected) {
      try { selected = compile(sources).records.at(-1).id; }
      catch { selected = "report"; } // Let the workshop show the validator error.
    }
    assert(sources.has(selected + ".yaml"), "Unknown pair. Run bun run incidents --new <id> first.");
    serve(port, () => compile(loadSources()).code);
    links(base, selected);
    return;
  }
  const sources = loadSources();
  const {records, code} = action === "--renumber" ? renumber(sources, id) : compile(sources);
  if (action === "--new") {
    const path = "incidents/" + id + ".yaml";
    const data = starter(records[0], id, ticketAt(records.length));
    const raw = "# Replace the CronJob example in both languages. Run bun run preview " + id + ".\n" +
      Bun.YAML.stringify(data, null, 2) + "\n";
    assert(!sources.has(id + ".yaml"), path + " already exists. Use bun run preview " + id);
    sources.set(id + ".yaml", raw);
    compile(sources);
    writeFileSync(path, raw, {flag:"wx"});
    console.log("Created " + path + " from the CronJob example. Edit it, then preview without changing the published game:");
    console.log("bun run preview " + id);
    return;
  }
  if (action === "--check") {
    assert(readFileSync(output, "utf8") === code, output + " is stale. Run bun run incidents and include the generated file.");
  } else {
    writeFileSync(output, code);
  }
  console.log(records.length + " pairs validated");
  if (action !== "--check") {
    const selected = id || records.at(-1).id;
    console.log("Start the local server with bun run preview " + selected);
    links(base, selected);
  }
}

try { await main(); }
catch (error) {
  console.error("Incidents: " + error.message);
  process.exitCode = 1;
}
