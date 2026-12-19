"use strict";

// Each night owns its scrollback, history and score. Only the selected case goes into browser history.
const sessions = new Map();
const desk = $("#terminal");
const panel = $(".console");
const logView = $("#console-log");
const input = $("#command");
const dialog = $("#remedy");
const narrow = () => matchMedia("(max-width: 53rem)").matches;
const node = (tag, className, content = "") => {
  const el = document.createElement(tag);
  el.className = className;
  el.textContent = content;
  return el;
};
let run;
let completion;
let cursor = 0;
let draft = "";

function currentShift() {
  const id = incidents[selected].id;
  const key = id + "-" + night;
  if (!sessions.has(key)) {
    const pair = pairs.find(p => p.id === id);
    const shift = new Shift(pair, night - 1);
    shift.history = [];
    shift.commands = new Map();
    sessions.set(key, shift);
  }
  return sessions.get(key);
}

function promptLine(command) {
  const prompt = node("div", "typed-line");
  const code = node("code", "");
  const [verb, ...arguments_] = command.split(" ");
  code.append(node("strong", "", verb), arguments_.length ? " " + arguments_.join(" ") : "");
  prompt.append(node("i", "chevron"), code);
  return prompt;
}

function printOutput(parent, value) {
  const result = node("pre", "result");
  if (/^(NAME |LAST SEEN )/.test(value)) result.classList.add("columns");
  const tokens = value.split(/\b(Running|Ready|201|CrashLoopBackOff|503|Warning|OOMKilled|BackOff|FailedCreate|FailedScheduling|ProgressDeadlineExceeded)\b/g);
  tokens.forEach((part, i) => {
    const css = ["Running", "Ready", "201"].includes(part) ? "healthy" : "warning";
    result.append(i % 2 ? node("strong", css, part) : part);
  });
  parent.append(result);
}

function fitColumns(root) {
  for (const table of root.querySelectorAll(".columns")) {
    const heading = table.previousElementSibling;
    const existing = heading.querySelector(".pan");
    if (table.scrollWidth <= table.clientWidth) {
      existing?.remove();
      table.onscroll = null;
      continue;
    }
    const button = existing || node("button", "pan");
    button.type = "button";
    if (!existing) heading.append(button);
    const atEnd = () => table.scrollLeft + table.clientWidth >= table.scrollWidth - 1;
    const update = () => {
      button.classList.toggle("back", atEnd());
      button.title = atEnd() ? text("К началу таблицы", "First columns") : text("Дальше по таблице", "More columns");
      button.setAttribute("aria-label", button.title);
    };
    table.onscroll = update;
    button.onclick = () => { table.scrollLeft = atEnd() ? 0 : table.scrollLeft + table.clientWidth; };
    update();
  }
}

if (window.ResizeObserver) {
  const resizeTables = new ResizeObserver(entries => entries.forEach(entry => fitColumns(entry.target)));
  resizeTables.observe(logView);
  resizeTables.observe(pm);
}
all("#postmortem details").forEach(el => el.addEventListener("toggle", () => {
  if (el.open) fitColumns(el);
}));
document.fonts?.ready.then(() => {
  fitColumns(logView);
  fitColumns(pm);
});

function makeRecord(entry) {
  const el = node("div", "record");
  const {pair, night: problem} = run;
  if ("applied" in entry) {
    el.append(node("p", "system-line", text("Применено", "Applied")), node("p", "response", pair.fixes[entry.applied][language]));
    return el;
  }
  if (entry.tool) {
    el.append(promptLine(entry.tool));
    if (entry.tool === "history") printOutput(el, entry.lines);
    if (entry.tool === "help") {
      el.append(node("p", "response", text("Доступные команды", "Available commands")));
      el.append(commandList());
      el.append(node("p", "response", text("clear — очистить вывод · history — история", "clear — clear output · history — previous commands")));
    }
    return el;
  }
  const {check, recovered} = entry;
  const cmd = "kubectl " + pair.commands[check].cmd;
  const prompt = promptLine(entry.command || cmd);
  if (recovered || problem.evidence.includes(check)) {
    prompt.append(node("span", "found micro", recovered ? text("Проверено", "Verified") : text("Улика", "Evidence")));
  }
  el.append(prompt);
  printOutput(el, recovered ? problem.recovered : problem.outputs[check]);
  return el;
}

