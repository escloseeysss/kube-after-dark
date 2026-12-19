{
  const pods = `NAME                      READY   STATUS    RESTARTS   AGE
ledger-67c957b69b-bndxk   1/1     Running   0          5m
ledger-67c957b69b-nswq7   1/1     Running   0          5m
ledger-67c957b69b-vhj8d   1/1     Running   0          5m
postgres-0                1/1     Running   0          19d`;

  const services = `NAME       TYPE        CLUSTER-IP    PORT(S)    AGE
ledger     ClusterIP   10.96.14.63   8080/TCP   12d
postgres   ClusterIP   10.96.14.64   5432/TCP   19d`;

  const policy = port => `Name:         ledger-egress
Namespace:    payments
PodSelector:  app=ledger
Policy Types: Egress
Allowing egress traffic:
  To Port: 53/UDP, 53/TCP
  To: NamespaceSelector: kubernetes.io/metadata.name=kube-system
      PodSelector: k8s-app=kube-dns
  To Port: ${port}/TCP
  To: PodSelector: app=postgres`;

  const dns = `Server:    10.96.0.10
Address:   10.96.0.10:53

Name:      postgres.payments.svc.cluster.local
Address:   10.96.14.64`;

  const rollout = `LAST SEEN   TYPE     REASON              OBJECT
5m          Normal   ScalingReplicaSet   Deployment/ledger
            deployment-controller: Scaled up ledger-67c957b69b to 3`;
  const recovered = "postgres:5432 - accepting connections";

  registerPair({
    id: "ledger",
    title: {en: "PostgreSQL unreachable", ru: "Нет связи с PostgreSQL"},
    alert: {
      en: "All three ledger pods are ready after the release, but none can reach PostgreSQL. All 100 transactions failed in the last minute.",
      ru: "После релиза все три пода ledger готовы, но ни один не подключается к PostgreSQL. За минуту не прошла ни одна из 100 транзакций."
    },
    namespace: "payments",
    time: "05:28",
    severity: "SEV1",
    metric: {
      label: {en: "DB connection errors", ru: "Ошибки подключения к БД"},
      value: "100%",
      normal: "0%",
      samples: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 10, 35, 68, 92, 100, 100]
    },
    commands: [
      {cmd: "get pods", label: {en: "Pod health", ru: "Состояние подов"}},
      {cmd: "get svc", label: {en: "Service names", ru: "Имена сервисов"}},
      {cmd: "describe netpol ledger-egress", label: {en: "Egress policy", ru: "Политика egress"}},
      {cmd: "logs deploy/ledger", label: {en: "Ledger logs", ru: "Логи ledger"}},
      {cmd: "exec deploy/ledger -- pg_isready", label: {en: "Database probe", ru: "Проверка PostgreSQL"}},
      {cmd: "exec deploy/ledger -- nslookup postgres", label: {en: "DNS lookup", ru: "Ответ DNS"}},
      {cmd: "get events", quick: false, label: {en: "Release events", ru: "События релиза"}}
    ],
    fixes: [
      {en: "Set the ledger database host to postgres.", ru: "Указать postgres как имя хоста БД для ledger."},
      {en: "Set the egress rule for app=postgres to TCP port 5432.", ru: "Указать в правиле egress для app=postgres порт TCP 5432."},
      {en: "Scale ledger from three replicas to six.", ru: "Увеличить число реплик ledger с трёх до шести."}
    ],
    nights: [
      {
        outputs: [
          pods,
          services,
          policy(5432),
          `05:23:04 INFO ledger v2 listening on :8080
05:23:05 INFO opening pool PGHOST=postgre PGPORT=5432
05:27:59 ERROR lookup postgre on 10.96.0.10:53: NXDOMAIN`,
          "postgre:5432 - no response\ncommand terminated with exit code 2",
          dns,
          rollout
        ],
        evidence: [1, 3],
        hint: {
          en: "Compare the host in the ledger logs with the exact Service name in payments.",
          ru: "Сравни имя хоста в логах ledger с точным именем сервиса в payments."
        },
        fix: 0,
        feedback: [
          null,
          {
            en: "The rule already allows TCP 5432. The lookup fails before ledger attempts a TCP connection.",
            ru: "Политика уже разрешает TCP 5432. Ошибка при поиске имени возникает ещё до попытки TCP-соединения."
          },
          {
            en: "All replicas read the same database host from the chart. Extra pods will repeat the failed lookup.",
            ru: "Все реплики берут имя хоста из одного чарта. Новые поды повторят тот же ошибочный запрос к DNS."
          }
        ],
        verify: 4,
        recovered,
        cause: {
          en: "The release set PGHOST to postgre. The Service is named postgres. DNS returned NXDOMAIN for the missing name, so ledger never opened a TCP connection.",
          ru: "При релизе в PGHOST попало postgre. Сервис называется postgres. Из-за пропущенной буквы DNS вернул NXDOMAIN, и ledger не дошёл до установки TCP-соединения."
        },
        prevent: {
          en: "Render the chart in CI and check PGHOST against the Service name. Run pg_isready from the new pod before shifting traffic.",
          ru: "В CI сверяй PGHOST с именем сервиса в манифесте Helm. Перед подачей трафика запускай pg_isready из нового пода."
        },
        docs: "https://kubernetes.io/docs/concepts/services-networking/dns-pod-service/"
      },
      {
        outputs: [
          pods,
          services,
          policy(6432),
          `05:23:04 INFO ledger v2 listening on :8080
05:23:05 INFO resolved postgres to 10.96.14.64
05:27:59 ERROR dial tcp 10.96.14.64:5432: i/o timeout`,
          "postgres:5432 - no response\ncommand terminated with exit code 2",
          dns,
          rollout + `
5m          Normal   PolicyUpdated       NetworkPolicy/ledger-egress
            policy-controller: Applied egress rules from revision 17`
        ],
        evidence: [2, 3],
        hint: {
          en: "Check where ledger tries to connect in its logs, then compare the port to the egress rule.",
          ru: "Найди в логах ledger адрес подключения и сравни порт с правилом исходящего трафика."
        },
        fix: 1,
        feedback: [
          {
            en: "PGHOST already names the postgres Service. DNS resolved it to 10.96.14.64 before the timeout.",
            ru: "В PGHOST уже указано postgres. Перед тайм-аутом DNS успешно вернул адрес 10.96.14.64."
          },
          null,
          {
            en: "The policy selects every pod with app=ledger. New replicas inherit the same egress restrictions.",
            ru: "Политика выбирает все поды с меткой app=ledger. На новые реплики действуют те же ограничения."
          }
        ],
        verify: 4,
        recovered,
        cause: {
          en: "DNS resolved postgres. The only egress policy for ledger allowed TCP 6432 to the database pods. PostgreSQL listens on 5432, so the connection timed out.",
          ru: "DNS вернул адрес postgres. Единственная политика egress для ledger разрешала доступ к подам БД по TCP 6432. PostgreSQL слушает 5432, поэтому соединение завершилось по тайм-ауту."
        },
        prevent: {
          en: "Derive the policy port and Service targetPort from the same chart value. Test database access from a pod with the ledger labels.",
          ru: "Задавай порт политики и targetPort сервиса из одного значения чарта. Проверяй доступ к БД из пода с метками ledger."
        },
        docs: "https://kubernetes.io/docs/concepts/services-networking/network-policies/"
      }
    ]
  });
}
