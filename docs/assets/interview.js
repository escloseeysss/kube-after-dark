"use strict";

const interviewIds = resultSlots.map(slot => slot.id);
let interviewBackup;
let interviewTimer;

function setInterview(state) {
  sessions = new Map();
  interview = challenge = state || {id: interviewIds[0]};
  if (state) state.day = dailyCalendar.day(state.startedAt);
  return slotById(interview.id);
}

function loadInterview() {
  const saved = canSave ? readSavedValue("run") : interviewBackup;
  const state = interviewCore.restore(saved, interviewIds);
  if (!state) return setInterview(null);
  let shift;
  try { shift = readShift(slotById(state.id), saved.shift); } catch { return setInterview(null); }
  if (!shift || shift.commandCount === null || (state.answers.length && shift.phase !== "done")) return setInterview(null);
  const slot = setInterview(state);
  sessions.set(state.id, shift);
  if (state.reason !== saved.reason) saveInterview(saved.shift);
  return slot;
}

function saveInterview(shift) {
  if (interview.startedAt === undefined) return;
  const {id, startedAt, answers, endedAt, reason, optionOrder} = interview;
  interviewBackup = {id, startedAt, answers, endedAt, reason, optionOrder, shift};
  if (canSave) storeProgress("run", JSON.stringify(interviewBackup));
}

function syncInterview() {
  for (const modal of all("dialog[open]")) modal.close();
  const slot = loadInterview();
  navigate(view, slot, {replace: true, scroll: view !== interviewScreen(view)});
}

function interviewScreen(requested) {
  if (interview.startedAt === undefined || requested === "top") return "top";
  const restored = sessions.get(interview.id)?.phase === "done";
  if (interview.reason) return restored && requested === "postmortem" ? requested : "interview";
  if (restored) return "interview";
  return requested === "monitoring" ? requested : "terminal";
}

function beginInterview() {
  if (!interview || interview.endedAt === null) return;
  const slot = setInterview(interviewCore.start(interviewIds, interview.reason ? interview.id : ""));
  navigate("terminal", slot);
  saveProgress(run);
}

function interviewBrief() {
  if (interview.reason) return text("Попытка завершена. Посмотри оценку по этапам и рекомендации перед следующим интервью.",
    "Your interview is over. Review the score breakdown and feedback before another attempt.");
  if (interview.startedAt !== undefined) return text("Таймер идёт. Вернись к заданию, чтобы успеть завершить интервью.",
    "The clock is running. Resume your attempt to finish the interview in time.");
  return text("Восстанови сервис в терминале и ответь на два вопроса по инциденту. На всё 15 минут без паузы.",
    "Restore a service in the terminal, then answer two questions about the incident. You have 15 minutes, with no pauses.");
}

function interviewTime(ms) {
  const seconds = Math.ceil(ms / 1000);
  return pad(Math.floor(seconds / 60)) + ":" + pad(seconds % 60);
}

function drawInterviewClock() {
  const ms = interview.startedAt === undefined ? interviewCore.duration : interviewCore.remaining(interview);
  const value = interviewTime(ms);
  for (const time of all(".iv-time")) {
    if (time.textContent !== value) time.textContent = value;
    time.dateTime = "PT" + Math.ceil(ms / 1000) + "S";
  }
  const elapsed = 1 - ms / interviewCore.duration;
  $("#iv-arc").setAttribute("stroke-dashoffset", elapsed);
  $("#iv-hand").setAttribute("transform", "rotate(" + 360 * elapsed + ")");
  document.body.classList.toggle("iv-urgent", ms <= 60000 && !interview.reason);
}

function tickInterview() {
  if (!interview || interview.endedAt !== null) return false;
  if (!interviewCore.expire(interview)) {
    drawInterviewClock();
    return false;
  }
  for (const modal of all("dialog[open]")) modal.close();
  saveProgress(run);
  navigate("interview", selectedSlot(), {replace: true});
  return true;
}

