"use strict";

const friendSetup = $("#friend-setup");
const localPreview = ["127.0.0.1", "localhost", "[::1]"].includes(location.hostname);
let lastFriendSpec;
let invitation;

function newFriendSpec(slot) {
  return {id: slot.id, day: dailyCalendar.day(), par: 8, points: null};
}

function resumeFriendSpec(slot) {
  if (lastFriendSpec) return lastFriendSpec;
  try {
    const saved = localStorage.getItem("kad:friend:last");
    if (saved && saved.length < 160) {
      const spec = friendLink.parse(new URL("https://escloseeysss.github.io/kube-after-dark/" + saved));
      if (spec) return spec;
    }
  } catch { /* A blocked store still allows in-tab play. */ }
  return newFriendSpec(slot);
}

function friendURL(spec) {
  const base = localPreview ? location.href : "https://escloseeysss.github.io/kube-after-dark/";
  return friendLink.url(base, spec, language).href;
}

function withResult(spec, points, commands) {
  if (!Number.isInteger(commands) || commands < 5 || commands > 9999) return spec;
  return {...spec, par: commands, points};
}

function friendReplyURL(spec, points, commands) {
  return friendURL(withResult(spec, points, commands));
}

function friendVerdict(spec, points, commands) {
  const verdicts = {
    met: text("Цель достигнута", "Target met"),
    over: text("Сверх цели", "Over target"),
    win: text("Победа", "You win"),
    draw: text("Ничья", "Draw"),
    loss: text("Победа друга", "Friend wins")
  };
  return verdicts[friendLink.outcome(spec, points, commands)];
}

function showInvalidInvite() {
  const create = node("button", "restart-confirm", text("Создать вызов", "New challenge"));
  create.onclick = () => {
    dialog.close();
    openFriendSetup(newFriendSpec(selectedSlot()));
  };
  pop(text("Ссылка недействительна", "Invalid challenge link"),
    node("p", "", text("Проверь, что ссылка скопирована целиком. Эта версия игры не распознала условия вызова.",
      "Check that the link is complete. This version of the game could not read the challenge.")), create);
}

function renderFriendMode() {
  lastFriendSpec = friend;
  const slot = slotById(friend.id);
  const scored = friend.points !== null;
  document.title = challengeLabel() + " · " + slot.ticket + " — Kube After Dark";
  $("#eyebrow-label").textContent = "1 VS 1 / " + friend.day + " UTC";
  $("#daily-title").textContent = challengeLabel();
  $("#daily-title").lang = language;
  $("#friend-ticket").textContent = slot.ticket + text(" / Ночь ", " / Night ") + pad(slot.number);
  $("#friend-service").textContent = slot.scene.service;
  $("#friend-edit").setAttribute("aria-label", text("Настроить вызов", "Configure challenge") + " · " + slot.scene.title[language]);
  $("#friend-side").textContent = scored ? text("Друг", "Friend") : text("Цель", "Target");
  $("#friend-target").textContent = pad(friend.par);
  const set = (key, ru, en) => { $('[data-text="' + key + '"]').textContent = text(ru, en); };
  set("first", "Вызов", "Challenge");
  set("second", "другу", "a friend");
  set("dailyCard", "Карточка", "Scorecard");
  set("step1", "Один инцидент на двоих по правилам Senior. У каждого свой терминал и прогресс. Серия Daily не меняется.",
    "Play the same Senior incident in separate terminals. Each player saves progress locally. Daily streaks are unaffected.");
  set("step2", "Найди две улики, измени один параметр через Helm и проверь кластер и метрику сервиса.",
    "Find two clues, change one Helm value, then verify cluster health and the service metric.");
  set("step3", "Учитываются все принятые команды, включая повторы. Справка, history, clear и ошибки ввода бесплатны. Новая неверная правка стоит 20 баллов.",
    "Every accepted command counts, including repeats. Help, history, clear and syntax errors are free. Each distinct wrong fix costs 20 points.");
  if (scored) {
    set("step4", "Побеждает тот, у кого больше баллов. При равном счёте выигрывает тот, кто ввёл меньше команд. Если совпало и это, засчитывается ничья.",
      "Higher score wins. If scores match, fewer commands wins. Equal scores and command counts mean a draw.");
  } else {
    set("step4", "Уложись в указанное число команд. После прохождения можно отправить другу свой результат и предложить его побить.",
      "Meet the command target. After recovery, send your result and challenge a friend to beat it.");
  }
}

