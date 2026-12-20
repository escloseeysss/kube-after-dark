"use strict";

const desk = $("#terminal");
const panel = $(".console");
const logView = $("#console-log");
const input = $("#command");
const completions = $("#completions");
const commandOptions = $("#command-options");
const dialog = $("#remedy");
const consoleFix = $("#console-fix");
const consoleVerify = $("#console-verify");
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
    const shift = senior ? new SeniorShift(pair, night - 1) : new Shift(pair, night - 1);
    if (!senior) shift.order = initialPracticeOrder(shift);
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
  if (/^(NAME |LAST SEEN |REVISION |ID )/.test(value)) result.classList.add("columns");
  const tokens = value.split(/\b(Running|Ready|201|accepting connections|NXDOMAIN|i\/o timeout|no response|CrashLoopBackOff|503|Warning|OOMKilled|BackOff|FailedCreate|FailedScheduling|ProgressDeadlineExceeded)\b/g);
  tokens.forEach((part, i) => {
    const css = ["Running", "Ready", "201", "accepting connections"].includes(part) ? "healthy" : "warning";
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
  resizeTables.observe(dialog);
}
all("#postmortem details").forEach(el => el.addEventListener("toggle", () => {
  if (el.open) fitColumns(el);
}));
document.fonts?.ready.then(() => {
  fitColumns(logView);
  fitColumns(pm);
  fitColumns(dialog);
});

function makeRecord(entry) {
  if (senior) return seniorRecord(entry);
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
  const cmd = entry.command || "kubectl " + pair.commands[check].cmd;
  const prompt = promptLine(cmd);
  if (recovered || problem.evidence.includes(check)) {
    prompt.append(node("span", "found micro", recovered ? text("Проверено", "Verified") : text("Улика", "Evidence")));
  }
  el.append(prompt);
  printOutput(el, run.read(cmd, Boolean(recovered || entry.after)).output);
  return el;
}

function drawLog(append = false) {
  if (append && !logView.querySelector(".empty-log")) logView.append(makeRecord(run.log.at(-1)));
  else logView.replaceChildren(...run.log.map(makeRecord));
  if (!run.log.length) logView.append(senior ? seniorWelcome() :
    node("p", "empty-log", text("Вывод очищен. Найденные улики сохранены.", "Output cleared. Evidence retained.")));
  fitColumns(logView);
  logView.scrollTop = logView.lastElementChild.offsetTop;
}

const inventory = [
  {cmd: "get svc", label: {en: "Services", ru: "Сервисы"}},
  {cmd: "get pods -o wide", label: {en: "Pod IPs and nodes", ru: "IP и узлы подов"}},
  {cmd: "get deploy", label: {en: "Deployments", ru: "Деплойменты"}},
  {cmd: "get rs", label: {en: "ReplicaSets", ru: "Наборы реплик"}},
  {cmd: "get events", label: {en: "Events", ru: "События"}},
  {cmd: "get nodes", label: {en: "Nodes", ru: "Узлы"}}
];

function extraCommands() {
  const items = inventory.filter(item => !run.pair.commands.some(check => check.cmd === item.cmd) &&
    run.read("kubectl " + item.cmd, false));
  if (["checkout", "ledger"].includes(run.pair.id)) {
    const service = run.pair.id === "ledger" ? "postgres" : "checkout";
    items.push({cmd: "get endpointslices -l kubernetes.io/service-name=" + service,
      label: {en: "Service endpoints", ru: "Адреса сервиса"}});
  }
  return items;
}

function commandList() {
  const list = node("div", "command-list");
  const commands = [...run.pair.commands, ...extraCommands()];
  const order = [...run.order.checks];
  for (let i = run.pair.commands.length; i < commands.length; i++) order.push(i);
  order.forEach(i => {
    const {cmd} = commands[i];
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
  const quick = run.order.checks.filter(i => run.pair.commands[i].quick !== false);
  quick.forEach((i, position) => {
    const {cmd, label} = run.pair.commands[i];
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
    button.append(node("span", "order font-mono", pad(position + 1)), node("span", "check-label", label[language]),
      node("span", "sr-only", status), icon);
    checks.append(button);
  });
}

function renderTip() {
  const tip = $("#console-tip");
  const expanded = !senior && panel.classList.contains("wide");
  consoleFix.hidden = !expanded || !run.ready || run.phase !== "inspect";
  consoleVerify.hidden = !expanded || run.phase !== "verify";
  consoleVerify.querySelector("code").textContent = consoleVerify.hidden ? "" : "kubectl " + run.pair.commands[run.night.verify].cmd;
  if (!consoleFix.hidden || !consoleVerify.hidden) tip.textContent = "";
  else if (senior) tip.textContent = seniorTip();
  else if (run.phase === "done") tip.textContent = text("Проверка пройдена. Инцидент закрыт.", "Recovery verified. Incident closed.");
  else if (run.phase === "verify") tip.textContent = text("Осталось подтвердить восстановление.", "Verify recovery to close this incident.");
  else if (run.ready) tip.textContent = text("Обе улики найдены. Выбери решение.", "Both clues found. Choose a fix.");
  else if (run.clues === 1) tip.textContent = text("Одна улика найдена. Проверь ещё одну гипотезу.", "One clue found. Test another hypothesis.");
  else tip.textContent = text("Найди две улики. Введи help или выбери проверку.", "Find two clues. Type help or select a check.");
}

function renderStage() {
  renderTip();
  updateActions();
  const {phase, clues, score, ready, hint, night: problem, pair} = run;
  const inspecting = phase === "inspect";
  const done = phase === "done";
  desk.dataset.phase = phase;
  $("#phase-title").textContent = inspecting ? text("Диагностика", "Investigate")
    : done ? text("Сервис восстановлен", "Service restored") : text("Проверка", "Verification");
  $("#get-hint").hidden = senior || !inspecting;
  $("#hint-cost").hidden = hint;
  $("#quick-checks").hidden = senior || !inspecting;
  $("#choose-fix").hidden = senior || !inspecting;
  $("#choose-fix").classList.toggle("ready", ready);
  $("#verify-command").hidden = senior || phase !== "verify";
  $("#open-postmortem").hidden = !done;
  $("#progress-note").hidden = senior || inspecting;
  $("#verify-preview").hidden = senior || phase !== "verify";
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
  if (senior) {
    $("#quick-checks").replaceChildren();
    input.placeholder = text("Введи команду", "Enter a command");
    renderSeniorStation();
  } else if (inspecting) {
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
  renderHandoff();
  if (interview) renderInterview();
  else if (challenge) renderChallenge();
  else renderResults();
  renderMonitoring();
}

function renderTerminal() {
  const previous = run;
  run = currentShift();
  hideCompletions();
  if (previous !== run) {
    input.value = draft = "";
    cursor = run.history.length;
  }
  const scene = incidents[selected];
  $("#incident-name").textContent = scene.title[language];
  $("#dispatch-id").textContent = ticketFor(selected, night);
  $("#dispatch-night").textContent = text("Ночь ", "Night ") + pad(night);
  $("#dispatch-time").dateTime = scene.time;
  $("#dispatch-time").textContent = scene.time + " UTC";
  if (previous?.pair !== run.pair) $("#dispatch-art").src = terrainImages[selected].dataset.src;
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

function recordProgress() {
  saveProgress(run);
  if (view !== "terminal") navigate("terminal", selectedSlot(), {scroll: false});
}

function diagnose(i, typed = "") {
  const firstCheck = !run.checked.has(i);
  if (!run.inspect(i)) {
    $("#console-tip").textContent = text("Выполни указанную команду проверки.", "Use the requested verification command.");
    return;
  }
  const command = typed || "kubectl " + run.pair.commands[i].cmd;
  run.log.at(-1).command = command;
  if (run.phase !== "done" && !run.commands.has(i)) run.commands.set(i, command);
  afterCommand(command, firstCheck ? i : null);
}

function afterCommand(command, firstCheck = null) {
  remember(command);
  renderStage();
  drawLog(true);
  recordProgress();
  if (firstCheck !== null) $('#quick-checks [data-check="' + firstCheck + '"]')?.classList.add("just-checked");
  if (run.phase === "done") {
    if (!challenge && !handoff) saveBestScore(run);
    if (panel.classList.contains("wide")) expandConsole(false);
    navigate(interview ? "interview" : "postmortem");
    return;
  }
  if (!narrow()) focusPrompt();
  else if (!revealAction()) panel.scrollIntoView({block: "nearest"});
}

function revealAction(block = "nearest") {
  if (senior || !run.ready || run.phase === "done") return false;
  const wide = panel.classList.contains("wide");
  const button = wide ? panel.querySelector(".console-action:not([hidden])")
    : $(run.phase === "verify" ? "#verify-command" : "#choose-fix");
  input.blur();
  button.focus({preventScroll: true});
  if (!wide) button.scrollIntoView({block});
  return true;
}

function remember(command) {
  if (run.history.at(-1) !== command) run.history.push(command);
  cursor = run.history.length;
  input.value = draft = "";
  hideCompletions();
}

function clearOutput() {
  if (interview && !interviewAcceptsCommands()) return;
  if (run.phase === "done") return;
  run.log.length = 0;
  renderTip();
  drawLog();
  recordProgress();
  focusPrompt();
}

function practiceRead(raw) {
  const result = run.read(raw);
  if (!result) {
    const prefix = diagnosticInput(run.pair, raw)?.split(/[ /]/, 2).join(" ");
    const related = run.phase === "verify" ? $("#verify-preview").textContent
      : prefix && completeCommand(run.pair, prefix, [...run.pair.commands, ...extraCommands()])[0];
    $("#console-tip").textContent = related
      ? text("Команда недоступна. Попробуй ", "Unsupported command. Try ") + related + text(" или help.", " or help.")
      : text("Команда недоступна. Введи help для списка проверок.", "Unsupported command. Type help to see supported checks.");
    input.select();
    return;
  }
  if (result.check !== undefined) return diagnose(result.check, raw);
  run.log.push({command: raw, after: run.phase === "verify"});
  afterCommand(raw);
}

$("#command-form").addEventListener("submit", event => {
  event.preventDefault();
  if (daily && refreshDaily()) return;
  if (interview && !interviewAcceptsCommands()) return;
  hideCompletions();
  if (run.phase === "done") return;
  const raw = input.value.trim();
  if (!raw) return focusPrompt();
  if (raw === "clear") {
    remember(raw);
    clearOutput();
  } else if (raw === "help" || raw === "history" || (senior && seniorHelp.test(raw))) {
    const lines = raw === "history" && run.history.map((cmd, i) => pad(i + 1) + "  " + cmd).join("\n");
    run.log.push(raw === "history" ? {tool: raw, lines: lines || "—"} : {tool: raw});
    remember(raw);
    renderTip();
    drawLog(true);
    recordProgress();
  } else if (senior) {
    if (run.execute(raw)) return afterCommand(raw);
    $("#console-tip").textContent = raw.startsWith("helm ")
      ? text("Проверь релиз, ключ и значение в help helm.", "Check the release, key and value in help helm.")
      : text("Запрос вне симуляции. Синтаксис и ресурсы — в справке CLI.", "Unsupported query. See the CLI reference for syntax and resources.");
    input.select();
  } else practiceRead(raw);
});

function hideCompletions() {
  completion = null;
  completions.hidden = true;
  input.setAttribute("aria-expanded", "false");
  input.removeAttribute("aria-activedescendant");
}

function showCompletions() {
  const raw = input.value.trim();
  if (senior || !raw || run.phase === "done") return hideCompletions();
  const commands = run.order.checks.map(i => run.pair.commands[i]);
  const items = completeCommand(run.pair, raw, commands).filter(cmd =>
    run.phase !== "verify" || lookupCommand(run.pair, cmd) === run.night.verify);
  const extras = !items.length && run.phase === "inspect" ? extraCommands() : [];
  if (extras.length) items.push(...completeCommand(run.pair, raw, extras));
  if (!items.length || (items.length === 1 && raw === items[0])) return hideCompletions();
  completion = {items, index: -1};
  const label = text("Команды", "Commands");
  $("#completion-count").textContent = label + " / " + pad(items.length);
  $("#completion-keys").textContent = matchMedia("(pointer: coarse)").matches
    ? text("Коснись для вставки", "Tap to insert") : text("Tab вставить · Esc скрыть", "Tab insert · Esc hide");
  commandOptions.setAttribute("aria-label", label);
  commandOptions.replaceChildren(...items.map((cmd, i) => {
    const option = node("div", "candidate");
    option.id = "candidate-" + i;
    option.setAttribute("role", "option");
    option.setAttribute("aria-selected", "false");
    const check = run.pair.commands[lookupCommand(run.pair, cmd)] || extras.find(item => "kubectl " + item.cmd === cmd);
    option.append(node("code", "font-mono", cmd), node("span", "", check.label[language]));
    return option;
  }));
  input.removeAttribute("aria-activedescendant");
  input.setAttribute("aria-expanded", "true");
  completions.hidden = false;
  commandOptions.scrollTop = 0;
}

function markCompletion(index) {
  const options = commandOptions.children;
  options[completion.index]?.setAttribute("aria-selected", "false");
  completion.index = (index + options.length) % options.length;
  const active = options[completion.index];
  active.setAttribute("aria-selected", "true");
  input.setAttribute("aria-activedescendant", active.id);
  const top = active.offsetTop;
  if (top < commandOptions.scrollTop) commandOptions.scrollTop = top;
  else if (top + active.offsetHeight > commandOptions.scrollTop + commandOptions.clientHeight) {
    commandOptions.scrollTop = top + active.offsetHeight - commandOptions.clientHeight;
  }
}

function insertCompletion(index, cycle = false) {
  input.value = completion.items[index];
  input.focus({preventScroll: true});
  input.setSelectionRange(input.value.length, input.value.length);
  if (!cycle || completion.items.length === 1) hideCompletions();
  else markCompletion(index);
}

commandOptions.addEventListener("mousedown", event => event.preventDefault());
commandOptions.addEventListener("click", event => {
  const option = event.target.closest(".candidate");
  if (completion && option) insertCompletion([...commandOptions.children].indexOf(option));
});
input.addEventListener("blur", hideCompletions);
input.addEventListener("focus", () => { if (!completion) showCompletions(); });
input.addEventListener("input", event => {
  cursor = run.history.length;
  if (event.isComposing) hideCompletions();
  else showCompletions();
});
input.addEventListener("keydown", event => {
  if (event.isComposing) return;
  if (completion) {
    const {items, index} = completion;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      return hideCompletions();
    }
    if (event.key === "Tab" && !event.shiftKey) {
      event.preventDefault();
      const current = Math.max(index, 0);
      return insertCompletion(input.value === items[current] ? (current + 1) % items.length : current, true);
    }
    if (event.key === "ArrowDown" || (event.key === "ArrowUp" && index >= 0)) {
      event.preventDefault();
      return markCompletion(index + (event.key === "ArrowDown" ? 1 : -1));
    }
    if (event.key === "Enter") {
      const fill = index < 0 ? !run.read(input.value) : items[index] !== input.value;
      if (fill) {
        event.preventDefault();
        return insertCompletion(Math.max(index, 0));
      }
    }
  }
  if (event.key === "ArrowUp" || event.key === "ArrowDown") {
    event.preventDefault();
    hideCompletions();
    if (cursor === run.history.length) draft = input.value;
    cursor = Math.min(run.history.length, Math.max(0, cursor + (event.key === "ArrowUp" ? -1 : 1)));
    input.value = run.history[cursor] ?? draft;
    input.setSelectionRange(input.value.length, input.value.length);
  }
  if (event.ctrlKey && event.key.toLowerCase() === "l") {
    event.preventDefault();
    hideCompletions();
    clearOutput();
  }
});

function pop(title, ...children) {
  $("#dialog-caption").textContent = title;
  $("#dialog-contents").replaceChildren(...children);
  if (!dialog.open) dialog.showModal();
}

function fixEvidence(check, position) {
  const details = node("details", "fix-evidence");
  const summary = node("summary", "");
  const item = run.pair.commands[check];
  const command = run.commands.get(check) || "kubectl " + item.cmd;
  summary.append(node("span", "font-mono", pad(position + 1)), item.label[language], node("i", "fold"));
  const output = node("div", "fix-output");
  output.append(promptLine(command));
  printOutput(output, run.read(command, false).output);
  const table = output.querySelector(".columns");
  if (table) {
    table.tabIndex = 0;
    details.ontoggle = () => { if (details.open) fitColumns(output); };
  }
  details.append(summary, output);
  return details;
}

function renderChoices() {
  const {pair, ready, misses, night: problem} = run;
  $("#fix-score").textContent = $("#points").textContent;
  const items = [];
  run.order.fixes.forEach((index, position) => {
    const scale = run.legacyFixes && index === pair.extra.scale.index ? pair.extra.scale : null;
    const choice = scale ? scale.fix : pair.fixes[index];
    const option = node("button", "fix-choice");
    option.type = "button";
    option.dataset.fix = index;
    option.append(node("span", "font-mono", "ABC"[position]), choice[language]);
    option.disabled = !ready || misses.has(index);
    items.push(option);
    if (misses.has(index)) {
      const feedback = node("p", "wrong-choice", (scale ? scale.feedback : problem.feedback[index])[language]);
      feedback.setAttribute("role", "alert");
      items.push(feedback);
    }
  });
  $("#fix-choices").replaceChildren(...items);
}

function fixes() {
  if (senior || run.phase !== "inspect") return;
  const sheet = node("div", "fix-panel");
  const header = node("div", "fix-meta micro");
  const score = node("span", "");
  score.id = "fix-score";
  header.append(node("span", "", $("#dispatch-id").textContent + " / " + $("#dispatch-night").textContent), score);

  const clues = node("section", "fix-clues");
  const heading = node("h3", "");
  heading.append(text("Улики из терминала", "Terminal evidence"), node("span", "font-mono", run.clues + "/2"));
  const found = [...run.checked].filter(check => run.night.evidence.includes(check));
  clues.append(heading, ...found.map(fixEvidence));
  if (!run.ready) {
    clues.append(node("p", "", run.clues
      ? text("Найди ещё одну улику, чтобы выбрать решение.", "Find one more clue to unlock the fixes.")
      : text("Найди две улики в терминале. Проверки бесплатны.", "Find two clues in the terminal. Checks are free.")));
  }

  const actions = node("section", "fix-actions");
  const title = node("h3", "");
  title.append(text("Варианты", "Fixes"), node("span", "", "−" + scoring.mistake + text(" за ошибку", " per mistake")));
  const choices = node("div", "");
  choices.id = "fix-choices";
  actions.append(title, choices);
  sheet.append(header, clues, actions);
  pop(text("Выбрать решение", "Choose a fix"), sheet);
  renderChoices();
  dialog.scrollTop = 0;
}

dialog.addEventListener("close", () => {
  if (!dialog.open) dialog.querySelector(".fix-panel")?.remove();
});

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
  for (const el of all("#top, #journal, #postmortem, #results, #daily, #interview, .inspector, .dispatch, .desk-foot")) el.inert = expanded;
  logView.scrollTop = logView.scrollHeight;
  if (expanded && run.phase !== "done") focusPrompt();
  else if (!narrow() || !revealAction()) $("#expand").focus({preventScroll:true});
}

$("#expand").onclick = () => expandConsole(!panel.classList.contains("wide"));
$("#erase").onclick = clearOutput;
$("#choose-fix").onclick = consoleFix.onclick = fixes;
$("#commands").onclick = () => senior ? openReference() : pop(text("Команды", "Commands"), commandList(),
  node("p", "", text("Tab дополняет ввод. Стрелки ↑ и ↓ листают историю. Команда clear очищает экран.", "Tab completes input. Use ↑ and ↓ for history. Type clear to clear the screen.")));
$("#get-hint").onclick = () => {
  if (senior) return;
  run.hint = true;
  recordProgress();
  updateActions();
  renderResults();
  $("#hint-cost").hidden = true;
  $("#points").textContent = run.score + text(" баллов", " pts");
  pop(text("Подсказка", "Hint"), node("p", "", run.night.hint[language]));
};
$("#verify-command").onclick = consoleVerify.onclick = () => {
  if (!senior && run.phase === "verify") diagnose(run.night.verify);
};
$("#restart").onclick = () => {
  if (challenge) return;
  const reset = node("button", "restart-confirm", text("Начать заново", "Restart"));
  reset.onclick = () => {
    resetProgress(run.id);
    dialog.close();
    navigate("terminal", selectedSlot(), {replace: true});
  };
  pop(text("Начать заново?", "Restart this night?"),
    node("p", "", text("История команд, улики и счёт сбросятся только для этой ночи.", "Only this night's history, clues and score will reset.")), reset);
};
document.addEventListener("click", event => {
  const button = event.target.closest("button");
  if (!button || button.disabled) return;
  const {fix, check, run: shortcut} = button.dataset;
  if (senior) return;
  if (fix !== undefined) {
    run.apply(Number(fix));
    recordProgress();
    renderStage();
    if (run.phase === "verify") {
      dialog.close();
      drawLog(true);
      if (narrow() || panel.classList.contains("wide")) revealAction();
      else $("#verify-command").focus({preventScroll:true});
    } else {
      renderChoices();
      dialog.querySelector(".fix-choice:enabled")?.focus();
    }
  } else if (check !== undefined || shortcut !== undefined) {
    if (dialog.open) dialog.close();
    if (shortcut !== undefined) practiceRead(button.textContent);
    else diagnose(Number(check));
    if (check !== undefined && narrow() && !run.ready) {
      $("#quick-checks [data-check='" + check + "']")?.focus({preventScroll: true});
    }
  }
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && !dialog.open && panel.classList.contains("wide")) expandConsole(false);
  if (senior || view !== "terminal" || run.phase !== "inspect" || document.querySelector("dialog[open]")) return;
  if (event.altKey || event.ctrlKey || event.metaKey || event.repeat || event.target === input) return;
  if (/^[1-6]$/.test(event.key)) {
    const button = $("#quick-checks").children[Number(event.key) - 1];
    if (button) {
      diagnose(Number(button.dataset.check));
      input.blur();
    }
  }
});

readRoute();
