const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const pairs = {};
const context = vm.createContext({registerPair(pair) { pairs[pair.id] = pair; }});
for (const file of ["shell", "telemetry", "cluster", "cases/checkout", "cases/worker", "cases/rollout", "cases/ledger"]) {
  vm.runInContext(readFileSync(path.join(__dirname, "../docs/assets", file + ".js"), "utf8"), context);
}
const {checkout, worker, rollout, ledger} = pairs;
const command = (pair, index, phase = "inspect") => {
  const shift = Object.freeze({pair, index, night: pair.nights[index], phase});
  return raw => context.clusterCommand(shift, raw);
};

test("Senior reads preserve every recorded diagnostic and recovery command across all nights", () => {
  for (const pair of Object.values(pairs)) {
    const guide = context.clusterGuide(pair);
    for (const lang of ["ru", "en"]) assert.ok(guide[lang].includes(pair.namespace));
    for (const [index, night] of pair.nights.entries()) {
      const inspect = command(pair, index);
      const verify = command(pair, index, "verify");
      for (const [i, {cmd}] of pair.commands.entries()) {
        const result = inspect("k -n " + pair.namespace + " " + cmd);
        assert.equal(result.check, i, cmd);
        assert.equal(result.output, night.outputs[i], cmd);
      }
      const {cmd} = pair.commands[night.verify];
      const scoped = " --namespace=" + pair.namespace;
      const result = verify(cmd.includes(" -- ") ? "kubectl" + scoped + " " + cmd : "kubectl " + cmd + scoped);
      assert.equal(result.check, night.verify, cmd);
      assert.equal(result.output, night.recovered, cmd);
    }
  }
});

test("namespace inventories work with shortcuts, placement columns and label filters", () => {
  for (const pair of Object.values(pairs)) {
    for (const index of [0, 1]) {
      const inspect = command(pair, index);
      for (const cmd of ["k get po -o wide", "get deployments", "get service", "get rs", "get node"]) {
        assert.match(inspect(cmd).output, /^NAME /, cmd);
      }
      const wide = inspect("k get po --output=wide");
      assert.equal(wide.check, undefined);
      assert.match(wide.output, /AGE +IP +NODE/);
      assert.equal(inspect("kubectl get -o wide pods").output, wide.output);
      assert.ok(wide.output.split("\n").slice(1).every(line => / +(?:10\.2\.\d+\.\d+|<none>) +/.test(line)));
    }
  }
  const checkoutLabels = command(checkout, 0)("k get po -l app=checkout -o wide --show-labels");
  assert.equal(checkoutLabels.check, 2);
  assert.doesNotMatch(checkoutLabels.output, /gateway/);
  assert.match(checkoutLabels.output, /10.2.3.9 +worker-c +app=checkout/);
  const wrongApp = command(checkout, 0)("k get po -l app=checkout-api --show-labels");
  assert.equal(wrongApp.check, undefined);
  assert.match(wrongApp.output, /No resources/);
});

test("healthy checkout pods alone do not prove that the gateway can reach them", () => {
  for (const index of [0, 1]) {
    const inspect = command(checkout, index);
    const verify = command(checkout, index, "verify");
    const port = index ? 8080 : 8081;
    assert.equal(inspect("get service/checkout -o yaml").check, 1);
    assert.equal(inspect("describe deployment/checkout").check, 2);
    assert.doesNotMatch(inspect("get deployment gateway").output, /checkout/);
    assert.match(inspect("get endpoints").output, index ? /:8081/ : /<none>/);
    assert.equal(inspect("logs deploy/checkout --tail=1").check, undefined);
    assert.equal(inspect("logs checkout-76d8f6cd9b-4rj7n --tail 30").check, 3);
    assert.equal(verify("get pods").check, undefined);
    assert.equal(verify("rollout status deploy/checkout").check, undefined);
    assert.equal(verify("get ep checkout").check, 4);
    assert.ok(verify("describe svc/checkout").output.includes("10.2.1.7:" + port));
    const proof = verify("logs pod/gateway-67655894d9-w9f6p --tail=2");
    assert.equal(proof.check, 4);
    assert.match(proof.output, /POST \/checkout 201/);
    assert.doesNotMatch(proof.output, /503/);
  }
});

