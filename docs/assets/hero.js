const $ = selector => document.querySelector(selector);
const all = selector => document.querySelectorAll(selector);

const ledgerCase = pairs.find(pair => pair.id === "ledger");
const incidents = [
  {
    id: "checkout", tickets: [1, 4], service: "checkout", ns: "shop", time: "02:17", peak: [551, 101],
    metric: "HTTP 503", value: "100%",
    severity: "SEV1", normal: "0%",
    title: {ru: "Ошибка 503 при заказе", en: "Checkout returns 503"},
    alert: {ru: "Стартовала распродажа. Товары попадают в корзину, но шлюз отклоняет каждый запрос на оформление заказа.", en: "The flash sale just went live. Shoppers can fill their carts, but the gateway rejects every order."},
    measure: {ru: "HTTP 503", en: "HTTP 503"},
    samples: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 12, 47, 83, 100, 100, 100, 100],
    ru: $("#summary").textContent,
    en: "Every pod is running, but every order returns a 503. Find the cause and get checkout back online."
  },
  {
    id: "worker", tickets: [2, 5], service: "workers", ns: "jobs", time: "03:42", peak: [691, 89],
    metric: "QUEUE", value: "840",
    severity: "SEV2", normal: "12",
    title: {ru: "Воркеры перезапускаются", en: "Workers keep restarting"},
    alert: {ru: "Клиенты ждут счета. Оба воркера недоступны, а в очередь продолжают поступать новые задачи.", en: "Both workers are down. Customers are still waiting for their invoices and the queue keeps growing."},
    measure: {ru: "Задач в очереди", en: "Queued jobs"},
    samples: [12, 8, 11, 12, 9, 15, 13, 9, 16, 10, 14, 11, 13, 10, 8, 16, 10, 12, 140, 276, 415, 587, 728, 840],
    ru: "Воркеры перезапускаются, в очереди уже 840 задач. Выясни, почему клиенты не получают счета.",
    en: "Both invoice workers keep restarting. The queue has grown to 840 jobs. Find out what stops them."
  },
  {
    id: "rollout", tickets: [3, 6], service: "rates", ns: "billing", time: "04:53", peak: [366, 91],
    metric: "ROLLOUT", value: "13 min",
    severity: "SEV2", normal: "2m",
    title: {ru: "Обновление rates зависло", en: "Rates rollout stalled"},
    alert: {ru: "Патч с исправленным курсом валют не доходит до пользователей. Все три реплики по-прежнему отдают старые цены.", en: "The exchange rate fix has been stuck for 13 minutes. All three replicas still quote the old prices."},
    measure: {ru: "Время обновления", en: "Rollout age"},
    samples: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13],
    ru: "Обновление зависло. Три реплики отдают старые цены уже 13 минут. Что мешает выкатке?",
    en: "The rollout stalled 13 minutes ago. All three replicas still serve stale prices. Find the blocker."
  },
  {
    id: ledgerCase.id, tickets: [7, 8], service: "ledger", ns: ledgerCase.namespace, time: ledgerCase.time, peak: [746, 109],
    metric: "DB ERR", value: ledgerCase.metric.value, normal: ledgerCase.metric.normal,
    title: ledgerCase.title, alert: ledgerCase.alert, severity: ledgerCase.severity,
    measure: ledgerCase.metric.label, samples: ledgerCase.metric.samples,
    ru: "После релиза все три пода ledger готовы, но ни одна операция не проходит. Найди, где обрывается связь с PostgreSQL.",
    en: "All three ledger pods are Ready after the release, but every transaction fails. Find where the connection to PostgreSQL breaks."
  }
];

const caseStrip = $(".scenarios");
for (const pair of pairs) {
  if (!pair.extra) continue;
  const {id, time, namespace, metric, alert, title, severity} = pair;
  const {terrain, tag, ticket} = pair.extra;
  const art = incidents.findIndex(scene => scene.id === terrain);
  const button = caseStrip.firstElementChild.cloneNode(true);
  button.dataset.case = incidents.length;
  button.firstElementChild.textContent = time;
  button.lastElementChild.textContent = tag;
  button.setAttribute("aria-pressed", "false");
  caseStrip.append(button);
  const images = all("#terrain img");
  images[images.length - 1].after(images[art].cloneNode());
  incidents.push({
    id, tickets: [ticket, ticket + 1], service: id, ns: namespace, time, peak: incidents[art].peak,
    metric: tag.toUpperCase(), value: metric.value, normal: metric.normal, measure: metric.label,
    title, alert, severity, samples: metric.samples, en: alert.en, ru: alert.ru
  });
}
$(".counter").lastChild.textContent = " " + String(incidents.length).padStart(2, "0");

