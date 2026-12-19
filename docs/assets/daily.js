"use strict";

let savedDay;
let dailyTimer;
let records = {};

function loadDaily() {
  const day = dailyCalendar.day();
  if (savedDay !== day) {
    dailySessions.clear();
    savedDay = day;
  }
  return {day, ...dailyCalendar.assignment(day)};
}

function readDailyValue(key) {
  let raw;
  try { raw = localStorage.getItem(progressKey + key); }
  catch { canSave = false; return; }
  if (!raw || raw.length > 250000) return;
  try { return JSON.parse(raw); } catch { return; }
}

function restoreDaily() {
  if (!canSave) return;
  const history = readDailyValue("days");
  const saved = readDailyValue("run");
  if (!canSave) return;
  records = {};
  for (const [day, item] of Object.entries(history || {})) {
    if (!/^\d{4}-\d\d-\d\d$/.test(day) || !Array.isArray(item)) continue;
    const [points, count] = item;
    if ([60, 80, 100].includes(points) && Number.isSafeInteger(count) && count >= 5) records[day] = item;
  }
  const slot = slotById(daily.id);
  sessions.clear();
  delete records[daily.day];
  if (saved?.day !== daily.day || saved.id !== daily.id) return;
  // Recompute the score and investigation stages from the same CLI actions as Senior.
  try {
    const shift = readShift(slot, saved);
    if (!shift || !Number.isSafeInteger(saved.count) || saved.count < shift.milestones.length) return;
    shift.dailyCount = saved.count;
    sessions.set(slot.id, shift);
    if (shift.phase === "done") records[daily.day] = [shift.score, saved.count];
  } catch { /* An unreadable attempt does not invalidate previous days. */ }
}

function saveDaily(record, shift) {
  const count = shift.dailyCount || 0;
  const {day, id} = daily;
  if (day !== dailyCalendar.day()) return;
  storeProgress("run", JSON.stringify({...record, day, id, count}));
  if (shift.phase === "done") {
    records[day] = [shift.score, count];
    storeProgress("days", JSON.stringify(records));
  }
}

function tickDaily() {
  const now = Date.now();
  const seconds = Math.ceil((dailyCalendar.next(now) - now) / 1000);
  const clock = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map(pad).join(":");
  all(".countdown").forEach(el => {
    el.textContent = clock;
    el.dateTime = "PT" + seconds + "S";
  });
  $(".day-arc").style.strokeDashoffset = 1 - seconds / 86400;
}

function refreshDaily() {
  if (!daily) return false;
  if (daily.day === dailyCalendar.day()) {
    tickDaily();
    return false;
  }
  for (const modal of all("dialog[open]")) modal.close();
  const slot = selectMode("daily");
  navigate("top", slot, {replace: true});
  $("#summary").textContent = text("Новое задание. ", "New challenge. ") + $("#summary").textContent;
  return true;
}

document.addEventListener("visibilitychange", () => { if (!document.hidden) refreshDaily(); });
window.addEventListener("pageshow", refreshDaily);

function renderDailyMode() {
  document.body.classList.toggle("daily", Boolean(daily));
  results.hidden = Boolean(daily);
  $("#daily-strip").hidden = $("#daily-budget").hidden = $("#daily-remaining").hidden = !daily;
  $("#restart").hidden = Boolean(daily);
  $("#daily").hidden = true;
  $("#eyebrow-label").textContent = daily ? "Daily / " + daily.day + " UTC" : "Kubernetes simulator";
  for (const link of all(".dispatch-meta a:first-child, .pm-journal, .navbar .jump-link")) {
    link.href = !daily ? "#journal" : link.matches(".jump-link") ? "#terminal" : "#top";
    if (daily) link.querySelector("span").textContent = link.matches(".jump-link")
      ? text("Терминал", "Terminal") : text("К началу", "Home");
  }
  clearInterval(dailyTimer);
  if (!daily) return;
  tickDaily();
  dailyTimer = setInterval(refreshDaily, 1000);
  document.title = "Daily Challenge · " + daily.day + " — Kube After Dark";
  const set = (name, ru, en) => { $('[data-text="' + name + '"]').textContent = text(ru, en); };
  set("first", "Задача", "Daily");
  set("second", "дня", "challenge");
  set("hint", "Цель — до " + daily.par + " команд", "Aim for " + daily.par + " commands or fewer");
  set("step1", "У всех одно задание до 00:00 UTC. Попытка одна, её можно продолжить в этом браузере.",
    "Everyone gets the same incident until 00:00 UTC. You can resume your single attempt in this browser.");
  set("step2", "Найди две улики, измени один параметр через Helm и проверь кластер и метрику сервиса.",
    "Find two clues, change one Helm value, then verify cluster health and the service metric.");
  set("step3", "Цель — до " + daily.par + " команд. Учитываются все принятые команды, включая повторы. help, history, clear и ошибки ввода не считаются.",
    "Aim for " + daily.par + " commands or fewer. Accepted repeats count. Help, history, clear and syntax errors are free.");
  set("step4", "Каждая новая неверная правка стоит 20 из 100 баллов. Превышение цели не снижает счёт. Решай каждый день, чтобы продлить серию.",
    "Each distinct wrong fix costs 20 of 100 points. Going over the target is allowed and costs no points. Solve every day to grow your streak.");
}

