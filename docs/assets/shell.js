// Only compare input with spellings of recorded diagnostics. No shell or API calls.
function diagnosticInput(pair, raw, completing = false) {
  if (typeof raw !== "string" || /[^a-zA-Z0-9._,=:/ \t-]/.test(raw)) return null;
  const words = raw.trim().split(/[ \t]+/);
  if (completing && words.length === 1 && "kubectl".startsWith(words[0])) return "";
  if (words[0] === "kubectl" || words[0] === "k") words.shift();

  const args = [];
  let scoped = false;
  for (let i = 0; i < words.length; i++) {
    if (words[i] === "--") {
      args.push(...words.slice(i));
      break;
    }
    const flag = words[i].match(/^(?:--namespace(?:=(.*))?|-n(?:=?(.+))?)$/);
    if (!flag) {
      args.push(words[i]);
      continue;
    }
    const namespace = flag[1] ?? flag[2] ?? words[++i];
    if (scoped || !namespace || namespace !== pair.namespace) return null;
    scoped = true;
  }
  return args.join(" ");
}

function diagnosticForms(pair, cmd) {
  const resources = {
    pods: ["po", "pod", "pods"], pod: ["po", "pod", "pods"],
    svc: ["svc", "service", "services"],
    application: ["application", "applications", "application.argoproj.io", "applications.argoproj.io"],
    endpointslices: ["endpointslice", "endpointslices", "endpointslice.discovery.k8s.io", "endpointslices.discovery.k8s.io"],
    netpol: ["netpol", "networkpolicy", "networkpolicies"],
    deploy: ["deploy", "deployment", "deployments"],
    rs: ["rs", "replicaset", "replicasets"],
    nodes: ["no", "node", "nodes"]
  };
  if (cmd.startsWith("exec deploy/")) {
    return resources.deploy.map(name => cmd.replace("exec deploy/", "exec " + name + "/"));
  }
  const [base, flag, extra] = cmd.split(/ (?=-)/);
  if (extra) return [cmd];
  const [verb, kind, name] = base.split(/[ /]/);

  // Each recorded diagnostic has at most one non-namespace option.
  const key = flag?.split(/[ =]/, 1)[0];
  const value = flag?.slice(key.length + 1);
  const values = (keys, value) => keys.flatMap(key => [key + "=" + value, key + " " + value]);
  if (verb === "events") {
    if (!flag) return [cmd];
    const targets = key === "--for" && value.startsWith("pod/")
      ? resources.pod.map(alias => alias + value.slice(3)) : [value];
    return targets.flatMap(target => values([key], target)).map(option => verb + " " + option);
  }

  let targets;
  if (verb === "logs" && !name) {
    targets = [kind, ...resources.pod.map(alias => alias + "/" + kind)];
  } else {
    targets = (resources[kind] ?? [kind]).flatMap(alias => {
      if (!name) return [alias];
      const ref = alias + "/" + name;
      return verb === "logs" ? [ref] : [ref, alias + " " + name];
    });
  }
  if (!flag) return targets.map(target => verb + " " + target);

  let options = [flag];
  if (key === "--tail") options = values([key], value);
  if (key === "--previous") options.push("-p", "-p=true", "--previous=true");
  if (["-o", "-L", "-l"].includes(key)) {
    const long = {"-o": "--output", "-L": "--label-columns", "-l": "--selector"};
    options = [key + value, ...values([key, long[key]], value)];
    // Both formats reveal the same label and count as one check.
    if (pair.id === "checkout" && flag === "-L app") options.push("--show-labels", "--show-labels=true");
  }
  return targets.flatMap(target => options.flatMap(option => {
    const forms = [`${verb} ${target} ${option}`, `${verb} ${option} ${target}`];
    if (target.includes(" ")) forms.push(verb + " " + target.replace(" ", " " + option + " "));
    return forms;
  }));
}

function diagnosticOutput(night, check, command) {
  if (night.allLabels && command.includes("--show-labels")) return night.allLabels;
  return night.outputs[check];
}

function lookupCommand(pair, raw) {
  const input = diagnosticInput(pair, raw);
  if (!input) return -1;
  const exact = [];
  const abbreviated = [];
  pair.commands.forEach(({cmd}, index) => {
    const forms = diagnosticForms(pair, cmd);
    if (forms.includes(input)) exact.push(index);
    if (input.startsWith("logs ") && forms.some(form => form.startsWith(input + " --tail="))) {
      abbreviated.push(index);
    }
  });
  const matches = exact.length ? exact : abbreviated;
  return matches.length === 1 ? matches[0] : -1;
}

function completeCommand(pair, raw, commands = pair.commands) {
  const prefix = diagnosticInput(pair, raw, true);
  if (prefix === null) return [];
  return commands
    .filter(({cmd}) => diagnosticForms(pair, cmd).some(form => form.startsWith(prefix)))
    .map(({cmd}) => cmd === "get pods -L app" && prefix.includes("--show")
      ? "kubectl get pods --show-labels" : "kubectl " + cmd);
}
