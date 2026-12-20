"use strict";

function clusterGuide(pair) {
  if (pair.extra) {
    const usage = "kubectl (k) · -n " + pair.namespace + "\n" + pair.commands.map(c => c.cmd).join("\n");
    return {ru: usage, en: usage};
  }
  const resources = {
    checkout: "deploy/checkout · deploy/gateway · svc/checkout · ep",
    worker: "deploy/worker · svc/rabbit · app=worker|rabbit",
    rollout: "deploy/rates · rs · quota · nodes",
    ledger: "deploy/ledger · svc/postgres · ep"
  };
  const syntax = [
    "kubectl (k) · -n " + pair.namespace,
    "get pods [-o wide] [--show-labels] [-l app=…]",
    "get deploy | svc | rs | nodes · events",
    "describe TYPE/NAME · logs POD|deploy/NAME [-p] [--tail=N]",
    "rollout status deploy/NAME · " + resources[pair.id]
  ];
  if (pair.id !== "worker") syntax.push("get " + (pair.id === "checkout" ? "svc" : "deploy") + " NAME -o yaml");
  if (pair.id === "checkout" || pair.id === "ledger") {
    syntax.push("get endpointslices -l kubernetes.io/service-name=" + (pair.id === "checkout" ? "checkout" : "postgres"));
  }
  if (pair.id === "ledger") syntax.push(
    "get netpol [NAME] [-o yaml] · describe netpol ledger-egress",
    "exec deploy/ledger -- printenv PGHOST",
    "exec deploy/ledger -- nslookup HOST",
    "exec deploy/ledger -- pg_isready"
  );
  const commands = syntax.join("\n");
  return {ru: "Диагностика в пространстве имён " + pair.namespace + "\n" + commands,
    en: "Diagnostics in namespace " + pair.namespace + "\n" + commands};
}

const replicaIPs = ["10.2.1.7", "10.2.2.8", "10.2.3.9"];

function endpointList(command, namespace, services, result) {
  const ep = command.match(/^get ep(?: ([\w-]+))?$/);
  const selector = / (?:-l[ =]?|--selector[ =])kubernetes\.io\/service-name=([a-z0-9-]+)(?= |$)/;
  if (!ep && !/^get endpointslices?(?:\.discovery\.k8s\.io)?$/i.test(command.replace(selector, ""))) return null;
  const target = ep ? ep[1] : command.match(selector)?.[1];
  const listed = services.filter(s => !target || s.name === target);
  if (!listed.length) return ep ? null : result("No resources found in " + namespace + " namespace.");
  const header = ep ? "NAME       ENDPOINTS" : "NAME              ADDRESSTYPE   PORTS     ENDPOINTS                      AGE";
  const rows = listed.map(({name, ips, port, suffix, age}) => {
    if (ep) return name.padEnd(11) + (ips.map(ip => ip + ":" + port).join(",") || "<none>");
    return (name + "-" + suffix).padEnd(18) + "IPv4          " + (ips.length ? String(port) : "<unset>").padEnd(10) +
      (ips.join(",") || "<none>").padEnd(31) + age;
  });
  return result([header, ...rows].join("\n"), listed.find(s => s.check !== undefined)?.check);
}

