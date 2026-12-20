"use strict";

const telemetryApps = {
  checkout: ["checkout", "gateway"], worker: ["worker", "rabbit"],
  rollout: ["rates"], ledger: ["ledger", "postgres"]
};
const telemetryRestored = shift => shift.phase === "verify" || shift.phase === "done";

function telemetryGuide(pair) {
  const apps = (telemetryApps[pair.id] || [pair.id]).join(", ");
  const queries = 'promql METRIC · avg(METRIC{app="…"}) · sum by (app) (METRIC) · avg_over_time(METRIC[5m])\nloki {app="…"} [|= "…"]';
  return {
    ru: "Для проверки сервиса прочитай целевую метрику через metrics или promql.\nmetrics — показатели и цель · app = " + apps + "\n" + queries,
    en: "Read the target with metrics or promql to verify recovery.\nmetrics — readings and target · app = " + apps + "\n" + queries
  };
}

// All charts and the CLI share one simulated sample per minute, ending at the current phase.
function monitorSnapshot(shift) {
  const {pair, index} = shift;
  const {id, namespace, metric: {samples}} = pair;
  const restored = telemetryRestored(shift);
  const [hour, minute] = pair.time.split(":").map(Number);
  const alert = samples.length - 1;
  const deploy = alert - (pair.extra ? 5 : {checkout: 4, worker: 6, rollout: 13, ledger: 5}[id]);
  const change = restored ? alert + 1 : null;
  const extra = restored ? (pair.extra ? 2 : {checkout: 1, worker: 5, rollout: 3, ledger: 2}[id]) : 0;
  const minutes = Array.from({length: samples.length + extra}, (_, i) => hour * 60 + minute - alert + i);
  const panels = [];
  const series = [];
  let trace;
  function panel(expr, ru, en, unit, app, ...rows) {
    panels.push({expr, title: {ru, en}, unit});
    for (const [labels, values, recovery] of rows) {
      series.push({name: expr, labels: {app, namespace, ...labels}, values: values.concat(recovery.slice(0, extra)), unit});
      if (values === samples) trace = series.at(-1);
    }
  }
  if (pair.extra) {
    const {label} = pair.metric;
    panel(id + "_failure_percent", label.ru, label.en, "%", id, [{}, samples, [0, 0]]);
    panel(id + "_ready_replicas", "Готовые реплики", "Ready replicas", "", id, [{}, samples.map(() => 2), [2, 2]]);
    pair.extra.signals.forEach((name, n) => {
      const {ru, en} = pair.commands[n + 1].label;
      panel(id + "_" + name, ru + " · сбой", en + " · failure", "", id,
        [{}, samples.map((_, i) => Number(index === n && i > deploy)), [0, 0]]);
    });
  } else if (id === "checkout") {
    const traffic = samples.map((pct, i) => pct === 100 ? 60 : pct ? 100 : 48 + i % 7);
    const failures = samples.map((pct, i) => traffic[i] * pct / 100);
    panel("checkout_http_503_percent", "Ошибки HTTP 503", "HTTP 503 errors", "%", "gateway",
      [{}, samples, [0]]);
    panel("checkout_requests_1m", "Запросы к шлюзу", "Gateway requests", "/min", "gateway",
      [{code: "201"}, traffic.map((n, i) => n - failures[i]), [60]],
      [{code: "503"}, failures, [0]]);
    panel("checkout_backends", "Поды и адреса", "Pods and endpoints", "", "checkout",
      [{kind: "pod"}, samples.map(() => 3), [3]],
      [{kind: "endpoint"}, samples.map(pct => index === 1 ? 3 : Math.max(0, 3 - Math.ceil(pct / 40))), [3]]);
    panel("checkout_connect_ms", "Подключение · p95", "Connect time · p95", "ms", "gateway",
      [{}, samples.map((pct, i) => pct === 100 ? (index ? 2 : 1) : [7, 6, 9, 8, 6][i % 5]), [7]]);
  } else if (id === "worker") {
    const issued = offset => samples.map((_, i) => i > deploy ? 0 : 63 + (i * 7 + offset) % 13);
    const peak = index ? [94, 102, 98, 106, 108, 101] : [477, 489, 504, 496, 512, 500];
    const restarts = index ? [2, 2, 2, 2, 0, 2] : [2, 2, 2, 0, 2, 2];
    const recent = samples.map((_, i) => restarts[i - deploy - 1] || 0).concat([0, 0, 0, 0, 0]);
    const count = recent.map((_, i) => recent.slice(Math.max(0, i - 4), i + 1).reduce((a, b) => a + b));
    panel("invoice_queue_depth", "Задачи в очереди", "Invoice queue", "", "rabbit",
      [{}, samples, [960, 735, 496, 254, 12]]);
    panel("invoices_issued_1m", "Выпуск счетов", "Invoices issued", "/min", "worker",
      [{instance: "a"}, issued(0), [0, 146, 150, 149, 150]],
      [{instance: "b"}, issued(5), [0, 144, 148, 150, 150]]);
    panel("worker_memory_mib", "Память воркера", "Worker memory", "MiB", "worker",
      [{kind: "usage"}, samples.map((_, i) => i > deploy ? peak[i - deploy - 1] : 185 + i * 7 % 25),
        index ? [89, 165, 203, 231, 227] : [116, 206, 209, 212, 207]],
      [{kind: "limit"}, samples.map(() => 512), [512, 512, 512, 512, 512]]);
    panel("worker_restarts_5m", "Рестарты за 5 мин", "Restarts over 5m", "", "worker",
      [{}, count.slice(0, samples.length), count.slice(samples.length)]);
  } else if (id === "ledger") {
    // One connection per transaction. The load reaches 100 attempts/min at deploy.
    const attempts = samples.map((_, i) => i < deploy ? 80 + (i * 7) % 19 : 100);
    const failures = samples.map((pct, i) => attempts[i] * pct / 100);
    const zeros = samples.map(() => 0);
    panel("ledger_db_errors_percent", "Ошибки подключения к БД", "DB connection errors", "%", "ledger",
      [{}, samples, [25, 0]]);
    panel("ledger_transactions_1m", "Транзакции", "Transactions", "/min", "ledger",
      [{kind: "committed"}, attempts.map((n, i) => n - failures[i]), [75, 100]],
      [{kind: "failed"}, failures, [25, 0]]);
    panel("ledger_dns_nxdomain_1m", "DNS · NXDOMAIN", "DNS · NXDOMAIN", "/min", "ledger",
      [{}, index ? zeros : failures, index ? [0, 0] : [25, 0]]);
    panel("ledger_tcp_timeouts_1m", "Тайм-ауты TCP", "TCP timeouts", "/min", "ledger",
      [{}, index ? failures : zeros, index ? [25, 0] : [0, 0]]);
  } else {
    panel("rates_fresh_quotes_percent", "Актуальные цены", "Fresh quotes", "%", "rates",
      [{}, samples.map((_, i) => i < deploy ? 100 : 0), [33, 67, 100]]);
    panel("rates_ready_replicas", "Готовые реплики", "Ready replicas", "", "rates",
      [{version: "v1"}, samples.map(() => 3), [2, 1, 0]],
      [{version: "v2"}, samples.map(() => 0), [1, 2, 3]]);
    panel("rates_rollout_minutes", "Время обновления", "Rollout age", "min", "rates",
      [{}, samples, [14, 15, 0]]);
    panel("rates_cpu_cores", "Резерв и квота CPU", "CPU requests and quota", "CPU", "rates",
      [{kind: "used"}, samples.map(() => 6), [8, 8, 6]],
      [{kind: "quota"}, samples.map(() => index ? 8 : 7), [8, 8, 8]]);
  }
  return {minutes, alert, deploy, change, series, panels, trace};
}

