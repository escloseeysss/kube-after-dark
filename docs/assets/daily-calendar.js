"use strict";

const dailyCalendar = (() => {
  const interval = 86400000;
  const epoch = Date.UTC(2026, 0, 1);
  const expanded = "2026-12-20";
  const services = ["checkout", "worker", "rollout", "ledger"];
  const mod = (value, n) => ((value % n) + n) % n;
  const day = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);
  const next = (now = Date.now()) => (Math.floor(now / interval) + 1) * interval;

  const versionFor = date => date >= expanded ? "2" : "1";

  function sharedDay(value, version = versionFor(value)) {
    if (version !== "1" && version !== versionFor(value)) return "";
    if (!/^\d{4}-\d\d-\d\d$/.test(value) || value > day()) return "";
    const time = Date.parse(value);
    return Number.isFinite(time) && day(time) === value ? value : "";
  }

  function assignment(date, version = versionFor(date)) {
    if (version === "2") {
      const index = (Date.parse(date) - Date.parse(expanded)) / interval;
      const block = Math.floor(index / 8);
      const service = (index + block + 3) % 4;
      const half = index % 8 < 4 ? 1 : 2;
      const night = (block >> service) & 1 ? 3 - half : half;
      return {id: services[service] + "-" + night, par: 7 + (index + 2 * block + 1) % 4};
    }
    // Keep every previously shared v1 incident and target reproducible.
    const index = (Date.parse(date) - epoch) / interval;
    const block = Math.floor(index / 6);
    const slot = mod(index, 6);
    // Rotate the first service each block. Both orders end two places past it.
    const order = block % 2 ? [0, 2, 1, 0, 1, 2] : [0, 1, 2, 0, 1, 2];
    const service = mod(block + order[slot], 3);
    const half = slot < 3 ? 1 : 2;
    const night = (block >> service) & 1 ? 3 - half : half;
    return {id: services[service] + "-" + night, par: 7 + mod(index + block, 4)};
  }

  function stats(today, completed) {
    const end = Date.parse(today);
    const dates = new Set();
    for (const date of Array.isArray(completed) ? completed : []) {
      if (typeof date !== "string" || date.length !== 10) continue;
      const time = Date.parse(date);
      if (time <= end && day(time) === date) dates.add(time);
    }
    let streak = 0, best = 0, previous;
    for (const time of [...dates].sort((a, b) => a - b)) {
      streak = previous === time - interval ? streak + 1 : 1;
      best = Math.max(best, streak);
      previous = time;
    }
    if (previous < end - interval) streak = 0;
    const week = Array.from({length: 7}, (_, i) => {
      const time = end - (6 - i) * interval;
      return {day: day(time), done: dates.has(time)};
    });
    return {streak, best, total: dates.size, week};
  }

  return {day, next, versionFor, sharedDay, assignment, stats};
})();
