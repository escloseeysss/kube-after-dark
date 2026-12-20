"use strict";

const renderMonitoring = (() => {
  const root = $("#monitoring");
  const zoom = $("#monitor-zoom");
  const editor = $("#promql-input");
  const compare = $("#monitor-compare");
  const chartArea = $("#grafana-view");
  const explorer = $("#prometheus-view");
  const service = $("#monitor-service");
  for (const button of links) service.add(new Option(button.lastElementChild.textContent, button.dataset.case));
  const cycle = $("#monitor-night");
  const play = $("#monitor-play");
  const seek = $("#monitor-seek");
  const rulerTicks = $("#monitor-ticks");
  const latest = $("#monitor-latest");
  const current = $("#monitor-current");
  const restoreQuery = $("#query-restore");
  const verification = $("#monitor-verification");
  const verify = $("#monitor-verify");
  const verifyInfo = $("#monitor-verify-info");
  const clock = minute => pad(Math.floor(minute / 60)) + ":" + pad(minute % 60);
  const reading = (number, unit) => {
    const suffix = {ms: text(" мс", " ms"), min: text(" мин", " min"), "/min": text("/мин", "/min")};
    return Number(number.toFixed(2)) + (suffix[unit] ?? (unit && unit !== "%" ? " " + unit : unit));
  };
  const button = (cls, caption, label = caption) => {
    const el = node("button", cls, caption);
    el.type = "button";
    el.title = label;
    el.setAttribute("aria-label", label);
    return el;
  };
  const pressed = (el, on) => el.setAttribute("aria-pressed", String(on));
  let session, data, overlay, board, period, comparing, first, last, selectedTime, query, enlarged;
  let pinned = false;
  let panels = [];
  let timer;

  function rememberView() {
    if (!session || root.hidden) return;
    const state = JSON.stringify({board, period, comparing, query, draft: editor.value,
      time: pinned ? selectedTime : null, beforeChange: last === data.alert});
    if (monitorViews.get(session) === state) return;
    monitorViews.set(session, state);
    try { sessionStorage.setItem(session, state); } catch {}
  }

  function restoreView(entering) {
    session = monitorKey(run.id);
    let saved;
    try { saved = JSON.parse(monitorViews.get(session) ?? sessionStorage.getItem(session)); } catch {}
    if (saved && ["grafana", "prometheus"].includes(saved.board) && ["all", "5", "15"].includes(saved.period)
        && [saved.query, saved.draft].every(value => typeof value === "string" && value.length <= editor.maxLength)) {
      board = saved.board;
      period = saved.period;
      comparing = saved.comparing === true;
    } else {
      saved = null;
      // Keep the active filters when browsing a new service from this dashboard.
      if (entering) {
        board = "grafana";
        period = "all";
        comparing = false;
      }
    }
    if (challenge) comparing = false;
    query = saved?.query ?? data.panels[0].expr;
    editor.value = saved?.draft ?? query;
    pinned = Number.isInteger(saved?.time) && saved.time >= 0 && saved.time < data.minutes.length;
    selectedTime = pinned ? saved.time : data.minutes.length - 1;
    last = pinned && saved.beforeChange ? data.alert : data.minutes.length - 1;
  }

  function pause() {
    clearInterval(timer);
    timer = null;
    pressed(play, false);
    play.title = text("Воспроизвести интервал", "Replay time window");
    play.setAttribute("aria-label", play.title);
  }

  play.onclick = () => {
    if (timer) return pause();
    pinned = true;
    if (selectedTime === last) selectedTime = first;
    showTime(selectedTime);
    pressed(play, true);
    play.title = text("Пауза", "Pause");
    play.setAttribute("aria-label", play.title);
    timer = setInterval(() => {
      showTime(++selectedTime);
      if (selectedTime >= last) pause();
    }, 440);
  };
  document.addEventListener("visibilitychange", () => { if (document.hidden && timer) pause(); });

  function seriesName(row) {
    const {kind, code, instance, version, app} = row.labels;
    const kinds = {
      pod: text("Поды", "Pods"), endpoint: text("Адреса", "Endpoints"),
      usage: text("Расход", "Usage"), limit: text("Лимит", "Limit"),
      used: text("Резерв", "Reserved"), quota: text("Квота", "Quota"),
      committed: text("Успех", "Committed"), failed: text("Сбой", "Failed")
    };
    return kinds[kind] || version || (code && "HTTP " + code) || (instance && "worker-" + instance) ||
      (row.name === "checkout_connect_ms" && "p95") || app || text("Итого", "Total");
  }

  function updateVerification() {
    restoreQuery.hidden = editor.value.trim() === query;
    verification.hidden = !senior || run.phase !== "verify" || run.proofs.some(proof => proof.kind === "signal");
    if (verification.hidden) return;
    const exploring = board === "prometheus";
    const command = "promql " + (exploring ? query : data.panels[0].expr);
    let reason;
    if (!exploring && comparing) reason = text("Для проверки перейди к замеру после правки. Сравнение отключится.", "Jump to the post-fix sample to verify. This exits comparison.");
    else if (selectedTime !== data.minutes.length - 1) reason = text("Выбери последний замер на графике.", "Select the latest sample on the chart.");
    else if (exploring && !restoreQuery.hidden) reason = text("Сначала выполни изменённый запрос.", "Run the edited query first.");
    else if (!run.read(command)?.signal) reason = text("Запроси текущее значение метрики сервиса.", "Query the current service metric.");
    verify.disabled = Boolean(reason);
    if (verifyInfo.textContent !== (reason || command)) verifyInfo.textContent = reason || command;
    return reason ? null : command;
  }

  editor.oninput = () => {
    updateVerification();
    rememberView();
  };
  restoreQuery.onclick = () => {
    editor.value = query;
    editor.oninput();
    editor.focus({preventScroll: true});
  };
  verify.onclick = () => {
    if (root.hidden || (daily && refreshDaily()) || (interview && !interviewAcceptsCommands())) return;
    const command = updateVerification();
    if (!command) return;
    // Submit through the shell so history, Daily cost and proof order stay identical.
    navigate("terminal");
    const prompt = $("#command");
    const pending = prompt.value;
    prompt.value = command;
    $("#command-form").requestSubmit();
    if (view === "terminal") prompt.value = pending;
  };

  function drawTimeline() {
    seek.min = first;
    seek.max = last;
    seek.setAttribute("aria-label", text("Минута на всех графиках", "Time across all charts"));
    rulerTicks.replaceChildren();
    for (let i = first; i <= last; i++) {
      const tick = node("i", data.minutes[i] % 5 ? "" : "major");
      if (i === data.alert || i === data.deploy || i === data.change) tick.classList.add("event-tick");
      rulerTicks.append(tick);
    }
    const end = clock(data.minutes.at(-1));
    const fixed = data.change !== null;
    current.textContent = text("Последний замер", "Latest sample");
    latest.querySelector("span").textContent = fixed ? text("После правки", "Post-fix") : text("К замеру", "Latest");
    latest.querySelector("time").textContent = end;
    latest.title = fixed && comparing && board === "grafana"
      ? text("Выйти из сравнения и открыть замер после правки", "Exit comparison and show post-fix data")
      : text("Перейти к последнему замеру", "Jump to latest sample");
    latest.setAttribute("aria-label", latest.title + " · " + end + " UTC");
  }

  function showTime(index) {
    const stamp = clock(data.minutes[index]);
    $("#metric-time").textContent = stamp + " UTC";
    $("#metric-value").textContent = reading(data.series[0].values[index], data.series[0].unit);
    all("#monitor-markers button").forEach(el => pressed(el, Number(el.value) === index));
    for (const p of panels) {
      const x = (index - first) / (last - first);
      p.frame.style.setProperty("--cross", x * 100 + "%");
      p.stamp.textContent = stamp;
      p.stamp.style.translate = -100 * x + "% 0";
      p.range.value = index;
      const values = [];
      for (const line of p.lines) {
        const {row, point, output} = line;
        const v = row.values[index];
        point.style.bottom = 100 * v / p.max + "%";
        output.textContent = reading(v, row.unit);
        if (line.table) line.table.textContent = output.textContent;
        if (!line.group.hidden) values.push(line.label + " " + output.textContent);
      }
      p.range.setAttribute("aria-valuetext", stamp + " UTC · " + values.join(" · "));
    }
    $("#query-time").textContent = stamp + " UTC";
    // Hover previews measurements without moving the pinned cursor.
    if (index !== selectedTime) return;
    $("#monitor-instant").textContent = stamp + " UTC";
    seek.value = index;
    seek.setAttribute("aria-valuetext", stamp + " UTC");
    rulerTicks.style.setProperty("--position", 100 * (index - first) / (last - first) + "%");
    latest.hidden = index === data.minutes.length - 1;
    current.hidden = !latest.hidden;
    updateVerification();
    rememberView();
  }

  function lockTime(index) {
    pause();
    pinned = true;
    selectedTime = index;
    showTime(index);
  }

  seek.oninput = seek.onclick = () => lockTime(seek.valueAsNumber);
  seek.onpointerdown = pause;
  latest.onclick = () => {
    pinned = false;
    if (data.change !== null) comparing = false;
    selectedTime = data.minutes.length - 1;
    draw();
    seek.focus({preventScroll: true});
  };

  function restorePanel() {
    if (!enlarged) return;
    const {parent, panel, expand, label} = enlarged;
    parent.replaceChild(panel, enlarged.anchor);
    enlarged = null;
    if (zoom.open) zoom.close();
    expand.setAttribute("aria-expanded", "false");
    expand.title = label;
    expand.setAttribute("aria-label", label);
    expand.focus({preventScroll: true});
  }
  zoom.oncancel = event => { event.preventDefault(); restorePanel(); };
  zoom.onclose = () => { if (!zoom.open) restorePanel(); };

  function enlarge(panel, expand) {
    if (enlarged) return restorePanel();
    pause();
    const anchor = document.createComment("chart");
    const parent = panel.parentElement;
    parent.replaceChild(anchor, panel);
    enlarged = {parent, panel, anchor, expand, label: expand.title};
    zoom.replaceChildren(panel);
    zoom.setAttribute("aria-label", panel.querySelector("h3").textContent);
    expand.setAttribute("aria-expanded", "true");
    expand.title = text("Свернуть график", "Collapse chart");
    expand.setAttribute("aria-label", expand.title);
    zoom.showModal();
    panel.querySelector("input").focus({preventScroll: true});
  }

  function yLimit(rows) {
    const peak = Math.max(...rows.flatMap(row => row.values.slice(first, last + 1)));
    if (rows[0].unit === "%" && peak <= 100) return 100;
    if (peak <= 5) return Math.max(2, Math.ceil(peak));
    const step = 10 ** Math.floor(Math.log10(peak));
    return Math.ceil(peak / (step / 2)) * (step / 2);
  }

  function drawLine(frame, row, max, index, previous) {
    const group = node("div", "monitor-series " + (index ? "secondary" : "primary") + (previous ? " previous" : ""));
    const values = row.values.slice(first, last + 1);
    const points = values.map((v, i) => [100 * i / (last - first), 100 - 100 * v / max]);
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 100 100");
    svg.setAttribute("preserveAspectRatio", "none");
    svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS(svg.namespaceURI, "polyline");
    path.setAttribute("points", points.map(p => p.join(",")).join(" "));
    path.setAttribute("vector-effect", "non-scaling-stroke");
    if (!previous) path.setAttribute("pathLength", "1");
    svg.append(path);
    if (!previous && !index) {
      const region = node("i", "chart-fill");
      region.style.clipPath = "polygon(0 100%, " + points.map(([x,y]) => x + "% " + y + "%").join(", ") + ", 100% 100%)";
      group.append(region);
    }
    const point = node("i", "chart-dot");
    group.append(svg, point);
    frame.append(group);
    return {row, group, point, label: seriesName(row)};
  }

  function makePanel(host, info, rows, slot, other = []) {
    const title = info.title[language];
    const panel = node("section", "monitor-panel");
    const head = node("header", "chart-head");
    head.append(node("h3", "", title));
    if (board === "grafana") {
      const inspect = button("view-query font-mono", "{}", text("Открыть в Prometheus", "Explore in Prometheus") + " · " + title);
      inspect.onclick = () => {
        restorePanel();
        query = editor.value = info.expr;
        switchBoard("prometheus");
        editor.focus({preventScroll: true});
      };
      head.append(inspect);
    }
    const expand = button("panel-expand", "", text("Развернуть график", "Expand chart") + " · " + title);
    expand.setAttribute("aria-expanded", "false");
    expand.onclick = () => enlarge(panel, expand);
    head.append(expand);
    const frame = node("div", "chart-frame font-mono");
    const max = yLimit([...rows, ...other]);
    const ticks = max === 3 ? 3 : slot === 0 && max % 4 === 0 ? 4 : 2;
    frame.style.setProperty("--tick-size", 100 / ticks + "%");
    for (let i = 0; i <= ticks; i++) {
      const tick = node("span", "chart-y", reading(i * max / ticks, rows[0].unit === "%" ? "%" : ""));
      tick.style.bottom = 100 * i / ticks + "%";
      frame.append(tick);
    }
    const xTicks = slot === 0 ? 4 : 2;
    for (let i = 0; i <= xTicks; i++) {
      const ix = first + Math.round((last - first) * i / xTicks);
      const tick = node("span", "chart-x", clock(data.minutes[ix]));
      tick.style.left = 100 * (ix - first) / (last - first) + "%";
      frame.append(tick);
    }
    for (const t of [data.deploy, data.alert, data.change]) {
      if (t === null || t < first || t > last) continue;
      const mark = node("i", "chart-event" + (t === data.alert ? " is-alert" : ""));
      mark.style.left = 100 * (t - first) / (last - first) + "%";
      frame.append(mark);
    }
    const legends = node("div", "chart-legends");
    const lines = [];
    for (const [n, group] of [rows, other].entries()) {
      if (!group.length) continue;
      const legend = node("div", "legend-row");
      if (other.length) legend.append(node("span", "legend-night font-mono", pad(n ? 3 - night : night)));
      group.forEach((row, i) => {
        const line = drawLine(frame, row, max, i, n);
        const cls = "chart-key" + (i ? " second" : "") + (n ? " dashed" : "");
        const label = line.label;
        const entry = group.length === 1 ? node("span", cls) : button(cls, "", label);
        if (other.length) {
          line.label = text("Ночь ", "Night ") + (n ? 3 - night : night) + " · " + line.label;
          if (group.length > 1) entry.setAttribute("aria-label", line.label);
        }
        line.output = node("strong", "font-mono");
        entry.append(node("i", ""), node("span", "", label), line.output);
        if (group.length > 1) {
          pressed(entry, true);
          entry.onclick = () => {
            line.group.hidden = !line.group.hidden;
            pressed(entry, !line.group.hidden);
            if (lines.every(l => l.group.hidden)) {
              const alternative = lines.find(l => l !== line);
              alternative.group.hidden = false;
              pressed(alternative.entry, true);
            }
            showTime(selectedTime);
          };
        }
        line.entry = entry;
        legend.append(entry);
        lines.push(line);
      });
      legends.append(legend);
    }

    const stamp = node("time", "chart-stamp");
    const range = node("input", "chart-cursor");
    range.type = "range";
    range.min = first;
    range.max = last;
    range.step = 1;
    range.setAttribute("aria-label", title + " · UTC");
    range.oninput = () => lockTime(range.valueAsNumber);
    range.onpointerdown = pause;
    range.onpointermove = event => {
      if (timer || event.pointerType !== "mouse" || event.buttons) return;
      const bounds = range.getBoundingClientRect();
      const fraction = Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width));
      showTime(first + Math.round(fraction * (last - first)));
    };
    range.onpointerleave = () => showTime(selectedTime);
    range.onclick = () => lockTime(range.valueAsNumber);
    frame.append(node("i", "chart-cross"), stamp, range);
    panel.append(head, frame, legends);
    host.append(panel);
    const model = {panel, frame, lines, range, stamp, max};
    panels.push(model);
    return model;
  }

  function markEvents() {
    const output = $("#monitor-markers");
    output.replaceChildren();
    let release = text("Релиз", "Release");
    if (run.pair.id === "ledger" && (run.index === 1 || comparing)) {
      release += comparing ? " + NetworkPolicy (02)" : " + NetworkPolicy";
    }
    for (const [ix, name] of [[data.deploy, release],
      [data.alert, text("Алерт", "Alert")], [data.change, text("Правка", "Change")]]) {
      if (ix === null || ix > last) continue;
      const mark = button("monitor-event", "", name + " · " + clock(data.minutes[ix]));
      mark.append(node("i", ""), node("time", "", clock(data.minutes[ix])), node("span", "", name));
      mark.value = ix;
      mark.onclick = () => {
        if (ix < first) {
          pinned = true;
          selectedTime = ix;
          period = "all";
          draw();
          $("#monitor-markers button[aria-pressed=true]").focus({preventScroll: true});
        } else lockTime(ix);
      };
      output.append(mark);
    }
  }

  function drawOverview() {
    const status = $("#monitor-status");
    const healthy = data.change !== null && !comparing;
    status.textContent = healthy ? (run.phase === "done" ? text("Закрыт", "Resolved") : text("Проверка", "Verifying")) : run.pair.severity;
    status.classList.toggle("healthy", healthy);
    $("#monitor-namespace").textContent = "NS / " + run.pair.namespace;
    $("#metric-name").textContent = data.panels[0].title[language];
    $("#metric-target").textContent = text("Цель ", "Target ") + serviceSignal(run, data).target;
    markEvents();
    $("#monitor-primary").replaceChildren();
    $("#monitor-secondary").replaceChildren();
    data.panels.forEach((info, i) => {
      const filter = row => row.name === info.expr;
      const other = comparing ? overlay.series.filter(filter) : [];
      makePanel($(i ? "#monitor-secondary" : "#monitor-primary"), info, data.series.filter(filter), i, other);
    });
  }

  function catalog() {
    const catalog = $("#metric-catalog");
    catalog.replaceChildren();
    for (const info of data.panels) {
      const option = button("metric-choice", "", info.title[language]);
      option.append(node("span", "", info.title[language]), node("code", "", info.expr));
      option.value = info.expr;
      option.onclick = () => execute(info.expr);
      catalog.append(option);
    }
    $("#query-syntax").textContent = text(
      "Локальный поднабор PromQL. Фильтруй метки через =. Доступны sum, avg, min, max, группировка by и функции *_over_time с окном 1–60 минут.",
      "Local PromQL subset. Use = for label filters. Supports sum, avg, min, max, grouping by label and *_over_time functions with a 1–60 minute window.");
    const row = data.series[1];
    $("#query-example").textContent = 'sum by (app) (' + row.name + '{namespace="' + row.labels.namespace + '"})';
  }

  function execute(expr) {
    query = editor.value = expr.trim();
    draw();
  }

  function drawQuery() {
    const {rows, error} = querySeries(data, query);
    const message = $("#query-error");
    const target = $("#query-graph");
    const body = $("#query-results tbody");
    target.replaceChildren();
    body.replaceChildren();
    message.hidden = rows.length > 0;
    $("#query-results").hidden = !rows.length;
    editor.setAttribute("aria-invalid", String(Boolean(error)));
    message.textContent = error === "syntax"
      ? text("Проверь синтаксис запроса или открой справку по PromQL.", "Check the expression or open PromQL syntax.")
      : error === "unknown" ? text("У этого сервиса нет такой метрики.", "This metric is unavailable for the current service.")
      : !rows.length ? text("Нет данных с такими метками.", "No series match these labels.") : "";
    const info = data.panels.find(item => item.expr === rows[0]?.name) || data.panels[0];
    all(".metric-choice").forEach(el => pressed(el, rows.length > 0 && el.value === info.expr));
    const choices = $("#query-samples");
    choices.replaceChildren();
    const base = info.expr;
    const raw = data.series.find(row => row.name === base);
    const key = Object.keys(raw.labels).at(-1);
    for (const [label, expression] of [
      [key + '="' + raw.labels[key] + '"', base + "{" + key + '="' + raw.labels[key] + '"}'],
      ["sum", "sum(" + base + ")"], ["avg · 5m", "avg_over_time(" + base + "[5m])"],
      ["max · 5m", "max_over_time(" + base + "[5m])"]
    ]) {
      const chip = button("font-mono", label, expression);
      chip.onclick = () => execute(expression);
      choices.append(chip);
    }
    if (!rows.length) return;
    const {lines} = makePanel(target, info, rows, 0);
    lines.forEach(line => {
      const tags = Object.entries(line.row.labels).map(([k,v]) => k + '="' + v + '"');
      const tr = node("tr", "");
      line.table = node("td", "");
      tr.append(node("td", "", "{" + tags.join(", ") + "}"), line.table);
      body.append(tr);
    });
  }

  function downloads() {
    const csv = $("#monitor-csv");
    csv.hidden = !panels.length;
    csv.download = "kad-" + run.id + "-" + board + ".csv";
    const records = ["night,utc,metric,labels,value,unit,expression"];
    for (const p of panels) {
      for (const {row,group} of p.lines) {
        const cycle = group.classList.contains("previous") ? 3 - night : night;
        const tags = JSON.stringify(row.labels).replaceAll('"', '""');
        const expr = (board === "prometheus" ? query : row.name).replaceAll('"', '""');
        for (let i = first; i <= last; i++) {
          records.push([cycle,clock(data.minutes[i]),row.name,'"' + tags + '"',row.values[i],row.unit,'"' + expr + '"'].join(","));
        }
      }
    }
    csv.href = "data:text/csv;charset=utf-8," + encodeURIComponent(records.join("\r\n") + "\r\n");
    const json = $("#grafana-json");
    json.download = "kad-" + run.pair.id + "-" + language + ".json";
    json.href = "data:application/json;charset=utf-8," + encodeURIComponent(JSON.stringify(grafanaDashboard(run, language), null, 2));
    json.title = text("Дашборд для импорта в Grafana", "Importable Grafana dashboard");
  }

  function draw() {
    pause();
    const exploring = board === "prometheus";
    const both = !exploring && comparing;
    chartArea.hidden = exploring;
    explorer.hidden = !exploring;
    compare.hidden = exploring || Boolean(challenge);
    compare.title = compare.textContent.trim();
    pressed(compare, both);
    all("[data-board]").forEach(btn => pressed(btn, btn.dataset.board === board));
    all("[data-window]").forEach(btn => pressed(btn, btn.dataset.window === period));
    // New recovery samples must not push the selected minute out of a short window.
    const holdWindow = pinned && period !== "all" && last === data.alert && selectedTime <= data.alert;
    last = both || holdWindow ? data.alert : data.minutes.length - 1;
    first = period === "all" ? 0 : Math.max(0, last - Number(period));
    selectedTime = Math.max(first, Math.min(last, selectedTime));
    $("#monitor-span").textContent = clock(data.minutes[first]) + " — " + clock(data.minutes[last]) + " UTC" +
      (both ? text(" · до алерта", " · pre-alert") : text(" · шаг 1 мин", " · 1m step"));
    panels = [];
    drawTimeline();
    restoreQuery.textContent = text("Черновик · Вернуть запрос", "Draft · Restore query") + " ↶";
    if (exploring) drawQuery();
    else drawOverview();
    verify.textContent = text("Проверить в терминале", "Verify in terminal") + (challenge ? text(" · +1 команда", " · +1 command") : "");
    play.disabled = !panels.length;
    showTime(selectedTime);
    downloads();
  }

  function switchBoard(next) {
    board = next;
    draw();
    root.scrollIntoView({behavior: "instant", block: "start"});
  }

  service.onchange = cycle.onchange = () => pickIncident(Number(service.value), Number(cycle.value), "monitoring");
  all("[data-board]").forEach(btn => btn.onclick = () => switchBoard(btn.dataset.board));
  all("[data-window]").forEach(btn => btn.onclick = () => {
    period = btn.dataset.window;
    draw();
  });
  $("#promql-form").onsubmit = event => {
    event.preventDefault();
    execute(editor.value);
  };
  compare.onclick = () => {
    comparing = !comparing;
    if (comparing) {
      pinned = true;
      selectedTime = Math.min(selectedTime, data.alert);
    } else if (selectedTime === data.alert) {
      pinned = false;
      selectedTime = data.minutes.length - 1;
    }
    draw();
  };

  return function renderMonitoring() {
    const entering = root.hidden;
    if (!entering) rememberView();
    root.hidden = view !== "monitoring";
    if (enlarged) restorePanel();
    if (root.hidden) {
      if (timer) pause();
      return;
    }
    pauseSignal();
    service.disabled = cycle.disabled = Boolean(challenge || handoff);
    data = monitorSnapshot(run);
    overlay = monitorSnapshot({pair: run.pair, index: 1 - run.index, phase: "inspect"});
    restoreView(entering);
    service.value = selected;
    cycle.value = night;
    $("#monitor-ticket").textContent = ticketFor(selected, night);
    $("#monitor-title").textContent = service.selectedOptions[0].textContent;
    $(".monitor-night span").textContent = cycle.selectedOptions[0].textContent;
    document.title = $("#monitor-title").textContent + " · " + text("Мониторинг", "Monitoring") + " — Kube After Dark";
    catalog();
    draw();
  };
})();
