"use strict";

const $ = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];
const params = new URLSearchParams(location.search);
const local = Boolean(globalThis.localIncidents);
const file = location.protocol === "file:";
let lang = params.get("lang") === "ru" ? "ru" : "en";
let selected = params.get("pair") || "report";
let senior = params.get("mode") === "senior";
let building = location.hash === "#build" || (local && location.hash !== "#idea");
const text = (ru, en) => lang === "ru" ? ru : en;

const russian = {
  first:"Мастерская", second:"инцидентов", intro:"Один алерт, две разные причины. Сыграй обе ночи или создай свой сценарий.",
  log:"Журнал инцидентов", draft:"Черновик Issue", author:"Написать YAML",
  pitch:"Предложить идею", pair:"Файл YAML", reload:"Перечитать YAML", test:"Режим игры", practice:"Практика",
  one:"Ночь 01", two:"Ночь 02", error:"Проверь YAML", retry:"Исправь файл, сохрани изменения и нажми «Перечитать YAML».",
  step:"Как участвовать", create:"Твой инцидент", idea:"Идея без кода", build:"Сценарий в YAML",
  sample:"Вставить пример", alert:"Общий алерт", causes:"Две причины", clues:"Улики (по желанию)",
  recovery:"Проверка (по желанию)", privacy:"Используй вымышленные данные. В GitHub откроется черновик. Проверь его перед публикацией.",
  send:"Открыть в GitHub ↗", copy:"Копировать Markdown", repo:"Корень проекта", service:"ID сервиса",
  new:"Создай рабочую копию примера с CronJob.",
  finish:"Проверь обе ночи на двух языках в обоих режимах. Собери файл и добавь его вместе с YAML в один pull request.",
  journal:"← Журнал инцидентов"
};
const english = new Map(all("[data-copy]").map(el => [el, el.textContent]));
const example = {
  en: {
    alert:"The worker Pod has been Pending for 10 minutes.",
    causes:"01 — No eligible node has enough CPU for the request.\n02 — The Pod cannot tolerate the node pool's taint.",
    clues:"01 — FailedScheduling: Insufficient cpu\n02 — FailedScheduling: untolerated taint {dedicated: jobs}",
    recovery:"The Pod is Ready and a test job finishes exactly once."
  },
  ru: {
    alert:"Под worker уже 10 минут в состоянии Pending.",
    causes:"01 — На подходящих узлах не хватает CPU для запроса.\n02 — У пода нет toleration для taint на узлах пула.",
    clues:"01 — FailedScheduling: Insufficient cpu\n02 — FailedScheduling: untolerated taint {dedicated: jobs}",
    recovery:"Под перешёл в Ready и выполнил тестовую задачу ровно один раз."
  }
};
const idea = $("#idea");
const fields = Object.keys(example.en);
let sample = false;
const game = () => (file ? "../index.html" : "../") + "?lang=" + lang;

// Project a 4 × 4 × 3 stack onto the same two axes as the base grid.
function drawCluster(index, tag) {
  const [x, y] = [[2,1], [1,3], [3,0], [2,2], [1,2], [3,1]][index % 6];
  const group = $("#modules");
  const label = $(".module-label text");
  label.dataset.tag = label.textContent = tag;
  if (group.dataset.slot === String(index)) return;
  const side = x >= y ? 1 : -1;
  const pinX = 200 + 39 * (x - y) - 38 * side;
  const pinY = 57 + 21.45 * (x + y) - 77;
  const edgeX = 200 - 176 * side;
  label.setAttribute("x", edgeX);
  label.setAttribute("text-anchor", side > 0 ? "start" : "end");
  $(".module-label path").setAttribute("d", "M" + edgeX + " 30H" + (pinX - (pinY - 30) * side) + "L" + pinX + " " + pinY);
  $(".module-label rect").setAttribute("x", pinX - 2.5);
  $(".module-label rect").setAttribute("y", pinY - 2.5);
  group.dataset.slot = index;
  const units = [];
  for (let level = 2; level >= 0; level--) {
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 4; j++) {
        const position = "translate(" + (200 + 39 * (i - j)) + " " + (57 + 21.45 * (i + j) + 42 * level) + ")";
        if (!level && i === x && j === y) {
          $("#fault-marker").setAttribute("transform", position);
          continue;
        }
        const unit = document.createElementNS(group.namespaceURI, "use");
        unit.setAttribute("href", "#module-shell");
        unit.setAttribute("transform", position);
        if (level) unit.style.setProperty("--edge", level === 1 ? "#88888e" : "#696970");
        units.push(unit);
      }
    }
  }
  group.replaceChildren(...units);
  if (!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
    $(".fault-block").animate?.([{transform:"translateY(-42px)"}, {transform:"translateY(-78px)"}],
      {duration:450, easing:"cubic-bezier(.21,.81,.22,1)"});
  }
}

