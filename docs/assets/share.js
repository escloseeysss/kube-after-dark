"use strict";

// Local files cannot always export a canvas containing a neighbouring WebP.
function drawCardRidges(ctx) {
  let summit = [0, 400];
  for (let row = 0; row < 144; row++) {
    const depth = row / 144;
    ctx.beginPath();
    ctx.moveTo(0, 400);
    for (let x = 0; x <= 730; x += 2) {
      const u = x / 730 + .008 * Math.sin(row * .08 + x * .04);
      const hill = (cx, cy, width, h) => h * Math.exp(-Math.hypot((u - cx) / width, (depth - cy) * 5));
      const altitude = Math.max(hill(.55, .37, .14, 190), hill(.26, .42, .17, 115),
        hill(.76, .57, .2, 138), hill(.08, .74, .25, 96), hill(.43, .75, .22, 83));
      const ridge = 7 * Math.sin(x * .09 + row * .2) + 3 * Math.sin(x * .25 - row * .12) +
        2 * Math.sin(x * 1.78 + row * .71) + 1.2 * Math.cos(x * 2.6 + row * 3);
      const y = 166 + depth * 209 - altitude + ridge;
      if (y < summit[1]) summit = [x, y];
      ctx.lineTo(x, y);
    }
    ctx.lineTo(730, 400);
    ctx.fillStyle = "#09090b";
    ctx.fill();
    ctx.strokeStyle = "rgba(244,244,245," + Math.sin(depth * Math.PI) * .38 + ")";
    ctx.stroke();
  }
  return summit;
}

