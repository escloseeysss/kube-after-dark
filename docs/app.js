"use strict";

const $ = id => document.getElementById(id);
const published = "https://escloseeysss.github.io/kube-after-dark/";
const query = new URLSearchParams(location.search);
let lang = query.get("lang") === "ru" ? "ru" : "en";
const t = (en, ru) => lang === "en" ? en : ru;
const local = obj => obj[lang];
const escapeHTML = text => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const shapes = {
  incidents: "M3 4h7v7H3z M14 4h7v7h-7z M3 15h7v6H3z M14 15h7v6h-7z",
  star: "m12 2 3 6.4 7 1-5 5 1.2 7L12 18l-6.2 3.4 1.2-7-5-5 7-1z",
  terminal: "m4 5 7 7-7 7m9-1h7",
  run: "M20 5v10H4m5-5-5 5 5 5",
  hint: "M9 17c0-3-4-3-4-8a7 7 0 0 1 14 0c0 5-4 5-4 8zM10 21h4",
  share: "M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2",
  next: "M3 12h17m-7-7 7 7-7 7",
  check: "m4 12 5 5L20 6",
  close: "M5 5l14 14m0-14L5 19",
  help: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9a3 3 0 1 1 4.5 2.6Q12 12 12 14m0 3v.1",
  clock: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 6v6l4 2",
  redo: "M3 4v6h6M3 10a9 9 0 1 1 2 8",
  up: "M6 18 18 6H7m11 0v11",
  diff: "M4 5h16M4 12h6m4 0h6M4 19h6m4 0h6"
};
const icon = name => `<svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${shapes[name]}"/></svg>`;
const button = (action, text, cls = "") => `<button type="button" class="${cls}" data-action="${action}">${text}</button>`;

const shifts = pairs.flatMap(pair => pair.nights.map((_, i) => new Shift(pair, i)));
let active = 0;
let state;
const best = new Map();
for (const shift of shifts) {
  try {
    const score = Number(localStorage.getItem("kad:" + shift.id));
    if (score > 0 && score <= 100) best.set(shift.id, score);
  } catch { /* Storage is optional in local files and private tabs. */ }
}

const nightName = shift => t("Night ", "Ночь ") + (shift.index + 1);
const urlFor = shift => (lang === "ru" ? "?lang=ru" : "") + "#" + shift.id;
const historyLines = [];
let cursor = 0;
let completion;

function activate() {
  active = Math.max(0, shifts.findIndex(s => s.id === location.hash.slice(1)));
  state = shifts[active];
  $("dialog").close();
  $("line").value = "";
  completion = null;
  render();
  window.scrollTo(0, 0);
}

function select(index) {
  if (location.hash === "#" + shifts[index].id) activate();
  else location.hash = shifts[index].id;
}

function renderPage() {
  const {pair, phase} = state;
  const {metric} = pair;
  const done = phase === "done";
  const values = done ? [...metric.samples.slice(9), ...Array(9).fill(metric.samples[0])] : metric.samples;
  const curve = values.map((v, i) => `${i * 5},${22 - 19 * v / Math.max(...values)}`).join(" ");
  $("page").classList.toggle("resolved", done);
  $("page").innerHTML = `
    <div class="page-body">
      <div class="eyebrow"><span class="severity">${done ? t("RESOLVED", "РЕШЕНО") : pair.severity}</span>
        ${icon("clock")} ${pair.time} UTC <span class="slash">/</span> ${nightName(state)} ${t("of", "из")} 2
      </div>
      <h1 id="title">${local(pair.title)}</h1>
      <p>${done ? local(state.night.prevent) : local(pair.alert)}</p>
      <div class="metric">
        <svg width="115" height="26" viewBox="0 0 115 26" aria-hidden="true">
          <path d="M0 26 L${curve} V26 Z" fill="currentColor" opacity=".14"/>
          <polyline points="${curve}" stroke="currentColor" stroke-width="2" fill="none"/>
        </svg>
        <span>${local(metric.label)}</span> <b>${done ? metric.normal : metric.value}</b>
      </div>
    </div>`;
}

