const text = (ru, en) => language === "ru" ? ru : en;
const pad = n => String(n).padStart(2, "0");

function sampleReading({samples, value}, index) {
  const unit = value.endsWith("%") ? "%" : value.endsWith("min") ? text(" мин", " min") : "";
  return samples[index] + unit;
}

function normalReading(scene) {
  return text("Норма ", "Normal ") + scene.normal.replace("m", text(" мин", " min"));
}

function plotPoints(samples) {
  const peak = Math.max(1, ...samples);
  return samples.map((n, i) => [i * 115 / (samples.length - 1), 26 - 24 * n / peak].join(",")).join(" ");
}

function showSample(entry, scene, index) {
  const { samples, measure } = scene;
  const total = samples.length;
  const number = samples[index];
  const reading = sampleReading(scene, index);
  const position = text("Замер ", "Sample ") + pad(index + 1) + " / " + total;
  const cursor = entry.querySelector(".sample");
  cursor.style.left = (100 * index / (total - 1)) + "%";
  cursor.style.setProperty("--level", (100 * (26 - 24 * number / Math.max(1, ...samples)) / 28) + "%");
  entry.querySelector(".sample-number").textContent = position;
  entry.querySelector(".reading-value").textContent = reading;
  const input = entry.querySelector("input[type=range]");
  input.setAttribute("aria-valuetext", position + " · " + reading);
  input.setAttribute("aria-label", measure[language]);
}

async function copyDrill(entry, scene) {
  const button = entry.querySelector(".copy-link");
  const output = entry.querySelector(".copy-link span");
  const fallback = entry.querySelector(".manual-copy");
  const link = drillURL(scene);
  try {
    await navigator.clipboard.writeText(link);
    if (link !== drillURL(scene)) return;
    output.textContent = text("Готово", "Copied");
    button.classList.add("copied");
    clearTimeout(button.resetTimer);
    button.resetTimer = setTimeout(() => {
      output.textContent = text("Ссылка", "Copy link");
      button.classList.remove("copied");
    }, 2000);
  } catch {
    if (link !== drillURL(scene) || entry.querySelector(".event-body").hidden) return;
    fallback.value = link;
    fallback.hidden = false;
    fallback.focus();
    fallback.select();
  }
}

const entries = incidents.map((scene, i) => {
  const item = $("#entry-template").content.firstElementChild.cloneNode(true);
  const row = item.querySelector(".event-toggle");
  const body = item.querySelector(".event-body");
  body.id = "report-" + scene.id;
  row.setAttribute("aria-controls", body.id);
  item.querySelector("time").textContent = scene.time;
  item.querySelector(".severity b").textContent = scene.severity;
  item.dataset.severity = scene.severity;
  item.querySelector(".ns").textContent = "NS / " + scene.ns;

  // Both traces share the 24 simulated samples recorded before the page.
  const points = plotPoints(scene.samples);
  item.querySelectorAll("polyline").forEach(line => line.setAttribute("points", points));
  item.querySelector(".plot-area").setAttribute("points", "0,28 " + points + " 115,28");
  const slider = item.querySelector("input[type=range]");
  slider.max = scene.samples.length;
  slider.value = slider.max;
  slider.addEventListener("input", () => {
    pauseSignal();
    showSample(item, scene, slider.valueAsNumber - 1);
    if (i === selected) setSignal(slider.valueAsNumber - 1);
  });
  row.addEventListener("click", () => {
    const animate = item.animate && !matchMedia("(prefers-reduced-motion: reduce)").matches;
    const heights = animate && entries.map(el => el.offsetHeight);
    if (body.hidden) pickIncident(i, night, "journal");
    else openEntry(-1);
    if (!animate) return;
    entries.forEach((el, j) => {
      el.foldAnimation?.cancel();
      const end = el.offsetHeight;
      if (end === heights[j]) return;
      el.foldAnimation = el.animate([
        {height: heights[j] + "px", overflow: "clip"},
        {height: end + "px", overflow: "clip"}
      ], {duration: 260, easing: "cubic-bezier(.21,.81,.22,1)"});
    });
  });
  row.addEventListener("keydown", event => {
    const targets = { ArrowUp: i - 1, ArrowDown: i + 1, Home: 0, End: entries.length - 1 };
    if (!Object.hasOwn(targets, event.key)) return;
    event.preventDefault();
    const next = (targets[event.key] + entries.length) % entries.length;
    entries[next].querySelector(".event-toggle").focus();
  });
  item.querySelector(".copy-link").addEventListener("click", () => copyDrill(item, scene));
  item.querySelector(".back-to-nights").onclick = () => {
    $(".nights [aria-pressed=true]").focus({preventScroll: true});
    $("#journal").scrollIntoView({block: "start"});
  };
  $("#entries").append(item);
  return item;
});

