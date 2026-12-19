const test = require("node:test");
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const context = vm.createContext({});
for (const name of ["game", "cases/checkout", "cases/worker", "cases/rollout", "cases/ledger", "shell", "cluster", "releases", "telemetry", "senior"]) {
  const file = path.join(__dirname, "../docs/assets", name + ".js");
  vm.runInContext(readFileSync(file, "utf8"), context, {filename: file});
}
const {telemetryCommand: query, serviceSignal, telemetryGuide} = context;
const shift = (pair, index, phase = "inspect") => Object.freeze({pair, night: pair.nights[index], index, phase});
const {pairs, SeniorShift} = vm.runInContext("({pairs, SeniorShift})", context);
const [checkout, worker, rollout, ledger] = pairs;

test("the primary telemetry query and panel agree for every incident and phase", () => {
  for (const [pair, before, after] of [[checkout, "100%", "0%"], [worker, "840", "12"],
    [rollout, "0%", "100%"], [ledger, "100%", "0%"]]) {
    const guide = telemetryGuide(pair);
    for (const language of ["ru", "en"]) assert.match(guide[language], /metrics.*\npromql.*\nloki/);
    for (const index of [0, 1]) {
      for (const phase of ["inspect", "verify", "done"]) {
        const run = shift(pair, index, phase);
        const primary = serviceSignal(run);
        const expected = phase === "inspect" ? before : after;
        assert.equal(primary.value, expected);
        assert.equal(primary.target, after);
        const sample = query(run, "promql " + primary.name);
        const metrics = query(run, "metrics");
        assert.ok(metrics.output.includes(sample.output));
        assert.ok(sample.output.endsWith(" " + parseInt(expected)));
        assert.equal(sample.signal, phase === "inspect" ? undefined : true);
        assert.equal(metrics.signal, sample.signal);
      }
    }
  }
});

test("selectors and aggregations cannot convert supporting metrics or empty results into a recovery", () => {
  const shop = shift(checkout, 1, "verify");
  assert.equal(query(shop, 'promql avg( checkout_http_503_percent{namespace="shop", app = "gateway"} )').signal, true);
  const mismatch = query(shop, 'promql sum(checkout_http_503_percent{namespace="jobs"})');
  assert.equal(mismatch.output, "(empty vector)");
  assert.equal(mismatch.signal, undefined);
  const orders = query(shop, 'promql checkout_requests_1m{code="201"}');
  assert.match(orders.output, /code="201"} 60$/);
  assert.equal(orders.signal, undefined);
  const jobs = shift(worker, 0, "verify");
  assert.equal(query(jobs, "promql sum(invoices_issued_1m)").output, "{} 300");
  assert.equal(query(jobs, 'promql avg(invoices_issued_1m{app="worker"})').output, "{} 150");
  const rates = shift(rollout, 1, "verify");
  assert.match(query(rates, "metrics").output, /version="v1"} 0\n.*version="v2"} 3$/);
  assert.equal(query(rates, "promql min(rates_ready_replicas)").output, "{} 0");
  assert.equal(query(rates, "promql max(rates_ready_replicas)").output, "{} 3");
});

