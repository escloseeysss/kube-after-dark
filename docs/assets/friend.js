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

function friendURL(spec, publicLink = false) {
  const base = localPreview && !publicLink ? location.href : shareBase(slotById(spec.id).scene.id, "duel");
  return friendLink.url(base, spec, language).href;
}

function withResult(spec, points, commands) {
  if (!Number.isInteger(commands) || commands < 5 || commands > 9999) return spec;
  return {...spec, par: commands, points};
}

function newRound() {
  return Array.from(crypto.getRandomValues(new Uint8Array(6)), byte => byte.toString(16).padStart(2, "0")).join("");
}

function rematchSpec() {
  const {scene, number} = slotById(friend.id);
  return {id: scene.id + "-" + (3 - number), par: friend.par, day: friend.day, points: null, round: run.rematch};
}

function rematchLabel(spec) {
  return text("Реванш · Ночь ", "Rematch · Night ") + pad(slotById(spec.id).number);
}

function friendReply() {
  return friendLink.outcome(friend, run.score, run.commandCount) === "draw"
    ? rematchSpec() : withResult(friend, run.score, run.commandCount);
}

function replyPrompt(spec) {
  if (spec.round && spec.points === null) return rematchLabel(spec) + " · " + slotById(spec.id).ticket;
  return friendLink.perfect(spec) ? text("Повторишь за пять команд?", "Can you match five commands?") : "";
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
  $("#eyebrow-label").textContent = (friend.round ? text("Реванш", "Rematch") : "1 VS 1") + " / " + friend.day + " UTC";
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
  if (friendLink.perfect(friend)) {
    set("step4", "Пять команд — минимум. Набери 100 баллов за пять команд, чтобы сравнять счёт. Затем сыграйте реванш в другую ночь.",
      "Five commands is the minimum. Match 100 points in five commands for a draw, then play the other night to break the tie.");
  } else if (scored) {
    set("step4", "Побеждает тот, у кого больше баллов. При равном счёте выигрывает тот, кто ввёл меньше команд. Если совпало и это, засчитывается ничья.",
      "Higher score wins. If scores match, fewer commands wins. Equal scores and command counts mean a draw.");
  } else {
    set("step4", "Уложись в указанное число команд. После восстановления отправь другу результат или предложи реванш в другую ночь.",
      "Meet the command target. Share your score or invite a friend to a rematch on the other night.");
  }
}

function commandTotal(n, accusative = false) {
  const suffix = n % 100 >= 11 && n % 100 <= 14 ? "команд"
    : n % 10 === 1 ? (accusative ? "команду" : "команда") : [2, 3, 4].includes(n % 10) ? "команды" : "команд";
  return n + " " + text(suffix, n === 1 ? "command" : "commands");
}

function friendBrief(scene) {
  const {par, points} = friend;
  if (friendLink.perfect(friend)) {
    return scene.title[language] + ". " + text(
      "У друга 100/100 за 5 команд. Это минимум. Сможешь повторить?",
      "Your friend scored 100/100 in 5 commands, the minimum. Can you match it?");
  }
  if (friend.round && points === null) {
    return rematchLabel(friend) + ". " + scene.title[language] + ". " +
      text("Причина изменилась. Общая цель — ", "Different cause. Shared target of ") + commandTotal(par) + ".";
  }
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
  const draw = done && friendLink.outcome(friend, run.score, count) === "draw";
  $("#friend-reply").hidden = draw;
  $("#friend-invite span").textContent = draw ? text("Предложить реванш", "Offer a rematch")
    : done ? text("Отправить счёт", "Share score") : text("Пригласить друга", "Invite a friend");
  if (!done) return;
  const other = rematchSpec();
  $("#rematch-title").textContent = rematchLabel(other);
  $("#rematch-route").textContent = slotById(friend.id).ticket + " → " + slotById(other.id).ticket;
  $("#friend-verdict").textContent = friendVerdict(friend, run.score, count);
  $("#friend-compare-label").textContent = $("#friend-side").textContent;
  $("#friend-my-points").textContent = run.score;
  $("#friend-their-points").textContent = points ?? "—";
  $("#friend-my-count").textContent = pad(count);
  $("#friend-their-count").textContent = pad(par);
  $("#friend-reply span").textContent = points !== null ? text("Ответный вызов", "Challenge back") : challengeLabel();
  $("#friend-again span").textContent = text("Повторить эту ночь", "Retry this night");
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
    : tied && points !== null ? text("В реванше вернётся тот же алерт. Причина сбоя изменится.",
      "In the rematch, the same alert has a different cause.")
    : text("Ты", "You") + " · " + commandTotal(run.commandCount) + "  /  " + compared + " · " + commandTotal(par);
}

