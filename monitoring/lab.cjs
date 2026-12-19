"use strict";

const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const vm = require("node:vm");

const pairs = [];
const lab = vm.createContext({registerPair(pair) { pairs.push(pair); }});
for (const name of ["cases/checkout", "cases/worker", "cases/rollout", "cases/ledger", "community", "telemetry", "grafana"]) {
  const filename = path.join(__dirname, "../docs/assets", name + ".js");
  vm.runInContext(fs.readFileSync(filename, "utf8"), lab, {filename});
}

const shifts = pairs.flatMap(pair => pair.nights.map((night, index) => ({pair, night, index, phase: "done"})));
const traces = shifts.map(shift => lab.monitorSnapshot(shift));
const cycle = 30;
const step = 5000;

function writeDashboards(folder) {
  for (const shift of shifts.filter(shift => shift.index === 0)) {
    const dashboard = lab.grafanaDashboard(shift);
    const file = path.join(folder, dashboard.uid + ".json");
    fs.writeFileSync(file + ".tmp", JSON.stringify(dashboard, null, 2) + "\n");
    fs.renameSync(file + ".tmp", file);
  }
}

// Keep each metric family contiguous and let Prometheus timestamp each scrape.
function exposition(elapsed) {
  const frame = Math.floor(elapsed / step) % cycle;
  const families = new Map();
  for (const [i, {series, panels}] of traces.entries()) {
    for (const {name, labels, values} of series) {
      if (!families.has(name)) {
        const help = panels.find(panel => panel.expr === name).title.en;
        families.set(name, ["# HELP " + name + " " + help, "# TYPE " + name + " gauge"]);
      }
      const tags = Object.entries({...labels, night: shifts[i].index + 1})
        .map(([key, value]) => key + "=" + JSON.stringify(String(value)));
      const value = values[Math.min(frame, values.length - 1)];
      families.get(name).push(name + "{" + tags.join(",") + "} " + value);
    }
  }
  return Array.from(families.values()).flat().join("\n") + "\n";
}

function exportMetrics(req, res) {
  if (req.method !== "GET" || req.url !== "/metrics") return res.writeHead(404).end();
  res.writeHead(200, {"Content-Type": "text/plain; version=0.0.4; charset=utf-8"});
  res.end(exposition(process.uptime() * 1000));
}

if (require.main === module) {
  const [, , command, arg] = process.argv;
  if (command === "dashboards") writeDashboards(arg);
  else if (command === "serve") http.createServer(exportMetrics).listen(9100, arg || "127.0.0.1");
  else throw new Error("Expected dashboards <directory> or serve [address]");
}

module.exports = {lab, shifts, traces, cycle, step, writeDashboards, exposition, exportMetrics};
