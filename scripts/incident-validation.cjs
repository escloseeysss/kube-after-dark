const assert = require("node:assert/strict");

const hosts = ["kubernetes.io", "cert-manager.io", "argo-cd.readthedocs.io", "prometheus.io", "developer.hashicorp.com"];

function validateDocs(url, path) {
  const match = typeof url === "string" && /^https:\/\/([a-z0-9.-]+)\/[A-Za-z0-9._~/#-]+$/.exec(url);
  assert(match && hosts.includes(match[1]), path + " — expected an HTTPS URL with a path on " + hosts.join(", "));
}

function length(value, path, max) {
  assert(value.length <= max, path + " — expected at most " + max + " characters, got " + value.length);
}

function translations(item, path, limits) {
  for (const [key, max] of Object.entries(limits)) {
    for (const lang of ["en", "ru"]) {
      const value = item[key][lang];
      const field = path + "." + key + "." + lang;
      length(value, field, max);
      if (["clue", "impact", "cause", "fix", "decoy"].includes(key)) {
        const letters = lang === "en" ? /[a-z]/i : /[а-яё]/i;
        assert(letters.test(value) && value === value.trim(),
          field + " — expected translated interview text without leading or trailing whitespace");
      }
    }
  }
}

function terminal(value, path, min, max) {
  const lines = value.split("\n");
  assert(lines.length >= min && lines.length <= max, path + " — expected " + min + "–" + max + " lines");
  lines.forEach((line, i) => length(line, path + " line " + (i + 1), 76));
}

function validatePresentation(data, file) {
  translations(data, file, {title:38, alert:145, decoy:89, feedback:125, scale:125});
  for (const lang of ["en", "ru"]) {
    assert(data.feedback[lang] !== data.scale[lang], file + ".feedback." + lang + " — distinguish the decoy from scaling");
  }
  // The probe adds a header and a PASS/FAIL line.
  for (const key of ["fail", "pass"]) terminal(data[key], file + "." + key, 1, 8);
  for (const [i, night] of data.nights.entries()) {
    const path = file + ".nights[" + i + "]";
    const other = data.nights[1 - i];
    translations(night, path, {label:23, fix:89, clue:105, impact:105, hint:105, cause:200, prevent:139});
    length(night.cmd, path + ".cmd", 64);
    const helm = "helm upgrade " + data.id + " ./chart --reuse-values --set " + night.key + "=" + night.desired;
    length(helm, path + ".key", 160);
    length(night.log, path + ".log", 76 - "00:00:00 ERROR ".length);
    for (const line of night.recoveryLog.split("\n")) {
      assert(/^\S/.test(line) && !/probe=|(?:^| )ERROR /.test(line),
        path + ".recoveryLog — use a service recovery event without indentation, errors or probe output");
    }
    for (const key of ["healthy", "fault"]) terminal(night[key].trimEnd(), path + "." + key, 2, 10);
    if (night.after != null) terminal(night.after.trimEnd(), path + ".after", 1, 10);

    for (const lang of ["en", "ru"]) {
      const prefix = (lang === "en" ? "Already set to " : "Уже задано ") + other.desired + ". ";
      length(night.impact[lang], path + ".impact." + lang, 125 - prefix.length);
      assert(night.cause[lang] !== other.cause[lang], path + ".cause." + lang + " — distinguish the two causes");
      assert(night.fix[lang] !== other.fix[lang] && night.fix[lang] !== data.decoy[lang],
        path + ".fix." + lang + " — use distinct fixes and a different decoy");
      // The generated interview uses both clues and one impact as choices.
      assert(new Set([night.clue[lang], other.clue[lang], night.impact[lang]]).size === 3,
        path + ".impact." + lang + " — both clues and this impact must be distinct");
    }
  }
}

module.exports = {validateDocs, validatePresentation};
