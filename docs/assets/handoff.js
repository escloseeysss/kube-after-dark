"use strict";

const handoffScreens = ["terminal", "monitoring", "postmortem"];
const handoffSetup = $("#handoff-setup");
const handoffTracking = new Set([
  "utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "utm_id",
  "utm_source_platform", "utm_creative_format", "utm_marketing_tactic",
  "fbclid", "gclid", "msclkid", "yclid", "gbraid", "wbraid", "ttclid"
]);

function handoffURL(base, spec, lang) {
  const url = new URL(base);
  url.username = url.password = url.hash = "";
  url.search = new URLSearchParams({
    mode: "handoff", v: "1", case: spec.id, notes: spec.notes,
    level: spec.senior ? "senior" : "practice", lang
  });
  return url;
}

function parseHandoff(params) {
  const fields = ["mode", "v", "case", "notes", "level", "lang"];
  if (!params || typeof params.getAll !== "function" || !fields.every(key => params.getAll(key).length === 1)) return;
  for (const key of params.keys()) {
    if (!fields.includes(key) && !handoffTracking.has(key.toLowerCase())) return;
  }
  const id = params.get("case");
  const notes = params.get("notes");
  const level = params.get("level");
  if (params.get("mode") !== "handoff" || params.get("v") !== "1" || slotById(id)?.number !== 2 ||
      !["practice", "senior"].includes(level) || !["en", "ru"].includes(params.get("lang")) ||
      !/^[0-3]{2}$/.test(notes) || notes[0] >= notes[1]) return;
  return {id, notes, senior: level === "senior"};
}

function loadHandoff(spec) {
  const slot = slotById(spec.id);
  progressKey = ["kad", "handoff", "v1", spec.senior ? "senior" : "practice", spec.id, spec.notes, ""].join(":");
  if (!replaySessions.has(progressKey)) replaySessions.set(progressKey, new Map());
  sessions = replaySessions.get(progressKey);
  if (canSave) {
    try { restoreCase(slot); }
    catch { canSave = false; }
  }
  return slot;
}

function openHandoff(spec, screen, options) {
  const slot = selectMode("handoff", spec);
  const resume = sessions.get(slot.id)?.phase === "done" ? "postmortem" : "terminal";
  navigate(handoffScreens.includes(screen) ? screen : resume, slot, options);
}

function showInvalidHandoff() {
  pop(text("Смена не найдена", "Invalid handoff link"), node("p", "", text(
    "Не удалось прочитать записи первой ночи. Попроси коллегу прислать полную ссылку ещё раз.",
    "The first shift’s notes could not be read. Ask your teammate to resend the full link.")));
}

// V1 stores only the indices of these four first-night observations.
function handoffEntries(pair) {
  const first = pair.nights[0];
  const report = findings[pair.id + "-1"];
  return [
    ...first.evidence.map(i => [pair.commands[i].label[language], report.evidence[i][language]]),
    [text("Решение", "Fix"), pair.fixes[first.fix][language]],
    [text("Проверка", "Recovery"), report.restored[language]]
  ];
}

function handoffRow(label, value) {
  const row = node("div", "");
  row.append(node("dt", "micro", label), node("dd", "", value));
  return row;
}

function fillHandoffNotes(target, spec) {
  const entries = handoffEntries(run.pair);
  target.querySelector(".handoff-heading").textContent = text("Записи смены · Ночь 01", "Handoff · Night 01") +
    " / " + (spec.senior ? "Senior DevOps" : text("Практика", "Practice"));
  target.querySelector("dl").replaceChildren(...Array.from(spec.notes, i => handoffRow(...entries[i])));
}

function renderHandoff() {
  const notes = $("#handoff-notes");
  const compare = $("#handoff-compare");
  const guide = $("#handoff-guide");
  const share = $("#pm-handoff");
  document.body.classList.toggle("handoff", Boolean(handoff));
  const regular = !challenge && !interview && !handoff;
  guide.hidden = !regular;
  guide.textContent = text(
    "Играете вдвоём? После первой ночи открой разбор, нажми «Передать смену» и отправь две заметки коллеге. Ему предстоит разобраться со второй ночью.",
    "Playing together? After night one, choose Shift Handoff in the postmortem and send your teammate two notes. They investigate night two.");
  share.hidden = Boolean(!regular || night !== 1 || run.phase !== "done" || exampleId || summaryPreview);
  if (!share.hidden) {
    $("#pm-handoff strong").textContent = text("Передать смену", "Shift Handoff");
    $("#pm-handoff span").textContent = text("Отправить коллеге две заметки ко второй ночи",
      "Send a teammate two notes for night two");
  }
  if (share.hidden && handoffSetup.open) handoffSetup.close();
  notes.hidden = !handoff;
  compare.hidden = !handoff || run.phase !== "done";
  if (!handoff) {
    delete notes.dataset.shift;
    return;
  }

  const {pair} = run;
  document.title = text("Передача смены", "Shift Handoff") + " · " + selectedSlot().ticket + " — Kube After Dark";
  for (const link of all(".dispatch-meta a:first-child, .pm-journal")) {
    link.href = "#top";
    link.querySelector("span").textContent = text("К началу", "Home");
  }
  if (notes.dataset.shift !== progressKey) notes.open = true;
  notes.dataset.shift = progressKey;
  fillHandoffNotes(notes, handoff);
  $("#handoff-notes p").textContent = run.phase === "done"
    ? text("Обе смены завершены. Сравни причины в разборе.", "Both shifts are complete. Compare the causes in the postmortem.")
    : text("Сбой повторился. Проверь заново, что происходит с сервисом.",
      "The alert fired again. Check what’s happening now before applying a fix.");
  if (!compare.hidden) {
    $("#handoff-compare dl").replaceChildren(
      handoffRow(text("Ночь 01 · Коллега", "Night 01 · Teammate"), findings[pair.id + "-1"].headline[language]),
      handoffRow(text("Ночь 02 · Ты", "Night 02 · You"), findings[run.id].headline[language]));
    $("#handoff-compare button").textContent = text("Сравнить решения", "Compare fixes") + " ↗";
  } else {
    $("#handoff-compare dl").replaceChildren();
  }
}

