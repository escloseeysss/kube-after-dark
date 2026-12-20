"use strict";

// Use the same completed traces and final-sample hold as the Compose exporter.
const pair = pairs.find(item => item.id === "ledger");
const metrics = ["ledger_db_errors_percent", "ledger_tcp_timeouts_1m", "ledger_dns_nxdomain_1m"];
const dnsMetric = metrics.indexOf("ledger_dns_nxdomain_1m");
const count = 30;
const seconds = 5;
const nights = pair.nights.map((_, index) => {
  const {series} = monitorSnapshot({pair, index, phase: "done"});
  return metrics.map(name => {
    const {values} = series.find(row => row.name === name);
    return Array.from({length: count}, (_, i) => values[Math.min(i, values.length - 1)]);
  });
});

function checkRule(metric) {
  const [first, second] = nights;
  const catches = first[dnsMetric].every((dns, i) => dns === 0 || first[metric][i] > 0);
  const quiet = second[metric].every(value => value === 0);
  const clears = first[metric].every((value, i) => first[dnsMetric][i] > 0 || value === 0);
  return {catches, quiet, clears, passed: Number(catches) + Number(quiet) + Number(clears)};
}

const $ = selector => document.querySelector(selector);
const all = selector => document.querySelectorAll(selector);
const time = $("#time");
const languages = all("[data-lang]");
const storage = "kad:ledger-alert:v1";
let lang = new URLSearchParams(location.search).get("lang") === "ru" ? "ru" : "en";
let timer;
let paused = false;
let selected = 0;
let tested = false;
const text = (ru, en) => lang === "ru" ? ru : en;
const copy = {
  title: ["Две ночи.", "Two nights."], subtitle: ["Один алерт", "One alert"],
  task: ["В обе ночи не прошли 100 платежей. Выбери правило, которое сработает при сбое DNS, пропустит тайм-ауты TCP и снимет алерт после восстановления.",
    "100 payments failed on each night. Choose a rule that catches DNS failures, ignores TCP timeouts and clears on recovery."],
  errors: ["Ошибки БД · обе ночи", "DB errors · both nights"],
  start: ["Начало", "Start"], peak: ["Пик", "Peak"], healthy: ["В норме", "Recovery"],
  test: ["Тест правила", "Rule test"], choose: ["Выбери условие PromQL", "Choose a PromQL expression"],
  run: ["Проверить правило", "Test rule"], save: ["Скачать alerts.yml", "Save alerts.yml"],
  first: ["Ночь 01", "Night 01"], second: ["Ночь 02", "Night 02"], state: ["Алерт", "Alert state"],
  ledger: ["К инциденту Ledger", "Play Ledger"], simulation: ["Симуляция · шаг 5 с", "Replay · 5s steps"],
  zip: ["Практикум ZIP ↓", "Exercise ZIP ↓"], reset: ["Заново", "Reset"]
};

const points = nights[0][0].map((v, i) => i * 30 + "," + (146 - v * 1.36)).join(" ");
$("#curve").setAttribute("points", points);
$("#area").setAttribute("points", "0,156 " + points + " 870,156");

const rows = metrics.map((name, index) => {
  const label = document.createElement("label");
  label.className = "lab-line lab-choice";
  const code = document.createElement("code");
  const radio = document.createElement("input");
  radio.type = "radio";
  radio.name = "metric";
  radio.value = name;
  radio.setAttribute("aria-label", name + " > 0");
  radio.onchange = () => {
    selected = index;
    tested = false;
    paint();
  };
  code.append(radio, name, " > 0");
  label.append(code, document.createElement("span"), document.createElement("span"));
  $("#conditions").append(label);
  return label;
});

function scrub() {
  const frame = Number(time.value);
  const percent = nights[0][0][frame];
  const stamp = frame * seconds + text(" с", "s");
  $("#percent").textContent = percent + "%";
  $("#sample").textContent = "/ " + stamp;
  $("#elapsed").textContent = stamp + " / " + (count - 1) * seconds + text(" с", "s");
  time.setAttribute("aria-valuetext", stamp + " · " + percent + "%");
  $(".lab-chart").style.setProperty("--pos", frame / (count - 1) * 100 + "%");
  $("#probe").style.top = (146 - percent * 1.36) / 156 * 100 + "%";
  for (const stop of all("[data-frame]")) stop.setAttribute("aria-pressed", Number(stop.dataset.frame) === frame);
  rows.forEach((row, i) => {
    nights.forEach((night, n) => {
      const unit = i === 0 ? "%" : text("/мин", "/min");
      const cell = row.children[n + 1];
      cell.dataset.night = text(...copy[n ? "second" : "first"]);
      cell.textContent = night[i][frame] + unit;
    });
  });
  all(".lab-states strong").forEach((el, n) => {
    const active = nights[n][selected][frame] > 0;
    el.classList.toggle("is-firing", active);
    el.textContent = active ? "Firing" : "Inactive";
    el.setAttribute("aria-label", text(...copy[n ? "second" : "first"]) + " · " + el.textContent);
  });
}

