"use strict";

// Static entry pages expose the incident to link previews before opening the game.
const target = new URL(document.querySelector("a").href);
if (target.protocol === "file:") target.pathname += "index.html";
const mode = target.searchParams.get("mode");
const params = new URLSearchParams(location.search);
const pair = document.location.pathname.match(/\/(?:duel|handoff)\/([a-z0-9]+)\/(?:index\.html)?$/)?.[1];

if (mode === "friend" || mode === "handoff") {
  const wrongMode = params.has("mode") && (params.getAll("mode").length !== 1 || params.get("mode") !== mode);
  const wrongPair = pair && ![pair + "-1", pair + "-2"].includes(params.get("case"));
  if (wrongMode || wrongPair) {
    target.searchParams.set("case", "");
  } else if (mode === "handoff") {
    // Leave duplicate fields and note validation to the strict handoff parser.
    for (const [key, value] of params) if (key !== "mode") target.searchParams.append(key, value);
  } else {
    for (const key of ["v", "case", "day", "par", "points", "round", "lang"]) {
      for (const value of params.getAll(key)) target.searchParams.append(key, value);
    }
  }
} else {
  for (const key of mode === "daily" ? ["lang", "day", "v"] : ["lang"]) {
    for (const value of params.getAll(key)) target.searchParams.append(key, value);
  }
  if (!mode) {
    if (params.get("mode") === "senior") target.searchParams.set("mode", "senior");
    if (location.hash === target.hash.replace(/-1$/, "-2")) target.hash = location.hash;
  }
}
location.replace(target.href);
