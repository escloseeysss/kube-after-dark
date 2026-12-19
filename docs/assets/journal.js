const text = (ru, en) => language === "ru" ? ru : en;
const pad = n => String(n).padStart(2, "0");

function showSample(entry, scene, index) {
  const { samples, value, measure } = scene;
  const total = samples.length;
  const number = samples[index];
  const unit = value.endsWith("%") ? "%" : value.endsWith("min") ? text(" мин", " min") : "";
  const reading = number + unit;
  const position = text("Замер ", "Sample ") + pad(index + 1) + " / " + total;
  const cursor = entry.querySelector(".sample");
  cursor.style.left = (100 * index / (total - 1)) + "%";
  cursor.style.setProperty("--level", (100 * (26 - 24 * number / Math.max(...samples)) / 28) + "%");
  entry.querySelector(".sample-number").textContent = position;
  entry.querySelector(".reading-value").textContent = reading;
  const input = entry.querySelector("input[type=range]");
  input.setAttribute("aria-valuetext", position + " · " + reading);
  input.setAttribute("aria-label", measure[language]);
}

async function copyDrill(entry, scene) {
  const output = entry.querySelector(".copy-link span");
  const fallback = entry.querySelector(".manual-copy");
  const link = drillURL(scene);
  try {
    await navigator.clipboard.writeText(link);
    if (link !== drillURL(scene)) return;
    output.textContent = text("Скопировано", "Copied");
    setTimeout(() => { output.textContent = text("Ссылка", "Copy link"); }, 2000);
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
  const peak = Math.max(...scene.samples);
  const points = scene.samples.map((n, ix) => [ix * 115 / (scene.samples.length - 1), 26 - 24 * n / peak].join(","));
  item.querySelectorAll("polyline").forEach(line => line.setAttribute("points", points.join(" ")));
  const slider = item.querySelector("input[type=range]");
  slider.max = scene.samples.length;
  slider.value = slider.max;
  slider.addEventListener("input", () => showSample(item, scene, slider.valueAsNumber - 1));
  row.addEventListener("click", () => body.hidden ? select(i) : openEntry(-1));
  row.addEventListener("keydown", event => {
    const targets = { ArrowUp: i - 1, ArrowDown: i + 1, Home: 0, End: entries.length - 1 };
    if (!Object.hasOwn(targets, event.key)) return;
    event.preventDefault();
    const next = (targets[event.key] + entries.length) % entries.length;
    entries[next].querySelector(".event-toggle").focus();
  });
  item.querySelector(".copy-link").addEventListener("click", () => copyDrill(item, scene));
  $("#entries").append(item);
  return item;
});

function openEntry(index) {
  entries.forEach((item, i) => {
    item.querySelector(".event-toggle").setAttribute("aria-expanded", String(i === index));
    item.querySelector(".event-body").hidden = i !== index;
    item.querySelector(".manual-copy").hidden = true;
  });
}

function updateLog() {
  all("[data-night]").forEach(btn => btn.setAttribute("aria-pressed", String(Number(btn.dataset.night) === night)));
  entries.forEach((item, i) => {
    const scene = incidents[i];
    const set = (selector, value) => { item.querySelector(selector).textContent = value; };
    set(".event-title", scene.title[language]);
    set(".ticket", ticketFor(i, night));
    set(".details", scene.alert[language]);
    set(".latest", scene.value.replace(" min", text(" мин", " min")));
    set(".measure", scene.measure[language]);
    set(".normal", text("Норма ", "Normal ") + scene.normal.replace("m", text(" мин", " min")));
    set(".open-text", text("Начать ночь ", "Start night ") + pad(night));
    set(".copy-link span", text("Ссылка", "Copy link"));
    item.querySelector(".copy-link").setAttribute("aria-label", text("Скопировать ссылку на инцидент", "Copy incident link"));
    item.querySelector(".manual-copy").setAttribute("aria-label", text("Ссылка на инцидент", "Incident link"));
    item.querySelector(".manual-copy").hidden = true;
    showSample(item, scene, item.querySelector("input[type=range]").valueAsNumber - 1);
  });
}

all("[data-night]").forEach(btn => btn.addEventListener("click", () => {
  night = Number(btn.dataset.night);
  updateLog();
  select(selected);
}));
