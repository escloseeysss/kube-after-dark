{
  const overview = `Name:                   rates
Namespace:              billing
Selector:               app=rates
StrategyType:           RollingUpdate
RollingUpdateStrategy:  0 max unavailable, 1 max surge
Conditions:
  Type           Status  Reason
  ----           ------  ------
  Available      True    MinimumReplicasAvailable
  Progressing    False   ProgressDeadlineExceeded`;

  const requests = `Name:           rates-758f89b698
Pod Template:
  Init Containers:
   load-index:
    Requests:
      cpu:  2
  Containers:
   rates:
    Requests:
      cpu:  1500m`;

  const placement = `spec:
  template:
    spec:
      affinity:
        podAntiAffinity:
          requiredDuringSchedulingIgnoredDuringExecution:
          - labelSelector:
              matchLabels:
                app: rates
            topologyKey: kubernetes.io/hostname`;

  const usage = `NAME       CPU(cores)   CPU(%)   MEMORY(bytes)   MEMORY(%)
worker-a   415m         11%      3684Mi          48%
worker-b   568m         15%      3390Mi          44%
worker-c   392m         10%      4032Mi          53%`;

  const pods = `NAME                     READY   STATUS    RESTARTS   AGE
rates-6866964589-d9t7x   1/1     Running   0          21d
rates-6866964589-k2wcq   1/1     Running   0          21d
rates-6866964589-pnq4b   1/1     Running   0          21d`;

  const healthy = `NAME               DESIRED   CURRENT   READY   AGE
rates-6866964589   0         0         0       21d
rates-758f89b698   3         3         3       16m`;

  registerPair({
    id: "rollout",
    title: {en: "Rates rollout stalled", ru: "Обновление rates зависло"},
    alert: {
      en: "The exchange rate fix has been stuck for 13 minutes. All three replicas still quote the old prices.",
      ru: "Патч для расчёта курса не удаётся выкатить уже 13 минут. Все три реплики до сих пор отдают старые цены."
    },
    namespace: "billing",
    time: "04:53",
    severity: "SEV2",
    metric: {
      label: {en: "Rollout age", ru: "Время обновления"},
      value: "13m",
      normal: "2m",
      samples: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]
    },
    commands: [
      {cmd: "describe deploy rates", label: {en: "Rollout status", ru: "Статус обновления"}},
      {cmd: "get rs -l app=rates", label: {en: "ReplicaSets", ru: "Наборы реплик"}},
      {cmd: "events --types=Warning", label: {en: "Warnings", ru: "Предупреждения"}},
      {cmd: "describe rs rates-758f89b698", label: {en: "Container requests", ru: "Запросы контейнеров"}},
      {cmd: "get deploy rates -o yaml", label: {en: "Placement rules", ru: "Правила размещения"}},
      {cmd: "top nodes", label: {en: "Node usage", ru: "Нагрузка на узлы"}},
      {cmd: "get pods", quick: false, label: {en: "All pods", ru: "Все поды"}}
    ],
    fixes: [
      {
        en: "Raise the namespace quota for requests.cpu from 7 to 8 cores.",
        ru: "Увеличить квоту requests.cpu в пространстве имён с 7 до 8 ядер."
      },
      {
        en: "Reduce the rates app container's CPU request from 1500m to 1000m.",
        ru: "Снизить запрос CPU у контейнера rates с 1500m до 1000m."
      },
      {
        en: "Add a fourth eligible worker with a distinct hostname for the rollout.",
        ru: "Добавить на время обновления четвёртый подходящий узел с уникальным именем."
      }
    ],
    nights: [
      {
        outputs: [
          overview,
          `NAME               DESIRED   CURRENT   READY   AGE
rates-6866964589   3         3         3       21d
rates-758f89b698   1         0         0       13m`,
          `LAST SEEN   TYPE      REASON         OBJECT                      MESSAGE
12s         Warning   FailedCreate   ReplicaSet/rates-758f89b698
  Error creating: pods "rates-758f89b698-r7cmz" is forbidden:
  exceeded quota: compute, requested: requests.cpu=2,
  used: requests.cpu=6, limited: requests.cpu=7`,
          requests,
          placement,
          usage + "\nworker-d   249m         7%       2384Mi          31%",
          pods
        ],
        evidence: [2, 3],
        hint: {
          en: "Compare the CPU in the warning with both container requests in the new ReplicaSet.",
          ru: "Сверь число ядер в предупреждении с запросами обоих контейнеров нового ReplicaSet."
        },
        fix: 0,
        feedback: [
          null,
          {
            en: "The init container still requests 2 cores. Shrinking the app leaves the pod request unchanged.",
            ru: "Init-контейнер по-прежнему запрашивает 2 ядра. Снижение запроса приложения не изменит запрос пода."
          },
          {
            en: "The API rejects pod creation before scheduling. Adding a node leaves the namespace quota at 7 cores.",
            ru: "API отклоняет создание пода до планирования. Новый узел не изменит квоту в 7 ядер."
          }
        ],
        verify: 1,
        recovered: healthy,
        cause: {
          en: "The init container requests 2 cores, more than the app's 1.5. With 6 cores reserved and no old pod allowed to leave first, the rollout needs 8.",
          ru: "Init-контейнер запрашивает 2 ядра, а приложение — 1,5. К 6 занятым ядрам нужно добавить ещё 2, ведь старые поды пока нельзя убрать."
        },
        prevent: {
          en: "Check surge quota in CI using the larger of the peak regular init request and the sum of app requests.",
          ru: "В CI проверяй квоту с запасом на новый под. Учитывай максимум из запросов обычных init-контейнеров и суммы запросов приложений."
        },
        docs: "https://kubernetes.io/docs/concepts/workloads/pods/init-containers/#resource-sharing-within-containers"
      },
      {
        outputs: [
          overview,
          `NAME               DESIRED   CURRENT   READY   AGE
rates-6866964589   3         3         3       21d
rates-758f89b698   1         1         0       13m`,
          `LAST SEEN   TYPE      REASON             OBJECT                     MESSAGE
21s         Warning   FailedScheduling   Pod/rates-758f89b698-r7cmz
  0/3 nodes are available: 3 node(s) didn't match pod anti-affinity rules.
  preemption: 0/3 nodes are available: 3 No preemption victims found
  for incoming pod.`,
          requests,
          placement,
          usage,
          pods + "\nrates-758f89b698-r7cmz   0/1     Pending   0          13m"
        ],
        evidence: [2, 4],
        hint: {
          en: "Read the scheduler warning, then find the topology key and selector in the placement rules.",
          ru: "Прочитай предупреждение планировщика и найди ключ топологии и селектор в правилах размещения."
        },
        fix: 2,
        feedback: [
          {
            en: "The API already admitted the new pod. More quota cannot supply an eligible hostname.",
            ru: "API уже создал новый под. Увеличение квоты не добавит подходящего узла."
          },
          {
            en: "The scheduler excludes every hostname by label. The same three nodes stay ineligible at 1000m.",
            ru: "Планировщик исключил все три узла из-за меток подов. При запросе 1000m запрет останется в силе."
          },
          null
        ],
        verify: 1,
        recovered: healthy,
        cause: {
          en: "Hard anti-affinity matches app=rates across revisions, so the three old pods block all three hostnames. With maxUnavailable at zero, a new pod must be ready before an old one can leave.",
          ru: "Жёсткое правило anti-affinity для app=rates охватывает обе версии, и старые поды занимают все три узла. При maxUnavailable=0 убрать старый под можно лишь после готовности нового."
        },
        prevent: {
          en: "Check spare hostnames before a rollout. Reserve one extra node when hard anti-affinity spans revisions and maxUnavailable is zero.",
          ru: "Перед обновлением проверяй запас узлов. Оставляй один свободный узел, если anti-affinity охватывает обе версии и maxUnavailable=0."
        },
        docs: "https://kubernetes.io/docs/concepts/scheduling-eviction/assign-pod-node/#inter-pod-affinity-and-anti-affinity"
      }
    ]
  });
}
