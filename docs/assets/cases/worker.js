{
  const pods = `NAME                      READY   STATUS             RESTARTS      AGE
worker-5cc8d48976-8vwxl   0/1     CrashLoopBackOff   5 (51s ago)   6m
worker-5cc8d48976-p4lxn   0/1     CrashLoopBackOff   5 (49s ago)   6m`;

  const brokers = ["rabbit-0", "rabbit-1", "rabbit-2"];
  const queue = ["NAME       READY   STATUS    RESTARTS   AGE",
    ...brokers.map(name => name + "   1/1     Running   0          14d")].join("\n");
  const allPods = [pods,
    ...brokers.map(name => name.padEnd(26) + "1/1     Running            0             14d")].join("\n");

  registerPair({
    id: "worker",
    title: {en: "Workers keep restarting", ru: "Воркеры постоянно перезапускаются"},
    alert: {
      en: "Both workers are down. Customers are still waiting for their invoices and the queue keeps growing.",
      ru: "Оба воркера недоступны. Клиенты ждут счета, а очередь задач продолжает расти."
    },
    namespace: "jobs",
    time: "03:42",
    severity: "SEV2",
    metric: {
      label: {en: "Queued jobs", ru: "Задач в очереди"},
      value: "840",
      normal: "12",
      samples: [12, 8, 11, 12, 9, 15, 13, 9, 16, 10, 14, 11, 13, 10, 8, 16, 10, 12, 140, 276, 415, 587, 728, 840]
    },
    commands: [
      {cmd: "get pods -l app=worker", label: {en: "Workers", ru: "Воркеры"}},
      {cmd: "describe pod worker-5cc8d48976-8vwxl", label: {en: "Pod details", ru: "Описание пода"}},
      {cmd: "get pods -l app=rabbit", label: {en: "Queue brokers", ru: "Брокеры очереди"}},
      {cmd: "logs worker-5cc8d48976-8vwxl --previous", label: {en: "Previous logs", ru: "Логи прошлого запуска"}},
      {cmd: "events --for pod/worker-5cc8d48976-8vwxl", label: {en: "Pod events", ru: "События пода"}},
      {cmd: "get pods", quick: false, label: {en: "All pods", ru: "Все поды"}}
    ],
    fixes: [
      {en: "Scale the worker deployment from two replicas to six.", ru: "Увеличить число реплик воркера с двух до шести."},
      {en: "Reduce the batch size from 64 jobs to 8 per worker.", ru: "Уменьшить размер пакета с 64 до 8 задач на воркер."},
      {en: "Give the worker 90 seconds to warm up with a startup probe.", ru: "Добавить startupProbe и дать воркеру 90 секунд на прогрев."}
    ],
    nights: [
      {
        outputs: [
          pods,
          `Containers:
  worker:
    State:          Waiting
      Reason:       CrashLoopBackOff
    Last State:     Terminated
      Reason:       OOMKilled
      Exit Code:    137
    Restart Count:  5
    Limits:
      memory:       512Mi`,
          queue,
          `03:40:42 INFO index loaded
03:40:43 INFO connected to rabbit:5672
03:40:44 INFO preparing invoice batch size=64 rss=116MiB
03:40:56 INFO buffered PDFs count=16 rss=308MiB
03:41:08 INFO buffered PDFs count=32 rss=500MiB`,
          `LAST SEEN   TYPE      REASON    OBJECT                       MESSAGE
78s         Normal    Created   Pod/worker-5cc8d48976-8vwxl  Created
78s         Normal    Started   Pod/worker-5cc8d48976-8vwxl  Started
10s         Warning   BackOff   Pod/worker-5cc8d48976-8vwxl  Back-off
            restarting failed container worker`,
          allPods
        ],
        evidence: [1, 3],
        hint: {
          en: "Compare the last termination in the pod details with the final lines of the previous run.",
          ru: "Сравни причину завершения в описании пода с последними строками логов прошлого запуска."
        },
        fix: 1,
        feedback: [
          {
            en: "Each replica buffers its own 64 invoices. Six replicas would hit the same per-container limit.",
            ru: "Каждая реплика держит в памяти свой пакет из 64 счетов. Все шесть упрутся в тот же лимит."
          },
          null,
          {
            en: "The worker already loaded its index and started processing invoices. A longer warm-up adds no memory.",
            ru: "Воркер уже загрузил индекс и обрабатывал счета. Дополнительное время на запуск не увеличит лимит памяти."
          }
        ],
        verify: 0,
        recovered: `NAME                     READY   STATUS    RESTARTS   AGE
worker-76558cb7bd-whtpk   1/1     Running   0          4m
worker-76558cb7bd-zb2ld   1/1     Running   0          4m`,
        cause: {
          en: "Halfway through a batch of 64 PDFs, the worker already used 500 MiB. The next files pushed it past the 512 MiB limit and the kernel killed it.",
          ru: "На 32-м файле из 64 воркер уже занимал 500 МиБ. Следующие PDF не поместились в лимит 512 МиБ, и ядро завершило процесс."
        },
        prevent: {
          en: "Load-test batches with large PDFs and track peak memory per worker before raising the batch size.",
          ru: "Перед увеличением пакета проверь нагрузку на крупных PDF и замерь пиковый расход памяти каждого воркера."
        },
        docs: "https://kubernetes.io/docs/tasks/configure-pod-container/assign-memory-resource/"
      },
      {
        outputs: [
          pods,
          `Containers:
  worker:
    State:          Waiting
      Reason:       CrashLoopBackOff
    Last State:     Terminated
      Reason:       Completed
      Exit Code:    0
    Restart Count:  5
    Limits:
      memory:       512Mi`,
          queue,
          `03:40:42 INFO cold start, rebuilding invoice index
03:40:43 INFO GET /live returns 503 until index is ready
03:40:52 INFO loaded 10 of 60 shards
03:41:02 INFO loaded 20 of 60 shards
03:41:09 INFO received SIGTERM, closing index`,
          `LAST SEEN   TYPE      REASON      OBJECT                      MESSAGE
51s         Warning   Unhealthy   Pod/worker-5cc8d48976-8vwxl
            Liveness probe failed: HTTP probe failed with statuscode: 503
51s         Normal    Killing     Pod/worker-5cc8d48976-8vwxl
            Container worker failed liveness probe, will be restarted
10s         Warning   BackOff     Pod/worker-5cc8d48976-8vwxl
            Back-off restarting failed container worker`,
          allPods
        ],
        evidence: [3, 4],
        hint: {
          en: "Line up the last message from the previous run with the pod events. Who asked the worker to stop?",
          ru: "Сопоставь последнюю запись в логах прошлого запуска с событиями пода. Кто остановил воркер?"
        },
        fix: 2,
        feedback: [
          {
            en: "All six workers would have the same probe settings. Each would restart before its index was ready.",
            ru: "У всех шести воркеров будут те же настройки проверок. Каждый перезапустится до завершения загрузки индекса."
          },
          {
            en: "The worker exits while loading its index. It never picks up a batch.",
            ru: "Воркер завершается во время загрузки индекса. До первой задачи из очереди он даже не доходит."
          },
          null
        ],
        verify: 0,
        recovered: `NAME                     READY   STATUS    RESTARTS   AGE
worker-7489dc54fd-7b6wq   1/1     Running   0          4m
worker-7489dc54fd-mxt2v   1/1     Running   0          4m`,
        cause: {
          en: "The index needed about a minute to load. During startup, /live returned HTTP 503, so Kubernetes restarted the worker after just 27 seconds.",
          ru: "На загрузку индекса нужна примерно минута. Пока шла загрузка, /live отвечал 503, и Kubernetes перезапускал воркер уже через 27 секунд."
        },
        prevent: {
          en: "Measure cold starts with a full index. Set the startup probe budget above the slowest observed run.",
          ru: "Замерь холодный старт с полным индексом. Задай для startupProbe запас времени сверх самого долгого запуска."
        },
        docs: "https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/"
      }
    ]
  });
}