function drawLog(append = false) {
  if (append && !logView.querySelector(".empty-log")) logView.append(makeRecord(run.log.at(-1)));
  else logView.replaceChildren(...run.log.map(makeRecord));
  if (!run.log.length) logView.append(node("p", "empty-log", text("Вывод очищен. Найденные улики сохранены.", "Output cleared. Evidence retained.")));
  fitColumns(logView);
  logView.scrollTop = logView.lastElementChild.offsetTop;
}

function commandList() {
  const list = node("div", "command-list");
  run.pair.commands.forEach(({cmd}, i) => {
    if (run.phase === "verify" && i !== run.night.verify) return;
    const button = node("button", "", "kubectl " + cmd);
    button.type = "button";
    button.dataset.run = i;
    button.disabled = run.phase === "done";
    list.append(button);
  });
  return list;
}

function renderChecks() {
  const checks = $("#quick-checks");
  checks.replaceChildren();
  run.pair.commands.forEach(({cmd, label}, i) => {
    const button = node("button", "check-action");
    button.type = "button";
    button.dataset.check = i;
    button.title = "kubectl " + cmd;
    const seen = run.checked.has(i);
    const clue = seen && run.night.evidence.includes(i);
    button.classList.toggle("seen", seen);
    button.classList.toggle("has-clue", clue);
    const status = clue ? text("Улика", "Evidence") : seen ? text("Проверено", "Checked") : "";
    const icon = node("i", seen ? "checkmark" : "return-arrow");
    icon.setAttribute("aria-hidden", "true");
    button.append(node("span", "order font-mono", pad(i + 1)), node("span", "check-label", label[language]),
      node("span", "sr-only", status), icon);
    checks.append(button);
  });
}

function renderTip() {
  const tip = $("#console-tip");
  if (run.phase === "done") tip.textContent = text("Проверка пройдена. Инцидент закрыт.", "Recovery verified. Incident closed.");
  else if (run.phase === "verify") tip.textContent = text("Осталось подтвердить восстановление.", "Verify recovery to close this incident.");
  else if (run.ready && panel.classList.contains("wide")) tip.textContent = text("Обе улики найдены. Сверни терминал, чтобы выбрать решение.", "Both clues found. Collapse the terminal to choose a fix.");
  else if (run.ready) tip.textContent = text("Обе улики найдены. Выбери решение.", "Both clues found. Choose a fix.");
  else if (run.clues === 1) tip.textContent = text("Одна улика найдена. Проверь ещё одну гипотезу.", "One clue found. Test another hypothesis.");
  else tip.textContent = text("Найди две улики. Введи help или выбери проверку.", "Find two clues. Type help or select a check.");
}

