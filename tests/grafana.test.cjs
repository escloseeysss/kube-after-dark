const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {lab, shifts, traces, cycle, step, writeDashboards, exposition, exportMetrics} = require("../monitoring/lab.cjs");

const {community, total} = require("./roster.cjs");

test("all Grafana exports select the right service, night and datasource in both languages", () => {
  assert.equal(shifts.length, total);
  for (const shift of shifts) {
    for (const lang of ["en", "ru"]) {
      const board = JSON.parse(JSON.stringify(lab.grafanaDashboard({...shift, phase: "inspect"}, lang)));
      assert.equal(board.uid, "kad-" + shift.pair.id);
      assert.ok(board.title.includes(shift.pair.title[lang]));
      const [source, night] = board.templating.list;
      assert.equal(source.query, "prometheus");
      assert.equal(night.current.value, String(shift.index + 1));
      assert.equal(night.options.filter(o => o.selected).length, 1);
      assert.equal(board.panels.length, 4);
      assert.equal(board.panels[0].fieldConfig.defaults.thresholds.steps[1].value,
        parseFloat(lab.serviceSignal(shift).target));
      for (const panel of board.panels) {
        assert.equal(panel.type, "timeseries");
        assert.equal(panel.datasource.uid, "${source}");
        assert.ok(panel.gridPos.x + panel.gridPos.w <= 24);
        for (const target of panel.targets) {
          assert.equal(target.datasource.uid, panel.datasource.uid);
          assert.ok(target.legendFormat);
          assert.ok(target.expr.includes('night="${night}"'));
          assert.ok(target.expr.includes('namespace="' + shift.pair.namespace + '"'));
        }
      }
    }
  }
});

test("the provisioned boards cover every exported gauge throughout a complete replay", t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "kad-grafana-"));
  t.after(() => fs.rmSync(directory, {recursive: true}));
  writeDashboards(directory);
  assert.deepEqual(fs.readdirSync(directory).sort(), [
    "checkout", "ledger", "rollout", "worker", ...community.map(pair => pair.id)
  ].sort().map(id => "kad-" + id + ".json"));
  const dashboards = shifts.map(shift => JSON.parse(fs.readFileSync(
    path.join(directory, "kad-" + shift.pair.id + ".json"), "utf8")));
  for (let frame = 0; frame < cycle; frame++) {
    const output = exposition(frame * step);
    assert.equal(output, exposition(frame * step + step - 1));
    const samples = new Map();
    for (const line of output.trim().split("\n")) {
      if (line.startsWith("#")) continue;
      const [selector, raw] = line.split(" ");
      assert.equal(samples.has(selector), false, selector);
      assert.ok(Number.isFinite(Number(raw)));
      samples.set(selector, Number(raw));
    }
    assert.equal(output.match(/^# TYPE .* gauge$/gm).length, total * 2);
    for (const [i, dashboard] of dashboards.entries()) {
      const trace = traces[i];
      const point = Math.min(frame, trace.minutes.length - 1);
      for (const panel of dashboard.panels) {
        for (const target of panel.targets) {
          const selector = target.expr.replace("${night}", String(shifts[i].index + 1));
          const local = target.expr.replace(',night="${night}"', "");
          const {rows} = lab.querySeries(trace, local);
          assert.equal(rows.length, 1, local);
          assert.equal(samples.get(selector), rows[0].values[point], selector);
          assert.ok(samples.delete(selector));
        }
      }
    }
    assert.equal(samples.size, 0);
  }
  assert.equal(exposition(0), exposition(cycle * step));
});

test("the exporter only serves GET /metrics as Prometheus text", () => {
  for (const [method, url, expected] of [["GET", "/metrics", 200], ["POST", "/metrics", 404], ["GET", "/", 404]]) {
    const res = {
      writeHead(status, headers) { this.status = status; this.headers = headers; return this; },
      end(body) { this.body = body; }
    };
    exportMetrics({method, url}, res);
    assert.equal(res.status, expected);
    if (expected === 200) {
      assert.match(res.headers["Content-Type"], /^text\/plain; version=0\.0\.4/);
      assert.match(res.body, /invoices_issued_1m\{.*instance="a",night="2"/);
      assert.ok(res.body.endsWith("\n"));
    } else assert.equal(res.body, undefined);
  }
});