function interviewAcceptsCommands() {
  return interview.endedAt === null && run.phase !== "done" && !tickInterview();
}

function renderInterviewMode() {
  const active = Boolean(interview);
  clearInterval(interviewTimer);
  document.body.classList.toggle("interview", active);
  document.body.classList.remove("iv-urgent");
  $("#interview-face").hidden = $("#interview-strip").hidden = $("#interview-rules").hidden = !active;
  $("#interview").hidden = !active || view !== "interview";
  $("#interview-timer").hidden = $("#interview-stop").hidden = $("#iv-monitor").hidden = !active;
  if (!active) {
    delete document.body.dataset.interviewView;
    return;
  }
  document.body.dataset.interviewView = view;
  const live = interview.endedAt === null;
  $(".visual").setAttribute("aria-label", text("Таймер интервью", "Interview timer"));
  $(".pm-terminal span").textContent = text("Оценка", "Score");
  document.title = challengeLabel() + " · Senior DevOps — Kube After Dark";
  $("#eyebrow-label").textContent = "Senior DevOps";
  const set = (key, ru, en) => { $('[data-text="' + key + '"]').textContent = text(ru, en); };
  set("first", "DevOps", "Interview");
  set("second", "интервью", "mode");
  set("step1", "После старта у тебя 15 минут на один случайный инцидент и два вопроса. Таймер идёт и в других вкладках.",
    "Start the clock for one random incident and two questions. The 15 minutes keep running in other tabs.");
  set("step2", "Подтверди причину двумя наблюдениями и измени один параметр через Helm. За каждый этап можно получить 20 баллов. Каждая новая отклонённая правка снижает оценку за изменение на 5.",
    "Collect two observations, then change one value with Helm. Each stage is worth 20 points. Each distinct rejected change deducts 5 from the change score.");
  set("step3", "Проверь кластер и метрику сервиса, по 10 баллов за каждую проверку. Чтение данных, справка и просмотр мониторинга бесплатны.",
    "Verify cluster health and the service metric for 10 points each. Reads, CLI help and dashboards are free.");
  set("step4", "После восстановления ответь на два вопроса по 20 баллов. Для зачёта заверши оба этапа интервью и набери хотя бы 80 из 100. Когда время выйдет, получишь оценку за выполненную часть.",
    "After recovery, answer two questions worth 20 points each. Finish both parts with at least 80/100 to pass. If time runs out, you keep partial credit.");
  $("#iv-state").textContent = live ? text("Идёт интервью", "In progress") : interview.reason ? text("Завершено", "Finished") : text("До старта", "Standby");
  $("#iv-clock-label").textContent = live ? text("Осталось", "Time left") : interview.reason ? text("Остаток", "Time left") : text("На интервью", "Time limit");
  const wave = $(".iv-wave");
  if (!wave.childElementCount) {
    for (const height of [2,4,9,6,3,11,18,7,4,12,23,16,8,11,25,10,20,7,10,15,5,3,8,4,2]) {
      const bar = document.createElement("i");
      bar.style.height = height * 4 + "%";
      wave.append(bar);
    }
  }
  drawInterviewClock();
  if (live) interviewTimer = setInterval(tickInterview, 500);
}