function renderStage() {
  renderTip();
  const {phase, clues, score, ready, hint, night: problem, pair} = run;
  const inspecting = phase === "inspect";
  const done = phase === "done";
  desk.dataset.phase = phase;
  $("#phase-title").textContent = inspecting ? text("Диагностика", "Investigate")
    : done ? text("Сервис восстановлен", "Service restored") : text("Проверка", "Verification");
  $("#get-hint").hidden = !inspecting;
  $("#hint-cost").hidden = hint;
  $("#quick-checks").hidden = !inspecting;
  $("#choose-fix").hidden = !inspecting;
  $("#choose-fix").classList.toggle("ready", ready);
  $("#verify-command").hidden = phase !== "verify";
  $("#open-postmortem").hidden = !done;
  $("#progress-note").hidden = inspecting;
  $("#verify-preview").hidden = phase !== "verify";
  $("#command-form").hidden = done;
  all("#console-log [data-run]").forEach(button => button.disabled = done);
  $("#commands").hidden = done;
  $("#erase").hidden = done;
  $("#clue-count").textContent = clues + "/2";
  $("#points").textContent = score + text(" баллов", " pts");
  all(".segments i").forEach((tick, i) => tick.classList.toggle("earned", i < clues));
  $("#dispatch-level").textContent = done ? text("Решено", "Resolved") : pair.severity;
  $("#dispatch-brief").textContent = done
    ? text("Повторная проверка подтвердила восстановление сервиса.", "The follow-up check confirmed that the service is back online.")
    : incidents[selected][language];
  if (inspecting) {
    renderChecks();
    input.placeholder = text("Введи команду kubectl", "Enter a kubectl command");
  } else if (!done) {
    const command = "kubectl " + pair.commands[problem.verify].cmd;
    $("#phase-message").textContent = text("Изменение применено. Повтори проверку и убедись, что сервис восстановлен.", "Change applied. Repeat the check to confirm recovery.");
    $("#verify-preview").textContent = command;
    input.placeholder = command;
  } else {
    $("#phase-message").textContent = problem.cause[language];
  }
  renderPostmortem();
  renderResults();
}

function saveSelection() {
  history.replaceState({incident: incidents[selected].id, night, language}, "");
}

// Existing README and shared challenge URLs use service-night fragments.
function linkedDrill() {
  return resultSlots.find(slot => slot.id === location.hash.slice(1));
}

function openLinkedDrill() {
  history.replaceState(history.state, "", "#terminal");
  desk.scrollIntoView({block: "start", behavior: "instant"});
  focusPrompt();
}

window.addEventListener("hashchange", () => {
  const linked = linkedDrill();
  if (linked) {
    night = linked.number;
    updateLog();
    select(linked.index);
    openLinkedDrill();
    return;
  }
  saveSelection();
  if (location.hash === "#terminal") focusPrompt();
  if (summaryPreview && !["#results", "#postmortem"].includes(location.hash)) leavePreview();
  if (run.phase !== "done" && (exampleId || summaryPreview)) renderPostmortem();
  if (location.hash === "#results") {
    results.focus({preventScroll: true});
    results.scrollIntoView({block: "start"});
  }
  if (location.hash === "#postmortem" && !pm.hidden) pm.focus({preventScroll: true});
});

function renderTerminal() {
  saveSelection();
  const previous = run;
  run = currentShift();
  if (previous !== run) {
    input.value = draft = "";
    cursor = run.history.length;
    completion = null;
  }
  const scene = incidents[selected];
  $("#incident-name").textContent = scene.title[language];
  $("#dispatch-id").textContent = ticketFor(selected, night);
  $("#dispatch-night").textContent = text("Ночь ", "Night ") + pad(night);
  $("#dispatch-time").dateTime = scene.time;
  $("#dispatch-time").textContent = scene.time + " UTC";
  if (previous?.pair !== run.pair) $("#dispatch-art").src = all(".terrain img")[selected].src;
  $(".dispatch-map").style.setProperty("--mount-x", scene.peak[0] / 10 + "%");
  $(".dispatch-map").style.setProperty("--mount-y", scene.peak[1] / 6.5 + "%");
  $("#active-ns").textContent = scene.ns;
  labelExpansion(panel.classList.contains("wide"));
  for (const button of all(".console-tools [aria-label]")) button.title = button.getAttribute("aria-label");
  renderStage();
  drawLog();
}

function focusPrompt() {
  if (!narrow() && run.phase !== "done") input.focus({preventScroll: true});
}

