// Normalize spellings only. The case menu is the entire command set.
function diagnosticKey(pair, raw) {
  if (typeof raw !== "string" || /[^a-zA-Z0-9._,=:/ \t-]/.test(raw)) return null;
  const words = raw.trim().split(/[ \t]+/);
  if (words[0] === "kubectl" || words[0] === "k") words.shift();

  const args = [];
  let scoped = false;
  for (let i = 0; i < words.length; i++) {
    const flag = words[i].match(/^(?:-n|--namespace)(?:=(.*))?$/);
    if (!flag) {
      args.push(words[i]);
      continue;
    }
    const namespace = flag[1] ?? words[++i];
    if (scoped || namespace !== pair.namespace) return null;
    scoped = true;
  }

  const command = args.join(" ")
    .replace(/ --selector(?=[ =])/, " -l")
    .replace(/ --label-columns(?=[ =])/, " -L")
    .replace(/ --output(?=[ =])/, " -o")
    .replace(/ -oyaml$/, " -o yaml")
    .replace(/ (--tail|--for|--types|-l|-L|-o)=/g, " $1 ")
    .replace(/ -p$/, " --previous")
    .replace(/^logs (?:po|pods?)\//, "logs ");

  // A resource alias must never rewrite a name, selector or flag value.
  const aliases = {
    po: "pod", pods: "pod", service: "svc", services: "svc",
    deployment: "deploy", deployments: "deploy",
    replicaset: "rs", replicasets: "rs", no: "node", nodes: "node"
  };
  return command.replace(
    /^(get|describe|top|logs|events --for) ([a-z]+)(?= |\/|$)\/?/,
    (match, verb, kind) => {
      if (verb === "logs" && !match.endsWith("/")) return match;
      const resource = Object.hasOwn(aliases, kind) ? aliases[kind] : kind;
      return verb + " " + resource + (match.endsWith("/") ? " " : "");
    }
  );
}

function lookupCommand(pair, raw) {
  const key = diagnosticKey(pair, raw);
  if (!key) return -1;
  const keys = pair.commands.map(({cmd}) => diagnosticKey(pair, cmd));
  const exact = keys.indexOf(key);
  if (exact !== -1) return keys.lastIndexOf(key) === exact ? exact : -1;
  if (!key.startsWith("logs ")) return -1;
  const matches = keys.flatMap((cmd, i) => cmd?.replace(/ --tail \d+$/, "") === key ? [i] : []);
  return matches.length === 1 ? matches[0] : -1;
}

function completeCommand(pair, raw) {
  const prefix = typeof raw === "string" && "kubectl".startsWith(raw.trim())
    ? "" : diagnosticKey(pair, raw);
  if (prefix === null) return [];
  return pair.commands
    .filter(({cmd}) => diagnosticKey(pair, cmd)?.startsWith(prefix))
    .map(({cmd}) => "kubectl " + cmd);
}