function drawScorecard(ctx, card, image) {
  const ink = "#09090b", paper = "#f4f4f5", steel = "#aaaab4", orange = "#ff4d00";
  const mono = '400 19px "Space Mono", "IBM Plex Mono", monospace';
  const font = size => '700 ' + size + 'px "Space Grotesk", Manrope, sans-serif';
  function label(value, x, y, face = mono, color = steel, align = "left", width = 600) {
    ctx.fillStyle = color;
    ctx.font = face;
    ctx.textAlign = align;
    ctx.fillText(value, x, y, width);
  }
  function rect(x, y, width, height, color = "#ffffff20") {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, width, height);
  }
  rect(0, 0, 1200, 630, ink);
  ctx.save();
  ctx.translate(438, 96);
  ctx.beginPath();
  ctx.rect(0, 0, 730, 370);
  ctx.clip();
  let peak;
  if (image) {
    ctx.drawImage(image, 0, 0, 730, 370);
    peak = [card.peak[0] * .73, card.peak[1] * 370 / 650];
  } else {
    peak = drawCardRidges(ctx);
  }
  for (let i = 1; i < 10; i++) rect(i * 73, 0, 1, 370, "#ffffff0d");
  for (let i = 1; i < 5; i++) rect(0, i * 74, 730, 1, "#ffffff0d");
  const [px, py] = peak.map(Math.round);
  for (let x = 0; x < 730; x += 8) rect(x, py, 4, 1, "#ffffff42");
  for (let y = 0; y < 370; y += 8) rect(px, y, 1, 4, "#ffffff42");
  ctx.strokeStyle = orange;
  ctx.strokeRect(px - 10.5, py - 10.5, 21, 21);
  rect(px - 5, py - 5, 10, 10, orange);
  ctx.restore();

  for (const x of [32, 438, 1168]) rect(x, x === 438 ? 96 : 0, 1, x === 438 ? 438 : 630);
  for (const y of [96, 534]) {
    rect(0, y, 1200, 1);
    for (const x of [32, 438, 1168]) {
      rect(x - 8, y, 17, 1, steel);
      rect(x, y - 8, 1, 17, steel);
    }
  }
  ctx.save();
  ctx.translate(65, 28);
  ctx.fillStyle = paper;
  ctx.fill(new Path2D("m20 1 18 10.3L20 21.6 2 11.3 20 1Zm0 5.6-8.2 4.7L20 16l8.2-4.7L20 6.6ZM2 15.4 17.6 24.4V39L2 30v-5.5l10.8 6.2v-3.6L2 20.9zM38 15.4 22.4 24.4V39L38 30v-5.5l-10.8 6.2v-3.6L38 20.9z"), "evenodd");
  ctx.restore();
  label("Kube After Dark", 121, 59, font(32), paper);
  const state = "KUBERNETES  /  " + card.state.toUpperCase();
  label(state, 1134, 55, mono, paper, "right");
  rect(1110 - ctx.measureText(state).width, 43, 10, 10, orange);

  label(card.heading.toUpperCase(), 66, 153, mono, steel, "left", 339);
  label(card.points, 56, 277, font(card.points > 999 ? 112 : 153), paper, "left", card.maximum > 999 ? 206 : 236);
  label("/ " + card.maximum, 406, 271, '400 31px "Space Mono", monospace', steel, "right");
  const ratio = card.points / card.maximum;
  for (let i = 0; i < 60; i++) rect(66 + i * 5.7, 305, 2.6, 24, i < ratio * 60 ? paper : "#414148");
  rect(65 + Math.round(339 * ratio), 300, 4, 34, orange);
  card.stats.forEach(([name, value], i) => {
    const y = 353 + i * 55;
    rect(66, y, 339, 1);
    label(name, 66, y + 36, font(23), steel);
    label(value, 405, y + 36, mono, paper, "right");
  });
  rect(438, 466, 730, 1);
  rect(803, 466, 1, 68);
  card.totals.forEach(([name, value], i) => {
    label(name.toUpperCase(), 472 + i * 365, 507);
    label(value, 769 + i * 365, 507, mono, paper, "right");
  });
  const challenge = card.invite || text("Твоя очередь", "Your turn");
  label(challenge, 66, 594, font(33), paper);
  const x = 87 + ctx.measureText(challenge).width;
  ctx.beginPath();
  ctx.moveTo(x, 583);
  ctx.lineTo(x + 32, 583);
  ctx.moveTo(x + 20, 571);
  ctx.lineTo(x + 32, 583);
  ctx.lineTo(x + 20, 595);
  ctx.lineWidth = 3;
  ctx.strokeStyle = orange;
  ctx.stroke();
  const url = new URL(card.link);
  label(url.host + url.pathname, 1134, 590, '400 22px "Space Mono", monospace', paper, "right", 1070 - x);

  // Use integer pixels and four clear modules on each edge for phone cameras.
  const qr = kadQRCode(0, "M");
  qr.addData(card.link);
  qr.make();
  const count = qr.getModuleCount();
  const scale = Math.floor(234 / (count + 8));
  const side = (count + 8) * scale;
  const left = 1140 - side, top = 438 - side;
  rect(left - 5, top - 5, side + 10, side + 10, ink);
  rect(left, top, side, side, "#fff");
  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      if (qr.isDark(row, col)) rect(left + (col + 4) * scale, top + (row + 4) * scale, scale, scale, ink);
    }
  }
}

const cardPreview = $("#card-preview");
const cardImage = $("#card-image");
const cardDownload = $("#card-download");
const cardStatus = $("#card-status");
let activeCard;

cardPreview.onclose = () => {
  if (cardPreview.open) return;
  activeCard = null;
  if (cardDownload.hasAttribute("href")) URL.revokeObjectURL(cardDownload.href);
  cardDownload.removeAttribute("href");
  cardImage.removeAttribute("src");
};

$("#result-card").onclick = () => {
  const sheet = scoreSheet();
  const slot = winningSlot();
  const values = [sheet.count + "/" + sheet.items.length, pad(senior ? sheet.verifications : sheet.hints), pad(sheet.misses)];
  return previewCard({
    title: $("#result-card span").textContent, state: $("#result-state").textContent,
    heading: $("#score-heading").textContent, points: sheet.points, maximum: possible,
    stats: Array.from(all(".result-stats dt"), (dt, i) => [dt.textContent, values[i]]),
    totals: Array.from(all(".result-night"), group =>
      [group.querySelector(".result-caption span").textContent, group.querySelector(".subtotal").textContent]),
    art: terrainImages[slot.index].dataset.src, peak: slot.scene.peak,
    link: drillURL(slot.scene, slot.number),
    file: (senior ? "senior-" : summaryPreview ? "example-" : "") + sheet.points
  });
};