test("Loki credits visible evidence while excluding unrelated and empty matches", () => {
  for (const index of [0, 1]) {
    const shop = shift(checkout, index);
    const startup = query(shop, 'loki {app="checkout"}');
    assert.equal(startup.check, 3);
    assert.match(startup.output, index ? /:8080/ : /:8081/);
    const partial = query(shop, 'loki {app="checkout", namespace="shop"} |= "listening"');
    assert.equal(partial.check, 3);
    assert.equal(partial.output.split("\n").length, 1);
    for (const filter of ["GET /ready", "connected", "missing"]) {
      assert.equal(query(shop, 'loki {app="checkout"} |= "' + filter + '"').check, undefined);
    }
    assert.match(query(shop, 'loki {app="gateway"}').output, /503/);
    const gateway = query(shift(checkout, index, "verify"), 'loki {app="gateway"} |= "201"');
    assert.equal(gateway.output, shop.night.recovered);
    assert.equal(gateway.check, 4);
    const previous = query(shift(worker, index), 'loki {app="worker"}');
    assert.equal(previous.output, worker.nights[index].outputs[3]);
    assert.equal(previous.check, 3);
    const jobs = shift(worker, index);
    for (const filter of index ? ["GET /live", "SIGTERM"] : ["batch size", "rss=500MiB"]) {
      const match = query(jobs, 'loki {app="worker"} |= "' + filter + '"');
      assert.equal(match.check, 3);
      assert.ok(match.output.includes(filter));
      assert.doesNotMatch(match.output, /\n/);
    }
    const unrelated = index ? "loaded 10" : "connected";
    assert.equal(query(jobs, 'loki {app="worker"} |= "' + unrelated + '"').check, undefined);
    const healthy = query(shift(worker, index, "verify"), 'loki {app="worker"}');
    assert.match(healthy.output, /invoice processed/);
    assert.equal(healthy.check, undefined);
    assert.match(query(shift(worker, index, "verify"), 'loki {app="rabbit"}').output, /ready=12/);
    assert.match(query(shift(rollout, index), 'loki {app="rates"}').output, /version=v1 price=stale/);
    assert.match(query(shift(rollout, index, "done"), 'loki {app="rates"}').output, /version=v2 price=fresh/);
  }
});

test("Senior replays filtered clues and proofs exactly once, including existing full-stream saves", () => {
  for (const filter of ["", ' |= "HTTP listening"']) {
    const run = new SeniorShift(checkout, 1);
    const clue = 'loki {app="checkout"}' + filter;
    const service = "k describe svc checkout";
    const change = "helm upgrade checkout ./chart --reuse-values --set service.targetPort=8080";
    const gateway = 'loki {app="gateway"} |= "201"';
    for (const cmd of [service, 'loki {app="checkout"} |= "ready"', 'loki {app="checkout"} |= "absent"']) {
      assert.ok(run.execute(cmd));
    }
    assert.equal(run.clues, 1);
    for (const cmd of [clue, clue, "k logs deploy/checkout --tail=3"]) assert.ok(run.execute(cmd));
    assert.equal(run.clues, 2);
    assert.deepEqual([...run.milestones], [service, clue]);
    assert.ok(run.execute(change));
    assert.ok(run.execute('loki {app="gateway"} |= "503"'));
    assert.ok(run.execute(clue));
    assert.equal(run.proofs.length, 0);
    assert.ok(run.execute(gateway));
    assert.ok(run.execute(gateway));
    assert.equal(run.phase, "verify");
    assert.ok(run.execute("metrics"));
    const restored = context.readSenior(checkout, 1, JSON.parse(JSON.stringify(run)), 100);
    assert.equal(restored.phase, "done");
    assert.deepEqual([...restored.milestones], [service, clue, change, gateway, "metrics"]);
    assert.equal(restored.commands.get(3), clue);
    assert.equal(restored.read(clue, false).output.split("\n").length, filter ? 1 : 4);
    assert.equal(restored.proofs[0].output, checkout.nights[1].recovered);
  }
});

test("commands are bounded and literal, with no extra operations or cross-namespace logs", () => {
  const run = shift(checkout, 0, "verify");
  assert.equal(query(run, 'loki {app="gateway"} |= ".*"').output, "(no matching lines)");
  for (const raw of [null, "", "metrics; echo hello", "metrics\n", "metrics" + " ".repeat(160),
    "promql", "promql sum()", "promql sum(checkout_http_503_percent) > 0", "promql invoice_queue_depth",
    'promql checkout_http_503_percent{app="gateway",app="checkout"}', 'loki {app="worker"}',
    'loki {app="checkout",namespace="jobs"}', 'loki {app="checkout"} | cat', 'loki {app=~".*"}',
    'loki {app="gateway"} |= "201" && ls']) assert.equal(query(run, raw), null, raw);
});

const {monitorSnapshot, querySeries} = context;

