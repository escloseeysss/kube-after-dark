"use strict";

const friendLink = (() => {
  const version = "1";
  const fields = ["mode", "v", "case", "day", "par", "points", "lang", "round"];
  const validRound = value => typeof value === "string" && /^[a-f0-9]{12}$/.test(value);
  const perfect = spec => spec.points === 100 && spec.par === 5;

  function parse(url) {
    const query = url.searchParams;
    if (fields.some(name => query.getAll(name).length > 1)) return null;
    if (query.get("mode") !== "friend" || query.get("v") !== version) return null;
    if (query.has("lang") && !["ru", "en"].includes(query.get("lang"))) return null;
    const id = query.get("case");
    const day = dailyCalendar.sharedDay(query.get("day"), version);
    const target = query.get("par");
    if (!day || !slotById(id) || !/^[1-9]\d{0,3}$/.test(target)) return null;
    const par = Number(target);
    const score = query.get("points");
    if (score !== null && !["60", "80", "100"].includes(score)) return null;
    const points = score === null ? null : Number(score);
    // Two clues, one change, two checks and one command per distinct wrong fix.
    if (par < 5 + (100 - (points ?? 100)) / 20) return null;
    const round = query.get("round");
    if (round !== null && !validRound(round)) return null;
    return round ? {id, day, par, points, round} : {id, day, par, points};
  }

  function url(base, {id, day, par, points, round}, lang) {
    const link = new URL(base);
    link.username = link.password = link.hash = "";
    link.search = new URLSearchParams({mode: "friend", v: version, case: id, day, par});
    if (points != null) link.searchParams.set("points", points);
    if (round) link.searchParams.set("round", round);
    if (lang === "ru" || lang === "en") link.searchParams.set("lang", lang);
    return link;
  }

  function key({id, day, par, points, round}) {
    const base = ["v" + version, day, id, par, points ?? "-"].join(":");
    return round ? base + ":" + round : base;
  }

  function outcome(spec, points, commands) {
    if (spec.points == null) return commands <= spec.par ? "met" : "over";
    const lead = points - spec.points || spec.par - commands;
    return lead > 0 ? "win" : lead < 0 ? "loss" : "draw";
  }

  return {parse, url, key, outcome, validRound, perfect};
})();