function render() {
  document.documentElement.lang = lang;
  $("language").textContent = t("RU", "EN");
  $("language").setAttribute("aria-label", t("Перейти на русский", "Switch to English"));
  $("github").innerHTML = icon("star") + "<span>" + t("Star on GitHub", "Звезда на GitHub") + "</span>";
  $("github").setAttribute("aria-label", t("Star on GitHub", "Звезда на GitHub"));
  $("picker").innerHTML = icon("incidents") + t("Incidents", "Инциденты") + `<b>${best.size}/${shifts.length}</b>`;
  $("help").innerHTML = icon("help") + t("Commands", "Команды");
  $("context").innerHTML = icon("terminal") + "kubectl <span>/</span> " + state.pair.namespace;
  $("line").setAttribute("aria-label", t("Simulated kubectl command", "Команда kubectl в симуляторе"));
  $("run").innerHTML = icon("run");
  $("run").setAttribute("aria-label", t("Run", "Выполнить"));
  $("guide").innerHTML = icon("help") + t("How to play", "Как играть");
  $("share").innerHTML = icon("share") + t("Share incident", "Поделиться");
  $("close").innerHTML = icon("close");
  $("close").setAttribute("aria-label", t("Close", "Закрыть"));
  $("status").textContent = t("Kubernetes simulator · No cluster connected", "Тренажёр Kubernetes · Без подключения к кластеру");
  renderPage();
  renderLog();
  renderPlay();
}

function output(text) {
  return escapeHTML(text).replace(/\b(Running|CrashLoopBackOff|OOMKilled|FailedScheduling|FailedCreate|ProgressDeadlineExceeded|BackOff|Warning|Pending|201|503)\b/g,
    word => `<span class="${["Running","201"].includes(word) ? "positive" : "negative"}">${word}</span>`);
}

function renderLog() {
  const {pair, night, log, phase} = state;
  $("screen").innerHTML = log.map(entry => {
    if ("applied" in entry) return `<div class="applied">${icon("check")} ${local(pair.fixes[entry.applied])}</div>`;
    const cmd = pair.commands[entry.check].cmd;
    const result = entry.recovered ? night.recovered : night.outputs[entry.check];
    return `<div class="entry"><code><b>❯</b> <strong>kubectl</strong> ${cmd}</code><pre>${output(result)}</pre></div>`;
  }).join("");
  const area = $("screen");
  $("prompt").hidden = phase === "done";
  $("help").hidden = phase === "done";
  area.scrollLeft = 0;
  area.scrollTop = area.scrollHeight;
  $("tip").textContent = log.length === 1 ? t("Run a check from Investigate or type a command. Tab completes it.", "Выбери проверку в панели диагностики или введи команду. Tab дополнит ввод.") : "";
  updateOverflow();
}

function updateOverflow() {
  const area = $("screen");
  $("overflow").textContent = area.scrollWidth > area.clientWidth + 2 ? t("↔ Scroll for full output", "↔ Прокрути вывод по горизонтали") : "";
}

