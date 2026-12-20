"use strict";

const results = $("#results");
const scoreCap = scoring.maximum;
const resultSlots = [1, 2].flatMap(number => incidents.map((scene, index) => ({
  scene, index, number, id: scene.id + "-" + number,
  ticket: ticketFor(index, number)
})));
const possible = resultSlots.length * scoreCap;

// Example outcomes never enter the player's session map.
function exampleResults() {
  const sample = new Map();
  for (const slot of resultSlots) {
    const drill = new Shift(pairs.find(p => p.id === slot.scene.id), slot.number - 1);
    const problem = drill.night;
    drill.hint = ["worker-1", "rollout-2"].includes(slot.id);
    problem.evidence.forEach(i => drill.inspect(i));
    if (slot.id === "checkout-2") drill.apply(problem.feedback.findIndex(Boolean));
    drill.apply(problem.fix);
    drill.inspect(problem.verify);
    sample.set(slot.id, drill);
  }
  return sample;
}

function hasActivity(shift) {
  return shift && (shift.phase !== "inspect" || shift.hint || shift.commands?.size > 0 ||
    shift.history.some(cmd => !seniorHelp.test(cmd) && cmd !== "clear" && cmd !== "history"));
}

function winningSlot() {
  const current = selectedSlot();
  const completed = slot => sessions.get(slot.id)?.phase === "done";
  return summaryPreview || completed(current) ? current : resultSlots.find(completed) || current;
}

function scoreSheet() {
  const source = summaryPreview || sessions;
  const items = resultSlots.map(slot => {
    const shift = source.get(slot.id);
    const resolved = shift?.phase === "done";
    const label = resolved ? findings[slot.id].headline[language]
      : shift?.phase === "verify" ? text("Проверить исправление", "Verify recovery")
      : shift?.ready ? senior ? text("Изменить релиз", "Change release") : text("Выбрать решение", "Choose a fix")
      : hasActivity(shift) ? text("В работе", "In progress") + " · " + text("Улики ", "Clues ") + shift.clues + "/2"
      : text("Начать диагностику", "Start diagnosis");
    return {...slot, shift, resolved, label, points: resolved ? shift.score : 0};
  });
  const closed = items.filter(item => item.resolved);
  return {
    items, count: closed.length, complete: closed.length === items.length,
    points: closed.reduce((sum, item) => sum + item.points, 0),
    verifications: items.reduce((sum, item) => sum + (item.shift?.proofs?.length || 0), 0),
    hints: closed.filter(item => item.shift.hint).length,
    misses: closed.reduce((sum, item) => sum + item.shift.misses.size, 0)
  };
}

const resultArt = $(".result-art");
let currentArt;
function showPeaks(scene) {
  if (currentArt === scene) return;
  currentArt = scene;
  resultArt.querySelector("img").src = terrainImages[incidents.indexOf(scene)].dataset.src;
  resultArt.style.setProperty("--px", scene.peak[0] / 10 + "%");
  resultArt.style.setProperty("--py", scene.peak[1] / 6.5 + "%");
}

if (window.IntersectionObserver) {
  const observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    if (!currentArt) showPeaks(incidents[1]);
    observer.disconnect();
  }, {rootMargin: "200px 0px"});
  observer.observe(resultArt);
  const ruler = $(".score-ruler");
  new IntersectionObserver(([entry]) => {
    ruler.classList.toggle("in-view", entry.isIntersecting);
  }, {threshold: .5}).observe(ruler);
} else {
  showPeaks(incidents[1]);
}

const nightGroups = all(".result-night");
for (const button of all(".result-caption button")) {
  button.onclick = () => {
    const heading = document.getElementById(button.getAttribute("aria-controls"));
    heading.focus({preventScroll: true});
    heading.closest(".result-night").scrollIntoView({
      block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth"
    });
  };
}

const resultRows = resultSlots.map(slot => {
  const group = nightGroups[slot.number - 1];
  const mark = document.createElement("i");
  group.querySelector(".night-trace").append(mark);
  const button = $("#result-template").content.firstElementChild.cloneNode(true);
  button.dataset.result = slot.id;
  button.querySelector(".result-ticket").textContent = slot.ticket;
  button.onclick = () => openSlot(slot, summaryPreview ? "summary" : null);
  button.onpointerenter = button.onfocus = () => {
    showPeaks(slot.scene);
    mark.classList.add("highlight");
  };
  button.onpointerleave = button.onblur = () => mark.classList.remove("highlight");
  group.querySelector(".results-table").append(button);
  return {button, mark};
});
$(".result-list").onpointerleave = () => showPeaks(incidents[1]);