test("all eight dashboards match the recorded alert, chart rollouts and CLI throughout recovery", () => {
  for (const [pair, deployTime, settleTime, signalPanel] of [
    [checkout, 133, 138, 0], [worker, 216, 227, 0], [rollout, 280, 296, 2], [ledger, 323, 330, 0]
  ]) {
    for (const index of [0, 1]) {
      const incident = shift(pair, index);
      const before = monitorSnapshot(incident);
      assert.equal(before.minutes.length, 24);
      assert.equal(before.minutes[before.deploy], deployTime);
      assert.equal(before.minutes[before.alert], Number(pair.time.slice(0, 2)) * 60 + Number(pair.time.slice(-2)));
      assert.equal(before.change, null);
      assert.equal(before.panels.length, 4);
      assert.equal(before.panels[0].expr, serviceSignal(incident).name);
      assert.deepEqual(querySeries(before, before.panels[signalPanel].expr).rows[0].values, pair.metric.samples);
      const fixed = shift(pair, index, "verify");
      const after = monitorSnapshot(fixed);
      assert.deepEqual(after, monitorSnapshot(shift(pair, index, "done")));
      assert.equal(after.minutes.at(-1), settleTime);
      assert.equal(after.change, before.alert + 1);
      assert.ok(after.minutes.every((v, i) => v === before.minutes[0] + i));
      for (const panel of before.panels) {
        assert.ok(panel.title.en && panel.title.ru);
        for (const snapshot of [before, after]) {
          const {rows} = querySeries(snapshot, panel.expr);
          assert.ok(rows.length === 1 || rows.length === 2);
          const cmd = query(snapshot === before ? incident : fixed, "promql " + panel.expr);
          const output = cmd.output.split("\n");
          assert.equal(output.length, rows.length);
          rows.forEach(({values, labels, unit}, i) => {
            assert.ok(output[i].endsWith(" " + values.at(-1)));
            assert.equal(unit, panel.unit);
            assert.equal(values.length, snapshot.minutes.length);
            assert.ok(values.every(v => Number.isFinite(v) && v >= 0));
            assert.equal(labels.namespace, pair.namespace);
            assert.deepEqual(values.slice(0, 24), querySeries(before, panel.expr).rows[i].values);
          });
        }
      }
    }
  }
});

test("paired nights show the same customer alert but distinct infrastructure signals", () => {
  for (const [pair, expr] of [[checkout, 'checkout_backends{kind="endpoint"}'],
    [worker, 'worker_memory_mib{kind="usage"}'], [rollout, 'rates_cpu_cores{kind="quota"}'],
    [ledger, "ledger_dns_nxdomain_1m"], [ledger, "ledger_tcp_timeouts_1m"]]) {
    const [a, b] = [0, 1].map(index => monitorSnapshot(shift(pair, index)));
    assert.deepEqual(a.series[0].values, b.series[0].values);
    assert.notDeepEqual(querySeries(a, expr).rows[0].values, querySeries(b, expr).rows[0].values);
  }
  const shop = monitorSnapshot(shift(checkout, 0, "done"));
  const [errors, success, failure] = shop.series;
  errors.values.forEach((pct, i) => {
    const total = success.values[i] + failure.values[i];
    assert.equal(pct, failure.values[i] / total * 100);
  });
});

test("Ledger connection failures agree with the transaction count, DNS answers and TCP timeouts", () => {
  for (const index of [0, 1]) {
    const run = shift(ledger, index, "verify");
    const snap = monitorSnapshot(run);
    const values = expr => querySeries(snap, expr).rows[0].values;
    const pct = values("ledger_db_errors_percent");
    const committed = values('ledger_transactions_1m{kind="committed"}');
    const failed = values('ledger_transactions_1m{kind="failed"}');
    const dns = values("ledger_dns_nxdomain_1m");
    const tcp = values("ledger_tcp_timeouts_1m");
    for (const [i, errors] of pct.entries()) {
      assert.ok(failed[i] + committed[i] > 0);
      assert.equal(100 * failed[i] / (committed[i] + failed[i]), errors);
      assert.equal(dns[i], index === 0 ? failed[i] : 0);
      assert.equal(tcp[i], index === 1 ? failed[i] : 0);
    }
    assert.equal(pct[snap.deploy - 1], 0);
    assert.equal(pct[snap.alert], 100);
    assert.equal(committed[snap.alert], 0);
    assert.equal(committed.at(-1), 100);
    assert.match(serviceSignal(run).detail.en, /100\/min/);
    for (const name of ["ledger_dns_nxdomain_1m", "ledger_tcp_timeouts_1m", "ledger_transactions_1m"]) {
      assert.equal(query(run, "promql " + name).signal, undefined);
    }
    assert.equal(query(run, 'promql ledger_db_errors_percent{app="ledger",namespace="payments"}').signal, true);
  }
});

