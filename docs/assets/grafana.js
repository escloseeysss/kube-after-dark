"use strict";

// Browser downloads and the optional Compose lab use the same classic Grafana model.
function grafanaDashboard(shift, lang = "en") {
  const {pair, index} = shift;
  const snapshot = monitorSnapshot(shift);
  const ru = lang === "ru";
  const night = String(index + 1);
  const source = {type: "prometheus", uid: "${source}"};
  const orange = "#FF4D00";
  const white = "#F4F4F5";
  const units = {"%": "percent", "/min": "suffix:/min", ms: "ms", min: "m", MiB: "suffix: MiB", CPU: "suffix: CPU"};
  const thresholds = {
    [snapshot.panels[0].expr]: parseFloat(serviceSignal(shift, snapshot).target),
    worker_memory_mib: 512, rates_rollout_minutes: 2
  };

  const panels = snapshot.panels.map(({expr, title, unit}, i) => {
    const series = snapshot.series.filter(row => row.name === expr);
    const limit = thresholds[expr];
    const defaults = {
      unit: units[unit] || "short", min: 0, decimals: 0,
      color: {mode: "fixed", fixedColor: i === 0 ? orange : white},
      custom: {
        drawStyle: "line", lineInterpolation: "stepAfter", lineWidth: 2,
        fillOpacity: i === 0 ? 10 : 0, showPoints: "never", spanNulls: false,
        axisColorMode: "text", thresholdsStyle: {mode: limit === undefined ? "off" : "dashed"}
      }
    };
    if (unit === "%") defaults.max = 100;
    if (limit !== undefined) {
      defaults.thresholds = {mode: "absolute", steps: [{color: "#71717A", value: null}, {color: white, value: limit}]};
    }
    const targets = series.map(({labels}, j) => {
      const tags = Object.entries(labels).map(([key, value]) => key + '="' + value + '"');
      tags.push('night="${night}"');
      const legend = labels.kind || labels.version || (labels.code && "HTTP " + labels.code)
        || (labels.instance && labels.app + "-" + labels.instance) || title[lang];
      return {
        refId: j ? "B" : "A", datasource: source, expr: expr + "{" + tags.join(",") + "}",
        editorMode: "code", range: true, instant: false, legendFormat: legend
      };
    });
    const overrides = targets.length === 2 ? [{
      matcher: {id: "byName", options: targets[1].legendFormat},
      properties: [{id: "color", value: {mode: "fixed", fixedColor: orange}}]
    }] : [];
    const split = i < 2 ? 16 : 9;
    return {
      id: i + 1, title: title[lang], type: "timeseries", datasource: source,
      gridPos: {x: i % 2 ? split : 0, y: i < 2 ? 0 : 10, w: i % 2 ? 24 - split : split, h: 10},
      targets, fieldConfig: {defaults, overrides},
      options: {
        legend: {showLegend: true, displayMode: "table", placement: "bottom", calcs: ["lastNotNull", "max"]},
        tooltip: {mode: "multi", sort: "desc"}
      }
    };
  });

  return {
    uid: "kad-" + pair.id, title: "Kube After Dark · " + pair.title[lang],
    description: pair.alert[lang], tags: ["kube-after-dark", pair.namespace],
    schemaVersion: 39, version: 1, style: "dark", timezone: "utc",
    refresh: "5s", graphTooltip: 1, time: {from: "now-5m", to: "now"},
    links: [{type: "dashboards", title: ru ? "Инциденты" : "Incidents",
      asDropdown: true, tags: ["kube-after-dark"], includeVars: true, keepTime: true}],
    templating: {list: [
      {name: "source", label: "Prometheus", type: "datasource", query: "prometheus", refresh: 1,
        current: {text: "Prometheus", value: "prometheus"}, options: []},
      {name: "night", label: ru ? "Ночь" : "Night", type: "custom", query: "1,2",
        current: {text: night, value: night},
        options: ["1", "2"].map(value => ({text: value, value, selected: night === value}))}
    ]},
    panels
  };
}