function renderResults() {
  const sheet = scoreSheet();
  const {count, points, hints, misses, items, complete} = sheet;
  $("#results .star-line").hidden = !complete || Boolean(summaryPreview || exampleId);
  const started = items.some(item => hasActivity(item.shift));
  const put = (selector, value) => { $(selector).textContent = value; };
  const progress = count + "/" + items.length;
  const state = summaryPreview ? text("Пример", "Example")
    : complete ? text("Смена завершена", "Shift complete")
    : started ? text("Смена идёт", "On duty") : text("До начала смены", "Not started");
  put("#result-state", state);
  put("#score-heading", senior ? "Senior DevOps" : text("Общий счёт", "Total score"));
  put("#result-count", progress);
  put("#log-count", summaryPreview ? "" : progress);
  put("#result-total", points);
  put("#result-maximum", possible);
  put("#result-percent", (points / possible).toLocaleString(language, {style: "percent", maximumFractionDigits: 2}));
  put("#result-hints", pad(senior ? sheet.verifications : hints));
  put("#result-misses", pad(misses));
  put("#result-base", count ? "+" + count * scoreCap : "0");
  put("#result-hint-cost", senior ? "/ " + items.length * 2 : hints ? "−" + hints * scoring.hint : "0");
  put("#result-miss-cost", misses ? "−" + misses * scoring.mistake : "0");
  results.style.setProperty("--earned", points / possible * 100 + "%");
  put("#result-continue span", summaryPreview || !started ? text("Начать смену", "Start shift")
    : complete ? text("Новая смена", "New shift") : text("Продолжить смену", "Resume shift"));

  nightGroups.forEach((group, i) => {
    const subset = items.filter(slot => slot.number === i + 1);
    const sum = subset.reduce((total, row) => total + row.points, 0);
    group.querySelector(".subtotal").textContent = sum + " / " + subset.length * scoreCap;
    group.classList.toggle("complete", subset.every(row => row.resolved));
  });
  items.forEach(({ticket, scene, number, resolved, label, points, shift}, i) => {
    const {button, mark} = resultRows[i];
    const title = scene.title[language];
    const action = resolved ? text("Открыть разбор", "Open postmortem") : text("Открыть терминал", "Open terminal");
    button.classList.toggle("resolved", resolved);
    const active = !resolved && Boolean(hasActivity(shift));
    button.classList.toggle("active-case", active);
    mark.classList.toggle("active-case", active);
    mark.classList.toggle("resolved", resolved);
    for (const el of [button, mark]) el.style.setProperty("--score", points / scoreCap);
    button.querySelector("strong").textContent = title;
    button.querySelector(".result-text span").textContent = label;
    button.querySelector(".row-score").textContent = resolved ? points : "—";
    const score = resolved ? points + text(" баллов", " points") : "";
    button.setAttribute("aria-label", [ticket, text("Ночь ", "Night ") + pad(number), title, label, score, action].filter(Boolean).join(". "));
    button.title = resolved ? action + " · " + (senior ? "Senior DevOps" : text("Подсказки ", "Hints ") + Number(shift.hint))
      + " · " + text("Ошибки ", "Wrong fixes ") + shift.misses.size : action;
  });
  const file = $("#result-file");
  $("#result-card").hidden = !count;
  put("#result-card span", text("Карточка смены", "Shift card"));
  file.hidden = !count;
  $("#result-copy").hidden = !count;
  $("#result-victory").hidden = $("#result-invite").hidden = Boolean(summaryPreview || !count);
  if (!$("#result-victory").hidden) {
    put("#result-victory span", text("Карточка победы", "Victory card"));
    put("#result-victory small", winningSlot().ticket);
  }
  if (count) {
    file.download = "kube-after-dark-" + (senior ? "senior-" : summaryPreview ? "example-" : "") + "shift-" + language + ".md";
    file.href = "data:text/markdown;charset=utf-8," + encodeURIComponent(shiftReport(sheet, state));
  } else file.removeAttribute("href");
}

function shiftReport(sheet, state) {
  const lines = [
    "# Kube After Dark · " + (senior ? "Senior DevOps · " : "") + $("#result-title").textContent,
    [state, sheet.points + "/" + possible, text("Закрыто ", "Resolved ") + sheet.count + "/" + sheet.items.length,
      senior ? text("Проверки ", "Verifications ") + sheet.verifications : text("Подсказки ", "Hints ") + sheet.hints,
      text("Ошибки ", "Wrong fixes ") + sheet.misses].join(" · ")
  ];
  for (const row of sheet.items) {
    if (row.index === 0) lines.push("## " + text("Ночь ", "Night ") + pad(row.number));
    lines.push("### " + row.ticket + " · " + row.scene.title[language] + (row.resolved ? " · " + row.points + "/100" : ""));
    if (!row.resolved) {
      lines.push(row.label);
      continue;
    }
    const {night: problem, pair, hint, misses} = row.shift;
    lines.push(problem.cause[language], pair.fixes[problem.fix][language], problem.prevent[language]);
    if (senior) lines.push(...[row.shift.change, ...row.shift.proofs.map(p => p.cmd)].map(cmd => "`" + cmd + "`"));
    lines.push((senior ? "" : text("Подсказки ", "Hints ") + Number(hint) + " · ") + text("Ошибки ", "Wrong fixes ") + misses.size);
  }
  return lines.join("\n\n") + "\n";
}