const journalJump = $("#journal-current");
const journalLocation = $(".journal-location");
const journalMarks = entries.map(() => document.createElement("i"));
$(".journal-track").append(...journalMarks);

// Judge visibility by the action, which can be well below its heading on mobile.
const journalObserver = window.IntersectionObserver && new IntersectionObserver(changes => {
  const last = changes.at(-1);
  if (!entries[selected].contains(last.target)) return;
  journalJump.hidden = last.intersectionRatio >= .99;
  journalLocation.hidden = !journalJump.hidden;
}, {threshold: .99});

function focusCurrentEntry(behavior = "auto") {
  for (const item of entries) item.foldAnimation?.cancel();
  const item = entries[selected];
  if (item.querySelector(".event-body").hidden) openEntry(selected);
  item.querySelector(".event-toggle").focus({preventScroll: true});

  // Keep the hero and terminal out of view when centering an entry near either edge.
  const log = $("#journal");
  const bounds = log.getBoundingClientRect();
  const row = item.getBoundingClientRect();
  const margin = (window.innerHeight - row.height) / 2;
  if (row.top - bounds.top < margin) log.scrollIntoView({block: "start", behavior});
  else if (bounds.bottom - row.bottom < margin) log.scrollIntoView({block: "end", behavior});
  else item.scrollIntoView({block: margin < 0 ? "start" : "center", behavior});
}

journalJump.onclick = () => focusCurrentEntry();

function openEntry(index) {
  entries.forEach((item, i) => {
    item.querySelector(".event-toggle").setAttribute("aria-expanded", String(i === index));
    item.querySelector(".event-body").hidden = i !== index;
    item.querySelector(".manual-copy").hidden = true;
  });
  journalObserver?.disconnect();
  journalObserver?.observe(entries[selected].querySelector(index < 0 ? ".event-toggle" : "a.cta"));
}

function updateShiftLink() {
  if (interview) return;
  const bars = $(".shift-bars");
  const slots = challenge ? [slotById(challenge.id)] : resultSlots;
  if (bars.children.length !== slots.length) bars.replaceChildren(...slots.map(() => document.createElement("i")));
  let closed = 0;
  slots.forEach(({id}, index) => {
    const shift = sessions.get(id);
    const done = shift?.phase === "done";
    if (done) closed++;
    bars.children[index].className = done ? "closed" : hasActivity(shift) ? "working" : "";
  });
  $(".shift-link").href = challenge ? closed ? "#daily" : "#terminal" : "#results";
  if (challenge) $('[data-text="shiftProgress"]').textContent = friend ? text("Дуэль", "Duel") : "Daily";
  $(".shift-tally").textContent = pad(closed) + " / " + pad(slots.length);
  const label = (challenge ? challengeLabel() + " · " : text("Итоги смены. Закрыто ", "Shift summary. Resolved ")) + closed + "/" + slots.length;
  $(".shift-link").setAttribute("aria-label", label);
  $(".shift-link").title = label;
}