$("#result-victory").onclick = $("#pm-victory").onclick = () => {
  const slot = winningSlot();
  const shift = sessions.get(slot.id);
  if (summaryPreview || shift?.phase !== "done") return;
  const {scene, ticket, number, index} = slot;
  const title = text("Карточка победы", "Victory card") + " · " + ticket;
  const match = senior && withResult(newFriendSpec(slot), shift.score, shift.commandCount);
  return previewCard({
    title, state: senior ? "Senior DevOps" : text("Тренировка", "Practice"),
    heading: text("Инцидент закрыт", "Incident resolved"),
    points: shift.score, maximum: scoreCap, file: "win-" + slot.id,
    stats: [
      [text("Инцидент", "Incident"), ticket],
      senior ? [text("Команды", "Commands"), shift.commandCount == null ? "—" : pad(shift.commandCount)]
        : [text("Подсказки", "Hints"), pad(Number(shift.hint))],
      [text("Неверные правки", "Wrong fixes"), pad(shift.misses.size)]
    ],
    totals: [[text("Сервис", "Service"), scene.service], [text("Ночь", "Night"), pad(number)]],
    art: terrainImages[index].dataset.src, peak: scene.peak,
    link: match && match.points !== null ? friendURL(match, true) : drillURL(scene, number)
  });
};

function openInterviewCard(grades, verdict) {
  const title = text("Интервью", "Interview") + " · Senior DevOps";
  return previewCard({
    title, state: title, heading: verdict,
    points: grades.total, maximum: 100, file: "interview-" + grades.total,
    stats: [
      [text("Время", "Time"), interviewTime(interview.endedAt - interview.startedAt)],
      [text("Команды", "Commands"), pad(run.commandCount)],
      [text("Неверные правки", "Wrong fixes"), pad(run.misses.size)]
    ],
    totals: [
      [text("Практика", "Hands-on"), (grades.total - grades.discussion) + " / 60"],
      [text("Ответы", "Follow-up"), grades.discussion + " / 40"]
    ]
  });
}

function openDailyCard({day, points, commands, par, streak, misses}) {
  return previewCard({
    title: dailyLabel() + " · " + day, state: dailyLabel(), heading: text("Итог дня", "Daily score"),
    points, maximum: scoreCap, file: "daily-" + day,
    art: terrainImages[selected].dataset.src, peak: incidents[selected].peak,
    stats: [
      [text("Команды", "Commands"), pad(commands)],
      [text("Неверные правки", "Wrong fixes"), pad(misses)],
      daily.archive ? [text("Цель", "Target"), pad(par)] : [text("Дней подряд", "Streak in days"), pad(streak)]
    ],
    totals: [
      ["UTC", day],
      [commands <= par ? text("Цель достигнута", "Target met") : text("Сверх цели", "Over target"), commands + " / " + par]
    ]
  });
}

function openFriendCard(spec, points, commands) {
  const {scene, ticket, index, number} = slotById(spec.id);
  const title = text("Вызов другу", "Challenge a Friend") + " · " + ticket;
  const reply = friendReply();
  const comparison = spec.points === null ? [
    [text("Цель по командам", "Command target"), pad(spec.par)],
    [text("Неверные правки", "Wrong fixes"), pad((scoring.maximum - points) / scoring.mistake)]
  ] : [
    [text("Баллы друга", "Friend’s score"), spec.points + " / " + scoring.maximum],
    [text("Команды друга", "Friend’s commands"), pad(spec.par)]
  ];
  return previewCard({
    title, state: title, heading: friendVerdict(spec, points, commands),
    points, maximum: scoring.maximum, file: "friend-" + spec.id + "-" + spec.day,
    stats: [[text("Мои команды", "My commands"), pad(commands)], ...comparison],
    totals: [["UTC", spec.day], [scene.service, text("Ночь ", "Night ") + pad(number)]],
    art: terrainImages[index].dataset.src, peak: scene.peak,
    invite: reply.round && reply.points === null ? rematchLabel(reply) : "",
    prompt: replyPrompt(reply), link: friendURL(reply)
  });
}