test("Checkout EndpointSlices distinguish a missing backend from a wrong target port", () => {
  const label = "kubernetes.io/service-name=checkout";
  for (const language of ["ru", "en"]) assert.ok(context.clusterGuide(checkout)[language].includes(label));
  for (const index of [0, 1]) {
    const inspect = command(checkout, index);
    const get = "kubectl -n shop get endpointslices -l " + label;
    const slice = inspect(get);
    assert.match(slice.output, /NAME +ADDRESSTYPE +PORTS +ENDPOINTS +AGE/);
    assert.match(slice.output, index ? /IPv4 +8081 +10\.2\.1\.7,10\.2\.2\.8,10\.2\.3\.9/ : /IPv4 +<unset> +<none>/);
    assert.equal(slice.check, index ? 1 : undefined);
    for (const alias of ["get endpointslice", "k get endpointslices.discovery.k8s.io --selector=" + label,
      "get -l=" + label + " endpointslice -nshop"]) assert.deepEqual(inspect(alias), slice, alias);
    for (const phase of ["verify", "done"]) {
      const verify = command(checkout, index, phase);
      assert.match(verify(get).output, index ? /8080 +10\.2\.1\.7/ : /8081 +10\.2\.1\.7/);
      assert.equal(verify(get).check, verify("k get ep checkout").check);
      const missing = verify("k get endpointslices -l kubernetes.io/service-name=checkout-api");
      assert.match(missing.output, /No resources found in shop/);
      assert.equal(missing.check, undefined);
    }
    for (const invalid of [get + " -n shop", "k get endpointslices -n jobs", get + " -A",
      get + " --selector=" + label, get + " | cat", "get endpointslice -l app=checkout"]) {
      assert.equal(inspect(invalid), null, invalid);
    }
  }
});

test("Ledger EndpointSlices filter by Service and never replace a successful database probe", () => {
  const get = "k get endpointslices -l kubernetes.io/service-name=";
  for (const index of [0, 1]) {
    for (const phase of ["inspect", "verify", "done"]) {
      const read = command(ledger, index, phase);
      const all = read("k get endpointslices");
      const postgres = read(get + "postgres");
      const app = read(get + "ledger");
      assert.match(postgres.output, /postgres-[\w]+ +IPv4 +5432 +10\.2\.4\.10/);
      assert.doesNotMatch(postgres.output, /ledger/);
      assert.match(app.output, /ledger-[\w]+ +IPv4 +8080 +10\.2\.1\.7,10\.2\.2\.8,10\.2\.3\.9/);
      assert.doesNotMatch(app.output, /postgres/);
      assert.equal(all.output, app.output + "\n" + postgres.output.split("\n")[1]);
      assert.equal(postgres.check, phase === "inspect" ? 1 : undefined);
      assert.equal(all.check, postgres.check);
      assert.equal(app.check, undefined);
      assert.equal(read(get + "postgre").check, undefined);
    }
  }
});

