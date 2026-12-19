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
  return {
    demo, ticket: $("#dispatch-id").textContent, cycle: $("#dispatch-night").textContent,
    title: local(incidents[selected].title), effect: local(impact[pair.id] || pair.alert),
    headline: local(summary.headline), cause: local(issue.cause),
    evidence: order.map(i => {
      const cmd = demo ? command(i) : run.commands.get(i) || command(i);
      return {title: local(summary.evidence[i]), cmd, output: run.read(cmd, false).output};
    }),
    attempts: [...(demo ? summaryPreview?.get(id)?.misses ?? [] : run.misses)].map(i => ({
      title: local(pair.fixes[i]), feedback: local(issue.feedback[i])
    })),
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

function renderReportChart(scene, reset) {
  const {trace, alert, minutes} = monitorSnapshot({...run, phase: "done"});
  const chart = {...scene, samples: trace.values};
  const last = chart.samples.length - 1;
  const points = plotPoints(chart.samples);
  pmPlot.querySelector("polyline").setAttribute("points", points);
  pmPlot.querySelector("polygon").setAttribute("points", "0,28 " + points + " 115,28");
  sampleControl.max = last + 1;
  if (reset) sampleControl.value = sampleControl.max;
  const stops = [
    [$("#pm-alert"), alert, text("В момент алерта", "At alert")],
    [$("#pm-recovery"), last, text("После восстановления", "After recovery")]
  ];
  function update() {
    const i = sampleControl.valueAsNumber - 1;
    const time = pad(Math.floor(minutes[i] / 60)) + ":" + pad(minutes[i] % 60) + " UTC";
    showSample(pmPlot, chart, i);
    $("#pm-sample-time").textContent = time;
    sampleControl.setAttribute("aria-valuetext", time + " · " + sampleReading(chart, i));
    for (const [button, point] of stops) button.setAttribute("aria-pressed", String(i === point));
  }
  for (const [button, point, label] of stops) {
    button.querySelector("span").textContent = label;
    button.querySelector("strong").textContent = sampleReading(chart, point);
    button.onclick = () => {
      sampleControl.value = point + 1;
      update();
    };
  }
  sampleControl.oninput = update;
  update();
}

const pmTrack = $("#pm-track");
const pmReadout = $("#pm-readout");

function showMoment(index) {
  pmTrack.style.setProperty("--progress", index / (pmTrack.childElementCount - 1));
  Array.from(pmReadout.children).forEach((item, i) => item.setAttribute("aria-hidden", String(i !== index)));
}

function renderTimeline(data, scene, reset) {
  const steps = [
    {label: text("Алерт", "Alert") + " · " + scene.time + " UTC", title: data.title},
    ...data.evidence.map((item, i) => ({...item, label: text("Улика ", "Clue ") + pad(i + 1)})),
    {label: text("Исправление", "Remediation"), title: data.fix, cmd: data.change},
    ...data.checks.map(check => ({...check, label: !senior ? text("Проверка сервиса", "Recovery check")
      : check.kind === "cluster" ? "Kubernetes" : "SLI"}))
  ];
  $("#pm-timeline-title").textContent = text("Хронология", "Timeline");
  const selectedStep = !reset && pmTrack.querySelector(":checked");
  const index = selectedStep ? Number(selectedStep.value) : steps.length - 1;
  pmTrack.replaceChildren();
  pmReadout.replaceChildren();
  steps.forEach(({label, title, cmd}, i) => {
    const stop = node("label", "pm-stop", pad(i + 1));
    stop.title = label;
    const control = document.createElement("input");
    control.type = "radio";
    control.name = "pm-event";
    control.value = i;
    control.checked = i === index;
    control.setAttribute("aria-label", pad(i + 1) + " · " + label);
    stop.append(control);
    pmTrack.append(stop);

    const item = node("div", "pm-moment");
    item.append(node("strong", "micro", label), node("p", "", title));
    if (cmd) item.append(node("code", "", cmd));
    pmReadout.append(item);
  });
  showMoment(index);
}

pmTrack.addEventListener("change", event => showMoment(Number(event.target.value)));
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
  renderReportChart(scene, changed);
  set("#pm-headline", data.headline);
  set("#pm-cause", data.cause);
  renderDatabasePath(changed);
  set("#pm-fix", data.fix);
  set("#pm-restored", data.restored);
  set("#pm-prevent", data.prevent);
  $("#pm-docs").href = data.docs;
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