const cardShare = $("#card-share");
const cardCopy = $("#card-copy");
const cardFeedback = $("#card-feedback");
const cardManual = $("#card-manual");

async function copyCard(card) {
  const message = card.message + "\n" + card.link;
  try {
    await navigator.clipboard.writeText(message);
    if (activeCard === card) cardFeedback.textContent = text("Результат и ссылка скопированы.", "Result and link copied.");
  } catch {
    if (activeCard !== card) return;
    cardManual.value = message;
    cardManual.hidden = false;
    cardManual.focus();
    cardManual.select();
    cardFeedback.textContent = text("Скопируй текст вручную.", "Copy the selected text.");
  }
}

cardCopy.onclick = () => copyCard(activeCard);
cardShare.onclick = async () => {
  const card = activeCard;
  const data = {title: "Kube After Dark", text: card.message, url: card.link};
  try {
    if (card.png && navigator.canShare?.({...data, files: [card.png]})) data.files = [card.png];
    await navigator.share(data);
  } catch (error) {
    if (error.name !== "AbortError" && activeCard === card) return copyCard(card);
  }
};

async function previewCard(card) {
  card.link ||= drillURL();
  const caption = card.title.includes(card.state) ? card.title : card.title + " · " + card.state;
  card.message = ["Kube After Dark", caption, card.heading, card.points + "/" + card.maximum].join(" · ") +
    "\n" + card.stats.map(row => row.join(" ")).join(" · ");
  if (card.prompt) card.message += "\n" + card.prompt;
  cardFeedback.textContent = "";
  cardManual.hidden = true;
  cardManual.value = "";
  cardManual.setAttribute("aria-label", text("Результат и ссылка", "Result and link"));
  cardCopy.textContent = text("Скопировать", "Copy result");
  cardShare.textContent = text("Поделиться", "Share");
  cardShare.hidden = typeof navigator.share !== "function";
  cardShare.disabled = true;
  activeCard = card;
  $("#card-title").textContent = card.title;
  $("#card-download span").textContent = text("Скачать PNG", "Download PNG");
  cardDownload.hidden = cardImage.hidden = true;
  cardStatus.hidden = false;
  cardStatus.textContent = text("Готовим карточку…", "Preparing card…");
  cardPreview.showModal();
  try {
    let image = null;
    if (card.art && location.protocol !== "file:") {
      image = new Image();
      image.src = card.art;
      await image.decode().catch(() => { image = null; });
    }
    await document.fonts?.ready;
    if (activeCard !== card || !cardPreview.open) return;
    const canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 630;
    drawScorecard(canvas.getContext("2d"), card, image);
    const png = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
    if (!png) throw new Error("PNG");
    if (activeCard !== card || !cardPreview.open) return;
    cardDownload.download = "kube-after-dark-" + card.file + "-" + language + ".png";
    cardDownload.href = cardImage.src = URL.createObjectURL(png);
    if (!cardShare.hidden && typeof File === "function") {
      card.png = new File([png], cardDownload.download, {type: png.type});
    }
    cardImage.alt = [card.state, card.heading, card.points + "/" + card.maximum,
      ...card.stats.concat(card.totals).map(row => row.join(" "))
    ].join(" · ");
    cardStatus.hidden = true;
    cardImage.hidden = cardDownload.hidden = false;
  } catch {
    if (activeCard !== card) return;
    cardStatus.textContent = text("PNG недоступен. Можно отправить текст и ссылку.", "PNG unavailable. You can share the text and link.");
  } finally {
    if (activeCard === card) cardShare.disabled = false;
  }
}