function renderPlay() {
  const {pair, night, phase, checked, ready, hint, score, clues} = state;
  const panel = $("play");
  const count = `<span class="score">${score} ${t("pts", "б.")}</span>`;
  if (phase === "done") {
    const other = shifts[active ^ 1];
    const next = shifts.findIndex((s, i) => i > active && s.phase !== "done");
    const nextIndex = next < 0 ? shifts.findIndex(s => s.phase !== "done") : next;
    const nextLabel = nextIndex < 0 ? t("Shift summary", "Итоги дежурства")
      : nextIndex === active + 1 && state.index === 0 ? t("Same alert, next night", "Тот же алерт, другая ночь")
      : t("Next incident", "Следующий инцидент");
    panel.innerHTML = `<div class="row"><h2 id="stage">${t("Postmortem", "Разбор")}</h2>${count}</div>
      <p>${local(night.cause)}</p>
      <a href="${night.docs}" target="_blank" rel="noopener noreferrer">${t("Kubernetes docs", "Документация Kubernetes")} ${icon("up")}</a>
      ${other.phase === "done" || best.has(other.id) ? button("diff", icon("diff") + t("Compare nights", "Сравнить ночи"), "secondary") : ""}
      <div class="spacer"></div>
      <div class="row">${button("replay", icon("redo") + t("Replay", "Заново"))}${button("result", icon("share") + t("Copy score", "Мой счёт"))}</div>
      ${button(nextIndex < 0 ? "picker" : "go-" + nextIndex, nextLabel + icon("next"), "primary")}`;
    return;
  }
  if (phase === "verify") {
    panel.innerHTML = `<div class="row"><h2 id="stage">${t("Verify recovery", "Проверка")}</h2>${count}</div>
      <p>${t("The change is in. Run one last check before closing the incident.", "Изменение применено. Перед закрытием инцидента проверь результат.")}</p>
      <code class="sample">kubectl ${pair.commands[night.verify].cmd}</code>
      <div class="spacer"></div>${button("check-" + night.verify, t("Run verification", "Проверить") + icon("run"), "primary")}`;
    return;
  }
  const commands = pair.commands.map(({label,cmd},i) => {
    const seen = checked.has(i);
    return `<button class="check${seen ? " seen" : ""}" data-action="check-${i}" title="kubectl ${cmd}">
      <span class="key">${seen ? icon("check") : i + 1}</span>${local(label)}${icon("run")}</button>`;
  }).join("");
  panel.innerHTML = `<div class="row"><h2 id="stage">${t("Investigate", "Диагностика")}</h2>
      ${button("hint", icon("hint") + t("Hint", "Подсказка") + (hint ? "" : " <small>−15</small>"), "hint")}</div>
    <div class="checks">${commands}</div>
    <div class="spacer"></div>
    <div class="row clues"><span>${t("Evidence", "Улики")} <b>${clues}/2</b></span>
      <div class="segments"><i class="${clues ? "filled" : ""}"></i><i class="${ready ? "filled" : ""}"></i></div>${count}</div>
    ${button("fix", t("Choose a fix", "Выбрать решение") + icon("next"), "primary" + (ready ? "" : " locked"))}`;
}

function modal(title, content) {
  $("modal-title").textContent = title;
  $("content").innerHTML = content;
  if (!$("dialog").open) $("dialog").showModal();
}

let noticeTimeout;
function notify(message) {
  $("notice").textContent = message;
  clearTimeout(noticeTimeout);
  noticeTimeout = setTimeout(() => { $("notice").textContent = ""; }, 3400);
}

function showPicker() {
  const tiles = pairs.map((pair, i) => {
    const nights = shifts.filter(s => s.pair === pair).map(s => {
      const current = s === state;
      const pts = best.get(s.id);
      const text = pts ? icon("check") + pts : current ? "●" : icon("next");
      return button("go-" + shifts.indexOf(s), nightName(s) + "<b>" + text + "</b>", current ? "current" : "");
    }).join("");
    return `<div class="tile"><span>0${i + 1} / ${pair.time} UTC</span>
      <h3>${local(pair.title)}</h3><div>${nights}</div></div>`;
  }).join("");
  const allDone = best.size === shifts.length;
  const total = [...best.values()].reduce((a,b) => a + b, 0);
  modal(t("Incidents", "Инциденты") + " · " + best.size + "/" + shifts.length,
    `<p>${t("Two nights per alert. The symptoms match, the root causes differ.", "На каждое оповещение отведено две ночи. Симптомы одинаковые, причины разные.")}</p>${tiles}
    ${allDone ? button("total", icon("share") + t("Copy total", "Поделиться итогом") + " · " + total + "/" + shifts.length * 100, "primary") : ""}`);
}

