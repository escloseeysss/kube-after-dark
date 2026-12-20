const interviewQuestions = {
  "checkout-1": [
    {
      prompt: {
        ru: "После правки через Helm заказы проходят. Argo CD показывает OutOfSync, в Git остался старый селектор. Как подготовить следующую синхронизацию?",
        en: "Orders work after the Helm fix. Argo CD shows OutOfSync and Git still has the old selector. How would you prepare for the next sync?"
      },
      options: [
        {ru: "Синхронизировать текущий main и проверить адреса подов", en: "Sync the current main branch and check the backend addresses"},
        {ru: "Исправить селектор в Git и проверить разницу с кластером", en: "Fix the selector in Git and review the diff against the cluster"},
        {ru: "Включить автоматическую синхронизацию с самовосстановлением", en: "Enable automated sync with self-healing for checkout"}
      ],
      correct: 1,
      why: {
        ru: "Следующая синхронизация применит селектор из Git. Сначала закрепи рабочее значение в репозитории и проверь, какие ещё изменения попадут в кластер.",
        en: "The next sync will apply the selector from Git. Record the working value there first and check what else the sync would change."
      }
    },
    {
      prompt: {
        ru: "У тестовой версии checkout тоже есть метка app=checkout. Как в CI проверить, что сервис магазина направит заказы только в стабильную версию?",
        en: "A test version also carries app=checkout. How can CI check that the store Service routes orders only to the stable version?"
      },
      options: [
        {ru: "Применить селектор ко всем шаблонам подов в shop и сверить полный набор совпадений", en: "Match the selector against all pod templates in shop and check the exact set of matches"},
        {ru: "Проверить, что все метки селектора есть у стабильной версии", en: "Verify that the stable pod template includes every label in the selector"},
        {ru: "Проверить, что у тестовой и стабильной версий разные имена Deployment", en: "Verify that the test and stable versions have distinct Deployment names"}
      ],
      correct: 0,
      why: {
        ru: "Обе версии могут подходить под один селектор. Проверка полного набора выявит и пропуск нужных подов, и случайное подключение тестовых.",
        en: "Both versions could match one selector. Checking the exact set catches missing stable backends and unintended test backends."
      }
    }
  ],
  "checkout-2": [
    {
      prompt: {
        ru: "В следующем релизе часть подов слушает 8080, часть — 8081. В обоих шаблонах порт называется http. Как оставить единый адрес checkout на порту 80?",
        en: "During the next rollout some pods listen on 8080 and others on 8081. Both templates name the port http. How can checkout keep a single address on port 80?"
      },
      options: [
        {ru: "Переключить targetPort с 8080 на 8081 при готовности первого нового пода", en: "Switch targetPort from 8080 to 8081 when the first new pod becomes ready"},
        {ru: "Оставить targetPort равным 8080 до завершения всей выкатки", en: "Keep targetPort at 8080 until the entire rollout has finished"},
        {ru: "Указать http в targetPort и сохранить номер порта сервиса", en: "Set targetPort to http and keep the existing Service port number"}
      ],
      correct: 2,
      why: {
        ru: "По имени http Kubernetes находит порт каждой версии пода. При одном числовом targetPort часть реплик во время обновления получит запросы на закрытый порт.",
        en: "Kubernetes resolves http to the port declared by each pod version. A single numeric targetPort would send traffic to a closed port on some replicas during the rollout."
      }
    },
    {
      prompt: {
        ru: "Все поды отвечали 200 на /ready даже во время сбоя. Какая проверка после релиза поймает ошибку маршрута от шлюза без создания реального заказа?",
        en: "Every pod returned 200 on /ready during the outage. Which release check would catch a broken route from the gateway without placing a real order?"
      },
      options: [
        {ru: "Из шлюза запросить /ready у каждого пода напрямую на порту приложения", en: "From the gateway, call /ready on each pod IP at the application port"},
        {ru: "Из шлюза запросить /ready через порт 80 сервиса checkout", en: "From the gateway, call /ready through port 80 of the checkout Service"},
        {ru: "Сверить число готовых адресов в EndpointSlice с числом реплик", en: "Compare the ready address count in EndpointSlices with the replica count"}
      ],
      correct: 1,
      why: {
        ru: "Запрос через сервис проходит по тому же маршруту до порта приложения, что и заказ. Адреса подов могут быть верными даже при ошибке в targetPort.",
        en: "A request through the Service follows the order path to the application port. Every pod address can be correct even when targetPort is wrong."
      }
    }
  ],
  "worker-1": [
    {
      prompt: {
        ru: "При следующем пике очередь снова растёт. У брокера и БД есть запас. Как увеличить пропускную способность, сохранив проверенную нагрузку на один воркер?",
        en: "The queue grows again at peak load. The broker and database have spare capacity. How can you raise throughput while keeping the tested per-worker load?"
      },
      options: [
        {ru: "Добавлять реплики с пакетом из 8 задач и следить за возрастом старейшей задачи", en: "Add replicas with batches of 8 and track the age of the oldest queued job"},
        {ru: "Удвоить пакет на каждом воркере и следить за временем обработки счёта", en: "Double the batch on each worker and monitor invoice processing time"},
        {ru: "Запускать по два параллельных пакета в каждом воркере и следить за CPU", en: "Run two batches concurrently in each worker and monitor CPU usage"}
      ],
      correct: 0,
      why: {
        ru: "Дополнительные реплики разбирают очередь параллельно при прежнем размере пакета. Возраст старейшей задачи покажет, сокращается ли ожидание клиентов.",
        en: "More replicas drain the queue in parallel while keeping each batch small. The oldest job’s age shows whether customers are waiting less."
      }
    },
    {
      prompt: {
        ru: "Поставщик изменил формат PDF. Как до выпуска проверить, что пакет из 8 новых файлов по-прежнему помещается в лимит 512 МиБ?",
        en: "The supplier changed the PDF format. Before release, how would you check whether a batch of 8 new files still fits the 512 MiB limit?"
      },
      options: [
        {ru: "Обработать обычные пакеты и сравнить среднюю память всех воркеров с лимитом", en: "Run typical batches and compare average memory across all workers with the limit"},
        {ru: "Умножить средний размер нового PDF на диске на восемь и добавить память простоя", en: "Multiply the mean PDF size on disk by eight and add idle memory usage"},
        {ru: "Прогнать серии пакетов из крупных PDF и замерить пик памяти каждого контейнера", en: "Run repeated batches of large PDFs and measure peak memory per container"}
      ],
      correct: 2,
      why: {
        ru: "Лимит действует на каждый контейнер. При обработке PDF в памяти появляются дополнительные буферы, а среднее по воркерам скрывает короткие пики.",
        en: "Each container has its own limit. PDF processing allocates extra buffers in memory, and averaging across workers hides brief peaks."
      }
    }
  ],
  "worker-2": [
    {
      prompt: {
        ru: "С полным индексом холодный старт занимает до 105 секунд. После запуска зависание нужно по-прежнему замечать за 30 секунд. Как настроить проверки?",
        en: "A cold start with the full index can take 105 seconds. After startup you still need to detect a hang within 30 seconds. Which change fits both goals?"
      },
      options: [
        {ru: "Дать livenessProbe 120 секунд на сбой, сохранить 90 секунд для startupProbe", en: "Allow liveness failures for 120 seconds and keep the 90-second startup budget"},
        {ru: "Увеличить бюджет startupProbe до 120 секунд, сохранить настройки livenessProbe", en: "Raise the startup probe budget to 120 seconds and keep the liveness settings"},
        {ru: "Отложить readinessProbe на 120 секунд, сохранить 90 секунд для startupProbe", en: "Delay readiness checks by 120 seconds and keep the 90-second startup budget"}
      ],
      correct: 1,
      why: {
        ru: "Пока startupProbe не прошла, kubelet откладывает livenessProbe. Дополнительные 30 секунд на прогрев сохранят прежнюю скорость обнаружения зависаний после запуска.",
        en: "The kubelet waits for the startup probe to succeed before running liveness checks. Extending startup time preserves fast hang detection once the worker is running."
      }
    },
    {
      prompt: {
        ru: "Воркер сам подключается к RabbitMQ. Как гарантировать, что при следующем холодном старте он не возьмёт счёт до полной загрузки индекса?",
        en: "The worker connects to RabbitMQ itself. How can you guarantee that it takes no invoice jobs until the whole index has loaded on the next cold start?"
      },
      options: [
        {ru: "Возвращать 503 на readinessProbe до загрузки последней части индекса", en: "Return 503 to readiness probes until the last index shard has loaded"},
        {ru: "Оставлять под вне списка адресов сервиса воркеров до окончания прогрева", en: "Keep the pod out of the worker Service endpoints until warm-up completes"},
        {ru: "Запускать подписку на очередь в коде воркера после загрузки индекса", en: "Start the queue consumer in the worker only after the index finishes loading"}
      ],
      correct: 2,
      why: {
        ru: "Readiness влияет на входящий трафик через сервис. Подписку на очередь открывает сам воркер, поэтому именно он должен дождаться готовности индекса.",
        en: "Readiness affects inbound Service traffic. The worker opens its own queue subscription, so it must wait for the index before it starts consuming."
      }
    }
  ],
  "rollout-1": [
    {
      prompt: {
        ru: "Три пода rates занимают 6 из 8 ядер квоты. Фоновой задаче нужно ещё одно. Как выделить ей CPU и сохранить возможность выкатить под на 2 ядра без простоя?",
        en: "Three rates pods reserve 6 of 8 quota cores. A new job needs one more. How can it run alongside a rollout that must add a 2-core pod before retiring any old pod?"
      },
      options: [
        {ru: "Согласовать квоту в 9 ядер до запуска фоновой задачи", en: "Arrange a quota of 9 cores before starting the job"},
        {ru: "Сохранить квоту в 8 ядер и добавить в пул узел на 2 ядра", en: "Keep the 8-core quota and add a 2-core node to the pool"},
        {ru: "Запускать задачу при фактической загрузке CPU ниже 50%", en: "Start the job when actual CPU utilization is below 50%"}
      ],
      correct: 0,
      why: {
        ru: "В момент создания первого нового пода квота должна покрыть 6 + 1 + 2 ядра. Свободный CPU на узлах не меняет сумму запросов в пространстве имён.",
        en: "When the first replacement pod is created, the quota must cover 6 + 1 + 2 cores. Spare CPU on nodes leaves the namespace’s total requests unchanged."
      }
    },
    {
      prompt: {
        ru: "Алерт на долгий Pending промолчал, пока квота блокировала rates. Как раньше заметить повторение этого сбоя и сразу понять причину?",
        en: "The long-Pending alert stayed silent while quota blocked rates. What would identify this failure and its cause earlier next time?"
      },
      options: [
        {ru: "Отслеживать FailedScheduling у подов rates с причиной Insufficient cpu", en: "Watch rates pods for FailedScheduling events reporting insufficient CPU"},
        {ru: "Отслеживать FailedCreate у ReplicaSet с сообщением о превышении квоты", en: "Watch ReplicaSets for FailedCreate events reporting an exceeded quota"},
        {ru: "Сравнивать число готовых реплик Deployment с желаемым числом", en: "Compare the Deployment’s ready replica count with its desired count"}
      ],
      correct: 1,
      why: {
        ru: "API отклоняет создание пода ещё до планирования. Старые реплики сохраняют готовность, а причину отказа видно в событиях нового ReplicaSet.",
        en: "The API rejects pod creation before scheduling. Old replicas can stay ready throughout the outage. The new ReplicaSet records the rejection reason."
      }
    }
  ],
  "rollout-2": [
    {
      prompt: {
        ru: "Останутся три узла и три реплики rates. На время выкатки допустимы две готовые реплики. Как обновляться без четвёртого узла, сохранив жёсткую anti-affinity?",
        en: "You’ll keep three nodes and three rates replicas. Two ready replicas suffice during updates. How can you roll out with hard anti-affinity and no fourth node?"
      },
      options: [
        {ru: "Оставить maxUnavailable=0 и поднять maxSurge до 2", en: "Keep maxUnavailable=0 and raise maxSurge to 2"},
        {ru: "Оставить maxUnavailable=0 и увеличить progressDeadlineSeconds", en: "Keep maxUnavailable=0 and increase progressDeadlineSeconds"},
        {ru: "Установить maxUnavailable=1 и maxSurge=0", en: "Set maxUnavailable=1 and maxSurge=0"}
      ],
      correct: 2,
      why: {
        ru: "Теперь Deployment может убрать одну старую реплику первой. Когда она завершится, на освободившемся узле можно разместить новую. В это время доступны две реплики.",
        en: "The Deployment can retire an old replica first. Once it terminates, the replacement can use that hostname while the other two replicas serve traffic."
      }
    },
    {
      prompt: {
        ru: "Для следующей выкатки снова нужны три готовые реплики и один дополнительный под. Как проверить запас узлов, если часть пула на обслуживании?",
        en: "The next rollout again requires three ready replicas and one surge pod. How would you check capacity while some nodes are under maintenance?"
      },
      options: [
        {ru: "Найти доступный для планирования узел без app=rates с запасом под запросы нового пода", en: "Find a schedulable node without app=rates that can fit the new pod’s requests"},
        {ru: "Проверить, что в пуле есть четыре узла со статусом Ready и разными именами", en: "Check that four nodes in the pool are Ready and have distinct hostnames"},
        {ru: "Сложить свободные ресурсы всех узлов вне обслуживания и вычесть запросы нового пода", en: "Sum spare capacity across nodes outside maintenance and subtract the new pod’s requests"}
      ],
      correct: 0,
      why: {
        ru: "Узел может оставаться Ready после cordon. Все требования должны выполняться одновременно на одном узле, включая запрет на соседство с любым подом rates.",
        en: "A cordoned node can still be Ready. One node must satisfy every constraint at once, including the rule that excludes any host already running rates."
      }
    }
  ],
  "ledger-1": [
    {
      prompt: {
        ru: "Тестовый ledger переезжает в namespace canary, где есть свой postgres. Для сверки нужна БД из payments. Как указать её при стандартном DNS кластера?",
        en: "A test ledger moves to the canary namespace, which has its own postgres. It needs the payments database for a comparison. Which name uses standard cluster DNS?"
      },
      options: [
        {ru: "Оставить короткое имя postgres", en: "Keep the short name postgres"},
        {ru: "Указать в PGHOST имя postgres.payments", en: "Set PGHOST to postgres.payments"},
        {ru: "Указать в PGHOST имя payments.postgres", en: "Set PGHOST to payments.postgres"}
      ],
      correct: 1,
      why: {
        ru: "По короткому имени под сначала ищет сервис в своём пространстве имён. В записи postgres.payments первым идёт имя сервиса, следом — его пространство имён.",
        en: "A short name searches the pod’s own namespace first. In postgres.payments the Service name comes first, followed by its namespace."
      }
    },
    {
      prompt: {
        ru: "Проверка DNS в CI проходила даже с опечаткой в PGHOST. Какой тест проверит именно то имя, которое получит процесс ledger при запуске?",
        en: "The CI DNS check passed despite a typo in PGHOST. Which test checks the exact name the ledger process will receive at startup?"
      },
      options: [
        {ru: "В новом поде прочитать PGHOST из окружения ledger и запросить этот адрес у DNS", en: "Read PGHOST from the new ledger container’s environment and resolve that value there"},
        {ru: "В новом поде выполнить nslookup для имени из манифеста Service базы данных", en: "In the new pod, look up the name in the database Service manifest"},
        {ru: "В новом поде проверить подключение по текущему ClusterIP базы данных", en: "In the new pod, test connectivity to the current database ClusterIP"}
      ],
      correct: 0,
      why: {
        ru: "Сервис postgres всё время существовал. Ошибка попала в окружение приложения, поэтому запрос по имени из манифеста успешно пройдёт даже при поломке.",
        en: "The postgres Service existed throughout the outage. The typo was in the application environment, so looking up the name from the Service manifest would still succeed."
      }
    }
  ],
  "ledger-2": [
    {
      prompt: {
        ru: "На время проверки добавили правило, разрешающее ledger весь исходящий трафик. Узкое правило для БД и DNS уже исправлено. Как вернуть прежние ограничения?",
        en: "During testing a temporary NetworkPolicy allowed all ledger egress. The narrow database and DNS rule is fixed. How do you restore the original restrictions?"
      },
      options: [
        {ru: "Применить узкое правило повторно, чтобы оно стало последним", en: "Reapply the narrow policy so that it is the most recent one"},
        {ru: "Добавить для ledger ещё одну политику с пустым списком egress", en: "Add another policy for ledger with an empty egress list"},
        {ru: "Убрать временное разрешение и проверить новые соединения из ledger", en: "Remove the temporary allowance and test new connections from ledger"}
      ],
      correct: 2,
      why: {
        ru: "Kubernetes объединяет разрешения всех применимых NetworkPolicy. Пока широкая политика выбирает ledger, узкое правило не ограничит её действие.",
        en: "Kubernetes combines the allowances of all matching NetworkPolicies. As long as the broad policy selects ledger, the narrow one cannot restrict its permissions."
      }
    },
    {
      prompt: {
        ru: "На стенде под БД слушает 5432 и 6432, входящий трафик разрешён. Как проверить, что политика ledger открыла новый порт и закрыла старый?",
        en: "The staging database pod listens on 5432 and 6432 with unrestricted ingress. How would you check that ledger egress switched from the old port to the new one?"
      },
      options: [
        {ru: "Из пода без меток ledger открыть соединения с обоими портами пода БД", en: "From a pod without ledger labels, connect to both database pod ports"},
        {ru: "Из ledger проверить, что на IP пода БД доступен порт 5432 и заблокирован 6432", en: "From ledger, verify that the database pod IP allows 5432 and blocks 6432"},
        {ru: "Из ledger проверить оба порта через сервис, публикующий только 5432", en: "From ledger, test both ports via the Service that exposes only 5432"}
      ],
      correct: 1,
      why: {
        ru: "Обе проверки должны идти от источника под действием политики к работающим портам. Если сервис публикует только 5432, отказ на 6432 возможен и без ограничений egress.",
        en: "Use the selected source pod and two working listeners. A Service exposing only 5432 would also fail on 6432 with unrestricted egress."
      }
    }
  ],
  "report-1": [
    {
      prompt: {
        ru: "CronJob возобновили в 06:01. Запуски в 05:50 и 05:55 пропущены, активных Job нет. Какой запуск ещё укладывается в startingDeadlineSeconds=600?",
        en: "The CronJob resumes at 06:01 with no active Jobs. It missed 05:50 and 05:55. Which run is still within startingDeadlineSeconds=600?"
      },
      options: [
        {ru: "Оба запуска, отсчёт начинается в момент возобновления", en: "Both runs, since the deadline starts when the CronJob resumes"},
        {ru: "Ни один, приостановка отменяет все пропущенные запуски", en: "Neither run, since suspension discards any missed schedules"},
        {ru: "Только запуск за 05:55, с него прошло всего шесть минут", en: "Only the 05:55 run, six minutes before the CronJob resumed"}
      ],
      correct: 2,
      why: {
        ru: "Окно в десять минут отсчитывается от каждого планового запуска. В 06:01 задержка для 05:50 составляет 11 минут, а для 05:55 всего 6 минут.",
        en: "The ten-minute window starts at each scheduled time. At 06:01 the 05:50 slot is eleven minutes late and the 05:55 slot is six minutes late."
      }
    },
    {
      prompt: {
        ru: "До закрытия смены нужен файл за 05:55. Какой алерт поймает пропуск, даже если во время паузы контроллер не создал ни одной Job?",
        en: "Finance needs the 05:55 file by shift close. Which alert would catch a missed export even if the controller created no Jobs during the pause?"
      },
      options: [
        {ru: "К сроку доставки нет проверенного файла за 05:55", en: "No verified file for the 05:55 slot arrived by the deadline"},
        {ru: "В течение десяти минут хотя бы одна Job завершилась с ошибкой", en: "At least one export Job has failed in the last ten minutes"},
        {ru: "Старейший активный под export работает дольше десяти минут", en: "The oldest running export pod has been active for more than ten minutes"}
      ],
      correct: 0,
      why: {
        ru: "Если запуска не было, нет ни ошибки Job, ни зависшего пода. Проверка файла за нужный интервал отражает обязательство перед бухгалтерией.",
        en: "A skipped run creates no failed Job or long-running pod. Checking for the correct file at the deadline measures the outcome finance depends on."
      }
    }
  ],
  "report-2": [
    {
      prompt: {
        ru: "Экспорт за 05:50 записал файл и завис на очистке. Запуск за 05:55 заблокирован правилом Forbid. Что узнать перед остановкой старой Job?",
        en: "The 05:50 export stalled during cleanup and Forbid blocked 05:55. What should you establish before stopping the older Job?"
      },
      options: [
        {ru: "Разрешает ли расписание новый запуск в следующем часу", en: "Whether the schedule includes another run during the next hour"},
        {ru: "Есть ли за 05:50 ровно один файл с ожидаемым содержимым", en: "Whether exactly one file for 05:50 matches the expected checksum"},
        {ru: "Остались ли свободные ресурсы для одновременного запуска двух Job", en: "Whether the namespace has enough resources for two concurrent Jobs"}
      ],
      correct: 1,
      why: {
        ru: "Запись могла завершиться до зависания. Если файл за 05:50 уже проверен, можно ограничить восстановление пропущенным интервалом 05:55.",
        en: "The upload may have committed before cleanup stalled. Verifying the earlier file lets you limit recovery to the missing 05:55 slot."
      }
    },
    {
      prompt: {
        ru: "После сбоя финансы получили два отчёта за один интервал. Как обеспечить одну публикацию, даже если повторный запуск и ручная сверка начнутся одновременно?",
        en: "Finance received duplicate reports for one slot. How can you publish once even when an automatic retry and a manual recovery start together?"
      },
      options: [
        {ru: "Добавлять к имени файла уникальный идентификатор Job при каждой попытке", en: "Include a unique Job ID in the filename on every attempt"},
        {ru: "Атомарно создавать файл по ключу интервала, если его ещё нет", en: "Atomically create the slot file only if absent"},
        {ru: "Проверять список файлов перед загрузкой под новым именем", en: "List files before uploading under a fresh filename"}
      ],
      correct: 1,
      why: {
        ru: "Две попытки могут одновременно увидеть пустой список. Атомарная запись по общему ключу интервала даст опубликовать результат только одной из них.",
        en: "Both attempts can see an empty listing. An atomic create on the same slot key lets just one writer publish the report."
      }
    }
  ],
  "tls-1": [
    {
      prompt: {
        ru: "Самопроверка HTTP-01 вернула 404, а /health на публичном API отвечает 200. Как убедиться, что запросы центра сертификации попадут к solver?",
        en: "The HTTP-01 self-check returned 404 while the public API serves 200 on /health. How can you verify that the certificate authority can reach the solver?"
      },
      options: [
        {ru: "Обратиться к поду solver по его адресу из соседнего пода в edge", en: "Call the solver pod directly from another pod in the edge namespace"},
        {ru: "Извне сверить ответ HTTP-01 по публичному имени API с ожидаемым", en: "From outside, verify the HTTP-01 response at the public hostname"},
        {ru: "Отправить запрос к /health через тот же публичный балансировщик по HTTP", en: "Request /health over HTTP through the same public load balancer"}
      ],
      correct: 1,
      why: {
        ru: "У проверки ACME отдельный путь и ожидаемое содержимое. Публичный маршрут к нему может отсутствовать, даже если API и сам solver исправны.",
        en: "ACME needs its own path and a specific response. Both the API and the solver pod can be healthy while the public route to the challenge is missing."
      }
    },
    {
      prompt: {
        ru: "На тестовом стенде есть классы ingress internal и public. Как обнаружить неверный выбор класса для HTTP-01 до выпуска в продакшен?",
        en: "A staging cluster has internal and public ingress classes. Which release check catches the wrong HTTP-01 class before the production rollout?"
      },
      options: [
        {ru: "Проверить, что у основного ingress API выбран класс public", en: "Check that the main API Ingress selects the public class"},
        {ru: "Проверить, что оба контроллера ingress имеют готовые реплики", en: "Verify that both ingress controllers have ready replicas"},
        {ru: "Запустить тестовую выдачу и проверить класс созданного ingress для solver", en: "Run a test issuance and inspect the class of the generated solver Ingress"}
      ],
      correct: 2,
      why: {
        ru: "В этом сценарии solver создаёт отдельный ingress. Проверка его класса во время тестовой выдачи выявит ошибку, даже если API настроен верно.",
        en: "Here the solver creates its own Ingress. Checking its class during test issuance catches a misconfiguration even when the main API Ingress is correct."
      }
    }
  ],
  "tls-2": [
    {
      prompt: {
        ru: "Один IP обслуживает несколько доменов. Как проверить, что клиент api.example.test после смены Secret действительно получает сертификат с серийным номером 42?",
        en: "Several domains share one IP. After changing the Secret, how do you check that clients of api.example.test actually receive certificate serial 42?"
      },
      options: [
        {ru: "Проверить номер сертификата в Secret api-live в пространстве edge", en: "Read the certificate serial in the api-live Secret in edge"},
        {ru: "Открыть TLS-соединение по IP без имени сервера и проверить номер", en: "Connect to the IP without a server name and inspect the certificate serial"},
        {ru: "Извне сверить номер сертификата с SNI api.example.test", en: "Check the public endpoint’s serial with SNI api.example.test"}
      ],
      correct: 2,
      why: {
        ru: "По SNI балансировщик выбирает сертификат для имени клиента. При подключении без имени можно увидеть сертификат по умолчанию. Данные в Secret проверяют только источник.",
        en: "SNI selects the certificate for the requested host. An IP-only handshake can show the default certificate. Reading the Secret checks only the source."
      }
    },
    {
      prompt: {
        ru: "После ротации часть клиентов всё ещё видит старый сертификат. У API три публичных адреса. Как найти отстающий узел, сохраняя проверку имени?",
        en: "Some clients still see the old certificate after rotation. The API has three public addresses. How would you isolate the stale edge while verifying the hostname?"
      },
      options: [
        {ru: "Подключиться с именем API по очереди к каждому адресу и сравнить отпечатки", en: "Connect to each address with the API hostname and compare certificate fingerprints"},
        {ru: "Трижды проверить сертификат через обычное разрешение имени API", en: "Check the certificate three times using normal DNS resolution for the API"},
        {ru: "Сравнить время последнего изменения Secret со временем выдачи сертификата", en: "Compare the Secret update time to the certificate issue time"}
      ],
      correct: 0,
      why: {
        ru: "Повторные запросы могут попасть на один и тот же адрес. Обход всех адресов с именем API покажет, где именно ещё отдают старый сертификат.",
        en: "Repeated lookups can reach the same address. Testing each address with the API hostname identifies which one still serves the previous certificate."
      }
    }
  ],
  "pipeline-1": [
    {
      prompt: {
        ru: "GitLab CI записал тег 42 в stage. Какая проверка в задаче продвижения обнаружит, что prod по-прежнему ссылается на образ 41?",
        en: "GitLab CI wrote tag 42 to stage. Which promotion check would catch the fact that production still points to image 41?"
      },
      options: [
        {ru: "Сверить образ storefront в итоговом манифесте env/prod с релизом 42", en: "Render env/prod and compare the storefront image with build 42"},
        {ru: "Проверить в реестре, что образ с тегом 42 доступен для скачивания", en: "Check that the registry allows clients to pull the image tagged 42"},
        {ru: "Проверить, что коммит продвижения попал в ветку main", en: "Verify that the promotion commit landed on the main branch"}
      ],
      correct: 0,
      why: {
        ru: "Образ есть в реестре, а коммит уже в main. Только проверка итогового манифеста для нужного окружения покажет, какую версию получит storefront.",
        en: "The registry already has the image and main contains the commit. Rendering the production overlay reveals which image the storefront deployment will actually use."
      }
    },
    {
      prompt: {
        ru: "Во время продвижения 42 кто-то переписал тег образа. Как гарантировать, что в prod попадёт именно та сборка, которую проверили в stage?",
        en: "Someone moved the image tag during promotion of build 42. How can production use exactly the image that passed testing in stage?"
      },
      options: [
        {ru: "Заново собрать образ для prod из того же коммита и проверить тег", en: "Rebuild the production image from the same commit and verify the tag"},
        {ru: "Закрепить в манифесте prod проверенный в stage digest образа", en: "Pin the production manifest to the image digest tested in stage"},
        {ru: "Оставить тег 42 и задать для подов imagePullPolicy=Always", en: "Keep tag 42 and set imagePullPolicy=Always on the pods"}
      ],
      correct: 1,
      why: {
        ru: "Digest указывает на конкретный образ. Тег может сменить значение, а повторная сборка того же кода может получить другие зависимости.",
        en: "The digest identifies a specific image. A tag can move, and rebuilding the same source can pull in different dependencies."
      }
    }
  ],
  "pipeline-2": [
    {
      prompt: {
        ru: "В main уже есть сборка 43. Argo CD показывает Synced, но /version отвечает 42. Что проверить, чтобы исключить повторную привязку к старому релизу?",
        en: "Main contains build 43. Argo CD says Synced, yet /version returns 42. Which check would rule out another pin to an old release?"
      },
      options: [
        {ru: "Сравнить количество готовых реплик storefront с желаемым", en: "Compare the storefront ready replica count against the desired count"},
        {ru: "Сверить targetRevision и применённый коммит с версией в main", en: "Check targetRevision and the applied commit against main"},
        {ru: "Убедиться, что последняя операция синхронизации завершилась успешно", en: "Verify that the last synchronization operation completed successfully"}
      ],
      correct: 1,
      why: {
        ru: "Synced означает соответствие выбранной ревизии. Проверка источника и применённого коммита покажет, действительно ли приложение следует нужной версии main.",
        en: "Synced refers to the configured revision. Checking both the source and the applied commit shows whether the application follows the intended version of main."
      }
    },
    {
      prompt: {
        ru: "Родительское приложение восстанавливает конфигурацию storefront из Git. После ручной смены ревизии снова появился release-41. Как закрепить исправление?",
        en: "A parent application reconciles storefront from Git. The release-41 pin returned after a manual edit. How can you make the fix survive reconciliation?"
      },
      options: [
        {ru: "Повторно синхронизировать storefront после каждой синхронизации родителя", en: "Resync storefront after each synchronization of its parent"},
        {ru: "Указать main вручную ещё раз и обновить кэш дочернего приложения", en: "Set main manually again and refresh the child application cache"},
        {ru: "Исправить манифест Application в Git и синхронизировать родителя", en: "Update the child Application manifest in Git and sync the parent"}
      ],
      correct: 2,
      why: {
        ru: "Родитель берёт желаемую ревизию storefront из манифеста дочернего приложения. Пока там указан release-41, очередная синхронизация может вернуть старую настройку.",
        en: "The parent reads the desired storefront revision from the child Application manifest. As long as it still specifies release-41, the next sync can restore that pin."
      }
    }
  ],
  "disk-1": [
    {
      prompt: {
        ru: "Хранилище переводят на другой CSI-драйвер. Что проверить до следующего увеличения PVC, чтобы заранее выявить запрет на расширение?",
        en: "Storage is moving to a different CSI driver. What should you check before the next PVC resize to catch a restriction on volume expansion?"
      },
      options: [
        {ru: "Сверить суммарное свободное место на узлах с размером нового тома", en: "Compare free space across worker nodes with the new volume size"},
        {ru: "Проверить у PVC состояние Bound и режим доступа ReadWriteOnce", en: "Check the PVC for Bound status and the ReadWriteOnce access mode"},
        {ru: "Проверить allowVolumeExpansion у класса и возможность расширения в CSI", en: "Check allowVolumeExpansion on the class and CSI driver support for expansion"}
      ],
      correct: 2,
      why: {
        ru: "Уже подключённый том может исправно работать при запрете на изменение размера. Для увеличения нужны разрешение в классе хранения и поддержка со стороны драйвера.",
        en: "A bound volume can work normally with expansion disabled. Resizing needs both permission in the StorageClass and support from the driver."
      }
    },
    {
      prompt: {
        ru: "Запрос на 40 ГиБ принят. Как подтвердить, что процесс загрузки уже видит дополнительное место именно на томе media?",
        en: "The request for 40 GiB was accepted. What would prove that the upload process can now use the extra capacity on the media volume?"
      },
      options: [
        {ru: "Сверить объём в spec.resources.requests.storage с запросом на 40 ГиБ", en: "Compare spec.resources.requests.storage with the request for 40 GiB"},
        {ru: "Проверить свободное место в корневой файловой системе узла с подом", en: "Check free space on the root filesystem of the node hosting the pod"},
        {ru: "В контейнере проверить размер /media, запись и чтение файла", en: "Check /media size and file writes and reads in the container"}
      ],
      correct: 2,
      why: {
        ru: "Запрошенный объём отражает желаемое состояние. Проверка файловой системы в контейнере покажет доступную ёмкость и подтвердит возможность записи в нужную точку монтирования.",
        en: "The requested size records desired capacity. Inspecting the mounted filesystem and testing a write from the container verify the usable capacity and upload path."
      }
    }
  ],
  "disk-2": [
    {
      prompt: {
        ru: "Квота requests.storage теперь 80 ГиБ. PVC media запрашивает 40 ГиБ, ещё один PVC запрашивает 15 ГиБ. Сколько осталось для третьего PVC?",
        en: "The requests.storage quota is now 80 GiB. The media claim requests 40 GiB and another claim requests 15 GiB. How much is left for a third claim?"
      },
      options: [
        {ru: "До 25 ГиБ с учётом обоих запросов", en: "Up to 25 GiB after counting both claims"},
        {ru: "До 40 ГиБ с учётом только запроса media", en: "Up to 40 GiB counting only the media claim"},
        {ru: "До 65 ГиБ, если на media пока нет файлов", en: "Up to 65 GiB if the media volume is still empty"}
      ],
      correct: 0,
      why: {
        ru: "Квота учитывает запросы всех PVC пространства имён. Два запроса заняли 55 ГиБ, поэтому из 80 ГиБ остаётся 25 ГиБ независимо от количества записанных файлов.",
        en: "The quota counts requests across the namespace. The two claims reserve 55 GiB, leaving 25 GiB of the 80 GiB quota regardless of how many files are stored."
      }
    },
    {
      prompt: {
        ru: "После очистки файлов загрузки снова проходят, но запрос на расширение всё ещё отклонён квотой. Как выявить этот риск до следующего заполнения тома?",
        en: "Deleting files restored uploads, yet quota still blocks the resize. How can you detect this risk before the volume fills again?"
      },
      options: [
        {ru: "Установить более раннее предупреждение о заполнении файловой системы", en: "Alert at a lower filesystem usage threshold"},
        {ru: "Сравнивать запас квоты requests.storage с плановым приростом PVC", en: "Compare requests.storage headroom with planned growth"},
        {ru: "Следить за суммарной ёмкостью свободных дисков в пуле хранилища", en: "Monitor total free disk capacity in the storage pool"}
      ],
      correct: 1,
      why: {
        ru: "Очистка освободила место внутри тома. Запрос PVC остался прежним. Разность Hard и Used покажет, достаточно ли запаса квоты для планируемого увеличения.",
        en: "Cleanup freed space inside the volume. The PVC request stayed the same. Subtracting Used from Hard shows whether the quota can cover the planned increase."
      }
    }
  ],
  "pager-1": [
    {
      prompt: {
        ru: "После правки маршрута в Alertmanager нужно отправлять critical в oncall, а warning в archive. Что проверить в CI на двух одинаковых алертах с разной severity?",
        en: "The updated Alertmanager route should send critical to oncall and warning to archive. What should CI check using alerts that differ only in severity?"
      },
      options: [
        {ru: "Сравнить итоговый набор получателей каждого алерта с ожидаемым", en: "Check the exact receiver set for each alert"},
        {ru: "Проверить, что для каждого алерта найден хотя бы один получатель", en: "Check that each alert reaches at least one receiver"},
        {ru: "Убедиться, что оба получателя определены в конфигурации", en: "Confirm that both receivers exist in the configuration"}
      ],
      correct: 0,
      why: {
        ru: "Маршрут по умолчанию может отправить оба алерта в архив. Сравнение полного набора получателей выявит и пропущенный вызов, и лишнее оповещение.",
        en: "The fallback can send both alerts to the archive. Checking the exact receiver sets catches both a missed page and an unintended notification."
      }
    },
    {
      prompt: {
        ru: "Дерево маршрутов ожидает severity=critical. У Watchdog это значение попало только в annotations. Как исправить правило, сохранив текущий маршрут?",
        en: "The route matches severity=critical. Watchdog only has this entry in annotations. How do you fix the alert rule while preserving the route?"
      },
      options: [
        {ru: "Добавить severity=critical в текст аннотации summary", en: "Include severity=critical in the summary annotation text"},
        {ru: "Добавить слово critical в имя алерта Watchdog", en: "Add the word critical to the Watchdog alert name"},
        {ru: "Задать severity со значением critical в labels правила", en: "Set severity to critical in the rule’s labels"}
      ],
      correct: 2,
      why: {
        ru: "Условие маршрута проверяет метку severity. Имя алерта и текст аннотации не заполняют эту метку.",
        en: "The route matches the severity label. Changing the alert name or annotation text leaves that label unset."
      }
    }
  ],
  "pager-2": [
    {
      prompt: {
        ru: "В логе есть receiver=oncall и HTTP 404 от /v1/notify. У получателя доступен только /v2/notify. На каком участке нужно проверить исправление?",
        en: "The log shows receiver=oncall and HTTP 404 from /v1/notify. The receiver supports only /v2/notify. Where should you verify the fix?"
      },
      options: [
        {ru: "В Prometheus сверить длительность состояния firing с интервалом вычисления правила", en: "Compare the Prometheus firing duration with the rule evaluation interval"},
        {ru: "В логах доставки найти POST на /v2/notify и ответ получателя на тестовый алерт", en: "Find the POST to /v2/notify and the receiver’s response for the test alert in delivery logs"},
        {ru: "В дереве маршрутов проверить порядок правил для severity=critical", en: "Review the order of severity=critical matchers in the routing tree"}
      ],
      correct: 1,
      why: {
        ru: "Alertmanager уже выбрал oncall и отправил запрос. Подтверждение от нового адреса проверяет именно тот участок, где произошёл сбой.",
        en: "Alertmanager already selected oncall and made a request. A response from the new path tests the part of the delivery chain that failed."
      }
    },
    {
      prompt: {
        ru: "Вебхук ответил 202. Как во время учебной проверки убедиться, что оповещение дошло до дежурного?",
        en: "The webhook returned 202. The team also wants to verify delivery to the on-call engineer. What should the team check during a scheduled drill?"
      },
      options: [
        {ru: "Дождаться подтверждения от дежурного по ID вызова", en: "Require an acknowledgment from the engineer for the test page ID"},
        {ru: "Проверить, что счётчик ошибок отправки Alertmanager не вырос", en: "Check that the Alertmanager notification failure count stayed flat"},
        {ru: "Сверить время ответа вебхука с порогом задержки доставки", en: "Compare the webhook response time against the delivery latency target"}
      ],
      correct: 0,
      why: {
        ru: "Код 202 означает, что вебхук принял запрос. Подтверждение конкретного вызова дежурным проверяет и дальнейшую доставку.",
        en: "A 202 response means the webhook accepted the request. An acknowledgment from the engineer tied to that page also verifies downstream delivery."
      }
    }
  ],
  "access-1": [
    {
      prompt: {
        ru: "В secrets и staging есть ServiceAccount с именем broker. Роль Vault допускает только broker из secrets. Что сверить в шаблоне пода и манифесте Deployment?",
        en: "Both secrets and staging have a ServiceAccount named broker. The Vault role only allows broker in secrets. What must match in the workload manifest?"
      },
      options: [
        {ru: "Сравнить имя Deployment с именем роли аутентификации в Vault", en: "Match the Deployment name to the Kubernetes auth role in Vault"},
        {ru: "Сравнить метку app пода с именем учётной записи", en: "Match the pod’s app label to the service account name"},
        {ru: "Сверить serviceAccountName и namespace с привязками роли", en: "Match serviceAccountName and namespace to the bindings"}
      ],
      correct: 2,
      why: {
        ru: "Роль допускает конкретную пару имени и пространства имён. Одноимённая учётная запись в staging представляет другую идентичность.",
        en: "The role expects a particular name and namespace together. The same account name in staging represents a different identity."
      }
    },
    {
      prompt: {
        ru: "Шаблон исправили, но часть старых подов access ещё работает. Как проверить, что новые сессии используют broker во всех репликах?",
        en: "The template is fixed, but some old access pods are still running. How would you confirm that all replicas use broker for fresh sessions?"
      },
      options: [
        {ru: "Дождаться конца выкатки, сверить учётную запись каждого пода и проверить новый вход", en: "Wait for rollout completion, check each pod’s account and test a fresh login"},
        {ru: "Проверить, что в namespace secrets есть учётная запись broker", en: "Check that the broker service account exists in the secrets namespace"},
        {ru: "Получить один успешный ответ через сервис во время обновления", en: "Collect one successful response through the Service during the rollout"}
      ],
      correct: 0,
      why: {
        ru: "Во время выкатки сервис может направить пробу в уже обновлённую реплику. Проверка всех оставшихся подов и нового входа покажет, что переход завершён.",
        en: "During a rollout a probe can hit a single updated replica. Checking every remaining pod and a fresh login verifies the transition."
      }
    }
  ],
  "access-2": [
    {
      prompt: {
        ru: "Под работает от имени broker. В логе Vault указаны reviewer=vault-auth и запрет TokenReview. Для какой учётной записи нужно проверить разрешения?",
        en: "The pod runs as broker. Vault logs show reviewer=vault-auth and a forbidden TokenReview. Which identity should you check for the missing permission?"
      },
      options: [
        {ru: "Для vault-auth, от имени которой Vault проверяет токен", en: "Check vault-auth, the reviewer that submits TokenReview"},
        {ru: "Для broker, от имени которой приложение входит в Vault", en: "Check broker, the workload identity presented to Vault"},
        {ru: "Для учётной записи контроллера, который обновил Deployment access", en: "Check the controller account that rolled out the access Deployment"}
      ],
      correct: 0,
      why: {
        ru: "Для этой конфигурации клиент и проверяющая сторона используют разные учётные записи. Запрос TokenReview к API Kubernetes отправляет vault-auth.",
        en: "This configuration uses separate accounts for the client and reviewer. The TokenReview request to the Kubernetes API comes from vault-auth."
      }
    },
    {
      prompt: {
        ru: "После исправления роли клиент вошёл в Vault на 15 минут. Как подтвердить, что в этом новом сеансе сработала и проверка токена в Kubernetes?",
        en: "After the fix the client obtained a 15-minute Vault session. How do you confirm that Kubernetes token validation also succeeded for this login?"
      },
      options: [
        {ru: "Убедиться, что обе реплики access остались в статусе Ready", en: "Confirm that both access replicas remained Ready"},
        {ru: "Сопоставить успешный TokenReview в журнале Vault с новым входом под ролью broker", en: "Correlate a successful TokenReview in the Vault log with the new broker login"},
        {ru: "Убедиться, что в шаблоне Deployment указана учётная запись broker", en: "Inspect the Deployment template for the broker service account"}
      ],
      correct: 1,
      why: {
        ru: "У подов уже была верная учётная запись. Успешный TokenReview для конкретного входа подтверждает, что Vault снова может проверять токены.",
        en: "The pods already had the right account. A successful TokenReview for this login confirms that Vault can validate the workload token again."
      }
    }
  ]
};