function updateActions() {
  updateShiftLink();
  updateHeroNights();
  const start = $("#start");
  const lastReview = $("#last-review");
  lastReview.hidden = true;
  start.onclick = null;
  if (challenge) return;
  const review = text("Открыть разбор", "Open postmortem");
  const resume = text("Продолжить", "Resume");
  const done = run.phase === "done";
  const active = [...sessions.values()].some(hasActivity);
  const nextNight = slotById(run.pair.id + "-2");
  const continuing = done && night === 1 && sessions.get(nextNight.id)?.phase !== "done"
    && ![...sessions.values()].some(shift => shift.phase !== "done" && hasActivity(shift));
  const startNight = text("Начать ночь ", "Start night ");
  start.toggleAttribute("data-progress", active);
  start.href = continuing ? routeURL("terminal", nextNight, language) : done ? "#postmortem" : "#terminal";
  start.querySelector("span").textContent = continuing ? startNight + "02" : done ? review
    : hasActivity(run) ? text("Продолжить смену", "Resume shift")
    : startNight + pad(night);
  if (continuing) {
    lastReview.hidden = false;
    lastReview.textContent = text("Разбор ночи 01", "Night 01 report");
    start.onclick = event => {
      if (event.button || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      event.preventDefault();
      openSlot(nextNight);
    };
  }
  for (const [i, entry] of entries.entries()) {
    const shift = sessions.get(incidents[i].id + "-" + night);
    const status = entry.querySelector(".event-status");
    const resolved = shift?.phase === "done";
    const started = hasActivity(shift);
    entry.dataset.phase = started ? shift.phase : "open";
    status.textContent = !started ? text("Открыт", "Open") : resolved ? text("Закрыт", "Resolved") + " · " + shift.score + "/100"
      : shift.phase === "verify" ? text("Проверить сервис", "Verify recovery") + (senior ? " · " + shift.proofs.length + "/2" : "")
      : text("В работе", "In progress") + " · " + shift.clues + "/2";
    entry.querySelector("a.cta").href = resolved ? "#postmortem" : "#terminal";
    entry.querySelector(".open-text").textContent = resolved ? review : started ? resume
      : startNight + pad(night);
  }
}

function updateLog() {
  const scene = incidents[selected];
  const ticket = ticketFor(selected, night);
  journalJump.setAttribute("aria-controls", "report-" + scene.id);
  journalJump.querySelector(".current-ticket").textContent = ticket;
  journalLocation.textContent = (scene.tag || scene.service) + " · " + ticket;
  journalMarks.forEach((mark, i) => mark.classList.toggle("current", i === selected));
  all("[data-night]").forEach(btn => btn.setAttribute("aria-pressed", String(Number(btn.dataset.night) === night)));
  entries.forEach((item, i) => {
    const scene = incidents[i];
    const set = (selector, value) => { item.querySelector(selector).textContent = value; };
    set(".event-name", scene.title[language]);
    set(".ticket", ticketFor(i, night));
    set(".back-to-nights span", text("К списку", "Back to list"));
    set(".details", scene.alert[language]);
    set(".latest", scene.value.replace(" min", text(" мин", " min")));
    set(".measure", scene.measure[language]);
    set(".normal", normalReading(scene));
    set(".copy-link span", text("Ссылка", "Copy link"));
    item.querySelector(".copy-link").classList.remove("copied");
    item.querySelector(".copy-link").setAttribute("aria-label", text("Скопировать ссылку на инцидент", "Copy incident link"));
    item.querySelector(".manual-copy").setAttribute("aria-label", text("Ссылка на инцидент", "Incident link"));
    item.querySelector(".manual-copy").hidden = true;
    showSample(item, scene, item.querySelector("input[type=range]").valueAsNumber - 1);
  });
}

all("[data-night]").forEach(btn => btn.addEventListener("click", () => {
  pickIncident(selected, Number(btn.dataset.night), "journal");
}));