const english = {
  interviewMode: "Interview", stopInterview: "End early", passMark: "Pass mark", newInterview: "New interview",
  interviewRubric: "Scoring", remainingTime: "Time left", practiceAgain: "Open in Practice",
  liveTask: "Incident", twoQuestions: "Two questions",
  friendTitle: "Challenge a Friend", duel: "Duel", friendInvite: "Invite a friend",
  friendYou: "You", friendPoints: "Points", friendAgain: "Try again", friendReply: "Challenge back",
  friendLink: "Challenge link", copyInvite: "Copy link", fewer: "Decrease target", more: "Increase target",
  star: "Star on GitHub", useful: "Was this drill useful?",
  replayNotice: "Practice only. Your streak stays unchanged.", todayLink: "Play today’s challenge",
  dailySave: "Storage unavailable. Your streak stays in this tab.", dailySeries: "Streak",
  nextDaily: "Next challenge", dayStreak: "Day streak", dailyCommands: "Commands", dailyRules: "Rules",
  dailyTrace: "Investigation steps", dayRestored: "Service restored", dailyCard: "Daily card",
  bestDays: "Longest streak", totalDays: "Days solved",
  monitoring: "Monitoring", period: "Chart interval", entirePeriod: "All", metricCatalog: "Service metrics",
  labels: "Labels", querySyntax: "PromQL syntax",
  mode: "Shift mode", practice: "Practice",
  shiftProgress: "Shift",
  resultsTitle: "Shift summary", resultsLanguage: "Summary language", scoreHeading: "Total score",
  scoreHelp: "How scoring works", resolvedCount: "Resolved", hintsCount: "Hints", missesCount: "Wrong fixes",
  copyScore: "Copy result", step4: "Your shift summary includes points from resolved incidents. Pick a row to resume or review a postmortem.",
  pmTitle: "Incident postmortem", pmTerminal: "Terminal", pmLanguage: "Postmortem language",
  pmOpen: "Open postmortem", pmSave: "Download .md", pmDownload: "Download postmortem as Markdown",
  pmSeverity: "Severity", pmService: "Service", pmCause: "Root cause", pmFix: "Remediation",
  pmPrevent: "Prevention", pmEvidence: "Terminal evidence", pmAttempts: "What didn't work",
  pmDocs: "Kubernetes documentation", pmCompare: "Compare nights",
  logLink: "Log", journal: "Incident log", chooseNight: "Select a night",
  intro: "Same alerts on the second night. Different root causes.",
  nightOne: "Night 01", nightTwo: "Night 02", utc: "Time / UTC", severity: "Severity",
  signalColumn: "Signal", navigate: "Select a row", toggle: "Expand or collapse", back: "Back to top",
  catalog: "Commands", clear: "Clear output", expand: "Expand terminal", output: "Command output",
  input: "kubectl command", run: "Run", complete: "Complete", history: "History", shortClear: "Clear",
  sim: "Simulation", consoleLanguage: "Terminal language", hintButton: "Hint", evidence: "Evidence",
  fix: "Choose a fix", verify: "Verify recovery", local: "Simulation · No cluster connected", restart: "Restart",
  nav: "Navigation", language: "Language", guide: "How to play", close: "Close",
  first: "Night", second: "shift", start: "Start shift", hint: "In your browser, no cluster needed",
  signal: "Incident signal", alert: "Alert", incident: "Incident", chooser: "Choose an incident",
  previous: "Previous incident", next: "Next incident",
  step1: "Pick an incident and a night in the log. Start the shift to open the terminal on this page.",
  step2: "Find two clues with the checks or with kubectl. Type help to list commands, Tab to complete and Enter to run.",
  step3: "Choose a fix and verify recovery to open the postmortem. A hint costs 15 points and each wrong fix costs 20. Checks are free."
};

