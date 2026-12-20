"use strict";

let savedDay;
let dailyTimer;
let records = {};

function loadDaily(pinned, requestedVersion) {
  const today = dailyCalendar.day();
  const day = pinned || today;
  if (savedDay !== today) {
    dailySessions.clear();
    savedDay = today;
  }
  const version = (pinned && requestedVersion) || dailyCalendar.versionFor(day);
  const archive = day !== today || version !== dailyCalendar.versionFor(today);
  return {day, pinned, version, archive, ...dailyCalendar.assignment(day, version)};
}

function dailyLabel() {
  return daily.archive ? text("Архив Daily", "Daily replay") : "Daily Challenge";
}

function challengeLabel() {
  if (interview) return text("Интервью", "Interview");
  return friend ? text("Вызов другу", "Challenge a Friend") : dailyLabel();
}

function restoreDays() {
  const history = readSavedValue("days");
  if (!canSave) return;
  records = {};
  for (const [day, item] of Object.entries(history || {})) {
    if (!/^\d{4}-\d\d-\d\d$/.test(day) || !Array.isArray(item)) continue;
    const [points, count] = item;
    if ([60, 80, 100].includes(points) && Number.isSafeInteger(count) && count >= 5) records[day] = item;
  }
  delete records[daily.day];
}

function restoreChallenge() {
  if (!canSave) return;
  const saved = readSavedValue("run");
  if (!canSave) return;
  if (daily && !daily.archive) restoreDays();
  if (!canSave) return;
  const slot = slotById(challenge.id);
  sessions.clear();
  if (saved?.day !== challenge.day || saved.id !== challenge.id) return;
  if (daily && saved.version !== undefined && saved.version !== daily.version) return;
  // Recompute the score and investigation stages from the same CLI actions as Senior.
  try {
    const shift = readShift(slot, saved);
    if (!shift || shift.commandCount === null) return;
    if (friend && shift.phase === "done") {
      // Legacy results get a stable rematch without changing their own URL or score.
      if (friendLink.validRound(saved.rematch)) shift.rematch = saved.rematch;
      else {
        shift.rematch = newRound();
        storeProgress("run", JSON.stringify({...saved, rematch: shift.rematch}));
      }
    }
    sessions.set(slot.id, shift);
    if (daily && !daily.archive && shift.phase === "done") records[daily.day] = [shift.score, saved.count];
  } catch { /* An unreadable attempt does not invalidate previous days. */ }
}

function saveChallenge(record, shift) {
  const {day, id} = challenge;
  const live = daily && !daily.archive;
  if (live && day !== dailyCalendar.day()) return;
  if (friend && shift.phase === "done") shift.rematch ??= newRound();
  storeProgress("run", JSON.stringify({...record, day, id, version: daily?.version, rematch: shift.rematch}));
  if (friend && canSave) {
    try { localStorage.setItem("kad:friend:last", friendLink.url(location.href, friend).search); }
    catch { /* The run itself remains accessible through its link. */ }
  }
  if (live && shift.phase === "done") {
    records[day] = [shift.score, record.count];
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
  if (!daily || daily.archive) return false;
  if (daily.day === dailyCalendar.day()) {
    tickDaily();
    return false;
  }
  for (const modal of all("dialog[open]")) modal.close();
  const slot = selectMode("daily", daily.pinned, daily.version);
  navigate("top", slot, {replace: true});
  $("#summary").textContent = (daily.archive ? text("День завершён. ", "This day has ended. ")
    : text("Новое задание. ", "New challenge. ")) + $("#summary").textContent;
  return true;
}

document.addEventListener("visibilitychange", () => { if (!document.hidden) refreshDaily(); });
window.addEventListener("pageshow", refreshDaily);

function renderChallengeMode() {
  document.body.classList.toggle("friend", Boolean(friend));
  document.body.classList.toggle("daily", Boolean(daily));
  document.body.classList.toggle("daily-replay", Boolean(daily?.archive));
  results.hidden = Boolean(challenge);
  $("#daily-strip").hidden = !daily;
  $("#daily-budget").hidden = !(friend || daily);
  $("#friend-strip").hidden = $("#friend-invite").hidden = $("#friend-board").hidden = !friend;
  $("#day-invite").hidden = !daily;
  $("#friend-reply").hidden = $("#friend-rematch").hidden = !friend;
  $("#daily-remaining").hidden = !daily || daily.archive;
  $("#restart").hidden = Boolean(challenge);
  $("#daily").hidden = true;
  $("#eyebrow-label").textContent = daily ? "Daily / " + daily.day + " UTC" : "Kubernetes simulator";
  for (const link of all(".dispatch-meta a:first-child, .pm-journal, .navbar .jump-link")) {
    link.href = !challenge ? "#journal" : link.matches(".jump-link") ? "#terminal" : "#top";
    if (challenge) link.querySelector("span").textContent = link.matches(".jump-link")
      ? text("Терминал", "Terminal") : text("К началу", "Home");
  }
  clearInterval(dailyTimer);
  renderInterviewMode();
  if (friend) return renderFriendMode();
  if (!daily) return;
  if (!daily.archive) {
    tickDaily();
    dailyTimer = setInterval(refreshDaily, 1000);
  }
  document.title = dailyLabel() + " · " + daily.day + " — Kube After Dark";
  $("#daily-title").textContent = dailyLabel();
  $("#daily-title").lang = daily.archive ? language : "en";
  const set = (name, ru, en) => { $('[data-text="' + name + '"]').textContent = text(ru, en); };
  set("first", daily.archive ? "Архив" : "Задача", "Daily");
  set("second", daily.archive ? "Daily" : "дня", daily.archive ? "replay" : "challenge");
  set("hint", "Цель — до " + daily.par + " команд", "Aim for " + daily.par + " commands or fewer");
  set("step1", "У всех одно задание до 00:00 UTC. Попытка одна, её можно продолжить в этом браузере.",
    "Everyone gets the same incident until 00:00 UTC. You can resume your single attempt in this browser.");
  set("step2", "Найди две улики, измени один параметр через Helm и проверь кластер и метрику сервиса.",
    "Find two clues, change one Helm value, then verify cluster health and the service metric.");
  set("step3", "Цель — до " + daily.par + " команд. Учитываются все принятые команды, включая повторы. help, history, clear и ошибки ввода не считаются.",
    "Aim for " + daily.par + " commands or fewer. Accepted repeats count. Help, history, clear and syntax errors are free.");
  set("step4", "Каждая новая неверная правка стоит 20 из 100 баллов. Превышение цели не снижает счёт. Решай каждый день, чтобы продлить серию.",
    "Each distinct wrong fix costs 20 of 100 points. Going over the target is allowed and costs no points. Solve every day to grow your streak.");
  if (daily.archive) {
    set("step1", "Это задание из архива. Тренировка не меняет серию и не расходует сегодняшнюю попытку.",
      "This is a past challenge. Replaying it does not affect your streak or use today’s attempt.");
    set("step4", "Каждая новая неверная правка стоит 20 баллов. Превышение цели не снижает счёт.",
      "Each distinct wrong fix costs 20 points. Going over the target costs no points.");
  }
}

$("#daily-rules").onclick = () => $("#guide").showModal();
all("[data-today]").forEach(button => button.onclick = () => navigate("top", selectMode("daily")));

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
  return {day, par, points: run.score, commands: run.commandCount, misses: run.misses.size, streak: daily.stats?.streak};
}