// Keep personal bests from earlier releases separate from the active shift.
function bestKey(id) {
  return (senior ? "kad:senior:best:" : "kad:") + id;
}

function bestScore(id) {
  try {
    const score = Number(localStorage.getItem(bestKey(id)));
    if (Number.isInteger(score) && score > 0 && score <= scoreCap) return score;
  } catch { /* Local storage is optional. */ }
  return 0;
}

function saveBestScore(shift) {
  if (shift.score <= bestScore(shift.id)) return;
  try { localStorage.setItem(bestKey(shift.id), String(shift.score)); } catch {}
}

$("#score-info").onclick = () => {
  const rules = node("p", "", senior ? text(
    "За закрытый инцидент даётся 100 баллов. Каждая новая неверная правка стоит 20 баллов. После изменения нужны две проверки — состояние кластера и метрика сервиса. Рекорды Senior DevOps сохраняются отдельно.",
    "Each resolved incident earns 100 points. A distinct wrong change costs 20. Verify both cluster health and the service metric after each change. Senior DevOps has separate personal bests."
  ) : text(
    "В общий счёт идут только закрытые инциденты. Каждый приносит до 100 баллов. Подсказка стоит 15 баллов, каждый неверный вариант решения — 20. Повторная подсказка и команды бесплатны.",
    "Only verified recoveries count. Each incident is worth up to 100 points. A hint costs 15 points and each wrong fix costs 20. Reopening a hint and running commands are free."
  ));
  const best = resultSlots.reduce((sum, slot) => sum + bestScore(slot.id), 0);
  const title = $("#score-info").getAttribute("aria-label");
  if (!best || summaryPreview) return pop(title, rules);
  pop(title, rules, node("p", "font-mono", text("Сумма личных рекордов ", "Sum of personal bests ") + best + "/" + possible));
};

$("#result-continue").onclick = () => {
  if (summaryPreview) {
    summaryPreview = null;
    if (scoreSheet().complete) return navigate("results");
  }
  const {items, complete} = scoreSheet();
  if (!complete) {
    const open = items.filter(row => !row.resolved);
    openSlot(open.find(row => row.id === run.id && hasActivity(row.shift)) || open.find(row => hasActivity(row.shift)) || open[0]);
    return;
  }
  const confirm = node("button", "restart-confirm", text("Начать новую смену", "Start a new shift"));
  confirm.type = "button";
  confirm.onclick = () => {
    dialog.close();
    resetProgress();
    openSlot(resultSlots[0]);
  };
  pop(text("Новая смена?", "New shift?"), node("p", "", text(
    "Счёт, команды и разборы всех инцидентов этой смены сбросятся. Если нужен отчёт, сначала скачай его.",
    "This clears the score, commands and postmortems for this shift. Download the report first if you want to keep it."
  )), confirm);
};

let copyTimer;
$("#result-copy").onclick = () => {
  const {points, count} = scoreSheet();
  const slot = winningSlot();
  const url = drillURL(slot.scene, slot.number);
  const title = senior ? "Senior DevOps" : summaryPreview ? text("Пример смены", "Example shift") : text("Ночная смена", "Night shift");
  const message = "Kube After Dark · " + title + " · " + points + "/" + possible +
    "\n" + text("Закрыто инцидентов ", "Resolved incidents ") + count + "/" + resultSlots.length + "\n" + url;
  copyResult(message, $("#result-copy span"));
};

async function copyResult(message, caption) {
  try {
    await navigator.clipboard.writeText(message);
    caption.textContent = text("Скопировано", "Copied");
    clearTimeout(copyTimer);
    copyTimer = setTimeout(() => { caption.textContent = text("Скопировать итог", "Copy result"); }, 2000);
  } catch {
    const field = node("textarea", "result-manual");
    field.readOnly = true;
    field.value = message;
    field.setAttribute("aria-label", text("Результат", "Result"));
    pop(text("Скопировать итог", "Copy result"), field);
    field.select();
  }
}