function renderInterview() {
  const ended = Boolean(interview.reason);
  const ready = interview.startedAt === undefined;
  const start = $("#start");
  start.href = ended || run.phase === "done" ? "#interview" : "#terminal";
  start.toggleAttribute("data-progress", !ready);
  start.querySelector("span").textContent = ready ? text("Начать интервью", "Start interview")
    : ended ? text("Мой результат", "View result") : text("Продолжить", "Resume");
  if (ready) return;
  // An existing attempt must keep the questions it was graded against.
  const questions = interview.optionOrder ? interviewQuestions[run.id] : legacyInterviewQuestions[run.id] ?? interviewQuestions[run.id];
  const grades = interviewCore.score(interview, run, questions);
  $("#points").textContent = text("Практика ", "Practical ") + (grades.total - grades.discussion) + " / 60";
  if (view !== "interview") return;
  $("#interview-round").hidden = ended;
  $("#interview-result").hidden = !ended;
  $(".iv-head time").hidden = ended;
  $("#iv-postmortem").hidden = !ended || run.phase !== "done";
  $("#iv-practice").hidden = !ended || run.phase === "done";
  $("#iv-kicker").textContent = ended ? text("Итог интервью", "Interview result") : text("Этап 02 / 02", "Stage 02 / 02");
  $("#iv-ticket").textContent = $("#dispatch-id").textContent + " / " + run.pair.namespace;
  $("#iv-ridge").src = terrainImages[selected].dataset.src;
  $("#iv-incident").textContent = run.pair.title[language];
  $("#iv-stats").textContent = (ended ? interviewTime(interview.endedAt - interview.startedAt) + " · " : "") +
    text("Команд ", "Commands ") + run.commandCount + " · " + text("Отклонено правок ", "Wrong fixes ") + run.misses.size;
  if (ended) renderInterviewResult(grades, questions);
  else renderInterviewQuestion(questions[interview.answers.length]);
}

function renderInterviewQuestion(question) {
  const step = interview.answers.length;
  $("#iv-heading").textContent = text("Вопросы по инциденту", "Incident follow-up");
  $("#iv-index").textContent = text("Вопрос ", "Question ") + pad(step + 1) + " / 02";
  $("#interview-question").textContent = question.prompt[language];
  const list = $("#interview-options");
  const key = interview.startedAt + "/" + interview.id + "/" + step;
  const choice = list.dataset.step === key ? list.querySelector("input:checked")?.value : null;
  list.dataset.step = key;
  const order = interview.optionOrder?.[step] ?? [0, 1, 2];
  list.replaceChildren(...order.map((i, position) => {
    const option = question.options[i];
    const label = node("label", "iv-option");
    const radio = document.createElement("input");
    radio.type = "radio";
    radio.name = "option";
    radio.value = i;
    radio.checked = String(i) === choice;
    label.append(radio, node("span", "font-mono", "ABC"[position]), node("span", "", option[language]));
    return label;
  }));
  $("#interview-confirm").disabled = !list.querySelector("input:checked");
  $("#interview-confirm span").textContent = step ? text("Получить оценку", "See result") : text("Следующий вопрос", "Next question");
}

$("#interview-options").onchange = () => { $("#interview-confirm").disabled = false; };
$("#interview-round").onsubmit = event => {
  event.preventDefault();
  const answer = $("#interview-options input:checked");
  if (!interview || run.phase !== "done" || interview.reason || !answer) return;
  interviewCore.answer(interview, Number(answer.value));
  saveProgress(run);
  navigate("interview", selectedSlot(), {replace: true});
};

function stopInterview() {
  if (!interview || interview.endedAt !== null || tickInterview()) return;
  const confirm = node("button", "restart-confirm", text("Завершить и оценить", "End and score"));
  confirm.id = "interview-finish";
  confirm.onclick = () => {
    dialog.close();
    interviewCore.finish(interview);
    saveProgress(run);
    navigate("interview", selectedSlot(), {replace: true});
  };
  pop(text("Завершить интервью?", "End interview?"),
    node("p", "", text("Получишь баллы за выполненную часть. Продолжить эту попытку будет нельзя.",
      "You’ll keep partial credit. This attempt cannot be resumed.")), confirm);
}

$("#interview-stop").onclick = $("#iv-end").onclick = stopInterview;
$("#interview-rules").onclick = () => $("#guide").showModal();
$("#start").addEventListener("click", event => {
  if (!interview || interview.startedAt !== undefined) return;
  event.preventDefault();
  beginInterview();
});
$("#interview-retry").onclick = beginInterview;
$("#iv-practice").onclick = () => {
  const slot = selectedSlot();
  selectMode("practice");
  navigate("terminal", slot);
};
document.addEventListener("visibilitychange", () => { if (!document.hidden) tickInterview(); });
window.addEventListener("pageshow", tickInterview);

