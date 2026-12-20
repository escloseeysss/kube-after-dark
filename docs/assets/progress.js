"use strict";

const practiceSessions = new Map();
const seniorSessions = new Map();
const dailySessions = new Map();
const replaySessions = new Map();
let activeMode = "practice";
let daily = null;
let friend = null;
let handoff = null;
let interview = null;
let challenge = null;
let senior = false;
let sessions = practiceSessions;
let progressKey = "kad:shift:v1:";
const savedLines = 100;
let canSave = true;

const monitorViews = new Map();
function monitorKey(id) {
  const attempt = daily?.day ?? interview?.startedAt ?? "";
  return progressKey + "monitor:" + id + ":" + attempt;
}

function forgetMonitor(id) {
  const key = monitorKey(id);
  monitorViews.delete(key);
  try { sessionStorage.removeItem(key); } catch {}
}

function selectMode(mode, pinned = "", version) {
  if (run && mode === activeMode && !handoff) {
    if (friend && friendLink.key(friend) === friendLink.key(pinned)) return slotById(friend.id);
    if (!challenge || (daily && pinned === daily.pinned && (!pinned || daily.version === version)
        && (daily.archive || daily.day === dailyCalendar.day()))) return;
  }
  activeMode = mode;
  handoff = mode === "handoff" ? pinned : null;
  senior = handoff ? handoff.senior : mode !== "practice";
  daily = mode === "daily" ? loadDaily(pinned, version) : null;
  friend = mode === "friend" ? pinned : null;
  interview = null;
  if (mode === "interview") {
    progressKey = "kad:interview:v1:";
    return loadInterview();
  }
  challenge = friend || daily;
  if (handoff) return loadHandoff(handoff);
  if (challenge) {
    if (friend || daily.archive) {
      progressKey = friend ? "kad:friend:" + friendLink.key(friend) + ":" : "kad:replay:v" + daily.version + ":" + daily.day + ":";
      if (!replaySessions.has(progressKey)) replaySessions.set(progressKey, new Map());
      sessions = replaySessions.get(progressKey);
    } else {
      sessions = dailySessions;
      progressKey = "kad:daily:v1:";
    }
    restoreChallenge();
    return slotById(challenge.id);
  }
  sessions = senior ? seniorSessions : practiceSessions;
  progressKey = senior ? "kad:senior:v1:" : "kad:shift:v1:";
  return restoreProgress();
}

function showSaveNotice() {
  $("#daily-save").hidden = !challenge || canSave;
  if (friend || interview || daily?.archive) $("#daily-save").textContent = text("Прогресс сохранится только в этой вкладке.", "Progress stays in this tab.");
  $("#save-notice").textContent = canSave
    ? interview ? text("Попытка сохраняется в этом браузере. Перезагрузка и смена режима не останавливают таймер.",
      "Your attempt is saved in this browser. Reloading or switching modes does not pause the clock.")
    : handoff ? text("Эта смена сохраняется отдельно в этом браузере.", "This handoff is saved separately in this browser.")
    : friend ? text("Прогресс вызова сохраняется отдельно в этом браузере.", "This challenge is saved separately in this browser.")
    : daily?.archive ? text("Тренировка сохраняется отдельно и не влияет на серию.", "Replay progress is saved separately and does not affect your streak.")
    : daily ? text("Дни и результаты сохраняются в этом браузере.", "Days and results are saved in this browser.")
    : text("Прогресс и команды сохраняются в этом браузере. Примеры не влияют на смену.",
      "Progress and commands are saved in this browser. Examples do not affect your shift.")
    : text("Браузер не может сохранить смену. Скачай отчёт перед закрытием страницы.",
      "This browser cannot save the shift. Download your report before leaving.");
  if (!canSave) $(".desk-foot [data-text=local]").textContent =
    text("Прогресс не сохраняется", "Progress is not saved");
}

