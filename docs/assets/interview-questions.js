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
  ]
};

if (typeof pairs !== "undefined") {
  for (const pair of pairs) if (pair.extra) {
    pair.nights.forEach((night, i) => {
      const other = pair.nights[1 - i];
      const question = (prompt, answer, alternative, decoy, why, correct) => {
        const options = [alternative, decoy];
        options.splice(correct, 0, answer);
        return {prompt, options, correct, why};
      };
      interviewQuestions[pair.id + "-" + (i + 1)] = [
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