function diagnose(i, typed = "") {
  if (!run.inspect(i)) {
    $("#console-tip").textContent = text("Выполни указанную команду проверки.", "Use the requested verification command.");
    return;
  }
  const command = typed || "kubectl " + run.pair.commands[i].cmd;
  run.log.at(-1).command = command;
  if (run.phase !== "done" && !run.commands.has(i)) run.commands.set(i, command);
  remember(command);
  renderStage();
  drawLog(true);
  if (run.phase === "done") {
    saveBestScore(run);
    if (panel.classList.contains("wide")) expandConsole(false);
    location.hash = "postmortem";
    return;
  }
  if (narrow()) panel.scrollIntoView({block: "nearest"});
  else focusPrompt();
}

function remember(command) {
  if (run.history.at(-1) !== command) run.history.push(command);
  cursor = run.history.length;
  input.value = draft = "";
  completion = null;
}

function clearOutput() {
  if (run.phase === "done") return;
  run.log.length = 0;
  renderTip();
  drawLog();
  focusPrompt();
}

$("#command-form").addEventListener("submit", event => {
  event.preventDefault();
  if (run.phase === "done") return;
  const raw = input.value.trim();
  if (!raw) return focusPrompt();
  if (raw === "clear") {
    remember(raw);
    clearOutput();
  } else if (raw === "help" || raw === "history") {
    const lines = run.history.map((cmd, i) => pad(i + 1) + "  " + cmd).join("\n");
    run.log.push({tool: raw, lines: lines || "—"});
    remember(raw);
    renderTip();
    drawLog(true);
  } else {
    const index = lookupCommand(run.pair, raw);
    if (index === -1) {
      $("#console-tip").textContent = text("Команда недоступна. Введи help для списка проверок.", "Unsupported command. Type help to see supported checks.");
      input.select();
      return;
    }
    diagnose(index, raw);
  }
});

input.addEventListener("input", () => {
  completion = null;
  cursor = run.history.length;
});
input.addEventListener("keydown", event => {
  if (event.isComposing) return;
  if (event.key === "Tab" && !event.shiftKey && input.value.trim()) {
    completion ??= {items: completeCommand(run.pair, input.value), index: 0};
    const {items} = completion;
    if (!items.length || (items.length === 1 && items[0] === input.value)) return;
    event.preventDefault();
    input.value = items[completion.index++ % items.length];
    return;
  }
  completion = null;
  if (event.key === "ArrowUp" || event.key === "ArrowDown") {
    event.preventDefault();
    if (cursor === run.history.length) draft = input.value;
    cursor = Math.min(run.history.length, Math.max(0, cursor + (event.key === "ArrowUp" ? -1 : 1)));
    input.value = run.history[cursor] ?? draft;
    input.setSelectionRange(input.value.length, input.value.length);
  }
  if (event.ctrlKey && event.key.toLowerCase() === "l") {
    event.preventDefault();
    clearOutput();
  }
});

function pop(title, ...children) {
  $("#dialog-caption").textContent = title;
  $("#dialog-contents").replaceChildren(...children);
  if (!dialog.open) dialog.showModal();
}

function fixes() {
  const {pair, ready, misses, night: problem} = run;
  const intro = ready
    ? text("Какая мера устранит сбой? Каждый неверный выбор стоит 20 баллов.", "Which change resolves the fault? Each wrong choice costs 20 points.")
    : text("Сначала найди две улики. Проверки бесплатны.", "Find both clues first. Checks are free.");
  const items = [node("p", "", intro)];
  pair.fixes.forEach((choice, index) => {
    const option = node("button", "fix-choice");
    option.type = "button";
    option.dataset.fix = index;
    option.append(node("span", "font-mono", String.fromCharCode(65 + index)), choice[language]);
    option.disabled = !ready || misses.has(index);
    items.push(option);
    if (misses.has(index)) {
      const feedback = node("p", "wrong-choice", problem.feedback[index][language]);
      feedback.setAttribute("role", "alert");
      items.push(feedback);
    }
  });
  pop(text("Выбрать решение", "Choose a fix"), ...items);
}