function serviceSignal(shift, snapshot = monitorSnapshot(shift)) {
  const [primary, a, b] = snapshot.series;
  const value = primary.values.at(-1) + primary.unit;
  const base = {name: primary.name, value};
  if (shift.pair.extra) {
    return {...base, label: shift.pair.metric.label, target: "0%", detail: {
      ru: "Готовых реплик · " + a.values.at(-1), en: "Ready replicas · " + a.values.at(-1)
    }};
  }
  if (shift.pair.id === "checkout") {
    const orders = a.values.at(-1);
    return {...base, label: {ru: "HTTP 503", en: "HTTP 503"}, target: "0%",
      detail: {ru: "Заказы · " + orders + "/мин", en: "Orders · " + orders + "/min"}};
  }
  if (shift.pair.id === "worker") {
    const issued = a.values.at(-1) + b.values.at(-1);
    return {...base, label: {ru: "Очередь", en: "Queue"}, target: "12",
      detail: {ru: "Счета · " + issued + "/мин", en: "Invoices · " + issued + "/min"}};
  }
  if (shift.pair.id === "ledger") {
    const committed = a.values.at(-1);
    return {...base, label: {ru: "Ошибки БД", en: "DB errors"}, target: "0%",
      detail: {ru: "Успешно · " + committed + "/мин", en: "Committed · " + committed + "/min"}};
  }
  const detail = "v2 · " + b.values.at(-1) + "/3";
  return {...base, label: {ru: "Свежие цены", en: "Fresh quotes"}, target: "100%", detail: {ru: detail, en: detail}};
}

