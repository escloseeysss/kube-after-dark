import {readFileSync, readdirSync, writeFileSync} from "node:fs";
import {strict as assert} from "node:assert";
import vm from "node:vm";
import {createHash} from "node:crypto";

const shell = vm.runInNewContext(readFileSync("docs/assets/shell.js", "utf8") + "\n;({lookupCommand, diagnosticForms})");
const newId = /^[a-z][a-z0-9]{1,10}$/;
const reserved = new Set(["checkout", "worker", "rollout", "ledger", "rates", "gateway", "rabbit", "postgres", "constructor"]);
const names = readdirSync("incidents").filter(name => name.endsWith(".yaml")).sort();
const hash = createHash("sha256").update(readFileSync(import.meta.filename));
const output = "docs/assets/community.js";
const field = (path, value, pattern, message) =>
  assert(typeof value === "string" && pattern.test(value), path + " — " + message);
function schema(obj, path, strings, translations, other = []) {
  const fields = [...strings, ...translations, ...other];
  assert.deepEqual(Object.keys(obj).sort(), fields.sort(), path + " — unexpected or missing fields");
  for (const name of strings) {
    field(path + "." + name, obj[name], /^(?!\s*$)[^<>\x00-\x09\x0b-\x1f]{1,420}$/, "expected plain text");
  }
  for (const key of translations) schema(obj[key], path + "." + key, ["en", "ru"], []);
}
function validate(data, file) {
  schema(data, file, ["id","namespace","time","severity","terrain","tag","fail","pass","docs"],
    ["title","alert","metric","restored","scale"], ["ticket","nights"]);
  const {id, ticket, nights} = data;
  assert(newId.test(id) && !reserved.has(id) && file === id + ".yaml", file + " — invalid or reserved ID");
  assert(Number.isSafeInteger(ticket) && ticket >= 9 && ticket <= 997 && ticket % 2, file + " — expected odd ticket");
  field(file, data.namespace, /^[a-z][a-z0-9-]{0,18}[a-z0-9]$/, "invalid namespace");
  field(file, data.time, /^(?:0[1-9]|1\d|2[0-2]):[0-5]\d$/, "use HH:MM between 01:00 and 22:59 UTC");
  field(file, data.tag, /^[A-Za-z0-9-]{2,12}$/, "invalid short label");
  field(file, data.severity, /^SEV[12]$/, "use SEV1 or SEV2");
  field(file, data.terrain, /^(worker|ledger|rollout|checkout)$/, "unknown terrain");
  field(file, data.docs, /^https:\/\/[a-z0-9.-]+\/[A-Za-z0-9._~/#-]+$/, "expected HTTPS reference");
  assert(data.fail !== data.pass && Array.isArray(nights) && nights.length === 2, file + " — need recovery and two nights");
  for (const [index, night] of nights.entries()) {
    const path = file + ".nights[" + index + "]";
    night.after ??= night.healthy;
    schema(night, path, ["after","cmd","healthy","fault","log","signal","key","broken","desired"],
      ["label","fix","clue","impact","headline","cause","prevent","hint"]);
    field(path, night.cmd, /^(?:(?:describe|get) [a-z]+ [a-z0-9-]+|get jobs|logs (?:deploy|job)\/[a-z0-9-]+)$/, "unsupported diagnostic");
    assert(night.cmd !== "logs deploy/" + id && night.healthy !== night.fault, path + " — duplicate command or output");
    field(path, night.signal, /^[a-z][a-z_]{1,30}$/, "invalid metric suffix");
    field(path, night.key, /^[a-zA-Z]\w*\.[a-zA-Z]\w*$/, "expected section.field");
    for (const name of ["broken", "desired"]) field(path, night[name], /^[a-zA-Z0-9./_-]{1,36}$/, "expected a Helm scalar string");
    assert(night.broken !== night.desired && !night.log.includes("\n"), path + " — check setting or log");
  }
  for (const night of nights) {
    assert(!["failure_percent","ready_replicas"].includes(night.signal), file + " — reserved metric");
    assert(!["image","replicaCount","constructor"].includes(night.key.split(".")[0]), file + " — reserved chart key");
  }
  for (const key of ["cmd","signal","log","key"]) assert(nights[0][key] !== nights[1][key], file + " — duplicate " + key);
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
    return value.split("\n").length < 3 ? "# " + item.cmd + "\n" + value : value;
  };
  const fixes = [...nights.map(n => n.fix), tr("Double the replicas of " + id + ".", "Удвоить число реплик " + id + ".")];
  const samples = Array(19).fill(0).concat([[20,45,70,100,100],[100,100,100,100,100],[10,30,80,96,100]][offset]);
  const settings = nights.map(({key,broken,desired}) => ({key,broken,desired}));
  return {
    id, namespace, title, alert, time, severity,
    metric:{label:data.metric, value:"100%", normal:"0%", samples},
    commands, fixes:order.map(i => fixes[i]),
    nights:nights.map((n, index) => {
      const log = time + ":00 INFO replica ready\n" + time + ":03 WARN probe failed\n" + time + ":04 ERROR " + n.log;
      const outputs = [pods, ...nights.map((m, i) => reading(m, i === index)), log, probe(data.fail, false), events];
      const feedback = order.map(i => i === index ? null : i === 2 ? data.scale : tr(
        "Already set to " + nights[i].desired + ". " + n.impact.en, "Уже задано " + nights[i].desired + ". " + n.impact.ru));
      return {outputs, evidence:[index + 1, 3], hint:n.hint, fix:order.indexOf(index), feedback,
        verify:4, recovered:probe(data.pass, true), cause:n.cause, prevent:n.prevent, docs:data.docs,
        report:{headline:n.headline, evidence:{[index + 1]:n.clue, 3:n.impact}, restored}};
    }),
    extra:{ticket, terrain, tag, settings, order, after:nights.map(n => n.after), signals:nights.map(n => n.signal)}
  };
}

const records = names.map(file => {
  const raw = readFileSync("incidents/" + file, "utf8");
  assert(raw.length < 32768, file + " — file too large");
  hash.update(file).update(raw);
  const data = Bun.YAML.parse(raw);
  validate(data, file);
  return data;
}).sort((a,b) => a.ticket - b.ticket);
records.forEach((record, i) => assert.equal(record.ticket, 9 + 2*i, record.id + " — append tickets in pairs"));
const [command, id] = process.argv.slice(2);
if (command === "--new") {
  assert(id && newId.test(id) && !reserved.has(id), "Use --new <short lowercase service name>");
  const data = {...records[0], id, ticket:9 + records.length * 2};
  const path = "incidents/" + id + ".yaml";
  writeFileSync(path, Bun.YAML.stringify(data, null, 2) + "\n", {flag:"wx"});
  console.log("Edit the example in " + path + " then run bun run incidents");
} else {
  assert(!command || command === "--check", "Use --new <id> or --check");
  const banner = "// Generated by bun run incidents. Source digest " + hash.digest("hex") + "\n";
  const code = banner + records.map(data => "registerPair(" + JSON.stringify(build(data), null, 2) + ");\n").join("");
  if (command === "--check") assert(readFileSync(output, "utf8") === code, "Run bun run incidents");
  else writeFileSync(output, code);
  console.log(records.length + " pairs validated");
}