test("both worker pods and deployment logs allow investigation without guessing a pod suffix", () => {
  for (const index of [0, 1]) {
    const inspect = command(worker, index);
    const verify = command(worker, index, "verify");
    const previous = inspect("k logs deploy/worker --previous");
    assert.equal(previous.check, 3);
    assert.match(previous.output, index ? /SIGTERM/ : /rss=500MiB/);
    const last = inspect("k logs deployment/worker -p --tail=1");
    assert.equal(last.check, 3);
    assert.equal(last.output, previous.output.split("\n").at(-1));
    assert.equal(inspect("k logs deployment/worker -p --tail=0").check, undefined);
    assert.equal(inspect("k logs deploy/worker").check, undefined);
    assert.equal(inspect("k events").check, 4);
    assert.equal(inspect("k get events").check, 4);
    for (const name of ["worker-5cc8d48976-p4lxn", "worker-5cc8d48976-8vwxl"]) {
      assert.equal(inspect("describe po/" + name).check, 1);
      assert.equal(inspect("logs -p " + name).check, 3);
      assert.ok(inspect("events --for pod/" + name).output.includes(name));
    }
    assert.match(verify("get pods").output, /rabbit-2/);
    assert.equal(verify("get po -l app=rabbit").check, undefined);
    for (const query of ["get pods", "get po -o wide", "get pods -l app=worker", "get pods --selector=app=worker"]) {
      const proof = verify(query);
      assert.equal(proof.check, 0, query);
      assert.equal(proof.output.match(/worker-\w+-\w+/g).length, 2);
      assert.doesNotMatch(proof.output, /CrashLoopBackOff/);
    }
    assert.doesNotMatch(verify("events").output, /Killing|BackOff/);
    assert.match(verify("logs deploy/worker").output, /invoice processed/);
    assert.match(verify("describe deploy worker").output, /2 available/);
    assert.equal(verify("describe deploy worker").output.includes("Startup:"), Boolean(index));
  }
});

test("rates exposes admission and scheduling separately and verifies a fully rolled-out revision", () => {
  for (const index of [0, 1]) {
    const inspect = command(rollout, index);
    const verify = command(rollout, index, "done");
    const events = inspect("k get events --sort-by=.lastTimestamp");
    assert.equal(events.check, 2);
    assert.match(events.output, index ? /FailedScheduling/ : /FailedCreate/);
    assert.match(inspect("get quota").output, index ? /6 +8/ : /6 +7/);
    assert.equal(inspect("get nodes").output.split("\n").length, index ? 4 : 5);
    assert.equal(inspect("describe rs").check, 3);
    assert.equal(inspect("get deploy -o yaml").check, 4);
    assert.match(inspect("logs deploy/rates").output, /price=stale/);
    assert.equal(verify("get rs").check, 1);
    assert.equal(verify("get rs --selector=app=rates").check, 1);
    assert.equal(verify("rollout status deployment/rates").check, 1);
    assert.match(verify("rollout status deploy rates").output, /successfully/);
    assert.match(verify("logs deploy/rates").output, /price=fresh/);
    assert.match(verify("get nodes").output, /worker-d/);
    assert.doesNotMatch(verify("get po -o wide").output, /6866964589|Pending/);
    assert.doesNotMatch(verify("describe deployment rates").output, /ProgressDeadlineExceeded/);
  }
});

test("ledger distinguishes a bad hostname from a healthy DNS resolver", () => {
  const read = command(ledger, 0);
  assert.match(read("k get svc").output, /postgres +ClusterIP +10\.96\.14\.64 +5432\/TCP/);
  for (const cmd of ["get svc postgres", "get svc/postgres --output=yaml", "describe services postgres", "get ep postgres"]) {
    assert.equal(read(cmd).check, 1, cmd);
  }
  for (const cmd of ["logs deploy/ledger --tail=1", "get deploy/ledger -o yaml",
    "describe deployment ledger", "k exec deploy/ledger -- printenv PGHOST"]) {
    assert.equal(read(cmd).check, 3, cmd);
    assert.match(read(cmd).output, /\bpostgre\b/, cmd);
  }
  assert.match(read("k exec deploy/ledger -- nslookup postgre").output, /NXDOMAIN/);
  assert.match(read("k exec deploy/ledger -- nslookup postgres").output, /10\.96\.14\.64/);
  assert.doesNotMatch(read("k get events").output, /PolicyUpdated/);
  assert.match(read("k describe netpol ledger-egress").output, /5432\/TCP/);
  assert.equal(read("k get svc ledger").check, undefined);
});