const slider = $("#reading-index");
const plot = $(".signal-plot");
let series = [];

function showReading(number) {
  const percent = series[number - 1] + "%";
  const position = number + " / " + series.length;
  const hint = text("Замер ", "Sample ") + position;
  slider.value = number;
  slider.setAttribute("aria-valuetext", hint + ", " + percent);
  $("#reading").textContent = percent;
  $(".sample-tip").textContent = hint;
  plot.style.setProperty("--cursor", (number - .5) * 100 / series.length + "%");
}

function renderSignal(pair) {
  const {samples, label} = pair.metric;
  const changed = samples !== series;
  series = samples;
  slider.max = series.length;
  $("#measure").textContent = label[lang];
  const x = i => (i + .5) * 120 / samples.length;
  $(".zero-line").setAttribute("d", samples.map((_, i) => "M" + x(i) + " 30v-3").join(""));
  $(".signal-bars").setAttribute("d", samples.map((n, i) => n ? "M" + x(i) + " 30v-" + (3 + n * .25) : "").join(""));
  showReading(changed ? samples.length : slider.valueAsNumber);
}

slider.oninput = () => showReading(slider.valueAsNumber);
slider.onpointermove = event => {
  if (event.pointerType !== "mouse" || event.buttons) return;
  const fraction = event.offsetX / slider.clientWidth;
  showReading(Math.max(1, Math.min(series.length, 1 + Math.floor(fraction * series.length))));
};
slider.onpointerleave = () => {
  if (document.activeElement !== slider) showReading(series.length);
};
slider.onblur = () => showReading(series.length);

for (const link of all(".trial")) {
  const tag = $(".module-label text");
  const previewNight = () => { tag.textContent = link.querySelector(".micro").textContent; };
  const restoreTag = () => {
    const active = $(".trial:focus-visible") || $(".trial:hover");
    tag.textContent = active ? active.querySelector(".micro").textContent : tag.dataset.tag;
  };
  link.addEventListener("pointerenter", previewNight);
  link.addEventListener("pointerleave", restoreTag);
  link.addEventListener("focus", previewNight);
  link.addEventListener("blur", restoreTag);
}

function renderPair() {
  const issue = globalThis.localIncidents?.error;
  const pair = pairs.find(p => p.id === selected) || pairs[0];
  const blocked = Boolean(issue || !pair);
  $("#playable").hidden = blocked;
  $("#failure").hidden = !blocked;
  $("#pair").disabled = blocked;
  $("#reload").hidden = !local;
  $(".pair-nav").hidden = blocked;
  $("#prev-pair").setAttribute("aria-label", text("Предыдущий сценарий", "Previous case"));
  $("#next-pair").setAttribute("aria-label", text("Следующий сценарий", "Next case"));
  $("#status").textContent = blocked ? "YAML / ERROR" : local ? "YAML / LOCAL" : text("Сценарии сообщества", "Community cases");
  for (const button of all("[data-mode]")) button.setAttribute("aria-pressed", (button.dataset.mode === "senior") === senior);
  if (blocked) {
    $("#failure pre").textContent = issue || text("Не удалось загрузить сценарии.", "Scenarios unavailable.");
    all(".trial").forEach(a => a.removeAttribute("href"));
    return;
  }
  selected = pair.id;
  $("#pair").value = selected;
  const number = value => String(value).padStart(2, "0");
  const index = pairs.indexOf(pair);
  $("#count b").textContent = number(index + 1);
  $("#count span:last-child").textContent = number(pairs.length);
  $(".bench-tools").style.setProperty("--progress", (index + 1) / pairs.length);
  drawCluster(index, pair.extra.tag);
  $("#case-severity").textContent = pair.severity;
  $("#case-severity").dataset.severity = pair.severity;
  $("#case-time").dateTime = pair.time;
  $("#case-time").textContent = pair.time + " UTC";
  $("#case-ns").textContent = pair.namespace;
  renderSignal(pair);
  $("#pair-title").textContent = pair.title[lang];
  $("#alert").textContent = pair.alert[lang];
  all(".trial").forEach((link, i) => {
    link.href = game() + (senior ? "&mode=senior" : "") + "#" + selected + "-" + (i + 1);
    link.querySelector(".micro").textContent = "INC-" + String(pair.extra.ticket + i).padStart(3, "0");
    link.querySelector("code").textContent = "kubectl " + pair.commands[i + 1].cmd;
  });
  if (!file) {
    const query = new URLSearchParams({pair:selected, lang});
    if (senior) query.set("mode", "senior");
    history.replaceState(null, "", "?" + query + location.hash);
  }
}

