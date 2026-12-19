"use strict";

const pm = $("#postmortem");
const example = new URLSearchParams(location.search).get("example");
const exampleId = Object.hasOwn(findings, example) ? example : null;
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
  }
};

function postmortemData(demo) {
  const {night: issue, pair, id} = run;
  const summary = findings[id];
  const local = entry => entry[language];
  const command = i => "kubectl " + pair.commands[i].cmd;
  // A cleared terminal still has its original inspection order and accepted commands.
  const order = demo ? issue.evidence : [...run.checked].filter(i => issue.evidence.includes(i));
  return {
    demo, ticket: $("#dispatch-id").textContent, cycle: $("#dispatch-night").textContent,
    title: local(incidents[selected].title), effect: local(impact[pair.id]),
    headline: local(summary.headline), cause: local(issue.cause),
    evidence: order.map(i => ({
      title: local(summary.evidence[i]), cmd: demo ? command(i) : run.commands.get(i) || command(i),
      output: issue.outputs[i]
    })),
    attempts: [...(demo ? summaryPreview?.get(id)?.misses ?? [] : run.misses)].map(i => ({
      title: local(pair.fixes[i]), feedback: local(issue.feedback[i])
    })),
    fix: local(pair.fixes[issue.fix]),
    check: {
      title: local(summary.restored), cmd: demo ? command(issue.verify) : run.log.at(-1).command,
      output: issue.recovered
    },
    prevent: local(issue.prevent), docs: issue.docs
  };
}

function markdownReport(data) {
  const scene = incidents[selected];
  const heading = id => $(id).textContent;
  const block = item => [item.title, "```text\n$ " + item.cmd + "\n" + item.output + "\n```"];
  const sections = [
    "# " + heading("#pm-title") + " · " + data.ticket + " — " + data.title,
    [heading("#pm-state"), data.cycle, heading("#pm-time"), scene.severity, scene.ns + "/" + scene.service].join(" · "),
    data.effect,
    "## " + heading('[data-text="pmCause"]'),
    data.headline, data.cause,
    "## " + heading('[data-text="pmEvidence"]'), ...data.evidence.flatMap(block)
  ];
  if (data.attempts.length) {
    sections.push("## " + heading('[data-text="pmAttempts"]'));
    for (const item of data.attempts) sections.push("**" + item.title + "**", item.feedback);
  }
  sections.push("## " + heading('[data-text="pmFix"]'), data.fix, ...block(data.check),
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

function updateChart() {
  const scene = incidents[selected];
  showSample(pmPlot, scene, sampleControl.valueAsNumber - 1);
  sampleControl.setAttribute("aria-label", scene.measure[language] + text(" до алерта", " before the alert"));
}

sampleControl.addEventListener("input", updateChart);

function nextIncident() {
  const available = (i, n) => sessions.get(incidents[i].id + "-" + n)?.phase !== "done";
  if (available(selected, 3 - night)) return {index: selected, number: 3 - night};
  for (let offset = 1; offset < incidents.length; offset++) {
    const index = (selected + offset) % incidents.length;
    for (const number of [1, 2]) if (available(index, number)) return {index, number};
  }
}

function renderPostmortem() {
  const demo = run.phase !== "done" && (run.id === exampleId || Boolean(summaryPreview)) && location.hash === "#postmortem";
  pm.hidden = run.phase !== "done" && !demo;
  if (pm.hidden) {
    pm.removeAttribute("data-shift");
    $("#pm-save").removeAttribute("href");
    return;
  }
  const data = postmortemData(demo);
  const scene = incidents[selected];
  const set = (selector, value) => { pm.querySelector(selector).textContent = value; };
  const key = run.id + (demo ? "-example" : "");
  if (pm.dataset.shift !== key) {
    pm.dataset.shift = key;
    all("#postmortem details").forEach(drawer => { drawer.open = false; });
    sampleControl.max = scene.samples.length;
    sampleControl.value = sampleControl.max;
  }
  set("#pm-ticket", data.ticket);
  set("#pm-night", data.cycle);
  set("#pm-state", demo ? text("Пример", "Example") : text("Закрыт", "Resolved"));
  set("#pm-incident", data.title);
  set("#pm-time", text("Алерт ", "Alert ") + scene.time + " UTC");
  $("#pm-time").dateTime = scene.time;
  set("#pm-effect", data.effect);
  set("#pm-service", scene.service);
  set("#pm-ns", scene.ns);
  set("#pm-sev", scene.severity);
  set(".measure", scene.measure[language]);
  set(".normal", entries[selected].querySelector(".normal").textContent);
  const points = entries[selected].querySelector("polyline").getAttribute("points");
  pmPlot.querySelector("polyline").setAttribute("points", points);
  pmPlot.querySelector("polygon").setAttribute("points", "0,28 " + points + " 115,28");
  updateChart();
  set("#pm-headline", data.headline);
  set("#pm-cause", data.cause);
  set("#pm-fix", data.fix);
  set("#pm-restored", data.check.title);
  set("#pm-prevent", data.prevent);
  $("#pm-docs").href = data.docs;
  $("#pm-evidence .pm-output").replaceChildren(...data.evidence.map(item => renderProof(item)));
  $("#pm-check .pm-output").replaceChildren(renderProof(data.check, false));
  $("#pm-attempts").hidden = !data.attempts.length;
  set("#pm-attempts .pm-tally", pad(data.attempts.length));
  $("#pm-attempts .pm-output").replaceChildren(...data.attempts.map(item => renderProof(item)));

  fitColumns(pm);
  const save = $("#pm-save");
  save.download = [data.ticket, run.id, language].join("-") + ".md";
  save.href = "data:text/markdown;charset=utf-8," + encodeURIComponent(markdownReport(data));
  const next = nextIncident();
  $("#pm-compare").hidden = demo || sessions.get(scene.id + "-" + (3 - night))?.phase !== "done";
  const toResults = summaryPreview || (!demo && !next);
  $("#pm-results").hidden = Boolean(toResults || demo);
  set("#pm-next span", toResults ? text("Итоги смены", "Shift summary")
    : demo ? text("Начать смену", "Start shift")
    : next.index === selected ? text("Перейти к ночи ", "Start night ") + pad(next.number)
    : text("Следующий инцидент", "Next incident"));
}

$("#pm-next").onclick = () => {
  if (summaryPreview) {
    location.hash = "results";
    return;
  }
  if (run.phase === "done") {
    const next = nextIncident();
    if (!next) {
      location.hash = "results";
      return;
    }
    night = next.number;
    updateLog();
    select(next.index);
  }
  location.hash = "terminal";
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
