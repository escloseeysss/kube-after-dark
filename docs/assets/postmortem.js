"use strict";

const pm = $("#postmortem");
const pmPlot = $(".pm-plot");
const sampleControl = pmPlot.querySelector("input");
const impact = {
  checkout: {
    ru: "Во время распродажи покупатели могли добавить товары в корзину, но все попытки оформить заказ завершались ошибкой 503.",
    en: "During the flash sale, shoppers could add items to the cart, but every checkout request returned HTTP 503."
  },
  worker: {
    ru: "Оба воркера перестали обрабатывать счета. Пока клиенты ждали документы, в очереди накопилось 840 задач.",
    en: "Both workers stopped processing invoices. The queue grew to 840 jobs while customers waited for their documents."
  },
  rollout: {
    ru: "Обновление не продвигалось 13 минут. Все три реплики продолжали отдавать старые цены.",
    en: "The rollout stalled for 13 minutes. All three replicas kept serving the old prices."
  },
  ledger: {
    ru: "После релиза ledger не смог записывать платежи в PostgreSQL. Все 100 транзакций за минуту завершились ошибкой, хотя Kubernetes показывал три готовые реплики.",
    en: "After the release, ledger could no longer record payments in PostgreSQL. All 100 transactions in the last minute failed while Kubernetes reported three ready replicas."
  }
};

function postmortemData(demo) {
  const {night: issue, pair, id} = run;
  const summary = findings[id];
  const local = entry => entry[language];
  const command = i => "kubectl " + pair.commands[i].cmd;
  // A cleared terminal still has its original inspection order and accepted commands.
  const order = demo ? issue.evidence : [...run.checked].filter(i => issue.evidence.includes(i));
  const signal = senior && serviceSignal(run);
  const restored = senior ? [signal.label[language] + " " + signal.value, signal.detail[language]].join(" · ")
    : local(summary.restored);
  const checks = senior ? run.proofs.map(proof => ({
    ...proof, title: proof.kind === "cluster" ? text("Проверка кластера", "Cluster check") : restored
  })) : [{
    title: local(summary.restored), cmd: demo ? command(issue.verify) : run.log.at(-1).command,
    output: issue.recovered
  }];
  const scale = (senior || run.legacyFixes) && pair.extra?.scale;
  return {
    demo, ticket: $("#dispatch-id").textContent, cycle: $("#dispatch-night").textContent,
    title: local(incidents[selected].title), effect: local(impact[pair.id] || pair.alert),
    headline: local(summary.headline), cause: local(issue.cause),
    evidence: order.map(i => {
      const cmd = demo ? command(i) : run.commands.get(i) || command(i);
      return {title: local(summary.evidence[i]), cmd, output: run.read(cmd, false).output};
    }),
    attempts: [...(demo ? summaryPreview?.get(id)?.misses ?? [] : run.misses)].map(i => i === scale?.index
      ? {title: local(scale.fix), feedback: local(scale.feedback)}
      : {title: local(pair.fixes[i]), feedback: local(issue.feedback[i])}),
    fix: local(pair.fixes[issue.fix]),
    change: run.change, checks, restored,
    prevent: local(issue.prevent), docs: issue.docs
  };
}

function markdownReport(data) {
  const scene = incidents[selected];
  const heading = id => $(id).textContent;
  const block = item => [item.title, "```text\n$ " + item.cmd + "\n" + item.output + "\n```"];
  const sections = [
    "# " + heading("#pm-title") + " · " + data.ticket + " — " + data.title,
    [heading("#pm-state"), challenge ? challenge.day + " UTC" : data.cycle, heading("#pm-time"), scene.severity, scene.ns + "/" + scene.service].join(" · "),
    data.effect,
    "## " + heading('[data-text="pmCause"]'),
    data.headline, data.cause,
    "## " + heading('[data-text="pmEvidence"]'), ...data.evidence.flatMap(block)
  ];
  if (data.attempts.length) {
    sections.push("## " + heading('[data-text="pmAttempts"]'));
    for (const item of data.attempts) sections.push("**" + item.title + "**", item.feedback);
  }
  sections.push("## " + heading('[data-text="pmFix"]'), data.fix);
  if (data.change) sections.push("```text\n$ " + data.change + "\n```");
  sections.push(...data.checks.flatMap(block),
    "## " + heading('[data-text="pmPrevent"]'), data.prevent, "[" + heading("#pm-docs span") + "](" + data.docs + ")");
  if (!$("#pm-ledger").hidden) {
    sections.push("[Prometheus · " + heading("#pm-ledger h3") + "](" + publicSite + "ledger/alert/?lang=" + language + ")");
  }
  return sections.join("\n\n") + "\n";
}