function readSavedValue(key) {
  let raw;
  try { raw = localStorage.getItem(progressKey + key); }
  catch { canSave = false; return; }
  if (!raw || raw.length > 250000) return;
  try { return JSON.parse(raw); } catch { return; }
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

function validPracticeOrder(order, pair) {
  return validOrder(order?.checks, pair.commands.length) && order.checks[0] === 0 &&
    validOrder(order.fixes, pair.fixes.length);
}

// Before any action the layout belongs only to this tab, not the saved shift.
function initialPracticeOrder(shift) {
  const key = progressKey + "order:" + shift.id;
  try {
    const order = JSON.parse(sessionStorage.getItem(key));
    if (validPracticeOrder(order, shift.pair)) return order;
  } catch { /* Storage may be unavailable for local files. */ }
  const order = practiceOrder(shift.pair);
  try { sessionStorage.setItem(key, JSON.stringify(order)); } catch {}
  return order;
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
  const actions = senior ? {milestones: shift.milestones, count: shift.commandCount}
    : {hint: shift.hint, misses: [...shift.misses], commands: [...shift.commands.values()],
      order: shift.order, legacyFixes: shift.legacyFixes};
  const record = {...actions, phase: shift.phase, history: shift.history.slice(-savedLines), log};
  if (interview) return saveInterview(record);
  if (challenge) return saveChallenge(record, shift);
  storeProgress(shift.id, JSON.stringify(record));
  storeProgress("last", shift.id);
}

function resetProgress(id) {
  if (challenge) return;
  for (const slot of resultSlots) {
    if (id && slot.id !== id) continue;
    sessions.delete(slot.id);
    forgetMonitor(slot.id);
    if (!senior) {
      try { sessionStorage.removeItem(progressKey + "order:" + slot.id); } catch {}
    }
    storeProgress(slot.id, null);
  }
  if (!id) storeProgress("last", null);
}

function readShift(slot, data) {
  const pair = pairs.find(p => p.id === slot.scene.id);
  if (senior) return readSenior(pair, slot.number - 1, data, savedLines);
  const shift = new Shift(pair, slot.number - 1);
  if (!Array.isArray(data.commands) || data.commands.length > pair.commands.length ||
      !Array.isArray(data.misses) || data.misses.length >= pair.fixes.length ||
      !Array.isArray(data.history) || data.history.length > savedLines ||
      !Array.isArray(data.log) || data.log.length > savedLines) return;

  const order = data.order;
  if (order === undefined) {
    // Old attempts used the original command and fix order.
    shift.order = {checks: [...pair.commands.keys()], fixes: [...pair.fixes.keys()]};
  } else if (validPracticeOrder(order, pair)) {
    shift.order = order;
  } else {
    // Damaged presentation data must not invalidate verified progress.
    shift.order = practiceOrder(pair);
  }
  if ((order === undefined || data.legacyFixes === true) && pair.extra &&
      data.misses.includes(pair.extra.scale.index)) shift.legacyFixes = true;

  // Recompute clues and score from accepted actions against the current scenario.
  for (const cmd of data.commands) {
    const i = shift.read(cmd, false)?.check;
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
  shift.history = data.history.filter(cmd => ["help", "history", "clear"].includes(cmd) ||
    shift.read(cmd, false) || (shift.phase !== "inspect" && shift.read(cmd, true)));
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
      const {command, check, after = false, recovered = false} = entry;
      if (typeof after !== "boolean" || typeof recovered !== "boolean" || (after && shift.phase === "inspect")) return;
      const result = shift.read(command, after || recovered);
      // Older saves logged equivalent recovery reads as observations.
      if (!result || (result.check !== check && !(after && !recovered && check === undefined))) return;
      if (recovered && (shift.phase !== "done" || check !== shift.night.verify)) return;
      shift.log.push({check, command, after, recovered});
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
  if (interview) {
    if (canSave && (!event.key || event.key === progressKey + "run")) syncInterview();
    return;
  }
  if (challenge) {
    if (canSave && (!event.key || event.key.startsWith(progressKey))) {
      restoreChallenge();
      if (["daily", "postmortem"].includes(view) && sessions.get(challenge.id)?.phase !== "done") {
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
