"use strict";

const screens = ["top", "journal", "terminal", "monitoring", "postmortem", "results", "daily", "interview"];
const slotById = id => resultSlots.find(slot => slot.id === id);
const selectedSlot = () => resultSlots.find(slot => slot.index === selected && slot.number === night);
let view = "top";
let exampleId = null;
let summaryPreview = null;
let renderedURL;

function routeURL(section, slot, lang, example) {
  const url = new URL(location.href);
  if (handoff) {
    const link = handoffURL(url, handoff, lang);
    if (url.protocol === "file:") {
      url.hash = [section, slot.id, lang, "handoff", link.search].join("/");
      return url;
    }
    link.hash = section;
    return link;
  }
  if (friend) {
    const link = friendLink.url(url, friend, lang);
    const page = section === "daily" ? "challenge" : section;
    if (url.protocol === "file:") {
      url.hash = [page, slot.id, lang, "friend", link.search].join("/");
      return url;
    }
    link.hash = page === "top" ? "" : page;
    return link;
  }
  if (url.protocol === "file:") {
    // Local files can update their fragment but not their query string.
    const mode = senior || url.searchParams.has("mode") ? activeMode : "";
    url.hash = [section, interview ? "session" : daily ? daily.pinned || "today" : slot.id, lang, example || mode,
      daily?.pinned && daily.version].filter(Boolean).join("/");
  } else {
    for (const name of ["day", "v", "par", "points", "round", "notes", "level"]) url.searchParams.delete(name);
    if (senior) url.searchParams.set("mode", activeMode);
    else url.searchParams.delete("mode");
    if (daily?.pinned) {
      url.searchParams.set("day", daily.pinned);
      url.searchParams.set("v", daily.version);
    }
    if (lang === "ru" || url.searchParams.has("lang")) url.searchParams.set("lang", lang);
    if (daily || interview) url.searchParams.delete("case");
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
  const example = senior || handoff ? null : options.example;
  if (handoff) {
    if (handoffScreens.includes(section)) slot = slotById(handoff.id);
    else {
      slot = selectMode(handoff.senior ? "senior" : "practice") || resultSlots[0];
      section = "top";
    }
  }
  if (section === "interview" && !interview) section = "top";
  if (interview) {
    slot = slotById(interview.id);
    section = interviewScreen(section);
  } else if (challenge) {
    slot = slotById(challenge.id);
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
  if (section === "journal" && options.returnToEntry) return focusCurrentEntry("instant");
  if (section === "terminal" && narrow() && revealAction("end")) return;
  const target = document.getElementById(section);
  target.scrollIntoView({block: "start", behavior: replace ? "instant" : "auto"});
  if (section === "terminal" && !narrow() && run.phase !== "done") focusPrompt();
  else target.focus({preventScroll: true});
}

function readRoute(terminalCase) {
  for (const modal of all("dialog[open]")) modal.close();
  const query = new URLSearchParams(location.search);
  const [hash, fileId, fileLanguage, fileExample, fileSpec] = location.hash.slice(1).split("/");
  const mode = fileExample || query.get("mode");
  const link = new URL(location.href);
  const local = link.protocol === "file:";
  if (local && fileSpec?.startsWith("?")) link.search = fileSpec;
  const lang = (fileLanguage || query.get("lang")) === "ru" ? "ru" : "en";
  if (mode === "handoff") {
    const spec = parseHandoff(link.searchParams);
    if (!spec) {
      navigate("top", selectMode("practice") || resultSlots[0], {lang, replace: true});
      showInvalidHandoff();
      return;
    }
    openHandoff(spec, hash, {lang, replace: true});
    return;
  }
  const create = mode === "friend" && !["case", "day", "par", "points", "round", "v"].some(key => link.searchParams.has(key));
  const invite = mode === "friend" && (create ? newFriendSpec(resultSlots[0]) : friendLink.parse(link));
  const date = fileId || query.get("day");
  const version = (local && fileId ? fileSpec : query.get("v")) || dailyCalendar.versionFor(date);
  const pinned = mode === "daily" ? dailyCalendar.sharedDay(date, version) : "";
  const resume = invite ? selectMode("friend", invite)
    : selectMode(["daily", "senior", "interview"].includes(mode) ? mode : "practice", pinned, version);
  const linked = slotById(hash);
  const section = friend && hash === "challenge" ? "daily" : linked ? "terminal" : screens.includes(hash) ? hash : "top";
  const example = senior ? null : fileId ? fileExample : query.get("example");
  const demo = section === "postmortem" && slotById(example);
  const slot = linked || demo || slotById(fileId || query.get("case")) ||
    (example === "summary" ? null : resume) || resultSlots[0];
  if (mode === "friend" && !invite) {
    navigate("top", resume || resultSlots[0], {lang, replace: true});
    showInvalidInvite();
    return;
  }
  navigate(section, slot, {
    lang, example, replace: true, scroll: section !== "top" || Boolean(run),
    returnToEntry: terminalCase === slot.id
  });
}

all("[data-mode]").forEach(button => button.onclick = () => {
  const next = button.dataset.mode;
  if (next === activeMode && !daily?.archive) return;
  const slot = selectMode(next, next === "friend" ? resumeFriendSpec(selectedSlot()) : "") || selectedSlot();
  navigate("top", slot, {scroll: false});
});

function pickIncident(index, number = night, section = "top") {
  if (challenge || handoff) return;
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
  navigate(link.hash.slice(1), selectedSlot(), {returnToEntry: Boolean(link.closest("#terminal"))});
});

if ("scrollRestoration" in history) history.scrollRestoration = "manual";
window.addEventListener("popstate", () => readRoute(view === "terminal" ? selectedSlot().id : undefined));
window.addEventListener("hashchange", () => {
  if (location.href !== renderedURL) readRoute();
});