function renderProof(item, includeTitle = true) {
  const entry = node("div", "pm-entry");
  if (includeTitle) entry.append(node("p", "pm-observation", item.title));
  if (item.feedback) entry.append(node("p", "pm-copy", item.feedback));
  else {
    entry.append(promptLine(item.cmd));
    printOutput(entry, item.output);
    const table = entry.querySelector(".columns");
    if (table) table.tabIndex = 0;
  }
  return entry;
}

const pmTrack = $("#pm-track");
const pmReadout = $("#pm-readout");

function renderReportChart(chart, {alert, change, minutes}, clock) {
  const last = minutes.length - 1;
  const points = plotPoints(chart.samples);
  pmPlot.querySelector("polyline").setAttribute("points", points);
  pmPlot.querySelector("polygon").setAttribute("points", "0,28 " + points + " 115,28");
  sampleControl.max = last + 1;
  const band = $("#pm-window");
  band.style.left = 100 * alert / last + "%";
  band.style.width = 100 * (change - alert) / last + "%";
  const cursor = pmPlot.querySelector(".sample");
  const time = $("#pm-sample-time");

  return function showPoint(point) {
    const interval = point === null;
    band.hidden = !interval;
    cursor.hidden = interval;
    sampleControl.value = (point ?? alert) + 1;
    time.textContent = clock(point);
    if (interval) {
      // The commands have an order, but no timestamps within the diagnostic window.
      const start = chart.value.endsWith("min") ? chart.samples[alert] : sampleReading(chart, alert);
      const bounds = start + " → " + sampleReading(chart, change);
      const label = text("Диагностика", "Diagnosis");
      pmPlot.querySelector(".reading-value").textContent = bounds;
      pmPlot.querySelector(".sample-number").textContent = label;
      sampleControl.setAttribute("aria-label", chart.measure[language]);
      sampleControl.setAttribute("aria-valuetext", [label, time.textContent, bounds].join(" · "));
    } else {
      showSample(pmPlot, chart, point);
      sampleControl.setAttribute("aria-valuetext", time.textContent + " · " + sampleReading(chart, point));
    }
  };
}

function renderTimeline(data, scene, reset) {
  const snapshot = monitorSnapshot({...run, phase: "done"});
  const {trace, alert, change, minutes} = snapshot;
  const last = minutes.length - 1;
  const chart = {...scene, samples: trace.values};
  const stamp = i => pad(Math.floor(minutes[i] / 60)) + ":" + pad(minutes[i] % 60);
  const clock = i => (i === null ? stamp(alert) + "–" + stamp(change) : stamp(i)) + " UTC";
  const showPoint = renderReportChart(chart, snapshot, clock);
  const steps = [
    {label: text("Алерт", "Alert"), title: data.title, point: alert},
    ...data.evidence.map((item, i) => ({...item, label: text("Улика ", "Clue ") + pad(i + 1), point: null})),
    {label: text("Исправление", "Remediation"), title: data.fix, cmd: data.change, point: change},
    ...data.checks.map(check => ({...check, point: last, label: !senior ? text("Проверка сервиса", "Recovery check")
      : check.kind === "cluster" ? "Kubernetes" : "SLI"}))
  ];
  const fixIndex = data.evidence.length + 1;
  const stops = [
    [$("#pm-alert"), 0, text("Алерт", "At alert")],
    [$("#pm-change"), fixIndex, text("Правка", "Fix")],
    [$("#pm-recovery"), steps.length - 1, text("Проверка", "Recovery")]
  ];
  $("#pm-timeline-title").textContent = text("Хронология", "Timeline");
  let selected = reset ? steps.length - 1 : Number(pmTrack.dataset.step);
  const browsing = !reset && pmTrack.dataset.browsing === "true";
  pmTrack.replaceChildren();
  pmReadout.replaceChildren();
  const controls = steps.map(({label, title, cmd, point}, i) => {
    const caption = label + " · " + clock(point);
    const stop = node("label", "pm-stop", pad(i + 1));
    stop.title = caption;
    const control = document.createElement("input");
    control.type = "radio";
    control.name = "pm-event";
    control.value = i;
    control.setAttribute("aria-label", pad(i + 1) + " · " + caption);
    stop.append(control);
    pmTrack.append(stop);

    const item = node("div", "pm-moment");
    item.append(node("strong", "micro", caption), node("p", "", title));
    if (cmd) item.append(node("code", "", cmd));
    pmReadout.append(item);
    return control;
  });

  const preview = node("div", "pm-moment pm-inspect");
  const caption = node("strong", "micro");
  const reading = node("p", "");
  const back = node("button", "pm-back");
  back.type = "button";
  back.onclick = () => {
    select(selected);
    controls[selected].focus({preventScroll: true});
  };
  preview.append(caption, reading, back);
  pmReadout.append(preview);

  function select(index, point = steps[index].point) {
    const manual = index === null;
    if (manual) {
      caption.textContent = (point < alert ? text("До алерта", "Before alert") : text("После правки", "After fix")) + " · " + clock(point);
      reading.textContent = chart.measure[language] + " · " + sampleReading(chart, point);
      back.textContent = "↩ " + text("К шагу ", "Back to step ") + pad(selected + 1);
    } else {
      selected = index;
      pmTrack.dataset.step = index;
    }
    pmTrack.dataset.browsing = manual;
    const progress = manual ? (point < alert ? 0 : fixIndex) : index;
    pmTrack.style.setProperty("--progress", progress / (steps.length - 1));
    controls.forEach((control, i) => { control.checked = i === index; });
    Array.from(pmReadout.children).forEach((item, i) =>
      item.setAttribute("aria-hidden", String(i !== (index ?? steps.length))));
    const milestone = index > fixIndex ? steps.length - 1 : index;
    for (const [button, step] of stops) button.setAttribute("aria-pressed", String(milestone === step));
    showPoint(point);
  }

  for (const [button, step, label] of stops) {
    const {point} = steps[step];
    button.querySelector("span").textContent = label;
    button.querySelector("strong").textContent = sampleReading(chart, point);
    button.querySelector("time").textContent = stamp(point);
    button.onclick = () => select(step);
  }
  pmTrack.onchange = event => select(Number(event.target.value));
  function inspectSample() {
    const point = sampleControl.valueAsNumber - 1;
    if (point === alert) select(0);
    else if (point === last) select(steps.length - 1);
    else if (point === change) select(fixIndex);
    else select(null, point);
  }
  sampleControl.oninput = inspectSample;
  sampleControl.onclick = () => { if (!$("#pm-window").hidden) inspectSample(); };
  if (browsing) inspectSample();
  else select(selected);
}