const legacyInterviewQuestions = {...interviewQuestions};
if (typeof pairs !== "undefined") {
  for (const pair of pairs) if (pair.extra) {
    pair.nights.forEach((night, i) => {
      const id = pair.id + "-" + (i + 1);
      const other = pair.nights[1 - i];
      if (!interviewQuestions[id]) {
        // New YAML pairs remain playable before custom follow-ups are written.
        interviewQuestions[id] = [
          {
            prompt: {
              ru: "Какое наблюдение подтверждает причину сбоя " + id + "?",
              en: "Which observation supports your diagnosis of " + id + "?"
            },
            options: [other.report.evidence[2 - i], night.report.evidence[i + 1], other.report.evidence[3]],
            correct: 1,
            why: night.report.evidence[3]
          },
          {
            prompt: {
              ru: "Какое действие стоит записать в инструкцию по восстановлению после сбоя " + id + "?",
              en: "Which change belongs in the recovery runbook for " + id + "?"
            },
            options: pair.fixes,
            correct: night.fix,
            why: night.cause
          }
        ];
        legacyInterviewQuestions[id] = interviewQuestions[id];
        return;
      }
      // v1.0.0 stored answers as indices into these original options.
      const question = (prompt, answer, alternative, decoy, why, correct) => {
        const options = [alternative, decoy];
        options.splice(correct, 0, answer);
        return {prompt, options, correct, why};
      };
      legacyInterviewQuestions[id] = [
        question({
          en: "Which observation isolates the cause of this alert even though the pods were Ready?",
          ru: "Какое наблюдение указывает на причину алерта при готовых подах?"
        }, night.report.evidence[i + 1], other.report.evidence[2 - i], {
          en: "The Deployment scaled a ReplicaSet five minutes ago.",
          ru: "Пять минут назад Deployment изменил размер ReplicaSet."
        }, night.report.evidence[3], (pair.extra.ticket + i) % 3),
        question({
          en: "The probe passes again. Which safeguard addresses the failure you just reproduced?",
          ru: "Проба снова проходит. Какая мера поможет предотвратить именно этот сбой?"
        }, night.prevent, other.prevent, {
          en: "Set a minimum of four replicas and spread them across zones.",
          ru: "Задать минимум четыре реплики и распределить их между зонами."
        }, night.cause, (pair.extra.ticket * 2 + 2 - i) % 3)
      ];
    });
  }
}