function renderChallenge() {
  const done = run.phase === "done";
  const count = run.commandCount || 0;
  const {day, par} = challenge;
  if (daily && !daily.archive) {
    daily.stats = dailyCalendar.stats(day, Object.keys(records));
    renderWeek(daily.stats);
  }
  const start = $("#start");
  start.href = done ? "#daily" : "#terminal";
  start.querySelector("span").textContent = done ? friend ? text("Итог дуэли", "Duel result") : text("Итог дня", "Daily result")
    : count ? text("Продолжить", "Resume") : friend ? text("Принять вызов", "Take challenge") : text("Начать", "Start challenge");
  start.toggleAttribute("data-progress", count > 0);
  $("#daily-count").textContent = pad(count);
  $("#daily-par").textContent = pad(par);
  const ticks = Math.min(par, 20);
  $("#daily-ticks").replaceChildren(...Array.from({length: ticks}, (_, i) => node("i", i * par < count * ticks ? "used" : "")));
  $("#daily-budget").classList.toggle("over", count > par);
  $("#daily").hidden = !done || view === "monitoring";
  if (friend) renderFriendProgress(count, done);
  if (!done) return;
  $("#daily-score").textContent = run.score;
  $("#daily-date").textContent = day + " UTC";
  $("#daily-date").dateTime = day;
  $("#daily-cost").textContent = run.misses.size ? text("Неверные правки", "Wrong fixes") + " · −" + (100 - run.score)
    : text("Без неверных правок", "No wrong fixes");
  if (friend) finishFriendResult();
  else {
    $("#daily-goal").textContent = count <= par ? text("Цель выполнена", "Target met") : text("Сверх цели", "Over target") + " · +" + (count - par);
    $("#daily-goal").classList.toggle("missed", count > par);
    $("#daily-outcome").textContent = text("Команд выполнено ", "Commands used ") + count + " / " + par +
      text(" · Обе проверки пройдены", " · Both checks passed");
  }
  if (daily && !daily.archive) {
    $("#daily-best").textContent = pad(daily.stats.best);
    $("#daily-total").textContent = pad(daily.stats.total);
  }
  renderDailyTrace();
}

$("#daily-card").onclick = () => friend
  ? openFriendCard(friend, run.score, run.commandCount)
  : openDailyCard(dailyResult());
$("#daily-copy").onclick = () => {
  if (friend) return copyFriendResult();
  const {day, points, commands, par, streak} = dailyResult();
  const series = daily.archive ? "" : text(" · Дней подряд ", " · Streak ") + streak;
  const message = "Kube After Dark · " + dailyLabel() + " · " + day + " UTC\n" + points + "/100 · " +
    text("Команды ", "Commands ") + commands + "/" + par + series + "\n" + drillURL();
  copyResult(message, $("#daily-copy span"));
};