function telemetryLabels(selector) {
  const labels = new Map();
  if (selector) {
    for (const item of selector.split(",")) {
      const match = item.trim().match(/^([a-z]+)\s*=\s*"([\w.-]+)"$/);
      if (!match || labels.has(match[1])) return null;
      labels.set(match[1], match[2]);
    }
  }
  return labels;
}

function reduceSamples(op, values) {
  if (op === "min") return Math.min(...values);
  if (op === "max") return Math.max(...values);
  const sum = values.reduce((a, b) => a + b);
  return op === "avg" ? sum / values.length : sum;
}

// One optional aggregation around a selector or a range function. Never evaluate input as code.
function querySeries(snapshot, expression) {
  const syntax = {rows: [], error: "syntax"};
  if (typeof expression !== "string" || expression.length > 160 || /[\r\n]/.test(expression)) return syntax;
  let query = expression.trim();
  const aggregate = query.match(/^(sum|avg|min|max)\s*(?:by\s*\(([^()]*)\)\s*)?\((.*?)\)(?:\s*by\s*\(([^()]*)\))?$/);
  let groupBy = [];
  if (aggregate) {
    if (aggregate[2] !== undefined && aggregate[4] !== undefined) return syntax;
    const by = (aggregate[2] ?? aggregate[4] ?? "").trim();
    if (by) {
      groupBy = by.split(",").map(key => key.trim());
      if (groupBy.some(key => !/^[a-z][a-z0-9_]*$/.test(key)) || new Set(groupBy).size !== groupBy.length) return syntax;
    }
    query = aggregate[3].trim();
  }
  const range = query.match(/^(sum|avg|min|max)_over_time\s*\((.*)\[([1-9]\d?)m\]\s*\)$/);
  if (range && Number(range[3]) > 60) return syntax;
  const match = (range ? range[2].trim() : query).match(/^([a-z][a-z0-9_]*)(?:\s*\{([^{}]*)\})?$/);
  if (!match) return syntax;
  const selector = telemetryLabels(match[2]);
  if (!selector) return syntax;
  const source = snapshot.series.filter(row => row.name === match[1]);
  if (!source.length) return {rows: [], error: "unknown"};
  let rows = source.filter(row => [...selector].every(([key, value]) => row.labels[key] === value));
  if (range) {
    // The interval is open on the left, so [5m] covers at most five one-minute samples.
    const width = Number(range[3]);
    rows = rows.map(row => ({...row, values: row.values.map((_, i, values) =>
      reduceSamples(range[1], values.slice(Math.max(0, i + 1 - width), i + 1)))}));
  }
  if (!aggregate) return {rows};
  const groups = new Map();
  for (const row of rows) {
    const labels = Object.fromEntries(groupBy.filter(key => Object.hasOwn(row.labels, key)).map(key => [key, row.labels[key]]));
    const key = JSON.stringify(labels);
    if (!groups.has(key)) groups.set(key, {labels, members: []});
    groups.get(key).members.push(row);
  }
  return {rows: Array.from(groups.values(), ({labels, members}) => ({
    name: match[1], labels, unit: members[0].unit,
    values: members[0].values.map((_, i) => reduceSamples(aggregate[1], members.map(row => row.values[i])))
  }))};
}