$("#daily-rules").onclick = () => $("#guide").showModal();

function renderWeek(stats) {
  const days = new Intl.DateTimeFormat(language, {weekday: "short", timeZone: "UTC"});
  const week = $(".daily-week");
  week.setAttribute("aria-label", text("Последние семь дней по UTC", "Last seven days in UTC"));
  week.replaceChildren(...stats.week.map(({day, done}) => {
    const item = node("li", done ? "solved" : "");
    const date = node("time", "font-mono", day.slice(-2));
    date.dateTime = day;
    const today = day === daily.day;
    if (today) item.setAttribute("aria-current", "date");
    const status = done ? records[day][0] + "/100 · " + text("Команд ", "Commands ") + records[day][1]
      : today ? text("Сегодня", "Today") : text("Нет результата", "No result");
    item.title = day + " · " + status;
    item.setAttribute("aria-label", item.title);
    item.append(node("span", "", days.format(new Date(day))), date, node("i", ""));
    return item;
  }));
  all(".streak").forEach(el => { el.textContent = pad(stats.streak); });
}

function renderDailyTrace() {
  const trace = $("#daily-steps");
  const steps = run.milestones;
  const index = Number(trace.querySelector("[aria-pressed=true]")?.value ?? steps.length - 1);
  const buttons = steps.map((cmd, i) => {
    const step = node("button", "font-mono");
    step.type = "button";
    step.value = i;
    const verified = run.proofs[i - (steps.length - 2)];
    const title = verified ? (verified.kind === "cluster" ? text("Состояние кластера", "Cluster health") : text("Метрика сервиса", "Service metric"))
      : cmd === run.change ? text("Изменение релиза", "Release change")
      : i < 2 ? text("Улика ", "Clue ") + (i + 1) : text("Отклонённая правка", "Rejected change");
    const tool = cmd.split(" ")[0];
    step.append(node("span", "", pad(i + 1)), node("i", ""), node("span", "", tool === "k" ? "kubectl" : tool));
    step.setAttribute("aria-label", (i + 1) + " · " + title);
    step.onclick = () => {
      for (const btn of trace.children) btn.setAttribute("aria-pressed", String(btn === step));
      $("#daily-stage").textContent = title;
      $("#daily-line").textContent = cmd;
    };
    return step;
  });
  trace.replaceChildren(...buttons);
  (buttons[index] || buttons.at(-1)).onclick();
}

function dailyResult() {
  const {day, par} = daily;
  return {day, par, points: run.score, commands: run.dailyCount, misses: run.misses.size, streak: daily.stats.streak};
}

function renderDaily() {
  const done = run.phase === "done";
  const count = run.dailyCount || 0;
  const {day, par} = daily;
  const stats = daily.stats = dailyCalendar.stats(day, Object.keys(records));
  renderWeek(stats);
  const start = $("#start");
  start.href = done ? "#daily" : "#terminal";
  start.querySelector("span").textContent = done ? text("Итог дня", "Daily result")
    : count ? text("Продолжить", "Resume") : text("Начать", "Start challenge");
  start.toggleAttribute("data-progress", count > 0);
  $("#daily-count").textContent = pad(count);
  $("#daily-par").textContent = pad(par);
  $("#daily-ticks").replaceChildren(...Array.from({length: par}, (_, i) => node("i", i < count ? "used" : "")));
  $("#daily-budget").classList.toggle("over", count > par);
  $("#daily").hidden = !done || view === "monitoring";
  if (!done) return;
  $("#daily-score").textContent = run.score;
  $("#daily-date").textContent = day + " UTC";
  $("#daily-date").dateTime = day;
  $("#daily-cost").textContent = run.misses.size ? text("Неверные правки", "Wrong fixes") + " · −" + (100 - run.score)
    : text("Без неверных правок", "No wrong fixes");
  $("#daily-goal").textContent = count <= par ? text("Цель выполнена", "Target met") : text("Сверх цели", "Over target") + " · +" + (count - par);
  $("#daily-goal").classList.toggle("missed", count > par);
  $("#daily-outcome").textContent = text("Команд выполнено ", "Commands used ") + count + " / " + par +
    text(" · Обе проверки пройдены", " · Both checks passed");
  $("#daily-best").textContent = pad(stats.best);
  $("#daily-total").textContent = pad(stats.total);
  renderDailyTrace();
}

$("#daily-card").onclick = () => openDailyCard(dailyResult());
$("#daily-copy").onclick = () => {
  const {day, points, commands, par, streak} = dailyResult();
  const message = "Kube After Dark · Daily Challenge · " + day + " UTC\n" + points + "/100 · " +
    text("Команды ", "Commands ") + commands + "/" + par + text(" · Дней подряд ", " · Streak ") + streak + "\n" + drillURL();
  copyResult(message, $("#daily-copy span"));
};