test("ledger shows the egress change and a timed-out connection after a successful lookup", () => {
  const read = command(ledger, 1);
  assert.equal(read("k exec deploy/ledger -- printenv PGHOST").output, "postgres");
  assert.match(read("k exec deployment/ledger -- nslookup postgres").output, /10\.96\.14\.64/);
  const logs = read("logs deploy/ledger --tail=1");
  assert.equal(logs.check, 3);
  assert.match(logs.output, /10\.96\.14\.64:5432: i\/o timeout/);
  assert.equal(read("k get netpol").check, undefined);
  assert.match(read("k get events --sort-by=.lastTimestamp").output, /PolicyUpdated +NetworkPolicy\/ledger-egress/);
  assert.equal(read("describe networkpolicy/ledger-egress").check, 2);
  for (const cmd of ["k get networkpolicies -o yaml", "k get netpol/ledger-egress --output=yaml"]) {
    const policy = read(cmd);
    assert.equal(policy.check, 2);
    assert.match(policy.output, /app: ledger[\s\S]+kube-dns[\s\S]+port: 53[\s\S]+app: postgres[\s\S]+port: 6432/);
  }
});

test("only the recorded PostgreSQL probe checks recovery from the ledger pods", () => {
  for (const index of [0, 1]) {
    const read = command(ledger, index, "verify");
    const probe = "k exec deploy/ledger -- pg_isready";
    assert.match(command(ledger, index)(probe).output, /no response/);
    assert.equal(read(probe).check, 4);
    assert.equal(read(probe).output, "postgres:5432 - accepting connections");
    assert.equal(read("k exec deploy/ledger -- printenv PGHOST").output, "postgres");
    assert.match(read("logs deploy/ledger --tail=1").output, /transaction committed/);
    assert.match(read("k get networkpolicy ledger-egress -o yaml").output, /port: 5432/);
    assert.match(read("k get pods -o wide").output, /postgres-0 +1\/1 +Running +0 +19d +10\.2\.4\.10/);
    assert.match(read("get rs").output, index ? /ledger-67c957b69b/ : /ledger-7fcd795bfc/);
    assert.doesNotMatch(read("get rs").output, /postgres/);
    for (const cmd of ["get pods", "get po -o wide", "get deploy", "rollout status deploy/ledger", "get ep",
      "logs postgres-0", "get svc", "exec deploy/ledger -- nslookup postgres", "describe netpol ledger-egress"]) {
      assert.equal(read(cmd).check, undefined, cmd);
    }
    for (const cmd of [probe + " -h postgres", probe + " -n payments", "exec deploy/ledger -- bash", "exec deploy/ledger -- id",
      "exec deploy/ledger -- nslookup example.org", "exec deploy/ledger -- printenv", "exec deploy/ledger -- pg_isready; id",
      "exec deploy/ledger -- pg_isready -h postgre", "exec deploy/ledger -- pg_isready && echo", "exec deploy/postgres -- pg_isready",
      "k -n jobs exec deploy/ledger -- pg_isready", "get netpol other -o yaml"]) assert.equal(read(cmd), null, cmd);
  }
});

test("malformed input, unknown workloads and other namespaces never produce evidence", () => {
  for (const phase of ["inspect", "verify"]) {
    const read = command(worker, 1, phase);
    for (const raw of [null, 42, "", "k", "k delete pods", "get pods; echo", "k logs deploy/worker | grep",
      "k get pods -n shop", "k get pods -n jobs -n jobs", "logs deploy/rates", "logs worker -p",
      "k get pods --all-namespaces", "k get pods -o wide -o yaml", "get pods --show-labels=false", "get pods\n",
      "k logs deploy/worker --tail=-20", "get po -l", "get service/checkout", "describe pod unknown",
      "k get pods" + " ".repeat(160)]) assert.equal(read(raw), null, String(raw));
  }
});