function showFixes() {
  const {pair, night, ready, misses} = state;
  const choices = pair.fixes.map((choice, i) => {
    const wrong = misses.has(i);
    return `<button data-action="apply-${i}" class="option" ${wrong || !ready ? "disabled" : ""}>
      <strong>${String.fromCharCode(i + 65)}</strong>${local(choice)}</button>
      ${wrong ? `<p class="feedback">${local(night.feedback[i])}</p>` : ""}`;
  }).join("");
  const intro = ready ? t("Pick one intervention. Each incorrect choice costs 20 points.", "Выбери одно действие. За каждый неверный ответ снимается 20 баллов.")
    : t("Run checks to find two pieces of evidence before applying a change.", "Запусти проверки и найди две улики. После этого сможешь применить изменение.");
  modal(t("Choose a fix", "Выбрать решение"), `<p>${intro}</p>${choices}`);
}

function compare() {
  const {pair} = state;
  const [a,b] = pair.nights;
  const elements = pair.commands.map(({cmd}, i) => {
    if (a.outputs[i] === b.outputs[i]) return "";
    const rows = pair.nights.map((n,j) => {
      const other = pair.nights[1 - j].outputs[i].split("\n");
      const lines = n.outputs[i].split("\n").filter(line => !other.includes(line)).join("\n");
      return lines ? `<h3>${t("Night", "Ночь")} ${j + 1}</h3><pre>${output(lines)}</pre>` : "";
    }).join("");
    return `<section class="contrast"><code>kubectl ${cmd}</code>${rows}</section>`;
  }).join("");
  modal(t("What changed?", "Что изменилось?"), `<p>${t("Only lines unique to each night are shown.", "Здесь только те строки, которые встретились в одну из ночей.")}</p>${elements}`);
}

function run(index) {
  if (!state.inspect(index)) {
    $("dialog").close();
    if (state.phase === "verify") notify(t("Run the verification command.", "Выполни команду проверки."));
    return;
  }
  $("dialog").close();
  if (state.phase === "done") {
    const score = Math.max(best.get(state.id) || 0, state.score);
    best.set(state.id, score);
    try { localStorage.setItem("kad:" + state.id, String(score)); } catch {}
    render();
  } else {
    renderLog();
    renderPlay();
  }
  if (matchMedia("(max-width: 800px)").matches) $("shell").scrollIntoView({block:"start"});
  else if (state.phase !== "done") $("line").focus({preventScroll:true});
}

async function share(withScore = false, total = false) {
  const link = published + urlFor(total ? shifts[0] : state);
  const pts = total ? [...best.values()].reduce((a,b) => a + b, 0) + "/" + shifts.length * 100 : state.score + "/100";
  const challenge = total ? t("Six Kubernetes incidents", "Шесть инцидентов в Kubernetes")
    : local(state.pair.title) + " · " + nightName(state);
  const message = withScore ? `Kube After Dark · ${challenge} · ${pts}\n${t("Can you solve both nights?", "Разберёшься с обеими ночами?")} ${link}` : link;
  try {
    await navigator.clipboard.writeText(message);
    $("dialog").close();
    notify(t("Copied to clipboard", "Скопировано в буфер обмена"));
  } catch {
    modal(t("Copy challenge", "Скопировать задание"), '<textarea readonly id="copy"></textarea>');
    $("copy").value = message;
    $("copy").select();
  }
}

function showCommands() {
  const commands = state.pair.commands.map(({cmd}, i) =>
    state.phase === "verify" && i !== state.night.verify ? "" :
      button("check-" + i, "<code>kubectl " + cmd + "</code>" + icon("run"), "option")).join("");
  modal(t("Commands", "Команды"), `<p>${t("Choose a command or type it below the log. Tab completes names. ↑ and ↓ browse history.", "Выбери команду или введи её под выводом. Tab дополнит ввод. ↑ и ↓ покажут историю.")}</p>${commands}`);
}

