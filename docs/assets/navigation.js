"use strict";

const screens = ["top", "journal", "terminal", "monitoring", "postmortem", "results", "daily"];
const slotById = id => resultSlots.find(slot => slot.id === id);
const selectedSlot = () => resultSlots.find(slot => slot.index === selected && slot.number === night);
let view = "top";
let exampleId = null;
let summaryPreview = null;
let renderedURL;

function routeURL(section, slot, lang, example) {
  const url = new URL(location.href);
  if (url.protocol === "file:") {
    // Local files can update their fragment but not their query string.
    const mode = senior || url.searchParams.has("mode") ? activeMode : "";
    url.hash = [section, daily ? "today" : slot.id, lang, example || mode].filter(Boolean).join("/");
  } else {
    if (senior) url.searchParams.set("mode", activeMode);
    else url.searchParams.delete("mode");
    if (lang === "ru" || url.searchParams.has("lang")) url.searchParams.set("lang", lang);
    if (daily) url.searchParams.delete("case");
    else if (section !== "top" || slot !== resultSlots[0] || url.searchParams.has("case")) {
      url.searchParams.set("case", slot.id);
    }
    if (example) url.searchParams.set("example", example);
    else url.searchParams.delete("example");
    url.hash = section === "top" ? "" : section;
  }
  return url;
}

function navigate(section, slot = selectedSlot(), options = {}) {
  const {lang = language, replace = false, scroll = true} = options;
  const example = senior ? null : options.example;
  if (daily) {
    slot = slotById(daily.id);
    if (section === "journal") section = "top";
    if (section === "results") section = "daily";
    if (section === "daily" && sessions.get(slot.id)?.phase !== "done") section = "top";
  } else if (section === "daily") section = "top";
  const preview = example === "summary" && ["results", "postmortem"].includes(section);
  summaryPreview = preview ? summaryPreview || exampleResults() : null;
  exampleId = section === "postmortem" && slot.id === example ? example : null;
  if (section === "postmortem" && !summaryPreview && !exampleId && sessions.get(slot.id)?.phase !== "done") {
    section = "terminal";
  }

  const url = routeURL(section, slot, lang, preview ? "summary" : exampleId);
  const state = {incident: slot.scene.id, night: slot.number, language: lang};
  if (replace || url.href === location.href) history.replaceState(state, "", url);
  else history.pushState(state, "", url);
  renderedURL = location.href;
  view = section;

  if (scroll && panel.classList.contains("wide")) expandConsole(false);
  selected = slot.index;
  night = slot.number;
  translate(lang);
  showSaveNotice();
  if (!scroll) return;
  const target = document.getElementById(section);
  target.scrollIntoView({block: "start", behavior: replace ? "instant" : "auto"});
  if (section === "terminal" && !narrow() && run.phase !== "done") focusPrompt();
  else target.focus({preventScroll: true});
}

function readRoute() {
  for (const modal of all("dialog[open]")) modal.close();
  const query = new URLSearchParams(location.search);
  const [hash, fileId, fileLanguage, fileExample] = location.hash.slice(1).split("/");
  const mode = fileExample || query.get("mode");
  const resume = selectMode(mode === "daily" || mode === "senior" ? mode : "practice");
  const linked = slotById(hash);
  const section = linked ? "terminal" : screens.includes(hash) ? hash : "top";
  const example = senior ? null : fileId ? fileExample : query.get("example");
  const demo = section === "postmortem" && slotById(example);
  const slot = linked || demo || slotById(fileId || query.get("case")) ||
    (example === "summary" ? null : resume) || resultSlots[0];
  const lang = (fileLanguage || query.get("lang")) === "ru" ? "ru" : "en";
  navigate(section, slot, {lang, example, replace: true, scroll: section !== "top" || Boolean(run)});
}

all("[data-mode]").forEach(button => button.onclick = () => {
  const next = button.dataset.mode;
  if (next === activeMode) return;
  const slot = selectMode(next) || selectedSlot();
  navigate("top", slot, {scroll: false});
});

function pickIncident(index, number = night, section = "top") {
  if (daily) return;
  index = (index + incidents.length) % incidents.length;
  const slot = resultSlots.find(item => item.index === index && item.number === number);
  navigate(section, slot, {replace: view === section, scroll: false});
}

function switchLanguage(lang) {
  navigate(view, selectedSlot(), {lang, example: summaryPreview ? "summary" : exampleId, replace: true, scroll: false});
}

function openSlot(slot, example = null) {
  const resolved = example || sessions.get(slot.id)?.phase === "done";
  navigate(resolved ? "postmortem" : "terminal", slot, {example});
}

document.addEventListener("click", event => {
  if (event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
  const link = event.target.closest('a[href^="#"]');
  if (!link || !screens.includes(link.hash.slice(1))) return;
  event.preventDefault();
  navigate(link.hash.slice(1));
});

if ("scrollRestoration" in history) history.scrollRestoration = "manual";
window.addEventListener("popstate", () => readRoute());
window.addEventListener("hashchange", () => {
  if (location.href !== renderedURL) readRoute();
});