if (window.IntersectionObserver) {
  const observeTrack = new IntersectionObserver(([entry]) => {
    pmTrack.classList.toggle("in-view", entry.isIntersecting);
  }, {threshold: .5});
  observeTrack.observe(pmTrack);
}

function nextIncident() {
  const available = (i, n) => sessions.get(incidents[i].id + "-" + n)?.phase !== "done";
  if (available(selected, 3 - night)) return {index: selected, number: 3 - night};
  for (let offset = 1; offset < incidents.length; offset++) {
    const index = (selected + offset) % incidents.length;
    for (const number of [1, 2]) if (available(index, number)) return {index, number};
  }
}

function renderDatabasePath(changed) {
  const path = $("#db-path");
  path.hidden = run.pair.id !== "ledger";
  if (path.hidden) return;
  const [before, after] = path.querySelectorAll("button");
  before.textContent = text("Сбой", "At alert");
  after.textContent = text("После", "After fix");
  const show = restored => {
    before.setAttribute("aria-pressed", !restored);
    after.setAttribute("aria-pressed", restored);
    const dnsFailed = !restored && run.index === 0;
    const values = dnsFailed ? ["postgre", "NXDOMAIN", "—"]
      : ["postgres", "10.96.14.64", restored ? "OK" : "timeout"];
    const stop = restored ? values.length : dnsFailed ? 1 : 2;
    path.querySelectorAll("li").forEach((step, i) => {
      step.classList.toggle("failed", i === stop);
      step.classList.toggle("unreached", i > stop);
      step.querySelector("strong").textContent = values[i];
    });
  };
  before.onclick = () => show(false);
  after.onclick = () => show(true);
  show(!changed && after.getAttribute("aria-pressed") === "true");
}