function showGuide() {
  modal(t("How to play", "Как играть"), `<p>${t(
    "Three alerts, two nights each. On the second night the same page hides a different failure.",
    "Три алерта, по две ночи на каждый. Во вторую ночь у того же сбоя другая причина.")}</p>
    <ol><li>${t("Run checks or type a supported kubectl command. Find two pieces of evidence.", "Запускай проверки или вводи команды из списка kubectl. Найди две улики.")}</li>
    <li>${t("Pick a fix and verify the result. Each night starts at 100. A hint costs 15 points, a wrong fix costs 20. Checks are free.", "Выбери решение и проверь результат. В начале ночи у тебя 100 баллов. Подсказка стоит 15 баллов, ошибка — 20. Проверки бесплатны.")}</li>
    <li>${t("Solve both nights to compare the logs. Best scores stay in this browser when storage is available.", "Пройди обе ночи, чтобы сравнить вывод команд. Если браузер разрешает, лучшие результаты сохраняются на этом устройстве.")}</li></ol>
    <p>${t("All output is simulated and shortened. Commands never leave this page.", "Вывод команд смоделирован и сокращён. Команды остаются на этой странице.")}</p>`);
}

function handle(action) {
  const [key, number] = action.split("-");
  const i = Number(number);
  switch (key) {
    case "check": run(i); break;
    case "go": select(i); break;
    case "picker": showPicker(); break;
    case "result": share(true); break;
    case "total": share(true, true); break;
    case "diff": compare(); break;
    case "fix": showFixes(); break;
    case "replay":
      shifts[active] = new Shift(state.pair, state.index);
      activate();
      break;
    case "hint":
      state.hint = true;
      renderPlay();
      modal(t("On-call tip", "Подсказка дежурного"), "<p>" + local(state.night.hint) + "</p>");
      break;
    case "apply":
      state.apply(i);
      if (state.phase === "verify") {
        $("dialog").close();
        renderLog();
      } else {
        showFixes();
      }
      renderPlay();
      break;
  }
}

document.addEventListener("click", e => {
  const target = e.target.closest("[data-action]");
  if (target) handle(target.dataset.action);
});
$("language").onclick = () => {
  lang = t("ru", "en");
  try { history.replaceState(null, "", urlFor(state)); } catch {}
  render();
};
$("picker").onclick = showPicker;
$("share").onclick = () => share();
$("guide").onclick = showGuide;
$("help").onclick = showCommands;
$("close").onclick = () => $("dialog").close();
$("dialog").onclick = e => {
  if (e.target !== $("dialog")) return;
  const rect = e.target.getBoundingClientRect();
  if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) e.target.close();
};

$("prompt").onsubmit = e => {
  e.preventDefault();
  const cmd = $("line").value.trim();
  if (!cmd || cmd === "help") {
    $("line").value = "";
    showCommands();
    return;
  }
  const i = lookupCommand(state.pair, cmd);
  if (i < 0) {
    notify(t("Unsupported command. Type help to see the list.", "Команда не поддерживается. Введи help для списка."));
    $("line").select();
    return;
  }
  historyLines.push(cmd);
  cursor = historyLines.length;
  completion = null;
  $("line").value = "";
  run(i);
};

$("line").onkeydown = event => {
  const input = event.target;
  if (event.key === "Tab" && input.value.trim() && !event.shiftKey) {
    completion ??= {options: completeCommand(state.pair, input.value), pos: 0};
    if (!completion.options.length) return;
    event.preventDefault();
    input.value = completion.options[completion.pos++ % completion.options.length];
    return;
  }
  completion = null;
  if (event.key === "ArrowUp" || event.key === "ArrowDown") {
    event.preventDefault();
    cursor = Math.max(0, Math.min(historyLines.length, cursor + (event.key === "ArrowUp" ? -1 : 1)));
    input.value = historyLines[cursor] || "";
  }
};
$("line").oninput = () => { completion = null; };
document.addEventListener("keydown", event => {
  if (state.phase !== "inspect" || $("dialog").open || event.target === $("line")) return;
  if (event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
  if (/^[1-6]$/.test(event.key) && state.pair.commands[event.key - 1]) {
    const index = event.key - 1;
    run(index);
    $("line").blur();
  }
});
window.addEventListener("resize", updateOverflow);
window.addEventListener("hashchange", activate);
activate();