function commandTotal(n, accusative = false) {
  const suffix = n % 100 >= 11 && n % 100 <= 14 ? "команд"
    : n % 10 === 1 ? (accusative ? "команду" : "команда") : [2, 3, 4].includes(n % 10) ? "команды" : "команд";
  return n + " " + text(suffix, n === 1 ? "command" : "commands");
}

function friendBrief(scene) {
  const {par, points} = friend;
  const goal = points !== null
    ? text("У друга " + points + "/100 за " + commandTotal(par, true) + ". Сможешь лучше?",
      "Your friend scored " + points + "/100 in " + commandTotal(par) + ". Can you beat it?")
    : text("Цель — уложиться в " + commandTotal(par, true) + ". Сыграй сам или пригласи друга.",
      "Aim for " + commandTotal(par) + " or fewer. Play first or invite a friend.");
  return scene.title[language] + ". " + goal;
}

function renderFriendProgress(count, done) {
  const {par, points} = friend;
  $("#friend-count").textContent = pad(count);
  $(".duel-meter").style.setProperty("--spent", Math.min(1, count / par));
  $("#friend-count").parentElement.title = commandTotal(count);
  $("#friend-target").parentElement.title = commandTotal(par);
  if (!done) return;
  $("#friend-verdict").textContent = friendVerdict(friend, run.score, count);
  $("#friend-compare-label").textContent = $("#friend-side").textContent;
  $("#friend-my-points").textContent = run.score;
  $("#friend-their-points").textContent = points ?? "—";
  $("#friend-my-count").textContent = pad(count);
  $("#friend-their-count").textContent = pad(par);
  $("#friend-reply span").textContent = points !== null ? text("Ответный вызов", "Challenge back") : challengeLabel();
}

function finishFriendResult() {
  const {id, points, par} = friend;
  const outcome = friendLink.outcome(friend, run.score, run.commandCount);
  const goal = $("#daily-goal");
  goal.classList.toggle("missed", outcome === "loss" || outcome === "over");
  goal.textContent = slotById(id).ticket + " / " + text("Сервис восстановлен", "Service restored");
  const tied = run.commandCount === par;
  const compared = points === null ? text("Цель", "Target") : text("Друг", "Friend");
  $("#daily-outcome").textContent = points !== null && points !== run.score
    ? text("Твой счёт", "Your score") + " · " + run.score + "  /  " + text("Друг", "Friend") + " · " + points
    : tied && points !== null ? text("Баллы и число команд совпали.", "Same score and command count.")
    : text("Ты", "You") + " · " + commandTotal(run.commandCount) + "  /  " + compared + " · " + commandTotal(par);
}

function copyFriendResult() {
  const {score, commandCount} = run;
  const slot = slotById(friend.id);
  const result = "Kube After Dark · " + slot.ticket + " · " + friendVerdict(friend, score, commandCount) +
    "\n" + score + "/100 · " + commandTotal(commandCount) + "\n" + friendReplyURL(friend, score, commandCount);
  return copyResult(result, $("#daily-copy span"));
}

function openFriendSetup(spec, mine = false) {
  invitation = {original: spec, mine, current: {...spec}};
  const select = $("#friend-case");
  select.replaceChildren(...resultSlots.map(slot => {
    const option = node("option", "", slot.scene.service + text(" · Ночь ", " · Night ") + pad(slot.number));
    option.value = slot.id;
    return option;
  }));
  select.value = spec.id;
  updateInvitation();
  friendSetup.showModal();
}