test("Loki filters reveal only the current Ledger failure and never credit healthy database logs", () => {
  for (const [index, filter, absent] of [[0, "NXDOMAIN", "i/o timeout"], [1, "i/o timeout", "NXDOMAIN"]]) {
    const run = shift(ledger, index);
    const logs = 'loki {app="ledger",namespace="payments"}';
    const clue = query(run, logs + ' |= "' + filter + '"');
    assert.equal(clue.check, 3);
    assert.equal(clue.output, run.night.outputs[3].split("\n").filter(line => line.includes(filter)).join("\n"));
    if (index === 0) assert.equal(query(run, logs + ' |= "PGHOST"').check, 3);
    assert.equal(query(run, logs + ' |= "listening"').check, undefined);
    assert.equal(query(run, logs + ' |= "' + absent + '"').output, "(no matching lines)");
    assert.equal(query(run, 'loki {app="postgres"}').check, undefined);
    assert.equal(query(run, 'loki {app="ledger",namespace="shop"}'), null);
    const fixed = query(shift(ledger, index, "verify"), logs);
    assert.equal(fixed.check, undefined);
    assert.match(fixed.output, /transaction committed/);
    assert.doesNotMatch(fixed.output, /NXDOMAIN|timeout/);
  }
});

test("PromQL groups series in either order and evaluates windows with an open left edge", () => {
  const shop = shift(checkout, 0, "verify");
  const snapshot = monitorSnapshot(shop);
  const byCode = querySeries(snapshot, "sum by (code) (checkout_requests_1m)");
  assert.deepEqual(byCode, querySeries(snapshot, "sum(checkout_requests_1m) by (code)"));
  assert.equal(byCode.rows.length, 2);
  assert.equal(byCode.rows[0].labels.code, "201");
  assert.equal(byCode.rows[1].labels.code, "503");
  const merged = 'sum by (namespace,app) (avg_over_time(checkout_requests_1m[3m]))';
  const result = querySeries(snapshot, merged);
  assert.equal(result.rows.length, 1);
  assert.equal(result.rows[0].values.at(-1), 60);
  assert.equal(query(shop, "promql " + merged).output, '{namespace="shop",app="gateway"} 60');
  for (const [operation, expected] of [["max", 100], ["min", 0], ["sum", 400], ["avg", 80]]) {
    const expression = operation + "_over_time(checkout_http_503_percent[5m])";
    const row = querySeries(snapshot, expression).rows[0];
    assert.equal(row.values.at(-1), expected);
    assert.equal(query(shop, "promql " + expression).signal, undefined);
  }
  assert.equal(query(shop, "promql avg by (app) (checkout_http_503_percent)").signal, true);
  assert.equal(query(shop, "promql sum(min_over_time(checkout_http_503_percent[1m]))").signal, undefined);
});

test("the query editor distinguishes malformed queries, unsupported metrics and valid empty vectors", () => {
  const snapshot = monitorSnapshot(shift(rollout, 1));
  for (const invalid of [null, " ", "1 + 1", "max_over_time(rates_rollout_minutes[0m])",
    "max_over_time(rates_rollout_minutes[61m])", "rates_rollout_minutes[5m]",
    "sum by (app,app) (rates_rollout_minutes)", "sum by (app) (rates_rollout_minutes) by (app)",
    "rates_rollout_minutes\n", 'rates_ready_replicas{version="v1",version="v2"}',
    "rates_rollout_minutes" + " ".repeat(160), "rates_rollout_minutes; echo hello"]) {
    const result = querySeries(snapshot, invalid);
    assert.equal(result.error, "syntax", invalid);
    assert.equal(result.rows.length, 0);
  }
  assert.equal(querySeries(snapshot, "invoice_queue_depth").error, "unknown");
  const empty = querySeries(snapshot, 'sum(rates_ready_replicas{namespace="shop"})');
  assert.equal(empty.error, undefined);
  assert.equal(empty.rows.length, 0);
});
