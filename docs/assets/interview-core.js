"use strict";

const interviewCore = (() => {
  const duration = 15 * 60 * 1000;
  const validOption = n => Number.isInteger(n) && n >= 0 && n < 3;

  function start(ids, previousId = "", now = Date.now(), random = Math.random) {
    const candidates = ids.filter(id => id !== previousId);
    if (!candidates.length) throw new RangeError("No interview incidents available");
    const id = candidates[Math.floor(random() * candidates.length)];
    const optionOrder = [shuffledOrder(3, random), shuffledOrder(3, random)];
    return {id, startedAt: now, answers: [], endedAt: null, reason: null, optionOrder};
  }

  function remaining(state, now = Date.now()) {
    const elapsed = (state.endedAt ?? now) - state.startedAt;
    return Math.max(0, duration - Math.max(0, elapsed));
  }

  function end(state, reason, time) {
    state.reason = reason;
    state.endedAt = time;
    return true;
  }

  function expire(state, now = Date.now()) {
    const deadline = state.startedAt + duration;
    return state.endedAt === null && now >= deadline && end(state, "timeout", deadline);
  }

  function finish(state, now = Date.now()) {
    if (state.endedAt !== null || expire(state, now) || now < state.startedAt) return false;
    return end(state, "stopped", now);
  }

  function answer(state, option, now = Date.now()) {
    if (state.endedAt !== null || expire(state, now) || now < state.startedAt) return false;
    if (!validOption(option) || state.answers.length >= 2) return false;
    state.answers.push(option);
    if (state.answers.length === 2) end(state, "complete", now);
    return true;
  }

  function restore(raw, ids, now = Date.now()) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    const {id, startedAt, answers, endedAt, reason} = raw;
    if (!ids.includes(id) || !Number.isSafeInteger(startedAt) || startedAt < 0 || startedAt > now ||
        !Array.isArray(answers) || answers.length > 2 || ![...answers].every(validOption)) return null;
    const deadline = startedAt + duration;
    if ((answers.length === 2) !== (reason === "complete")) return null;
    if (reason === null) {
      if (endedAt !== null) return null;
    } else {
      if (!["stopped", "timeout", "complete"].includes(reason) ||
          !Number.isSafeInteger(endedAt) || endedAt < startedAt || endedAt > now) return null;
      if (reason === "timeout" ? endedAt !== deadline : endedAt >= deadline) return null;
    }
    const state = {id, startedAt, answers: [...answers], endedAt, reason};
    if (raw.optionOrder !== undefined) {
      const order = raw.optionOrder;
      if (!Array.isArray(order) || order.length !== 2 ||
          !validOrder(order[0], 3) || !validOrder(order[1], 3)) return null;
      state.optionOrder = order.map(indices => [...indices]);
    }
    expire(state, now);
    return state;
  }

  function score(state, shift, questions) {
    const diagnosis = 10 * shift.clues;
    const change = shift.change ? Math.max(0, 20 - 5 * shift.misses.size) : 0;
    const verification = 10 * shift.proofs.length;
    const discussion = 20 * state.answers.filter((answer, i) => answer === questions[i].correct).length;
    const total = diagnosis + change + verification + discussion;
    const passed = shift.phase === "done" && state.answers.length === 2 && total >= 80;
    return {diagnosis, change, verification, discussion, total, passed};
  }

  return {duration, start, remaining, expire, finish, answer, restore, score};
})();
