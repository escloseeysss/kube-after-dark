"use strict";

const practiceSessions = new Map();
const seniorSessions = new Map();
const dailySessions = new Map();
let activeMode = "practice";
let daily = null;
let senior = false;
let sessions = practiceSessions;
let progressKey = "kad:shift:v1:";
const savedLines = 100;
let canSave = true;

function selectMode(mode) {
  if (run && mode === activeMode && (!daily || daily.day === dailyCalendar.day())) return;
  activeMode = mode;
  senior = mode !== "practice";
  daily = mode === "daily" ? loadDaily() : null;
  sessions = daily ? dailySessions : senior ? seniorSessions : practiceSessions;
  progressKey = daily ? "kad:daily:v1:" : senior ? "kad:senior:v1:" : "kad:shift:v1:";
  if (daily) {
    restoreDaily();
    return slotById(daily.id);
  }
  return restoreProgress();
}

function showSaveNotice() {
  $("#daily-save").hidden = !daily || canSave;
  $("#save-notice").textContent = canSave
    ? daily ? text("Дни и результаты сохраняются в этом браузере.", "Days and results are saved in this browser.")
    : text("Прогресс и команды сохраняются в этом браузере. Примеры не влияют на смену.",
      "Progress and commands are saved in this browser. Examples do not affect your shift.")
    : text("Браузер не может сохранить смену. Скачай отчёт перед закрытием страницы.",
      "This browser cannot save the shift. Download your report before leaving.");
  if (!canSave) $(".desk-foot [data-text=local]").textContent =
    text("Прогресс не сохраняется", "Progress is not saved");
}

function storeProgress(id, value) {
  try {
    if (value === null) localStorage.removeItem(progressKey + id);
    else localStorage.setItem(progressKey + id, value);
  } catch {
    canSave = false;
    showSaveNotice();
  }
}

function saveProgress(shift) {
  // Limit scrollback separately from evidence so clearing a log never discards a clue.
  let remaining = 64000;
  const log = [];
  for (const entry of shift.log.slice(-savedLines).reverse()) {
    remaining -= entry.lines?.length || 0;
    if (remaining < 0) break;
    log.unshift(entry);
  }
  const actions = senior ? {milestones: shift.milestones}
    : {hint: shift.hint, misses: [...shift.misses], commands: [...shift.commands.values()]};
  const record = {...actions, phase: shift.phase, history: shift.history.slice(-savedLines), log};
  if (daily) return saveDaily(record, shift);
  storeProgress(shift.id, JSON.stringify(record));
  storeProgress("last", shift.id);
}

function resetProgress(id) {
  if (daily) return;
  for (const slot of resultSlots) {
    if (id && slot.id !== id) continue;
    sessions.delete(slot.id);
    storeProgress(slot.id, null);
  }
  if (!id) storeProgress("last", null);
}

function readShift(slot, data) {
  const pair = pairs.find(p => p.id === slot.scene.id);
  if (senior) return readSenior(pair, slot.number - 1, data, savedLines);
  const shift = new Shift(pair, slot.number - 1);
  const checkFor = cmd => typeof cmd === "string" && cmd.length <= 160 ? lookupCommand(pair, cmd) : -1;
  if (!Array.isArray(data.commands) || data.commands.length > pair.commands.length ||
      !Array.isArray(data.misses) || data.misses.length >= pair.fixes.length ||
      !Array.isArray(data.history) || data.history.length > savedLines ||
      !Array.isArray(data.log) || data.log.length > savedLines) return;

  // Recompute clues and score from accepted actions against the current scenario.
  for (const cmd of data.commands) {
    const i = checkFor(cmd);
    if (!shift.inspect(i)) return;
    shift.commands.set(i, cmd);
  }
  shift.hint = data.hint === true;
  for (const i of data.misses) {
    if (!Number.isInteger(i) || !pair.fixes[i] || !shift.ready || i === shift.night.fix) return;
    shift.apply(i);
  }
  if (data.phase !== "inspect") shift.apply(shift.night.fix);
  if (data.phase === "done" && shift.phase === "verify") shift.inspect(shift.night.verify);
  if (shift.phase !== data.phase) return;
  shift.history = data.history.filter(cmd => ["help", "history", "clear"].includes(cmd) || checkFor(cmd) >= 0);
  shift.log = [];
  for (const entry of data.log) {
    if (entry.tool === "help") shift.log.push({tool: "help"});
    else if (entry.tool === "history" && typeof entry.lines === "string") {
      shift.log.push({tool: "history", lines: entry.lines});
    } else if (entry.applied === shift.night.fix && shift.phase !== "inspect") {
      shift.log.push({applied: entry.applied});
    } else if (entry.check === 0 && entry.command === undefined && !entry.recovered) {
      shift.log.push({check: 0});
    } else {
      const check = checkFor(entry.command);
      if (check < 0 || check !== entry.check) return;
      if (entry.recovered && (shift.phase !== "done" || check !== shift.night.verify)) return;
      shift.log.push({check, command: entry.command, recovered: Boolean(entry.recovered)});
    }
  }
  if (shift.phase === "done" && !shift.log.at(-1)?.recovered) return;
  return shift;
}

function restoreCase(slot) {
  const stored = localStorage.getItem(progressKey + slot.id);
  if (!stored) {
    sessions.delete(slot.id);
    return;
  }
  if (stored.length > 250000) return;
  try {
    const shift = readShift(slot, JSON.parse(stored));
    if (shift) sessions.set(slot.id, shift);
  } catch { /* Ignore only the unreadable incident. */ }
}

function restoreProgress() {
  let last;
  if (canSave) {
    try {
      last = localStorage.getItem(progressKey + "last");
      resultSlots.forEach(restoreCase);
    } catch {
      canSave = false;
    }
  }
  const active = resultSlots.filter(slot => hasActivity(sessions.get(slot.id)));
  const unfinished = active.filter(slot => sessions.get(slot.id).phase !== "done");
  const choices = unfinished.length ? unfinished : active;
  return choices.find(slot => slot.id === last) || choices[0];
}

// Re-read the latest value instead of replaying stale events from a background tab.
window.addEventListener("storage", event => {
  if (daily) {
    if (canSave && (!event.key || event.key.startsWith(progressKey))) {
      restoreDaily();
      if (["daily", "postmortem"].includes(view) && sessions.get(daily.id)?.phase !== "done") {
        return navigate("terminal", selectedSlot(), {replace: true});
      }
      renderTerminal();
      showSaveNotice();
    }
    return;
  }
  const changed = resultSlots.filter(slot => event.key === null || event.key === progressKey + slot.id);
  if (!changed.length || !canSave) return;
  try {
    if (event.storageArea !== localStorage) return;
    changed.forEach(restoreCase);
  } catch {
    canSave = false;
    showSaveNotice();
    return;
  }
  if (changed.includes(selectedSlot())) {
    if (dialog.open) dialog.close();
    if (view === "postmortem" && !summaryPreview && !exampleId && sessions.get(run.id)?.phase !== "done") {
      return navigate("terminal", selectedSlot(), {replace: true});
    }
    renderTerminal();
  } else {
    updateActions();
    renderPostmortem();
    renderResults();
  }
});