function updateInvitation() {
  const {current, original, mine} = invitation;
  const {scene, ticket, index} = slotById(current.id);
  const scored = current.points !== null;
  $("#friend-date").textContent = "1 VS 1 / " + current.day + " UTC";
  $("#friend-caption").textContent = ticket + " / " + scene.ns + " / " + scene.time + " UTC";
  $("#friend-art").src = terrainImages[index].dataset.src;
  $("#friend-par").textContent = pad(current.par);
  $("#friend-less").disabled = scored || current.par <= 5;
  $("#friend-more").disabled = scored || current.par >= 20;
  const use = $("#friend-use-score");
  use.hidden = original.points === null || original.id !== current.id;
  use.setAttribute("aria-pressed", String(scored));
  use.querySelector("span").textContent = use.hidden ? "" : (mine
    ? text("Мой результат", "My result") : text("Результат друга", "Friend’s result")) +
    " · " + original.points + "/100 · " + commandTotal(original.par);
  $("#friend-explain").textContent = scored
    ? text("Побеждает тот, у кого больше баллов. При равенстве решает меньшее число команд.",
      "The higher score wins. If scores match, the player with fewer commands wins.")
    : text("Восстанови сервис за указанное число команд. У каждого своя попытка по правилам Senior.",
      "Restore the service within the target. Each player gets a separate run under Senior rules.");
  $("#friend-url").value = friendURL(current);
  $("#friend-scope").textContent = localPreview ? text("Локально", "Local") : "V1 / " + language.toUpperCase();
  $("#friend-status").textContent = localPreview ? text("Для проверки открой ссылку на этом компьютере.", "Open this preview link on this computer.")
    : text("Ссылка не содержит команд и решения.", "The link contains no commands or solution.");
  $("#friend-play").textContent = text("Открыть вызов", "Play challenge") + " →";
  $("#friend-copy span").textContent = text("Копировать ссылку", "Copy link");
}

$("#friend-case").onchange = event => {
  const {current, original} = invitation;
  const id = event.target.value;
  invitation.current = id === original.id && original.points !== null ? {...original}
    : {...newFriendSpec(slotById(id)), par: Math.min(20, current.par)};
  updateInvitation();
};
$("#friend-use-score").onclick = () => {
  const {current, original} = invitation;
  invitation.current = current.points === null ? {...original} : {...current, points: null, par: Math.min(20, current.par)};
  updateInvitation();
};
for (const [selector, delta] of [["#friend-less", -1], ["#friend-more", 1]]) {
  $(selector).onclick = () => {
    invitation.current.par += delta;
    updateInvitation();
  };
}
$("#friend-url").onclick = event => event.target.select();
$("#friend-copy").onclick = async () => {
  const field = $("#friend-url");
  const url = field.value;
  try {
    await navigator.clipboard.writeText(url);
    if (field.value !== url || !friendSetup.open) return;
    $("#friend-copy span").textContent = text("Скопировано", "Copied");
    $("#friend-status").textContent = localPreview
      ? text("Локальная ссылка скопирована. Открой её на этом компьютере.", "Preview link copied. Open it on this computer.")
      : text("Ссылка скопирована. Отправь её другу.", "Link copied. Send it to a friend.");
  } catch {
    if (field.value !== url || !friendSetup.open) return;
    field.focus();
    field.select();
    $("#friend-status").textContent = text("Скопируй выделенную ссылку вручную.", "Copy the selected link manually.");
  }
};
$("#friend-close").onclick = () => friendSetup.close();
$("#friend-play").onclick = () => {
  friendSetup.close();
  const slot = selectMode("friend", invitation.current);
  navigate(sessions.get(slot.id)?.phase === "done" ? "daily" : "terminal", slot);
};
$("#friend-edit").onclick = () => openFriendSetup(friend);
$("#friend-invite").onclick = () => {
  if (run.phase === "done") openFriendSetup(withResult(friend, run.score, run.commandCount), true);
  else openFriendSetup(friend);
};
$("#pm-invite").onclick = $("#result-invite").onclick = () => {
  const selected = selectedSlot();
  const slot = sessions.get(selected.id)?.phase === "done" ? selected :
    resultSlots.find(item => sessions.get(item.id)?.phase === "done") || selected;
  const shift = sessions.get(slot.id);
  const spec = newFriendSpec(slot);
  openFriendSetup(senior && shift?.phase === "done" ? withResult(spec, shift.score, shift.commandCount) : spec, true);
};
$("#day-invite").onclick = $("#friend-reply").onclick = () => {
  const {id, day, par} = challenge;
  openFriendSetup(withResult({id, day, par, points: null}, run.score, run.commandCount), true);
};
$("#friend-again").onclick = () => {
  const reset = node("button", "restart-confirm", text("Ещё раз", "Try again"));
  reset.onclick = () => {
    dialog.close();
    sessions.clear();
    storeProgress("run", null);
    navigate("terminal", selectedSlot(), {replace: true});
  };
  pop(text("Повторить дуэль?", "Play again?"), node("p", "",
    text("Заменится только твой результат в этом вызове. Условия останутся прежними.",
      "This replaces only your result for this challenge. The terms stay the same.")), reset);
};