function renderPostmortem() {
  const demo = view === "postmortem" && (run.id === exampleId || Boolean(summaryPreview));
  pm.hidden = interview ? !interview.reason || view !== "postmortem" || run.phase !== "done" : run.phase !== "done" && !demo;
  $("#pm-ledger").hidden = pm.hidden || run.pair.id !== "ledger" || Boolean(interview || challenge);
  if (pm.hidden) {
    pm.removeAttribute("data-shift");
    $("#pm-save").removeAttribute("href");
    return;
  }
  const data = postmortemData(demo);
  $("#pm-monitor").hidden = demo || Boolean(interview);
  $("#pm-victory").textContent = text("Карточка победы", "Victory card");
  $("#pm-victory").hidden = $("#pm-invite").hidden = Boolean(demo || challenge);
  $("#postmortem .star-line").hidden = demo || Boolean(challenge) ||
    resultSlots.some(slot => slot.id !== run.id && sessions.get(slot.id)?.phase === "done");
  const scene = incidents[selected];
  const set = (selector, value) => { pm.querySelector(selector).textContent = value; };
  const key = run.id + (challenge ? progressKey + challenge.day : senior ? "-senior" : demo ? "-example" : "");
  const changed = pm.dataset.shift !== key;
  if (changed) {
    pm.dataset.shift = key;
    all("#postmortem details").forEach(drawer => { drawer.open = false; });
  }
  set("#pm-ticket", data.ticket);
  set("#pm-night", data.cycle);
  set("#pm-state", challenge ? challengeLabel() : senior ? "Senior DevOps" : demo ? text("Пример", "Example") : text("Закрыт", "Resolved"));
  set("#pm-incident", data.title);
  set("#pm-time", text("Алерт ", "Alert ") + scene.time + " UTC");
  $("#pm-time").dateTime = scene.time;
  renderTimeline(data, scene, changed);
  set("#pm-effect", data.effect);
  set("#pm-service", scene.service);
  set("#pm-ns", scene.ns);
  set("#pm-sev", scene.severity);
  set(".measure", scene.measure[language]);
  set(".normal", entries[selected].querySelector(".normal").textContent);
  set("#pm-headline", data.headline);
  set("#pm-cause", data.cause);
  renderDatabasePath(changed);
  set("#pm-fix", data.fix);
  set("#pm-restored", data.restored);
  set("#pm-prevent", data.prevent);
  $("#pm-docs").href = data.docs;
  if (!$("#pm-ledger").hidden) {
    set("#pm-ledger h3", text("Две ночи. Один алерт.", "Two nights. One alert."));
    set("#pm-ledger p", text("Сравни сигналы обеих ночей и проверь правило на 60 точках.",
      "Compare both nights and test a rule on 60 samples."));
    set("#pm-lab-open", text("Проверить правило ↗", "Test a rule ↗"));
    set("#pm-lab-files", text("Задание на GitHub ↗", "Exercise on GitHub ↗"));
    $("#pm-lab-open").href = "ledger/alert/index.html?lang=" + language;
  }
  $("#pm-evidence .pm-output").replaceChildren(...data.evidence.map(item => renderProof(item)));
  $("#pm-check .pm-output").replaceChildren(...data.checks.map(item => renderProof(item, senior)));
  if (data.change) $("#pm-check .pm-output").prepend(promptLine(data.change));
  $("#pm-attempts").hidden = !data.attempts.length;
  set("#pm-attempts .pm-tally", pad(data.attempts.length));
  $("#pm-attempts .pm-output").replaceChildren(...data.attempts.map(item => renderProof(item)));

  fitColumns(pm);
  const save = $("#pm-save");
  save.download = (challenge ? activeMode + "-" + challenge.day + "-" : senior ? "senior-" : "") + [data.ticket, run.id, language].join("-") + ".md";
  save.href = "data:text/markdown;charset=utf-8," + encodeURIComponent(markdownReport(data));
  const next = challenge ? null : nextIncident();
  $("#pm-pair").hidden = Boolean(demo || handoff || night !== 1 || next?.index !== selected);
  set("#pm-pair p", text("Тот же алерт. Другая причина.", "Same alert. Different cause."));
  set("#pm-pair button span", text("Ночь 02", "Night 02"));
  $("#pm-compare").hidden = demo || sessions.get(scene.id + "-" + (3 - night))?.phase !== "done";
  const toResults = summaryPreview || (!demo && !next);
  $("#pm-results").hidden = Boolean(toResults || demo);
  set("#pm-next span", interview ? text("Итог интервью", "Interview result") : friend ? text("Итог дуэли", "Duel result") : daily ? text("Итог дня", "Daily result") : toResults ? text("Итоги смены", "Shift summary")
    : demo ? text("Начать смену", "Start shift")
    : next.index === selected ? text("Перейти к ночи ", "Start night ") + pad(next.number)
    : text("Следующий инцидент", "Next incident"));
}

$("#pm-pair button").onclick = $("#pm-next").onclick = () => {
  if (handoff) return;
  if (interview) return navigate("interview");
  if (challenge) return navigate("daily");
  if (summaryPreview) return navigate("results", selectedSlot(), {example: "summary"});
  if (exampleId) return openSlot(selectedSlot());
  const next = nextIncident();
  if (!next) return navigate("results");
  openSlot(resultSlots.find(slot => slot.index === next.index && slot.number === next.number));
};

$("#pm-compare").onclick = () => {
  const cases = run.pair.nights.map((problem, i) => {
    const item = node("div", "pm-comparison");
    item.append(node("h3", "micro", text("Ночь ", "Night ") + pad(i + 1)),
      node("p", "", problem.cause[language]), node("strong", "", run.pair.fixes[problem.fix][language]));
    return item;
  });
  pop($("#pm-compare").textContent, ...cases);
};