function labelExpansion(expanded) {
  const button = $("#expand");
  button.setAttribute("aria-pressed", String(expanded));
  button.title = expanded ? text("Свернуть терминал", "Collapse terminal") : text("Развернуть терминал", "Expand terminal");
  button.setAttribute("aria-label", button.title);
}

function expandConsole(expanded) {
  panel.classList.toggle("wide", expanded);
  labelExpansion(expanded);
  renderTip();
  for (const el of all("#top, #journal, #postmortem, #results, .inspector, .dispatch, .desk-foot")) el.inert = expanded;
  logView.scrollTop = logView.scrollHeight;
  if (expanded && run.phase !== "done") focusPrompt();
  else $("#expand").focus({preventScroll:true});
}

$("#expand").onclick = () => expandConsole(!panel.classList.contains("wide"));
$("#erase").onclick = clearOutput;
$("#choose-fix").onclick = fixes;
$("#commands").onclick = () => pop(text("Команды", "Commands"), commandList(),
  node("p", "", text("Tab дополняет ввод. Стрелки ↑ и ↓ листают историю. Команда clear очищает экран.", "Tab completes input. Use ↑ and ↓ for history. Type clear to clear the screen.")));
$("#get-hint").onclick = () => {
  run.hint = true;
  renderResults();
  $("#hint-cost").hidden = true;
  $("#points").textContent = run.score + text(" баллов", " pts");
  pop(text("Подсказка", "Hint"), node("p", "", run.night.hint[language]));
};
$("#verify-command").onclick = () => diagnose(run.night.verify);
$("#restart").onclick = () => {
  const reset = node("button", "restart-confirm", text("Начать заново", "Restart"));
  reset.onclick = () => {
    sessions.delete(run.id);
    if (location.hash === "#postmortem") location.hash = "terminal";
    dialog.close();
    renderTerminal();
    focusPrompt();
  };
  pop(text("Начать заново?", "Restart this night?"),
    node("p", "", text("История команд, улики и счёт сбросятся только для этой ночи.", "Only this night's history, clues and score will reset.")), reset);
};
document.addEventListener("click", event => {
  const button = event.target.closest("button");
  if (!button || button.disabled) return;
  const {fix, check, run: shortcut} = button.dataset;
  if (fix !== undefined) {
    run.apply(Number(fix));
    renderStage();
    if (run.phase === "verify") {
      dialog.close();
      drawLog(true);
      $("#verify-command").focus({preventScroll:true});
    } else {
      fixes();
      dialog.querySelector(".fix-choice:enabled")?.focus();
    }
  } else if (check !== undefined || shortcut !== undefined) {
    if (dialog.open) dialog.close();
    diagnose(Number(check ?? shortcut));
  }
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && !dialog.open && panel.classList.contains("wide")) expandConsole(false);
  if (location.hash !== "#terminal" || run.phase !== "inspect" || document.querySelector("dialog[open]")) return;
  if (event.altKey || event.ctrlKey || event.metaKey || event.repeat || event.target === input) return;
  if (/^[1-6]$/.test(event.key)) {
    const check = run.pair.commands[Number(event.key) - 1];
    if (check) {
      diagnose(Number(event.key) - 1);
      input.blur();
    }
  }
});

const saved = history.state;
const previous = incidents.findIndex(scene => scene.id === saved?.incident);
const linked = linkedDrill();
if (linked) {
  selected = linked.index;
  night = linked.number;
} else if (exampleId && location.hash === "#postmortem") {
  selected = incidents.findIndex(scene => exampleId === scene.id + "-1" || exampleId === scene.id + "-2");
  night = Number(exampleId.at(-1));
} else if (previous >= 0) {
  selected = previous;
  night = saved.night === 2 ? 2 : 1;
}
translate((saved?.language ?? new URLSearchParams(location.search).get("lang")) === "ru" ? "ru" : "en");

if (linked || (location.hash === "#postmortem" && pm.hidden)) openLinkedDrill();