// Namespace validation and the recorded commands are shared with the guided terminal.
function clusterCommand(shift, raw) {
  const {pair, night, index, phase} = shift;
  if (typeof raw !== "string" || raw.length > 160) return null;
  const input = diagnosticInput(pair, raw);
  if (!input) return null;
  const fixed = phase === "verify" || phase === "done";
  const check = lookupCommand(pair, raw);
  if (!fixed && check !== -1) return {output: diagnosticOutput(night, check, raw), check};
  const {id, namespace} = pair;
  const service = id === "rollout" ? "rates" : id;
  const {outputs, recovered, verify} = night;
  const result = (output, slot) => slot === undefined ? {output} : {output, check: slot};
  const verified = output => result(output, fixed ? verify : undefined);
  if (fixed && check === verify) return verified(recovered);
  if (pair.extra) {
    if (check === 1 || check === 2) return result(pair.extra.after[check - 1]);
    if (check === 3) return workloadLogs(shift, id, {});
    if (check !== -1) return result(outputs[check]);
    const tail = input.match(/^logs (?:deploy|deployment|deployments)\/([\w-]+) --tail[= ](\d{1,3})$/);
    if (tail && tail[1] === id && Number(tail[2]) === 0) return result("(no matching lines)");
    if (tail && tail[1] === id) return workloadLogs(shift, id, {tail: Number(tail[2])});
    const pods = input.match(/^get (?:pods|po|pod) (-o wide|--show-labels)$/);
    if (pods) {
      const wide = pods[1] === "-o wide";
      return result(outputs[0].split("\n").map((row, n) => row + "   " +
        (wide ? (n ? "10.2.1." + n + "   node-" + n : "IP         NODE") : n ? "app=" + id : "LABELS")).join("\n"), 0);
    }
    return null;
  }
  const app = id === "checkout" && index ? "checkout-api" : service;
  const nodes = id === "rollout" && index && !fixed ? 3 : 4;
  const podList = outputs[pair.commands.findIndex(c => c.cmd === "get pods")].split("\n");
  const brokers = podList.filter(row => row.startsWith("rabbit-"));
  let pods = podList;
  if (fixed && id === "worker") pods = [...recovered.split("\n"), ...brokers];
  if (fixed && id === "rollout") {
    pods = podList.slice(0, 4).map(row => row.replace("6866964589", "758f89b698").replace("21d", "3m"));
  }
  if (fixed && id === "ledger") {
    // Changing PGHOST rolls the pods. A policy update leaves the pod template alone.
    pods = podList.map(row => index ? row.replace("5m", "7m") : row.replace("67c957b69b", "7fcd795bfc").replace("5m", "1m"));
  }
  const podNames = pods.slice(1).map(row => row.split(" ")[0]);
  const label = name => name.startsWith(service + "-") ? app : name.split("-")[0];
  const aliases = {
    po: "pods", pod: "pods", service: "svc", services: "svc", deployment: "deploy",
    deployments: "deploy", replicaset: "rs", replicasets: "rs", no: "nodes", node: "nodes",
    endpoints: "ep", resourcequota: "quota", resourcequotas: "quota", ev: "events", event: "events",
    networkpolicy: "netpol", networkpolicies: "netpol"
  };
  const normalized = input.replace(/^get ((?:-o[ =]?|--output[ =])wide) (po|pods?)\b/, "get $2 $1")
    .replace(/^(get|describe|top|rollout status) (\w+)\b/, (_, verb, kind) => verb + " " + (aliases[kind] || kind))
    .replace(/^(get|describe|rollout status) (\w+)\//, "$1 $2 ");

  if (normalized.startsWith("get pods ") || normalized === "get pods") {
    const flags = normalized.slice(8);
    const wide = / (?:-o[ =]?|--output[ =])wide\b/;
    const labels = / (?:--show-labels(?:=true)?|(?:-L[ =]?|--label-columns[ =])app)\b/;
    const selector = / (?:-l[ =]?|--selector[ =])app=([\w-]+)/;
    const selectedApp = flags.match(selector)?.[1];
    const name = flags.replace(wide, "").replace(labels, "").replace(selector, "").trim();
    if (name && (!podNames.includes(name) || selectedApp)) return null;
    const listed = podNames.filter(p => (!name || name === p) && (!selectedApp || selectedApp === label(p)));
    if (!listed.length) return result("No resources found in " + namespace + " namespace.");
    const rows = [pods[0], ...listed.map(p => pods[podNames.indexOf(p) + 1])];
    const width = Math.max(...rows.map(row => row.length)) + 3;
    const heading = flags.includes("--show-labels") ? "LABELS" : "APP";
    const output = rows.map((line, i) => {
      const pod = listed[i - 1];
      const j = podNames.indexOf(pod);
      if (wide.test(flags)) {
        const host = j % nodes;
        const address = "10.2." + (host + 1) + "." + (7 + j);
        const placement = line.includes("Pending") ? "<none>       <none>" :
          address.padEnd(13) + "worker-" + "abcd"[host];
        line = line.padEnd(width) + (i ? placement : "IP           NODE");
      }
      if (labels.test(flags)) line += "   " + (i ? (heading === "LABELS" ? "app=" : "") + label(pod) : heading);
      return line;
    }).join("\n");
    const allReplicas = listed.filter(p => label(p) === app).length === (id === "worker" ? 2 : 3);
    if (fixed && (id === "worker" || id === "rollout") && allReplicas) return verified(output);
    if (!fixed && id === "checkout" && labels.test(flags) && allReplicas) return result(output, 2);
    return result(output);
  }

  if (input.startsWith("logs ")) {
    const previous = / (?:-p|--previous)(?:=true)?(?= |$)/;
    const tail = / --tail[ =](\d{1,6})(?= |$)/;
    const count = Number(input.match(tail)?.[1] ?? Infinity);
    const target = input.replace(previous, "").replace(tail, "").slice(5);
    const deploy = target.match(/^(?:deploy|deployments?)\/(\S+)$/)?.[1];
    const pod = target.replace(/^(?:po|pods?)\//, "");
    if (deploy ? deploy !== service && !(id === "checkout" && deploy === "gateway")
      : !podNames.includes(pod)) return null;
    const workload = deploy || pod.split("-")[0];
    const past = previous.test(input);
    if (past && (workload !== "worker" || fixed)) return result("No previous terminated container for " + workload);
    if (!past && workload === "worker" && !fixed) return result("Container worker is waiting to start: CrashLoopBackOff");
    if (pod.endsWith("-r7cmz")) return result("Container rates is waiting to start: Pending");
    if (!count) return result("");
    return workloadLogs(shift, workload, {tail: count});
  }

  const event = input.match(/^(?:get (?:events?|ev)(?: --sort-by[ =]\.(?:metadata.creationTimestamp|lastTimestamp))?|events(?: --types[ =]Warning| --for[ =](?:po|pods?)\/([\w-]+))?)$/);
  if (event) {
    const pod = event[1];
    if (pod && !podNames.includes(pod)) return null;
    if (id === "ledger") {
      if (pod || input.includes("--types")) return result("No events found.");
      if (!fixed) return result(outputs[6], 6);
      return result(index
        ? "1m Normal PolicyUpdated NetworkPolicy/ledger-egress\n   policy-controller: Applied egress rules from revision 18"
        : "1m Normal ScalingReplicaSet Deployment/ledger\n   deployment-controller: Scaled up ledger-7fcd795bfc to 3");
    }
    if (fixed || id === "checkout" || pod?.startsWith("rabbit-")) return result("No events found.");
    if (id === "rollout") {
      if (pod && !pod.endsWith("-r7cmz")) return result("No events found.");
      return result(outputs[2], 2);
    }
    return result(outputs[4].replaceAll(podNames[0], pod || podNames[0]), 4);
  }

  const describe = normalized.match(/^describe pods(?: ([\w-]+))?$/);
  if (describe) {
    const name = describe[1] || podNames[0];
    if (!podNames.includes(name)) return null;
    const head = "Name:       " + name + "\nNamespace:  " + namespace + "\nLabels:     app=" + label(name) + "\n";
    if (id === "worker" && !fixed && name.startsWith("worker-")) return result(head + outputs[1], 1);
    if (name.endsWith("-r7cmz")) return result(head + "Status:     Pending\nEvents:\n" + outputs[2], 2);
    return result(head + "Status:     Running");
  }

  if (normalized === "get nodes") {
    return result(["NAME       STATUS   ROLES    AGE",
      ...Array.from("abcd".slice(0, nodes), c => "worker-" + c + "   Ready    worker   " +
        (c === "d" && id === "rollout" && fixed && index ? "3m" : "30d"))].join("\n"));
  }
  if (normalized === "get deploy" || normalized === "get deploy " + service ||
      (id === "checkout" && normalized === "get deploy gateway")) {
    let rows = "NAME       READY   UP-TO-DATE   AVAILABLE\n";
    if (id === "checkout") {
      if (!normalized.endsWith("gateway")) rows += "checkout   3/3     3            3";
      if (normalized === "get deploy") rows += "\n";
      if (!normalized.endsWith("checkout")) rows += "gateway    1/1     1            1";
    }
    if (id === "worker") rows += fixed ? "worker     2/2     2            2" : "worker     0/2     2            0";
    if (id === "rollout") rows += "rates      3/3     " + (fixed ? 3 : index) + "            3";
    if (id === "ledger") return result(rows + "ledger     3/3     3            3");
    return fixed && id !== "checkout" ? verified(rows) : result(rows);
  }
  if (normalized === "rollout status deploy " + service) {
    if (!fixed && id === "rollout") return result('error: deployment "rates" exceeded its progress deadline');
    if (!fixed && id === "worker") return result('Waiting for deployment "worker": 0 of 2 updated replicas are available...');
    const status = 'deployment "' + service + '" successfully rolled out';
    return id === "worker" || id === "rollout" ? verified(status) : result(status);
  }
  if (normalized === "get rs" || normalized === "get rs -l app=" + app) {
    if (id === "rollout") return result(fixed ? recovered : outputs[1], 1);
    const replicaSets = new Set(podNames.filter(name => !/^(rabbit|postgres)-/.test(name)).map(p => p.slice(0, p.lastIndexOf("-"))));
    const rows = [...replicaSets].filter(rs => !normalized.includes("-l") || label(rs) === app).map(rs => {
      const count = podNames.filter(p => p.startsWith(rs + "-")).length;
      return rs.padEnd(23) + count + "         " + count + "         " + (id === "worker" && !fixed ? 0 : count);
    });
    return result(["NAME                   DESIRED   CURRENT   READY", ...rows].join("\n"));
  }
  if (id === "ledger") return ledgerCommand(shift, normalized, fixed, result);
  const svc = id === "worker" ? "rabbit" : service;
  if (normalized === "get svc" || normalized === "get svc " + svc) {
    const [ip, port] = {checkout: [20, 80], rabbit: [52, 5672], rates: [33, 8080]}[svc];
    return result("NAME       TYPE        CLUSTER-IP    PORT(S)\n" + svc.padEnd(11) + "ClusterIP   10.96.14." + ip + "   " + port + "/TCP");
  }
  if (normalized === "describe deploy" || normalized === "describe deploy " + service) {
    if (id === "rollout") {
      return result(fixed ? outputs[0].replace("False   ProgressDeadlineExceeded", "True    NewReplicaSetAvailable") : outputs[0]);
    }
    const name = "Name:       " + service + "\nNamespace:  " + namespace + "\nSelector:   app=" + app;
    if (id === "checkout") {
      return result(name + "\nReplicas:   3 desired | 3 available\nPod Template:\n  Labels:   app=" + app, fixed ? undefined : 2);
    }
    return result(name + "\nReplicas:   2 desired | " + (fixed ? "2" : "0") + " available" +
      "\nPod Template:\n  Limits:   memory=512Mi\n  Liveness: http-get /live" +
      (fixed && index ? "\n  Startup:  http-get /live period=10s #failure=9" : ""));
  }

  if (id === "checkout") {
    const selector = fixed ? app : "checkout-api";
    const targetPort = fixed && index ? 8080 : 8081;
    const ips = fixed || index ? replicaIPs : [];
    // An empty slice does not reveal the Service selector.
    const endpoints = endpointList(normalized, namespace, [
      {name: "checkout", suffix: "k48vz", age: "4m", ips, port: targetPort, check: fixed ? verify : index ? 1 : undefined}
    ], result);
    if (endpoints) return endpoints;
    if (normalized === "describe svc" || normalized === "describe svc checkout") {
      const addresses = ips.map(ip => ip + ":" + targetPort).join(",") || "<none>";
      const output = outputs[1].replace("app=checkout-api", "app=" + selector).replace("8081/TCP", targetPort + "/TCP")
        .replace(/Endpoints:.*/, "Endpoints:         " + addresses);
      return fixed ? verified(output) : result(output, 1);
    }
    if (/^get svc(?: checkout)? (?:-o[ =]?|--output[ =])yaml$/.test(normalized)) {
      return result("spec:\n  selector:\n    app: " + selector + "\n  ports:\n  - port: 80\n    targetPort: " + targetPort,
        fixed ? undefined : 1);
    }
    if (normalized === "top pods") return result(outputs[5]);
  }
  if (id === "rollout") {
    if (normalized === "describe rs" || normalized === "describe rs rates-758f89b698") return result(outputs[3], fixed ? undefined : 3);
    if (/^get deploy(?: rates)? (?:-o[ =]?|--output[ =])yaml$/.test(normalized)) return result(outputs[4], fixed ? undefined : 4);
    if (/^(?:describe|get) quota(?: compute)?$/.test(normalized)) {
      return result("Name: compute\nResource       Used   Hard\nrequests.cpu   6      " + (fixed || index ? 8 : 7));
    }
    if (normalized === "top nodes") return result(pair.nights[0].outputs[5]);
  }
  return null;
}

function ledgerCommand({pair, index, night: {outputs}}, command, fixed, result) {
  const host = index || fixed ? "postgres" : "postgre";
  const port = index && !fixed ? 6432 : 5432;
  const clue = (output, check) => result(output, fixed ? undefined : check);
  const yaml = / (?:-o[ =]?|--output[ =])yaml$/;
  const probe = command.match(/^exec (?:deploy|deployments?)\/ledger -- (.+)$/)?.[1];
  if (probe === "printenv PGHOST") return clue(host, index ? undefined : 3);
  if (probe === "nslookup postgre") {
    return result("Server:    10.96.0.10\nAddress:   10.96.0.10:53\n\n** server can't find postgre: NXDOMAIN\ncommand terminated with exit code 1");
  }
  if (/^nslookup postgres(?:\.payments(?:\.svc(?:\.cluster\.local\.?)?)?)?$/.test(probe)) return result(outputs[5]);

  if (command === "get svc") return result(outputs[1]);
  if (command === "get svc ledger" || command === "get svc postgres") {
    const db = command.endsWith("postgres");
    const services = outputs[1].split("\n");
    return clue(services[0] + "\n" + services[db ? 2 : 1], db ? 1 : undefined);
  }
  const endpoints = endpointList(command, pair.namespace, [
    {name: "ledger", suffix: "s9rbt", age: "12d", ips: replicaIPs, port: 8080},
    {name: "postgres", suffix: "w6nqg", age: "19d", ips: ["10.2.4.10"], port: 5432, check: 1}
  ], clue);
  if (endpoints) return endpoints;
  if (command === "describe svc postgres") {
    return clue("Name: postgres\nNamespace: payments\nSelector: app=postgres\nIP: 10.96.14.64\nPort: 5432/TCP\nEndpoints: 10.2.4.10:5432", 1);
  }
  if (yaml.test(command) && command.replace(yaml, "") === "get svc postgres") {
    return clue("metadata:\n  name: postgres\nspec:\n  selector: {app: postgres}\n  ports:\n  - port: 5432\n    targetPort: 5432", 1);
  }
  if (command === "describe deploy" || command === "describe deploy ledger") {
    return clue("Name: ledger\nNamespace: payments\nSelector: app=ledger\nReplicas: 3 desired | 3 available\n" +
      "Environment:\n  PGHOST: " + host + "\n  PGPORT: 5432", index ? undefined : 3);
  }
  if (yaml.test(command) && /^get deploy(?: ledger)?$/.test(command.replace(yaml, ""))) {
    return clue(`spec:
  replicas: 3
  template:
    spec:
      containers:
      - name: ledger
        env:
        - {name: PGHOST, value: ${host}}
        - {name: PGPORT, value: "5432"}`, index ? undefined : 3);
  }
  if (command === "describe netpol" || command === "describe netpol ledger-egress") {
    return clue(outputs[2].replace("6432/TCP", port + "/TCP"), 2);
  }
  if (command === "get netpol" || command === "get netpol ledger-egress") {
    return result("NAME            POD-SELECTOR   AGE\nledger-egress   app=ledger     12d");
  }
  if (yaml.test(command) && /^get netpol(?: ledger-egress)?$/.test(command.replace(yaml, ""))) {
    return clue(`apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata: {name: ledger-egress, namespace: payments}
spec:
  podSelector: {matchLabels: {app: ledger}}
  policyTypes: [Egress]
  egress:
  - to:
    - namespaceSelector:
        matchLabels: {kubernetes.io/metadata.name: kube-system}
      podSelector: {matchLabels: {k8s-app: kube-dns}}
    ports:
    - {protocol: UDP, port: 53}
    - {protocol: TCP, port: 53}
  - to:
    - podSelector: {matchLabels: {app: postgres}}
    ports:
    - {protocol: TCP, port: ${port}}`, 2);
  }
  return null;
}