function paint() {
  rows.forEach((row, i) => { row.querySelector("input").checked = selected === i; });
  scrub();
  const {passed, catches, quiet, clears} = checkRule(selected);
  $("#assertions").hidden = !tested;
  if (tested) {
    const checks = [catches, quiet, clears];
    const labels = [text("Сбой DNS", "DNS alert"), text("TCP исключён", "No TCP alert"), text("Снятие", "Clears")];
    all("#assertions li").forEach((item, i) => {
      item.classList.toggle("miss", !checks[i]);
      item.textContent = (checks[i] ? "✓ " : "× ") + labels[i];
      item.setAttribute("aria-label", labels[i] + " · " + (checks[i] ? text("пройдено", "passed") : text("ошибка", "failed")));
    });
  }
  const won = tested && passed === 3;
  $("#score").textContent = (tested ? "0" + passed : "—") + " / 03";
  $("#check").hidden = won;
  $("#rule-yaml").hidden = !won;
  $("#reset").hidden = !tested;
  $("#verdict").textContent = !tested ? text("Две ночи, 60 точек", "Two nights, 60 samples")
    : won ? text("Только сбой DNS", "Only DNS fires")
    : !catches ? text("Сбой DNS пропущен", "DNS failure missed")
    : !quiet ? text("Лишний вызов", "False alarm")
    : text("Алерт не снят", "Alert still active");
  $("#explain").textContent = !tested
    ? text("Выбери условие. Проверим обе ночи целиком, независимо от позиции на графике.",
      "Pick a condition. The test covers both nights in full, regardless of the chart position.")
    : won ? text("Ночь 01 — алерт активен с 90 до 120 с. На 125-й секунде он снят. В ночь 02 срабатываний нет.",
      "Night 01 fires from 90s through 120s and clears at 125s. Night 02 stays quiet.")
    : !catches ? text("Тайм-ауты есть только в ночь 02. В ночь 01 запрос даже не дошёл до TCP. Сравни метрики на пике.",
      "TCP times out on Night 02 only. On Night 01 the request never reached TCP. Compare the peak readings.")
    : text("Ошибки БД достигли 100% в обе ночи. Найди метрику, которая растёт только при ошибке разрешения имени.",
      "DB errors hit 100% on both nights. Find the metric that only rises when name resolution fails.");
  if (won) {
    const rule = "groups:\n  - name: ledger\n    interval: 5s\n    rules:\n      - alert: LedgerDNSFailure\n        expr: " + metrics[selected] + " > 0\n";
    $("#rule-yaml").href = "data:text/yaml;charset=utf-8," + encodeURIComponent(rule);
  } else $("#rule-yaml").removeAttribute("href");
}

function stopReplay() {
  clearInterval(timer);
  timer = null;
  $("#play path").setAttribute("d", "M3 1 15 8 3 15Z");
  $("#play").setAttribute("aria-label", paused ? text("Продолжить", "Resume") : text("Воспроизвести цикл", "Play replay"));
}
$("#play").onclick = () => {
  if (timer) { paused = true; return stopReplay(); }
  if (!paused) time.value = 0;
  paused = false;
  scrub();
  $("#play path").setAttribute("d", "M3 1h4v14H3zM10 1h4v14h-4z");
  $("#play").setAttribute("aria-label", text("Пауза", "Pause"));
  timer = setInterval(() => {
    time.stepUp();
    scrub();
    if (+time.value === count - 1) stopReplay();
  }, 350);
};
time.oninput = () => { paused = +time.value < count - 1; stopReplay(); scrub(); };
for (const button of all("[data-frame]")) button.onclick = () => {
  time.value = button.dataset.frame;
  paused = true;
  stopReplay();
  scrub();
};
window.addEventListener("pagehide", stopReplay);

$("#lab-form").onsubmit = event => {
  event.preventDefault();
  stopReplay();
  tested = true;
  paint();
  try { localStorage.setItem(storage, metrics[selected]); } catch { /* Offline play can be ephemeral. */ }
  if ($("#check").hidden) $("#rule-yaml").focus({preventScroll: true});
};
$("#reset").onclick = () => {
  paused = false;
  stopReplay();
  selected = 0;
  tested = false;
  time.value = 23;
  paint();
  try { localStorage.removeItem(storage); } catch {}
  rows[0].querySelector("input").focus({preventScroll: true});
};

function translate() {
  stopReplay();
  document.documentElement.lang = lang;
  document.title = text("Две ночи. Один алерт.", "Two nights. One alert.") + " · Ledger — Kube After Dark";
  for (const el of all("[data-copy]")) el.textContent = text(...copy[el.dataset.copy]);
  for (const button of languages) button.setAttribute("aria-pressed", button.dataset.lang === lang);
  time.setAttribute("aria-label", text("Время в цикле экспортера", "Exporter replay time"));
  $("#ledger-link").href = "../index.html?lang=" + lang + "#ledger-1";
  $("#home").href = "../../index.html?lang=" + lang;
  paint();
}
for (const button of languages) button.onclick = () => {
  lang = button.dataset.lang;
  if (location.protocol !== "file:") {
    const url = new URL(location.href);
    url.searchParams.set("lang", lang);
    history.replaceState(null, "", url);
  }
  translate();
};
try {
  const saved = metrics.indexOf(localStorage.getItem(storage));
  if (saved >= 0) { selected = saved; tested = true; }
} catch {}
translate();
