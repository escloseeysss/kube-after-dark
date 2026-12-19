"use strict";

// The four static entry pages give link unfurlers metadata before the app opens.
const target = new URL(document.querySelector("a").href);
if (target.protocol === "file:") target.pathname += "index.html";
const mode = target.searchParams.get("mode");
const params = new URLSearchParams(location.search);
const supported = mode === "friend" ? ["v", "case", "day", "par", "points", "lang"] :
  mode === "daily" ? ["lang", "day", "v"] : ["lang"];
for (const key of supported) {
  for (const value of params.getAll(key)) target.searchParams.append(key, value);
}
if (!mode) {
  if (params.get("mode") === "senior") target.searchParams.set("mode", "senior");
  if (location.hash === "#ledger-2") target.hash = location.hash;
}
location.replace(target.href);