function copyFriendResult() {
  const {score, commandCount} = run;
  const slot = slotById(friend.id);
  const reply = friendReply();
  const result = [
    "Kube After Dark · " + slot.ticket + " · " + friendVerdict(friend, score, commandCount),
    score + "/100 · " + commandTotal(commandCount), replyPrompt(reply), friendURL(reply)
  ].filter(Boolean).join("\n");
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
  const {scene, ticket, index, number} = slotById(current.id);
  const scored = current.points !== null;
  const rematch = current.round && !scored;
  const perfect = friendLink.perfect(current);
  $("#friend-title").textContent = rematch ? rematchLabel(current) :
    perfect ? text("Идеальная смена", "Perfect run") : text("Вызов другу", "Challenge a Friend");
  const brief = $("#friend-brief");
  brief.hidden = !rematch && !perfect;
  brief.querySelector("span").textContent = rematch
    ? ticketFor(index, 3 - number) + " → " + ticket : text("Рекорд", "Record") + " · 100/100";
  brief.querySelector("strong").textContent = rematch ? scene.title[language] : replyPrompt(current);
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
  $("#friend-explain").textContent = rematch
    ? text("Тот же алерт, другая причина. У обоих новая попытка с общей целью. Прошлый результат сохранится.",
      "Same alert, different cause. Both players start fresh with one shared target. Your previous result stays saved.")
    : perfect ? text("Пять команд — минимум для восстановления. Повтори результат, чтобы сыграть вничью.",
      "Five commands is the minimum for recovery. Match the score and command count to draw.")
    : scored
    ? text("Побеждает тот, у кого больше баллов. При равенстве решает меньшее число команд.",
      "The higher score wins. If scores match, the player with fewer commands wins.")
    : text("Восстанови сервис за указанное число команд. У каждого своя попытка по правилам Senior.",
      "Restore the service within the target. Each player gets a separate run under Senior rules.");
  $("#friend-url").value = friendURL(current);
  $("#friend-scope").textContent = localPreview ? text("Локально", "Local") : "V1 / " + language.toUpperCase();
  $("#friend-status").textContent = localPreview ? text("Для проверки открой ссылку на этом компьютере.", "Open this preview link on this computer.")
    : text("Ссылка не содержит команд и решения.", "The link contains no commands or solution.");
  $("#friend-play").textContent = (rematch ? text("Начать реванш", "Start rematch") : text("Открыть вызов", "Play challenge")) + " →";
  $("#friend-copy span").textContent = text("Копировать ссылку", "Copy link");
}

$("#friend-case").onchange = event => {
  const {current, original} = invitation;
  const id = event.target.value;
  invitation.current = id === original.id && (original.points !== null || original.round) ? {...original}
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
  if (run.phase === "done") openFriendSetup(friendReply(), true);
  else openFriendSetup(friend);
};
$("#pm-invite").onclick = $("#result-invite").onclick = () => {
  const slot = winningSlot();
  const shift = sessions.get(slot.id);
  const spec = newFriendSpec(slot);
  openFriendSetup(senior && shift?.phase === "done" ? withResult(spec, shift.score, shift.commandCount) : spec, true);
};
$("#friend-rematch").onclick = () => openFriendSetup(rematchSpec(), true);
$("#friend-reply").onclick = () => openFriendSetup(friendReply(), true);
$("#day-invite").onclick = () => {
  const {id, day, par} = challenge;
  openFriendSetup(withResult({id, day, par, points: null}, run.score, run.commandCount), true);
};
$("#friend-again").onclick = () => {
  const reset = node("button", "restart-confirm", text("Ещё раз", "Try again"));
  reset.onclick = () => {
    dialog.close();
    sessions.clear();
    forgetMonitor(friend.id);
    storeProgress("run", null);
    navigate("terminal", selectedSlot(), {replace: true});
  };
  pop(text("Повторить дуэль?", "Play again?"), node("p", "",
    text("Заменится только твой результат в этом вызове. Условия останутся прежними.",
      "This replaces only your result for this challenge. The terms stay the same.")), reset);
};