let selected = 0;
let language = "ru";
let night = 1;
const terrain = $("#terrain");
const terrainImages = terrain.querySelectorAll("img");
const links = all("[data-case]");
for (const [section, id] of [["postmortem", "pm-star"], ["results", "result-star"], ["daily", "daily-star"], ["interview-result", "iv-star"]]) {
  const row = $("#star-invite").content.firstElementChild.cloneNode(true);
  row.querySelector("a").id = id;
  $("#" + section).append(row);
}
const labels = all("[data-label], [data-text]");
const russian = new Map(Array.from(labels, el => [el, el.getAttribute("aria-label") || el.textContent]));

function coordinates(x, y) {
  $("#x").textContent = String(Math.round(x)).padStart(4, "0");
  $("#y").textContent = String(Math.round(y)).padStart(4, "0");
}

function ticketFor(index, number) {
  return "INC-" + String(incidents[index].tickets[number - 1]).padStart(3, "0");
}

const publicSite = "https://escloseeysss.github.io/kube-after-dark/";

function drillURL(scene = incidents[selected], number = night) {
  const url = new URL(publicSite);
  if (language === "ru") url.searchParams.set("lang", "ru");
  if (friend) return friendURL(friend);
  if (interview) {
    url.pathname += "interview/";
    url.searchParams.set("mode", "interview");
    return url.href;
  }
  if (daily) {
    url.pathname += "daily/";
    url.searchParams.set("mode", "daily");
    url.searchParams.set("day", daily.day);
    url.searchParams.set("v", daily.version);
    return url.href;
  }
  if (scene.id === "ledger") url.pathname += "ledger/";
  if (senior) url.searchParams.set("mode", "senior");
  url.hash = scene.id + "-" + number;
  return url.href;
}

function showTerrain(index) {
  const target = terrainImages[index];
  if (!target.hasAttribute("src")) target.src = target.dataset.src;
  const reveal = () => {
    if (selected !== index) return;
    terrainImages.forEach(img => img.classList.toggle("active", img === target));
  };
  if (target.complete || !terrain.querySelector(".active")) reveal();
  else target.onload = reveal;
}

const replay = $("#play-signal");
const seek = $("#signal-seek");
const sampleBars = $(".sample-bars");
let playback;

function pauseSignal() {
  clearInterval(playback);
  playback = null;
  replay.classList.remove("playing");
  replay.title = text("Воспроизвести замеры", "Play signal history");
  replay.setAttribute("aria-label", replay.title);
}

function setSignal(index) {
  const scene = incidents[selected];
  const last = index === scene.samples.length - 1;
  const sample = text("Замер ", "Sample ") + pad(index + 1) + "/" + scene.samples.length;
  const value = sampleReading(scene, index);
  seek.value = index + 1;
  seek.setAttribute("aria-valuetext", sample + " · " + value);
  $("#signal-state").textContent = last ? text("Алерт", "Alert") : sample;
  $("#value").textContent = value;
  $("#description").textContent = scene.metric + " · " + value;
  Array.from(sampleBars.children).forEach((bar, i) => {
    bar.classList.toggle("current", i === index);
    bar.classList.toggle("future", i > index);
  });
  const item = entries[selected];
  const slider = item.querySelector("input[type=range]");
  if (slider.valueAsNumber !== index + 1) {
    slider.value = index + 1;
    showSample(item, scene, index);
  }
  if (last) pauseSignal();
}

function prepareSignal(scene) {
  pauseSignal();
  if (sampleBars.dataset.scene !== scene.id) {
    if (sampleBars.dataset.scene && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      for (const el of [$("#summary"), $("#service"), $("#clock"), $(".reading")]) {
        el.animate?.([{opacity: .18, translate: "0 5px"}, {opacity: 1, translate: "0 0"}],
          {duration: 270, easing: "ease-out"});
      }
    }
    sampleBars.dataset.scene = scene.id;
    seek.max = scene.samples.length;
    const peak = Math.max(...scene.samples);
    sampleBars.replaceChildren(...scene.samples.map(value => {
      const bar = document.createElement("i");
      bar.style.height = 3 + Math.round(value / peak * 17) + "px";
      return bar;
    }));
  }
  seek.setAttribute("aria-label", scene.measure[language] + text(" до алерта", " before the alert"));
  setSignal(entries[selected].querySelector("input[type=range]").valueAsNumber - 1);
}