function interviewAdvice(grades) {
  if (!run.ready) return run.night.hint[language];
  if (!run.change) return text("Следующий шаг — ", "Next step — ") + run.pair.fixes[run.night.fix][language];
  if (run.phase !== "done") return seniorTip();
  if (grades.discussion < 40) return text("Разбери ответы ниже и повтори сценарий с другой причиной сбоя.",
    "Review the answers below and try the same alert with a different root cause.");
  if (run.misses.size) return text("Перед изменением сравни значения рабочей и текущей ревизий через helm get values.",
    "Compare the last good and current revisions with helm get values before making a change.");
  return run.night.prevent[language];
}

function renderInterviewResult(grades, questions) {
  const verdict = interview.reason === "timeout" ? text("Время вышло", "Time’s up")
    : interview.reason === "stopped" ? text("Попытка завершена", "Ended early")
    : grades.passed ? text("Зачёт", "Passed") : text("Ниже порога", "Below pass mark");
  $("#iv-heading").textContent = verdict;
  $("#interview-score").textContent = grades.total;
  $("#interview-result .star-line").hidden = !grades.passed;
  $("#interview-card").textContent = text("Карточка без ответов", "Spoiler-free card") + " ↗";
  $("#interview-card").onclick = () => openInterviewCard(grades, verdict);
  const criteria = [
    [text("Диагностика", "Investigation"), grades.diagnosis, 20],
    [text("Изменение", "Change"), grades.change, 20],
    [text("Проверка", "Verification"), grades.verification, 20],
    [text("Ответы", "Follow-up"), grades.discussion, 40]
  ];
  $("#iv-grades").replaceChildren(...criteria.map(([title, score, max]) => {
    const row = node("div", "");
    const line = node("i", "");
    line.style.setProperty("--grade", score / max);
    row.append(node("dt", "", title), line, node("dd", "font-mono", score + " / " + max));
    return row;
  }));
  const threshold = interview.reason === "complete" ? text("Проходной балл — 80.", "Pass mark — 80.") :
    text("Для зачёта нужны обе части и минимум 80 баллов.", "Complete both parts with at least 80 points to pass.");
  const advice = interviewAdvice(grades);
  $("#iv-recommendation").textContent = threshold + " " + advice;
  const report = [
    "# Kube After Dark · Senior DevOps · " + challengeLabel(), interview.day + " UTC · " + $("#iv-ticket").textContent,
    $("#iv-incident").textContent, verdict + " · " + grades.total + "/100", $("#iv-stats").textContent,
    criteria.map(([name, score, max]) => "- " + name + " · " + score + "/" + max).join("\n"), threshold + " " + advice
  ];
  const review = run.phase === "done" ? questions : [];
  $("#iv-feedback").replaceChildren(...review.map((q, i) => {
    const answer = interview.answers[i];
    const correct = answer === q.correct;
    const status = answer === undefined ? text("Нет ответа", "Unanswered") : correct ? text("Верно", "Correct") : text("Ошибка", "Incorrect");
    const title = text("Вопрос ", "Question ") + pad(i + 1) + " · " + status;
    const details = node("details", "");
    details.open = !correct;
    details.append(node("summary", "", title), node("h3", "", q.prompt[language]));
    const explanation = [];
    if (!correct && answer !== undefined) explanation.push(text("Твой ответ — ", "Your answer — ") + q.options[answer][language]);
    explanation.push(text("Верный ответ — ", "Correct answer — ") + q.options[q.correct][language], q.why[language]);
    for (const line of explanation) details.append(node("p", "", line));
    report.push("## " + title, q.prompt[language], ...explanation);
    return details;
  }));
  const save = $("#interview-save");
  save.download = ["interview", interview.day, run.id, language].join("-") + ".md";
  save.href = "data:text/markdown;charset=utf-8," + encodeURIComponent(report.join("\n\n") + "\n");
}