function refreshOptions() {
  const options = pairs.map(p => new Option(p.id + ".yaml", p.id));
  if (!options.length) options.push(new Option(/^[a-z][a-z0-9]{1,10}$/.test(selected) ? selected + ".yaml" : "*.yaml"));
  $("#pair").replaceChildren(...options);
  renderPair();
}

function renderSteps() {
  const id = $("#service").value;
  const reserved = ["checkout","worker","rollout","ledger","rates","gateway","rabbit","postgres","constructor"];
  const existing = pairs.some(p => p.id === id) || (local && id === selected);
  $("#cli-status").textContent = "";
  $("#cli-status").classList.add("sr-only");
  for (const [index, button] of all(".cli-line button").entries()) {
    const names = text(["Создание", "Превью", "Сборка и проверка"], ["Create", "Preview", "Build and check"]);
    const label = text("Копировать", "Copy") + " · " + names[index];
    button.title = label;
    button.setAttribute("aria-label", label);
    button.classList.remove("copied");
  }
  const valid = /^[a-z][a-z0-9]{1,10}$/.test(id) && !reserved.includes(id);
  $("#service").setAttribute("aria-invalid", !valid);
  $("#id-error").textContent = valid ? "" : text("Выбери свободный ID из 2–11 строчных латинских букв и цифр. Начни с буквы.",
    "Choose an available ID of 2–11 lowercase letters or digits, starting with a letter.");
  $("#steps").hidden = !valid || (local && Boolean(globalThis.localIncidents?.error));
  if (!valid) return;
  $("#create-cmd").hidden = existing;
  $('[data-copy="new"]').hidden = existing;
  $("#create-cmd").textContent = "bun run incidents --new " + id;
  $("#edit").textContent = text("Измени incidents/" + id + ".yaml на русском и английском. Запусти превью. После правок нажимай «Перечитать YAML».",
    "Edit incidents/" + id + ".yaml in English and Russian. Start the preview. Use Reload YAML after each edit.");
  const active = local && id === selected;
  if (active) {
    $("#edit").textContent = text("Измени incidents/" + id + ".yaml на русском и английском. Сохрани файл и нажми «Перечитать YAML».",
      "Edit incidents/" + id + ".yaml in English and Russian. Save it and press Reload YAML.");
  }
  $("#preview-cmd").hidden = active;
  $("#preview-cmd").textContent = "bun run preview " + id;
}

function renderPath() {
  idea.hidden = building;
  $("#build").hidden = !building;
  for (const button of all("[data-path]")) button.setAttribute("aria-pressed", (button.dataset.path === "build") === building);
  $("#explanation").textContent = building
    ? text("За основу возьми готовую пару. В каждой ночи нужны своя улика, своё исправление и проверка восстановления.",
      "Start from a working pair. Give each night its own clue, fix and recovery check.")
    : text("Достаточно алерта и двух причин. Улики и способ проверки помогут превратить идею в игру.",
      "Start with the alert and two causes. Clues and a recovery check help turn your idea into a playable pair.");
  renderSteps();
  fitForm();
}

function fitForm() {
  if (idea.hidden) return;
  for (const key of fields) {
    const field = idea.elements[key];
    const counter = field.nextElementSibling;
    counter.textContent = field.value.length + " / " + field.maxLength;
    counter.toggleAttribute("data-limit", field.value.length >= field.maxLength);
    field.style.height = "auto";
    field.style.height = field.scrollHeight + "px";
  }
}
window.addEventListener("resize", fitForm);
document.fonts?.ready.then(fitForm);
function clearCopy() {
  $("#copied").textContent = "";
  $("#manual").hidden = true;
}
function render() {
  document.documentElement.lang = lang;
  document.title = text("Мастерская инцидентов", "Incident workshop") + " — Kube After Dark";
  for (const [el, original] of english) el.textContent = text(russian[el.dataset.copy], original);
  for (const button of all("[data-lang]")) button.setAttribute("aria-pressed", button.dataset.lang === lang);
  $("#home").href = game();
  $("#back").href = $(".return-log").href = game() + "#journal";
  for (const key of fields) {
    const input = idea.elements[key];
    input.placeholder = example[lang][key];
    if (sample) input.value = input.placeholder;
  }
  clearCopy();
  updateSample();
  renderPair();
  renderPath();
}