replay.onclick = () => {
  if (playback) return pauseSignal();
  if (seek.value === seek.max) setSignal(0);
  replay.classList.add("playing");
  replay.title = text("Пауза", "Pause signal history");
  replay.setAttribute("aria-label", replay.title);
  playback = setInterval(() => setSignal(seek.valueAsNumber), 190);
};
seek.oninput = () => {
  pauseSignal();
  setSignal(seek.valueAsNumber - 1);
};
seek.onkeydown = event => {
  if (event.key === "Escape") setSignal(Number(seek.max) - 1);
};
document.addEventListener("visibilitychange", () => { if (document.hidden) pauseSignal(); });

function select(index) {
  selected = (index + incidents.length) % incidents.length;
  const scene = incidents[selected];
  const [x, y] = scene.peak;
  terrain.style.setProperty("--peak-x", x / 10 + "%");
  terrain.style.setProperty("--peak-y", y / 6.5 + "%");
  $(".marker").classList.toggle("left", x > 600);
  coordinates(x, y);
  links.forEach((button, i) => button.setAttribute("aria-pressed", String(i === selected)));
  const button = links[selected].getBoundingClientRect();
  const strip = caseStrip.getBoundingClientRect();
  if (button.left < strip.left || button.right > strip.right) {
    caseStrip.scrollLeft += button.left - strip.left + (button.width - strip.width) / 2;
  }
  showTerrain(selected);
  $("#number").textContent = String(selected + 1).padStart(2, "0");
  $("#summary").textContent = interview ? interviewBrief() : friend ? friendBrief(scene) : scene[language];
  $("#service").textContent = scene.service;
  $("#clock").dateTime = scene.time;
  $("#clock").textContent = scene.time + " UTC";
  $("#namespace").textContent = scene.ns;
  $("#metric").textContent = scene.metric;
  prepareSignal(scene);
  openEntry(selected);
  renderTerminal();
}

function translate(lang) {
  language = lang;
  document.documentElement.lang = lang;
  document.title = (lang === "ru" ? "Ночная смена" : "Night shift") + " — Kube After Dark";
  labels.forEach(el => {
    const text = lang === "ru" ? russian.get(el) : english[el.dataset.label || el.dataset.text];
    if (el.dataset.label) el.setAttribute("aria-label", text);
    else el.textContent = text;
  });
  all("[data-lang]").forEach(el => el.setAttribute("aria-pressed", String(el.dataset.lang === lang)));
  const duel = $('[data-mode="friend"]');
  duel.title = duel.getAttribute("aria-label");
  renderMode();
  renderChallengeMode();
  updateLog();
  select(selected);
}

all("[data-step]").forEach(el => el.addEventListener("click", () => pickIncident(selected + Number(el.dataset.step))));
all("[data-lang]").forEach(el => el.addEventListener("click", () => switchLanguage(el.dataset.lang)));
links.forEach(el => el.addEventListener("click", () => pickIncident(Number(el.dataset.case))));
$(".switcher").addEventListener("keydown", event => {
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  event.preventDefault();
  pickIncident(selected + (event.key === "ArrowLeft" ? -1 : 1));
  links[selected].focus();
});

$("#help").addEventListener("click", () => $("#guide").showModal());
terrain.addEventListener("pointermove", event => {
  if (event.pointerType !== "mouse") return;
  const box = terrain.getBoundingClientRect();
  terrain.classList.add("tracking");
  const x = Math.max(0, Math.min(box.width, event.clientX - box.left));
  const y = Math.max(0, Math.min(box.height, event.clientY - box.top));
  terrain.style.setProperty("--x", x + "px");
  terrain.style.setProperty("--y", y + "px");
  coordinates(x * 1000 / box.width, y * 650 / box.height);
});
terrain.addEventListener("pointerleave", () => {
  terrain.classList.remove("tracking");
  coordinates(...incidents[selected].peak);
});

let swipe;
terrain.addEventListener("pointerdown", event => {
  if (event.pointerType !== "touch" || !event.isPrimary) return;
  swipe = {x: event.clientX, y: event.clientY};
});
terrain.addEventListener("pointercancel", () => { swipe = null; });
terrain.addEventListener("pointerup", event => {
  if (!swipe || !event.isPrimary) return;
  const dx = event.clientX - swipe.x;
  const dy = event.clientY - swipe.y;
  swipe = null;
  if (Math.abs(dx) > Math.max(48, Math.abs(dy) * 1.6)) pickIncident(selected - Math.sign(dx));
});