function telemetryMetrics(shift, query) {
  const snapshot = monitorSnapshot(shift);
  const format = ({name, labels, values}) => {
    const tags = Object.entries(labels).map(([key, tag]) => key + '="' + tag + '"');
    return (query?.includes("(") ? "" : name) + "{" + tags.join(",") + "} " + values.at(-1);
  };
  const signal = telemetryRestored(shift) ? {signal: true} : {};
  const primary = snapshot.series[0].name;
  if (!query) {
    const goal = "# target  " + primary + " " + serviceSignal(shift, snapshot).target;
    const [primaryRow, a, b, ...diagnostics] = snapshot.series;
    return {output: [goal, ...[primaryRow, ...diagnostics, a, b].map(format)].join("\n"), ...signal};
  }
  const {rows, error} = querySeries(snapshot, query);
  if (error) return null;
  if (!rows.length) return {output: "(empty vector)"};
  const verified = rows[0].name === primary && !query.includes("[");
  return {output: rows.map(format).join("\n"), ...(verified ? signal : {})};
}

function telemetryLogs(shift, query) {
  const match = query.match(/^\{([^{}]+)\}(?:\s*\|=\s*"([^"\\]*)")?$/);
  if (!match) return null;
  const selector = telemetryLabels(match[1]);
  const app = selector?.get("app");
  if (!(telemetryApps[shift.pair.id] || [shift.pair.id]).includes(app) ||
      [...selector.keys()].some(key => key !== "app" && key !== "namespace") ||
      (selector.has("namespace") && selector.get("namespace") !== shift.pair.namespace)) return null;
  return workloadLogs(shift, app, {filter: match[2]});
}

function workloadLogs(shift, app, {filter, tail}) {
  const up = telemetryRestored(shift);
  const {outputs, recovered} = shift.night;
  let logs, evidence;
  if (shift.pair.extra) {
    logs = up ? shift.night.recoveryLog : outputs[3];
    evidence = /ERROR /;
  } else if (app === "gateway") {
    logs = up ? recovered : outputs[4];
  } else if (app === "checkout") {
    logs = outputs[3].replace(/^Found .*\n/, "");
    evidence = /HTTP listening on /;
  } else if (app === "worker") {
    logs = up ? "03:44:04 INFO index loaded\n03:44:05 INFO connected to rabbit:5672\n03:47:20 INFO invoice processed" : outputs[3];
    evidence = shift.index ? /GET \/live returns 503 until index is ready|received SIGTERM, closing index/
      : /preparing invoice batch size=|buffered PDFs .*rss=500MiB/;
  } else if (app === "rabbit") {
    logs = up ? "03:47:20 INFO queue=invoices consumers=2 ready=12" : "03:41:59 WARN queue=invoices consumers=0 ready=840";
  } else if (app === "ledger") {
    logs = up ? "05:29:54 INFO connected to postgres:5432\n05:30:00 INFO transaction committed" : outputs[3];
    evidence = shift.index ? /i\/o timeout/ : /NXDOMAIN|PGHOST=postgre\b/;
  } else if (app === "postgres") {
    logs = "05:22:58 LOG connection authorized: user=ledger\n05:27:58 LOG checkpoint complete";
    if (up) logs += "\n05:29:54 LOG connection authorized: user=ledger";
  } else {
    logs = up ? "04:56:01 INFO GET /quote 200 version=v2 price=fresh" : "04:52:58 INFO GET /quote 200 version=v1 price=stale";
  }
  // A Loki filter and kubectl --tail earn the same credit for the same visible lines.
  let lines = logs.split("\n");
  if (filter) lines = lines.filter(line => line.includes(filter));
  if (tail) lines = lines.slice(-tail);
  if (!lines.length) return {output: "(no matching lines)"};
  const output = lines.join("\n");
  if (app === "gateway") return {output, check: 4};
  if (!up && evidence?.test(output)) return {output, check: 3};
  return {output};
}

function telemetryCommand(shift, raw) {
  if (typeof raw !== "string" || raw.length > 160 || /[\n\r]/.test(raw)) return null;
  const command = raw.trim();
  if (command === "metrics") return telemetryMetrics(shift);
  const match = command.match(/^(promql|loki)\s+(.+)$/);
  if (!match) return null;
  return match[1] === "promql" ? telemetryMetrics(shift, match[2]) : telemetryLogs(shift, match[2]);
}
