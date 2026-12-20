"use strict";

function renderMode() {
  document.body.classList.toggle("senior", senior);
  all("[data-mode]").forEach(btn => btn.setAttribute("aria-pressed", String(btn.dataset.mode === activeMode)));
  $("#console-name").textContent = senior ? "shell" : "kubectl";
  $("#mode-link").hidden = $("#senior-station").hidden = !senior;
  if (!senior) return;
  document.title = "Senior DevOps · " + document.title;
  const set = (key, ru, en) => { $('[data-text="' + key + '"]').textContent = text(ru, en); };
  set("hint", "Вручную, без подсказок", "Manual, no hints");
  const count = resultSlots.length;
  const noun = new Intl.PluralRules("ru").select(count) === "few" ? "инцидента" : "инцидентов";
  set("intro", "Senior DevOps · Две ночи, " + count + " " + noun + ".", "Senior DevOps · Two nights. " + count + " incidents.");
  set("catalog", "Справка", "Docs");
  set("evidence", "Ошибки", "Wrong fixes");
  set("hintsCount", "Проверки", "Verifications");
  set("step1", "В Senior DevOps вводи команды без подсказок. Прогресс каждого режима сохраняется отдельно в этом браузере.",
    "In Senior DevOps you investigate without hints. Each mode has its own progress in this browser.");
  set("step2", "Сопоставь два признака сбоя в Kubernetes и логах. Синтаксис команд и параметры чарта есть в справке терминала.",
    "Correlate two observations from Kubernetes or logs. Open the terminal reference for syntax and chart settings.");
  set("step3", "Измени один параметр через Helm. Каждая новая ошибочная правка стоит 20 баллов. Чтение данных и ошибки ввода бесплатны.",
    "Change one chart value with Helm. Each distinct wrong change costs 20 points. Reads and typing mistakes are free.");
  set("step4", "После изменения проверь кластер и метрику сервиса в любом порядке. Проверку метрики можно отправить в терминал с дашборда.",
    "After the change, verify cluster health and the service metric in either order. You can send the metric check to the terminal from the dashboard.");
  $("#mode-link").textContent = text("Режим ↑", "Mode ↑");
  $("#mode-link").setAttribute("aria-label", text("К выбору режима", "Select shift mode"));
  $("#command").setAttribute("aria-label", text("Команда терминала", "Terminal command"));
}

function seniorReference(topic) {
  const {pair} = run;
  const helm = [
    "helm list  ·  helm history <release>",
    "helm get values <release> [--revision N]",
    "helm upgrade <release> ./chart --reuse-values --set <key>=<value>",
    releasePolicy(pair)[language]
  ].join("\n");
  const topics = {
    kubectl: clusterGuide(pair)[language],
    helm,
    argocd: "argocd app list\nargocd app get <app>\nargocd app history <app>",
    metrics: telemetryGuide(pair)[language]
  };
  if (topic) return topics[topic] || topics.metrics;
  return Object.entries(topics);
}

function openReference() {
  const intro = node("p", "", text(
    "Локальная симуляция. Найди два подтверждения причины, измени один параметр чарта и проверь кластер и метрику сервиса.",
    "Local simulation. Establish the cause with two observations, change one chart value, then verify cluster health and the service metric."));
  const contents = node("div", "shell-reference");
  for (const [tool, usage] of seniorReference()) {
    const section = node("details", "");
    const title = {kubectl: "Kubernetes", argocd: "Argo CD", helm: "Helm", metrics: "PromQL / Loki"}[tool];
    section.append(node("summary", "", title), node("pre", "font-mono", usage));
    contents.append(section);
  }
  pop(text("Справочник CLI", "CLI reference"), intro, contents,
    node("p", "ref-foot", text("Справка в терминале — help <инструмент>. История — history. Очистка — clear.",
      "In the terminal, use help <tool>, history and clear.")));
}

function seniorRecord(entry) {
  const el = node("div", "record");
  el.append(promptLine(entry.command || entry.tool));
  if (entry.tool === "history") printOutput(el, entry.lines);
  else if (entry.tool) {
    const topic = entry.tool.split(" ")[1];
    printOutput(el, topic ? seniorReference(topic) : text(
      "Синтаксис и ограничения — help <инструмент>\nkubectl · helm · argocd · metrics · promql · loki\nhistory · clear",
      "Syntax and limits — help <tool>\nkubectl · helm · argocd · metrics · promql · loki\nhistory · clear"));
  } else if (entry.status) {
    const messages = {
      applied: text("Ревизия 18 применена. Проверь кластер и метрику сервиса.", "Revision 18 deployed. Verify the cluster and the service metric."),
      rejected: interview ? text("Правка отклонена. Релиз не изменился. −5 за изменение.",
        "Change rejected. Release unchanged. −5 from the change score.") : text("Проверка изменения не прошла. Релиз остался прежним. −20 баллов.",
        "Change validation failed. The release is unchanged. −20 points."),
      repeated: text("Эта правка уже отклонена. Счёт не изменился.", "Already rejected. No additional penalty."),
      pending: text("Сначала нужны два подтверждения причины сбоя.", "Two observations of the root cause are required before changing the release."),
      locked: text("Ревизия уже применена. Идёт проверка.", "Revision already applied. Verification in progress.")
    };
    el.append(node("p", "response " + (entry.status === "applied" ? "" : "refusal"), messages[entry.status]));
  } else printOutput(el, run.read(entry.command, entry.after).output);
  return el;
}

