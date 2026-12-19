const $ = selector => document.querySelector(selector);
const all = selector => document.querySelectorAll(selector);

const incidents = [
  {
    id: "checkout", service: "checkout", ns: "shop", time: "02:17", peak: [551, 101],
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
    id: "worker", service: "workers", ns: "jobs", time: "03:42", peak: [691, 89],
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
    id: "rollout", service: "rates", ns: "billing", time: "04:53", peak: [366, 91],
    metric: "ROLLOUT", value: "13 min",
    severity: "SEV2", normal: "2m",
    title: {ru: "Обновление rates зависло", en: "Rates rollout stalled"},
    alert: {ru: "Патч с исправленным курсом валют не доходит до пользователей. Все три реплики по-прежнему отдают старые цены.", en: "The exchange rate fix has been stuck for 13 minutes. All three replicas still quote the old prices."},
    measure: {ru: "Время обновления", en: "Rollout age"},
    samples: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13],
    ru: "Обновление зависло. Три реплики отдают старые цены уже 13 минут. Что мешает выкатке?",
    en: "The rollout stalled 13 minutes ago. All three replicas still serve stale prices. Find the blocker."
  }
];

const english = {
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
  step2: "Inspect logs and pods. Use buttons or kubectl to find two clues. Type help for commands.",
  step3: "Choose a fix and verify recovery to open the postmortem. A hint costs 15 points and each wrong fix costs 20. Checks are free."
};

let selected = 0;
let language = "ru";
let night = 1;
const terrain = $("#terrain");
const links = all("[data-case]");
const labels = all("[data-label], [data-text]");
const russian = new Map(Array.from(labels, el => [el, el.getAttribute("aria-label") || el.textContent]));

function coordinates(x, y) {
  $("#x").textContent = String(Math.round(x)).padStart(4, "0");
  $("#y").textContent = String(Math.round(y)).padStart(4, "0");
}

function ticketFor(index, number) {
  return "INC-" + String((number - 1) * incidents.length + index + 1).padStart(3, "0");
}

function drillURL(scene, number = night) {
  const query = language === "ru" ? "?lang=ru" : "";
  return `https://escloseeysss.github.io/kube-after-dark/${query}#${scene.id}-${number}`;
}

function select(index) {
  selected = (index + incidents.length) % incidents.length;
  const scene = incidents[selected];
  const [x, y] = scene.peak;
  terrain.style.setProperty("--peak-x", x / 10 + "%");
  terrain.style.setProperty("--peak-y", y / 6.5 + "%");
  $(".marker").classList.toggle("left", x > 600);
  coordinates(x, y);
  links.forEach((button, i) => button.setAttribute("aria-pressed", String(i === selected)));
  all(".terrain img").forEach((img, i) => img.classList.toggle("active", i === selected));
  $("#number").textContent = String(selected + 1).padStart(2, "0");
  $("#summary").textContent = scene[language];
  $("#service").textContent = scene.service;
  $("#clock").dateTime = scene.time;
  $("#clock").textContent = scene.time + " UTC";
  $("#namespace").textContent = scene.ns;
  $("#metric").textContent = scene.metric;
  $("#value").textContent = scene.value;
  $("#description").textContent = scene.metric + " · " + scene.value;
  const start = $("#start span");
  if (night === 2) start.textContent = language === "ru" ? "Начать ночь 02" : "Start night 02";
  else start.textContent = language === "ru" ? russian.get(start) : english.start;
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
  updateLog();
  select(selected);
}

all("[data-step]").forEach(el => el.addEventListener("click", () => select(selected + Number(el.dataset.step))));
all("[data-lang]").forEach(el => el.addEventListener("click", () => translate(el.dataset.lang)));
links.forEach(el => el.addEventListener("click", () => select(Number(el.dataset.case))));
$(".switcher").addEventListener("keydown", event => {
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  event.preventDefault();
  select(selected + (event.key === "ArrowLeft" ? -1 : 1));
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