$("#handoff-compare button").onclick = $("#pm-compare").onclick;

function selectedHandoff() {
  const notes = Array.from(all("#handoff-choices input:checked"), input => input.value).join("");
  return {id: run.pair.id + "-2", senior, notes};
}

function showHandoffPreview(open, spec = selectedHandoff()) {
  const preview = $("#handoff-preview");
  const toggle = $("#handoff-toggle");
  if (open && spec.notes.length !== 2) return;
  $("#handoff-explain").hidden = $("#handoff-choices").hidden = open;
  preview.hidden = !open;
  toggle.setAttribute("aria-expanded", String(open));
  toggle.querySelector("span").textContent = open ? text("Изменить", "Edit notes") : text("Предпросмотр", "Preview");
  $("#handoff-count").textContent = open ? text("Экран коллеги", "Teammate view")
    : text("Заметки", "Notes") + " · " + pad(spec.notes.length) + " / 02";
  if (open) {
    const {ticket, scene} = slotById(spec.id);
    $("#handoff-destination").textContent = ticket + " / " + text("Ночь 02", "Night 02") + " / " + scene.time + " UTC";
    $("#handoff-preview h3").textContent = scene.title[language];
    $("#handoff-preview p").textContent = scene[language];
    fillHandoffNotes(preview, spec);
  }
}

function updateHandoff() {
  const spec = selectedHandoff();
  const ready = spec.notes.length === 2;
  for (const input of all("#handoff-choices input")) input.disabled = ready && !input.checked;
  showHandoffPreview(false, spec);
  $("#handoff-copy").disabled = $("#handoff-play").disabled = $("#handoff-toggle").disabled = !ready;
  $("#handoff-copy").textContent = text("Копировать ссылку", "Copy link") + " ↗";
  const base = localPreview ? location.href : shareBase(run.pair.id, "handoff");
  const link = $("#handoff-url");
  link.closest(".invite-url").hidden = !ready;
  link.value = ready ? handoffURL(base, spec, language).href : "";
  $("#handoff-status").textContent = !ready && spec.notes
    ? text("Выбери ещё одну заметку.", "Select one more note.")
    : localPreview ? text("Локальная ссылка для этого устройства.", "Preview link for this device.")
    : text("В ссылке только параметры и номера заметок.", "Only shift settings and note IDs are shared.");
}

$("#pm-handoff").onclick = () => {
  if ($("#pm-handoff").hidden) return;
  $("#handoff-ticket").textContent = selectedSlot().ticket + " / " + run.pair.namespace;
  $("#handoff-caption").textContent = text("Ночь 01 → 02", "Night 01 → 02") + " / " + (senior ? "Senior DevOps" : text("Практика", "Practice"));
  $("#handoff-art").src = terrainImages[selected].dataset.src;
  $("#handoff-title").textContent = text("Передать смену", "Shift Handoff");
  $("#handoff-explain").textContent = text("Выбери две заметки. Коллеге предстоит выяснить, почему сбой повторился.",
    "Pick two notes to help your teammate investigate the same alert on night two.");
  $("#handoff-url").setAttribute("aria-label", text("Ссылка на смену", "Shift handoff link"));
  $("#handoff-play").textContent = text("Открыть смену", "Open shift") + " →";
  const choices = $("#handoff-choices");
  choices.replaceChildren(...handoffEntries(run.pair).map(([label, value], i) => {
    const row = node("label", "");
    const input = node("input", "");
    input.type = "checkbox";
    input.value = String(i);
    row.append(input, node("span", "micro", label), node("span", "", value));
    return row;
  }));
  updateHandoff();
  handoffSetup.showModal();
  $("#handoff-setup .invite-content").scrollTop = 0;
};

$("#handoff-choices").onchange = updateHandoff;
$("#handoff-toggle").onclick = () => {
  showHandoffPreview($("#handoff-preview").hidden);
  $("#handoff-setup .invite-content").scrollTop = 0;
};
$("#handoff-close").onclick = () => handoffSetup.close();
$("#handoff-url").onclick = event => event.target.select();
$("#handoff-play").onclick = () => {
  handoffSetup.close();
  openHandoff(selectedHandoff());
};

$("#handoff-copy").onclick = async () => {
  const field = $("#handoff-url");
  const url = field.value;
  try {
    await navigator.clipboard.writeText(url);
    if (!handoffSetup.open || field.value !== url) return;
    $("#handoff-copy").textContent = text("Скопировано", "Copied");
    $("#handoff-status").textContent = localPreview
      ? text("Локальная ссылка скопирована.", "Preview link copied.")
      : text("Ссылка скопирована. Отправь её коллеге.", "Link copied. Send it to your teammate.");
  } catch {
    if (!handoffSetup.open || field.value !== url) return;
    field.focus();
    field.select();
    $("#handoff-status").textContent = text("Скопируй выделенную ссылку вручную.", "Copy the selected link manually.");
  }
};
