const findings = {
  "checkout-1": {
    headline: {
      ru: "Селектор сервиса не совпал с метками подов",
      en: "Service selector missed all three pods"
    },
    evidence: {
      1: {
        ru: "Сервис искал app=checkout-api и не нашёл ни одного адреса.",
        en: "The Service selected app=checkout-api and found no endpoints."
      },
      2: {
        ru: "Все три пода checkout работали с меткой app=checkout.",
        en: "All three running checkout pods had the label app=checkout."
      }
    },
    restored: {
      ru: "Шлюз трижды подряд вернул HTTP 201 на POST /checkout.",
      en: "The gateway returned HTTP 201 for three consecutive POST /checkout requests."
    }
  },
  "checkout-2": {
    headline: {
      ru: "Сервис направлял запросы на неверный порт",
      en: "Service routed traffic to the wrong port"
    },
    evidence: {
      1: {
        ru: "У всех трёх адресов сервиса был указан порт 8081.",
        en: "The Service listed port 8081 for all three endpoints."
      },
      3: {
        ru: "При запуске checkout открыл порт 8080 для HTTP-запросов.",
        en: "The checkout startup log showed HTTP listening on port 8080."
      }
    },
    restored: {
      ru: "Шлюз трижды подряд вернул HTTP 201 на POST /checkout.",
      en: "The gateway returned HTTP 201 for three consecutive POST /checkout requests."
    }
  },
  "worker-1": {
    headline: {
      ru: "Пакет из 64 PDF превысил лимит памяти",
      en: "A 64-PDF batch exceeded the memory limit"
    },
    evidence: {
      1: {
        ru: "В статусе контейнера видны лимит 512 МиБ и причина остановки OOMKilled.",
        en: "The container had a 512 MiB limit and its last run ended in OOMKilled."
      },
      3: {
        ru: "После загрузки 32 из 64 PDF воркер уже занимал 500 МиБ.",
        en: "The worker was using 500 MiB after buffering 32 of 64 PDFs."
      }
    },
    restored: {
      ru: "Оба новых пода воркеров готовы и работают без перезапусков.",
      en: "Both new worker pods are ready and running with zero restarts."
    }
  },
  "worker-2": {
    headline: {
      ru: "livenessProbe прерывала прогрев воркера",
      en: "Liveness checks interrupted worker warm-up"
    },
    evidence: {
      3: {
        ru: "Воркер получил SIGTERM, пока ещё загружал индекс.",
        en: "The worker received SIGTERM while it was still loading the index."
      },
      4: {
        ru: "После ответа HTTP 503 на livenessProbe Kubernetes перезапустил воркер.",
        en: "Kubernetes restarted the worker after the liveness probe got HTTP 503."
      }
    },
    restored: {
      ru: "Оба новых пода воркеров готовы и работают без перезапусков.",
      en: "Both new worker pods are ready and running with zero restarts."
    }
  },
  "rollout-1": {
    headline: {
      ru: "Квоты CPU не хватило для нового пода",
      en: "CPU quota blocked the new pod"
    },
    evidence: {
      2: {
        ru: "Из 7 ядер квоты уже занято 6, а новый под запросил ещё 2.",
        en: "The new pod requested 2 cores with 6 of 7 already reserved."
      },
      3: {
        ru: "Init-контейнер load-index запросил 2 ядра, а приложение rates — 1,5.",
        en: "The load-index init container requested 2 cores and rates requested 1.5."
      }
    },
    restored: {
      ru: "Все три новые реплики готовы, старых реплик не осталось.",
      en: "All three new replicas are ready and the old ReplicaSet is at zero."
    }
  },
  "rollout-2": {
    headline: {
      ru: "Правило anti-affinity исключило все узлы",
      en: "Pod anti-affinity ruled out all three nodes"
    },
    evidence: {
      2: {
        ru: "Планировщик отклонил все три узла из-за правила anti-affinity.",
        en: "The scheduler rejected all three nodes due to pod anti-affinity."
      },
      4: {
        ru: "Правило запрещает размещать два пода с app=rates на одном узле.",
        en: "The rule forbids two pods with app=rates from sharing a hostname."
      }
    },
    restored: {
      ru: "Все три новые реплики готовы, старых реплик не осталось.",
      en: "All three new replicas are ready and the old ReplicaSet is at zero."
    }
  },
  "ledger-1": {
    headline: {
      ru: "В имени хоста PostgreSQL пропустили букву",
      en: "The PostgreSQL hostname was missing a letter"
    },
    evidence: {
      1: {
        ru: "В payments сервис базы данных называется postgres.",
        en: "The database Service in payments is named postgres."
      },
      3: {
        ru: "Приложение ledger искало базу по имени postgre без последней буквы s.",
        en: "Ledger used the host postgre, missing the final s."
      }
    },
    restored: {
      ru: "В поде ledger проверка pg_isready подтвердила доступ к postgres на порту 5432.",
      en: "From the ledger pod, pg_isready reached postgres on port 5432."
    }
  },
  "ledger-2": {
    headline: {
      ru: "Политика egress разрешала другой порт",
      en: "The egress policy allowed the wrong port"
    },
    evidence: {
      2: {
        ru: "Для подов ledger политика разрешала доступ к подам PostgreSQL только по TCP 6432.",
        en: "The policy allowed ledger to reach the database pods only on TCP 6432."
      },
      3: {
        ru: "Подключение к 10.96.14.64 на порту 5432 завершилось по тайм-ауту.",
        en: "The connection to 10.96.14.64 on port 5432 timed out."
      }
    },
    restored: {
      ru: "После правки политики pg_isready получил ответ от postgres на порту 5432.",
      en: "After the rule change, pg_isready received a response from postgres on port 5432."
    }
  }
};

if (typeof pairs !== "undefined") {
  for (const pair of pairs) if (pair.extra) {
    pair.nights.forEach((night, i) => { findings[pair.id + "-" + (i + 1)] = night.report; });
  }
}