for (const button of all("[data-lang]")) button.onclick = () => { lang = button.dataset.lang; render(); };
for (const button of all("[data-mode]")) button.onclick = () => { senior = button.dataset.mode === "senior"; renderPair(); };
for (const button of all("[data-path]")) button.onclick = () => {
  building = button.dataset.path === "build";
  renderPath();
  if (!file) history.replaceState(null, "", building ? "#build" : "#idea");
};
for (const link of all(".workshop-actions a")) link.onclick = event => {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  building = link.id === "author";
  renderPath();
  if (!event.detail) window.requestAnimationFrame?.(() => {
    (building ? $("#service") : idea.elements.alert).focus({preventScroll:true});
  });
};
window.addEventListener("hashchange", () => {
  if (!["#idea", "#build"].includes(location.hash)) return;
  building = location.hash === "#build";
  renderPath();
});
function stepPair(step) {
  const select = $("#pair");
  select.selectedIndex = (select.selectedIndex + step + pairs.length) % pairs.length;
  select.dispatchEvent(new Event("change"));
}
$("#prev-pair").onclick = () => stepPair(-1);
$("#next-pair").onclick = () => stepPair(1);
$("#pair").onchange = event => {
  if (local && $("#service").value === selected) $("#service").value = event.target.value;
  selected = event.target.value;
  renderPair();
  renderSteps();
};
$("#service").oninput = renderSteps;
for (const button of all(".cli-line button")) {
  button.append($("#copy svg").cloneNode(true));
  button.onclick = async () => {
    const output = button.previousElementSibling;
    const command = output.textContent;
    try {
      await navigator.clipboard.writeText(command);
      if (command !== output.textContent) return;
      button.classList.add("copied");
      $("#cli-status").classList.add("sr-only");
      $("#cli-status").textContent = text("Скопировано", "Copied");
      clearTimeout(button.reset);
      button.reset = setTimeout(() => button.classList.remove("copied"), 1800);
    } catch {
      window.getSelection()?.selectAllChildren(output);
      button.parentElement.after($("#cli-status"));
      $("#cli-status").classList.remove("sr-only");
      $("#cli-status").textContent = text("Команда выделена. Нажми Ctrl+C или ⌘C.", "Command selected. Press Ctrl+C or ⌘C.");
    }
  };
}
let reloadTimer;
$("#reload").onclick = () => {
  clearTimeout(reloadTimer);
  const script = document.createElement("script");
  $("#reload").disabled = true;
  pairs.length = 0;
  script.src = "../assets/community.js";
  script.onload = script.onerror = () => {
    script.remove();
    $("#reload").disabled = false;
    refreshOptions();
    renderSteps();
    if (!$("#playable").hidden) {
      $("#reload span:last-child").textContent = text("YAML обновлён", "YAML reloaded");
      reloadTimer = setTimeout(() => {
        $("#reload span:last-child").textContent = text(russian.reload, "Reload YAML");
      }, 1600);
    }
  };
  document.head.append(script);
};

$("#load-example").onclick = () => {
  sample = !sample;
  for (const key of fields) idea.elements[key].value = sample ? example[lang][key] : "";
  clearCopy();
  updateSample();
};
function updateSample() {
  fitForm();
  for (const key of ["alert", "causes"]) idea.elements[key].setCustomValidity("");
  $("#load-example").setAttribute("aria-pressed", sample);
  $("#load-example").disabled = !sample && fields.some(key => idea.elements[key].value);
  $("#load-example").textContent = sample ? text("Убрать пример", "Clear example") : text(russian.sample, english.get($("#load-example")));
}
idea.oninput = event => {
  sample = false;
  if (["alert", "recovery"].includes(event.target.name)) {
    event.target.value = event.target.value.replace(/\n+/g, " ");
  }
  updateSample();
  clearCopy();
};
function validIdea() {
  for (const key of ["alert", "causes"]) {
    const field = idea.elements[key];
    field.setCustomValidity(field.value.trim() ? "" : text("Заполни это поле.", "Please fill in this field."));
  }
  return idea.reportValidity();
}
idea.onsubmit = event => {
  if (!validIdea()) event.preventDefault();
  else idea.elements.title.value = "[Incident pair] " + idea.elements.alert.value.trim();
};
$("#copy").onclick = async () => {
  if (!validIdea()) return;
  const markdown = fields.filter(key => idea.elements[key].value.trim()).map(key => {
    const field = idea.elements[key];
    const heading = field.labels[0].querySelector("span").textContent.split(" (")[0];
    return "### " + heading + "\n\n" + field.value.trim().replaceAll("\n", "  \n");
  }).join("\n\n");
  try {
    await navigator.clipboard.writeText(markdown);
    $("#copied").textContent = text("Скопировано", "Copied");
  } catch {
    const output = $("#manual");
    $("#copied").textContent = text("Текст выделен. Нажми Ctrl+C или ⌘C.", "Text selected. Press Ctrl+C or ⌘C.");
    output.hidden = false;
    output.value = markdown;
    output.focus();
    output.select();
  }
};

refreshOptions();
if (local) $("#service").value = selected;
render();