function seniorWelcome() {
  const box = node("div", "empty-log senior-welcome");
  if (run.history.length) {
    box.textContent = text("Вывод очищен. Ход расследования сохранён.", "Output cleared. Investigation retained.");
    return box;
  }
  box.append(node("strong", "", text("Справочник", "Reference")), node("code", "manual-syntax", text("help <инструмент>", "help <tool>")));
  const tools = [
    ["kubectl", text("Состояние кластера", "Cluster state")],
    ["helm · argocd", text("Релизы и изменения", "Releases and changes")],
    ["promql · loki", text("Метрики и логи", "Metrics and logs")]
  ];
  for (const [name, label] of tools) {
    const row = node("div", "");
    row.append(node("code", "", name), node("span", "", label));
    box.append(row);
  }
  return box;
}

function seniorTip() {
  if (run.phase === "inspect") {
    if (run.ready) return text("Причина подтверждена. Измени один параметр чарта через Helm.",
      "Cause confirmed. Change one chart value with Helm.");
    return text("Подтверди причину сбоя", "Establish the root cause") + " · " + run.clues + "/2";
  }
  if (run.phase === "done") return text("Обе проверки пройдены.", "Both checks passed.");
  if (run.pair.extra && !run.proofs.some(proof => proof.kind === "cluster")) {
    const probe = "k " + run.pair.commands[run.night.verify].cmd;
    return run.proofs.length
      ? text("Осталась сквозная проба · ", "Run the end-to-end probe · ") + probe
      : text("Проверь метрику и запусти пробу · ", "Check the metric and run the probe · ") + probe;
  }
  if (run.pair.id === "ledger" && !run.proofs.some(proof => proof.kind === "cluster")) {
    return run.proofs.length
      ? text("Проверь подключение к PostgreSQL из пода ledger.", "Verify the PostgreSQL connection from a ledger pod.")
      : text("Проверь подключение из пода ledger и метрику сервиса.", "Verify connectivity from a ledger pod and check the service metric.");
  }
  if (!run.proofs.length) return text("Проверь состояние кластера и метрику сервиса.", "Verify cluster health and the service metric.");
  return run.proofs[0].kind === "cluster"
    ? text("Осталось подтвердить результат по метрике сервиса.", "Confirm recovery with the service metric.")
    : text("Осталось проверить состояние кластера.", "Check cluster health to finish.");
}

function renderSeniorStation() {
  const signal = serviceSignal(run);
  $("#phase-title").textContent = challenge ? challengeLabel() : "Senior DevOps";
  $("#clue-count").textContent = pad(run.misses.size);
  $("#service-label").textContent = signal.label[language];
  $("#service-value").textContent = signal.value;
  $("#service-target").textContent = text("Цель ", "Target ") + signal.target;
  $("#service-detail").textContent = signal.detail[language];
  const scale = $(".service-scale");
  if (!scale.childElementCount) for (let i = 0; i < 24; i++) scale.append(node("i", ""));
  const max = signal.value.endsWith("%") ? 100 : Math.max(...run.pair.metric.samples);
  const count = Math.round(24 * parseFloat(signal.value) / max);
  Array.from(scale.children).forEach((el, i) => el.classList.toggle("lit", i < count));
  const steps = [
    [text("Диагностика", "Investigation"), run.ready, run.clues + "/2"],
    [text("Изменение релиза", "Release change"), Boolean(run.change), "Helm"],
    [run.pair.extra ? text("Сквозная проба", "End-to-end probe") :
      run.pair.id === "ledger" ? text("Связь с базой", "DB connection") : text("Состояние кластера", "Cluster health"),
      run.proofs.some(x => x.kind === "cluster"), "K8s"],
    [text("Метрика сервиса", "Service metric"), run.proofs.some(x => x.kind === "signal"), "SLI"]
  ];
  const list = $("#senior-stages");
  steps.forEach(([title, complete, info], i) => {
    let row = list.children[i];
    if (!row) {
      row = node("li", "");
      row.append(node("i", ""), node("span", ""), node("code", ""));
      list.append(row);
    }
    row.querySelector("span").textContent = title;
    row.querySelector("code").textContent = info;
    const active = !complete && (i === 0 || (i === 1 ? run.ready : run.phase === "verify"));
    row.classList.toggle("active", active);
    row.classList.toggle("passed", complete);
    row.setAttribute("aria-label", title + " · " + (complete ? text("Готово", "Done") : active ? info : text("Ожидание", "Pending")));
  });
}
