const kit = {
  "posts": [
    {
      "slug": "about/telegram.txt",
      "channel": "Telegram",
      "topic": "Ночная смена",
      "lang": "RU",
      "media": 3,
      "tip": "Начало первой ночи Checkout без спойлеров.",
      "body": "02:17. В магазине началась распродажа. Корзина работает, но каждый заказ падает с 503.\n\nОткрываешь терминал, вводишь kubectl get pods. Все три пода checkout готовы. Перезапусков ноль.\n\nКакую команду введёшь следующей?\n\nЯ сделал Kube After Dark, чтобы в такой ситуации можно было потренироваться прямо в браузере. В первую ночь ищешь причину, чинишь сервис и проверяешь, что заказы пошли. Во вторую приходит тот же алерт. Вчерашнее исправление уже не поможет.\n\nНачать смену без регистрации и своего кластера\nhttps://escloseeysss.github.io/kube-after-dark/?lang=ru#checkout-1\n\nВ комментариях оставь одну команду, без спойлеров. А если тренажёр пригодился, буду рад звезде на GitHub.\nhttps://github.com/escloseeysss/kube-after-dark"
    },
    {
      "slug": "about/linkedin.txt",
      "channel": "LinkedIn",
      "topic": "The second night",
      "lang": "EN",
      "media": 0,
      "tip": "Короткое демо терминала и графиков Grafana на английском.",
      "body": "Every checkout request returns 503. All three pods are Ready.\n\nWhat would you type after kubectl get pods?\n\nI built Kube After Dark, a Kubernetes on-call game you can play in a browser. My favourite part is the second night. The pager shows the same alert, the pods look just as healthy, and the fix that worked yesterday won’t help.\n\nIn Senior mode, you can inspect the release, change a Helm value and check the result in the simulated cluster. Then you have to show that customers can place orders again.\n\nTry both nights here. You won’t need a cluster or an account.\nhttps://escloseeysss.github.io/kube-after-dark/#checkout-1\n\nWhich observation made you change your mind on night two? I’d love to hear your reasoning without giving away the fix.\n\nSource code and feedback\nhttps://github.com/escloseeysss/kube-after-dark\n\n#Kubernetes #SRE #DevOps"
    },
    {
      "slug": "about/x.txt",
      "channel": "X",
      "topic": "One command",
      "lang": "EN",
      "media": 1,
      "tip": "Обложка проекта для короткого анонса.",
      "body": "02:17 UTC. Every checkout returns 503. All three pods are Ready.\n\nWhat’s your next kubectl command?\n\nI made Kube After Dark, a browser game where the same alert wakes you up twice. Different root cause each night.\n\nhttps://escloseeysss.github.io/kube-after-dark/#checkout-1"
    },
    {
      "slug": "about/show-hn.txt",
      "channel": "Show HN",
      "topic": "A browser simulator",
      "lang": "EN",
      "media": null,
      "tip": "Заголовок, ссылка на игру и комментарий автора.",
      "body": "Show HN: Kube After Dark – Debug the same Kubernetes alert twice\nhttps://escloseeysss.github.io/kube-after-dark/#checkout-1\n\nI wanted to practise the moment when a familiar alert makes you reach for yesterday’s fix. So I built pairs of incidents that start with the same symptom and diverge as you investigate them.\n\nTry the two checkout nights first. If you already use kubectl, switch to Senior. The browser simulates a subset of kubectl, Helm, PromQL and Loki. There’s no cluster behind the terminal. Type help to see what it understands.\n\nI’m interested in where the simulation breaks down. What was the first command you tried that it didn’t understand, and what did you expect to learn from it?\n\nhttps://github.com/escloseeysss/kube-after-dark"
    },
    {
      "slug": "release/github.md",
      "channel": "GitHub Release",
      "topic": "Release notes",
      "lang": "EN",
      "media": 1,
      "tip": "Описание обновления в Markdown.",
      "body": "# Kube After Dark adds two PostgreSQL incidents, friend challenges and interviews\n\nAt 05:28 UTC, every Ledger pod is Ready, but all 100 transactions in the last minute have failed. Investigate both nights to see where the connection to PostgreSQL breaks.\n\n- [Play Ledger](https://escloseeysss.github.io/kube-after-dark/#ledger-1) and compare DNS responses and TCP timeouts in Grafana. The game now has eight incidents across four pairs.\n- [Challenge a friend](https://escloseeysss.github.io/kube-after-dark/?mode=friend) with a command target or a Senior score. The link carries the rules and optional score. Your commands stay private.\n- [Start an interview](https://escloseeysss.github.io/kube-after-dark/?mode=interview). Restore a randomly selected service and answer two questions in 15 minutes. Finish both parts with at least 80/100 to pass. Download the assessment as Markdown.\n\nNew to the game? [Start with Checkout](https://escloseeysss.github.io/kube-after-dark/#checkout-1) and type `help` in the simulated terminal."
    },
    {
      "slug": "release/telegram-ledger.txt",
      "channel": "Telegram",
      "topic": "Сбой Ledger",
      "lang": "RU",
      "media": 5,
      "tip": "Две ночи Ledger без спойлеров.",
      "body": "05:28 UTC. За последнюю минуту не прошла ни одна из ста транзакций. У сервиса ledger три готовых пода, но ни один из них не может подключиться к PostgreSQL.\n\nВ Kube After Dark я добавил ещё две ночи. В обеих теряется связь с базой. Чтобы отличить один сбой от другого, пригодятся логи приложения, DNS и правила NetworkPolicy.\n\nНачать с первой ночи\nhttps://escloseeysss.github.io/kube-after-dark/?lang=ru#ledger-1\n\nКогда пройдёшь обе, загляни в Grafana и сравни графики. Какой сигнал помог тебе первым?"
    },
    {
      "slug": "release/telegram-friend.txt",
      "channel": "Telegram",
      "topic": "Вызов другу",
      "lang": "RU",
      "media": 6,
      "tip": "Готовый вызов для первой ночи Checkout. Цель — восемь команд.",
      "body": "Уложишься в восемь команд, если все поды готовы, а каждый заказ получает 503?\n\nВ Kube After Dark появился «Вызов другу». Я выбрал первую ночь Checkout и поставил цель в восемь команд. В этот счёт входят и исправление, и проверка, что заказы снова проходят.\n\nПринять вызов\nhttps://escloseeysss.github.io/kube-after-dark/?mode=friend&v=1&case=checkout-1&day=2026-12-19&par=8&lang=ru\n\nНапиши, сколько команд у тебя ушло. Сами команды оставим в секрете, чтобы остальные тоже могли сыграть."
    },
    {
      "slug": "release/linkedin-interview.txt",
      "channel": "LinkedIn",
      "topic": "Interview mode",
      "lang": "EN",
      "media": 8,
      "tip": "Интервью на 15 минут с двумя вопросами по инциденту.",
      "body": "You restored PostgreSQL connectivity by temporarily allowing all outbound traffic. The narrow rules for DNS and the database are in place now.\n\nHow would you check that it’s safe to remove the temporary rule?\n\nThat’s the kind of follow-up I wanted in a Kubernetes interview. I added an interview mode to Kube After Dark so you can practise the whole conversation.\n\nYou get 15 minutes, one random incident and two questions about the incident you just handled. The hands-on part is worth 60 points. The questions are worth 40. Finish both parts with at least 80 to pass, then download your assessment as Markdown.\n\nTry it in your browser\nhttps://escloseeysss.github.io/kube-after-dark/?mode=interview\n\nWhat follow-up would you ask after a successful recovery?\n\n#Kubernetes #DevOps #SRE"
    },
    {
      "slug": "about/habr.md",
      "channel": "Хабр",
      "topic": "Разбор Checkout",
      "lang": "RU",
      "media": 4,
      "tip": "Статья раскрывает решение первой ночи Checkout.",
      "body": "# Все поды готовы, а checkout возвращает 503. Как я устроил две ночные смены в браузере\n\n02:17 UTC. Началась распродажа. Покупатели добавляют товары в корзину, но оформить заказ не удаётся никому. У всех трёх подов checkout в колонке READY стоит `1/1`. За четыре минуты ни одного рестарта.\n\nЧто вы проверите следующим?\n\nЯ сделал [Kube After Dark](https://github.com/escloseeysss/kube-after-dark), чтобы можно было дважды ответить на этот вопрос. В первую ночь вы находите причину, чините сервис и убеждаетесь, что заказы проходят. Во вторую приходят тот же алерт и тот же вывод `kubectl get pods`. А вчерашнее исправление уже не поможет.\n\nЕсли хотите сначала разобраться сами, [откройте первую ночь в браузере](https://escloseeysss.github.io/kube-after-dark/?lang=ru#checkout-1). Дальше я покажу её решение. Вторую оставлю вам.\n\n## Куда шлюз отправляет заказы\n\nДля разбора я выбрал [режим Senior DevOps](https://escloseeysss.github.io/kube-after-dark/?lang=ru&mode=senior#checkout-1). В нём команды нужно вводить вручную. Терминал уже работает в пространстве имён `shop`. Начну с трёх последних запросов к шлюзу.\n\n```text\n$ kubectl logs deploy/gateway --tail=3\n02:16:53 POST /checkout 503 upstream=checkout:80\n02:16:55 POST /checkout 503 upstream=checkout:80\n02:16:59 POST /checkout 503 upstream=checkout:80\n```\n\nШлюз указывает на `checkout:80`. Какие адреса подов видит этот Service?\n\nИз вывода `describe` я оставил только селектор и адреса.\n\n```text\n$ kubectl describe svc checkout\nSelector:          app=checkout-api\nEndpoints:         <none>\n\n$ kubectl get pods -L app\nNAME                       READY  STATUS   RESTARTS   AGE   APP\ncheckout-76d8f6cd9b-4rj7n  1/1    Running  0          4m    checkout\ncheckout-76d8f6cd9b-b8x2q  1/1    Running  0          4m    checkout\ncheckout-76d8f6cd9b-jv6kc  1/1    Running  0          4m    checkout\ngateway-67655894d9-w9f6p   1/1    Running  0          6d    gateway\n```\n\nСервис ищет `app=checkout-api`. У каждой реплики стоит `app=checkout`. Вот почему при трёх готовых подах список адресов пуст. Если удвоить число реплик, подов станет шесть. Селектор по-прежнему не выберет ни одного.\n\nЧерез `helm get values checkout` нахожу `checkout-api` в поле `service.selector.app`. Меняю только этот параметр и снова читаю лог шлюза.\n\n```text\n$ helm upgrade checkout ./chart --reuse-values --set service.selector.app=checkout\n$ kubectl logs deploy/gateway --tail=3\n02:18:02 POST /checkout 201 upstream=checkout:80\n02:18:04 POST /checkout 201 upstream=checkout:80\n02:18:05 POST /checkout 201 upstream=checkout:80\n```\n\nТри заказа прошли. Почему же тренажёр всё ещё ждёт проверки?\n\n## Три успешных запроса и одна ловушка со средним\n\nЛог говорит о трёх конкретных заказах. Чтобы оценить весь поток, посмотрю на долю ответов 503 на шлюзе.\n\nСразу после исправления `promql avg_over_time(checkout_http_503_percent[5m])` вернёт **80**. Последние пять минутных замеров в сценарии — 100, 100, 100, 100 и 0. Четыре из них ещё относятся к аварии.\n\nЗапрошу текущее значение с фильтром по имени сервиса, который только что починил. Команда `promql checkout_http_503_percent{app=\"checkout\"}` вернёт `(empty vector)`. Ошибки считает шлюз, поэтому на метрике стоит метка `app=\"gateway\"`. Если принять пустую выборку за ноль, можно закрыть инцидент в тот момент, когда пропали данные.\n\nУбираю фильтр. Запрос `promql checkout_http_503_percent` показывает **0**. На панели «Запросы к шлюзу» в Grafana видно, что за минуту прошло 60 успешных заказов. Теперь я знаю, что поток запросов сохранился.\n\nВ режиме Senior DevOps после изменения релиза тренажёр ждёт проверки кластера и метрики сервиса. Порядок свободный. Если дважды перечитать лог шлюза, зачтётся одна проверка.\n\nВ [обработчике запросов](https://github.com/escloseeysss/kube-after-dark/blob/main/docs/assets/telemetry.js) я проверяю, что PromQL вернул хотя бы один ряд с текущим значением целевой метрики. Из трёх запросов засчитывается только последний. На реальном дежурстве я бы ещё понаблюдал, удерживается ли результат под нагрузкой.\n\n## Вторая ночь\n\nВ Kube After Dark восемь инцидентов. Помимо оформления заказов, есть очередь счетов, зависшее обновление курсов валют и потеря связи с PostgreSQL. Для каждой пары я оставил одинаковый симптом и поменял причину.\n\nКластер и регистрация не нужны. Браузер моделирует ответы на поддерживаемые команды. Посмотреть доступный синтаксис можно через `help`. Есть и [интервью на 15 минут](https://escloseeysss.github.io/kube-after-dark/?lang=ru&mode=interview) с одним случайным инцидентом и двумя вопросами по нему.\n\nНа вторую смену можно [перейти сразу](https://escloseeysss.github.io/kube-after-dark/?lang=ru#checkout-2). В какой момент второй ночи вы решили отказаться от вчерашней гипотезы? Напишите в комментариях одну команду, которая помогла, или ту, которой вам не хватило. Само решение оставим следующим дежурным.\n\nЕсли тренировка пригодилась, буду рад звезде на [GitHub](https://github.com/escloseeysss/kube-after-dark)."
    }
  ],
  "pages": [
    {
      "title": "Ночная смена",
      "alt": "///  02:17 UTC\nKube\nAfter Dark\nТренажёр дежурств\nв Kubernetes\n@escloseeysss",
      "notes": "Представьте, что сегодня дежурите вы. В 02:17 приходит алерт от интернет-магазина. У вас открыт только браузер, и этого хватит, чтобы провести расследование. Я сделал Kube After Dark для тех, кто хочет потренироваться принимать решения во время сбоя. Давайте разберём одну смену вместе."
    },
    {
      "title": "Первые наблюдения",
      "alt": "///  CHECKOUT   /   01\nВсе поды\nготовы.\nПочему 503?\nПокупатели кладут товары\nв корзину, но оформить заказ\nне удаётся никому.\nЧто проверите дальше?",
      "notes": "Началась распродажа. Товар можно положить в корзину, но при оформлении заказа шлюз отвечает 503. Попросите слушателей назвать следующую команду. У всех трёх реплик checkout и у шлюза READY равен 1/1, перезапусков нет. В режиме «Практика» можно выбрать проверку из списка или дополнить команду клавишей Tab. В Senior DevOps придётся самим решить, какое наблюдение проверить следующим."
    },
    {
      "title": "Селектор сервиса",
      "alt": "///  SENIOR DEVOPS\nСервис не нашёл\nни одного пода\nSERVICE SELECTOR\napp=checkout-api\nPOD LABEL\napp=checkout\nИсправляем селектор в Helm,\nчтобы сервис увидел все три\nреплики checkout.",
      "notes": "В Senior DevOps я открываю логи шлюза командой kubectl logs deploy/gateway --tail=3. Все три запроса идут на checkout:80. Теперь сравним kubectl describe svc checkout и kubectl get pods -L app. Сервис ищет app=checkout-api, а на репликах стоит app=checkout. Добавление реплик здесь ничего не исправит. В helm get values checkout нахожу поле service.selector.app. В этом сценарии исправление выглядит так.\nhelm upgrade checkout ./chart --reuse-values --set service.selector.app=checkout"
    },
    {
      "title": "Проверка восстановления",
      "alt": "///  02:18 UTC   /   GRAFANA\nКак проверить, что заказы проходят?\nPOST /checkout\n201 Created\nЗА ПОСЛЕДНЮЮ МИНУТУ\n60 заказов\nДоля ответов 503 упала до нуля, и шлюз продолжает принимать заказы.",
      "notes": "В игре я проверяю логи шлюза после изменения. Вижу три ответа 201. В Grafana проверяю, что за минуту прошли 60 заказов. Теперь можно запросить promql checkout_http_503_percent. Для зачёта в Senior нужны и проверка состояния кластера, и проверка текущей метрики сервиса. Всё это симуляция. В реальной смене я бы продолжил наблюдать за потоком запросов."
    },
    {
      "title": "Разбор инцидента",
      "alt": "///  POSTMORTEM\nКак поймать\nэту ошибку\nдо релиза?\nВ CI можно проверить, что\nселектор Service совпадает\nс метками подов в шаблоне\nDeployment.",
      "notes": "После смены можно раскрыть улики и вспомнить, на каком наблюдении держалось решение. Мой любимый вопрос на этом экране — что стоило проверить до релиза? В первом Checkout можно отрендерить Helm-чарт в CI и сравнить селектор сервиса с метками шаблона подов. Разбор можно скачать в Markdown и обсудить с командой."
    },
    {
      "title": "Вторая ночь",
      "alt": "///  CHECKOUT   /   02\nНа вторую\nночь снова\n503\nТот же алерт и те же\nготовые поды. На этот раз\nу сбоя другая причина.\n4 пары, 8 инцидентов",
      "notes": "На вторую ночь у нас опять 503 при оформлении заказа. Пока мы видели лишь алерт и состояние подов. Что могло бы опровергнуть вчерашний диагноз? Дайте залу несколько секунд. В игре четыре пары инцидентов. Воркер перезапускается, релиз курса валют застревает, а сервис ledger теряет связь с PostgreSQL. В каждой паре повторяется симптом и меняется причина. Разгадку второго Checkout оставлю вам."
    },
    {
      "title": "Две причины сбоя",
      "alt": "///  05:28 UTC   /   LEDGER\nПочему Ledger не видит PostgreSQL?\nНочь 01. DNS вернул NXDOMAIN.\nСверьте имя хоста с именем сервиса.\nНочь 02. IP известен, но TCP не отвечает.\nПроверьте порт и правила NetworkPolicy.",
      "notes": "Разберём ещё один пример. Сразу после релиза за минуту упали все сто транзакций. В первую ночь счётчик NXDOMAIN вырос, а попыток соединиться с базой не видно. Начну с имени хоста в логах. Если имя уже разрешилось в IP и соединение прервалось по тайм-ауту, посмотрю на исходящий трафик в NetworkPolicy. Сам по себе тайм-аут ещё не доказывает, что виновата политика. Графики и команды PromQL в игре используют одни и те же данные симуляции."
    },
    {
      "title": "Вызов другу",
      "alt": "///  DAILY   /   CHALLENGE A FRIEND\nКто восстановит\nсервис за восемь\nкоманд?\nВ Daily у всех одна задача до полуночи\nпо UTC. Попытку можно продолжить.\nДля дуэли выберите инцидент и лимит\nкоманд. Отправьте коллеге ссылку\nс условиями. Решение останется у вас.",
      "notes": "Задача дня у всех одна. В каждом браузере есть одна зачётная попытка на сутки по UTC, её можно продолжить. В режиме «Вызов другу» я сам выбираю инцидент и задаю число команд либо отправляю свой результат Senior. Во втором случае сначала сравниваются баллы, при равенстве выигрывает тот, кто использовал меньше команд. В ссылке нет истории терминала. Игроки могут пройти смену в разное время."
    },
    {
      "title": "Интервью",
      "alt": "///  INTERVIEW\n15 минут на\nсобеседование\nИгра выберет случайный сбой.\nВосстановите сервис и ответьте\nна два вопроса по инциденту.\nПРАКТИКА  60   /   ВОПРОСЫ  40\nДля зачёта нужны обе части\nи минимум 80 баллов из 100.",
      "notes": "Режим интервью выбирает один из восьми инцидентов. За пятнадцать минут нужно вернуть сервис в строй и ответить на два вопроса по этому же случаю. Например, как проверить узкое правило доступа к базе и убрать временное широкое разрешение? Практическая часть даёт до 60 баллов, каждый правильный ответ добавляет ещё 20. Для зачёта нужно завершить обе части и набрать минимум 80 баллов. В конце можно скачать результаты в Markdown."
    },
    {
      "title": "Начать смену",
      "alt": "///  KUBE AFTER DARK   /   RU + EN\nС какой команды\nвы начнёте\nвторую ночь?\nИгра работает в браузере на телефоне и компьютере.\nСвой кластер и регистрация не нужны.\nОткрыть вторую ночь Checkout\ngithub.com/escloseeysss/kube-after-dark",
      "notes": "Откройте первую ночь на телефоне или компьютере. Регистрация и доступ к кластеру не нужны. Команды выполняются в симуляторе в браузере, справка доступна по help, прогресс сохраняется на устройстве. Если вы знаете решение первого Checkout, попробуйте вторую ночь. Расскажите, какая команда помогла проверить вашу гипотезу и какой команды в тренажёре не хватило. Если проект оказался полезен, буду рад звезде на GitHub.\nПервая ночь — https://escloseeysss.github.io/kube-after-dark/?lang=ru#checkout-1\nВторая ночь — https://escloseeysss.github.io/kube-after-dark/?lang=ru#checkout-2\nИсходный код — https://github.com/escloseeysss/kube-after-dark"
    }
  ],
  "media": [
    {
      "file": "checkout.mp4",
      "name": "Демо Checkout",
      "info": "MP4 · 00:11 · EN",
      "alt": "The simulated terminal shows Ready pods during a checkout outage. After diagnosis, the error rate drops to zero. The same alert returns on Night 2.",
      "url": "media/checkout.mp4"
    },
    {
      "file": "cover.png",
      "name": "Обложка проекта",
      "info": "PNG · 1280 × 640 · EN",
      "alt": "Kube After Dark. Same 503. Different root cause. A checkout alert reaches 100% at 02:17 UTC.",
      "url": "../preview.png"
    },
    {
      "file": "checkout.gif",
      "name": "Терминал и метрики",
      "info": "GIF · EN",
      "alt": "A Kubernetes on-call game in a browser. The player investigates a checkout outage and checks the recovery in Grafana.",
      "url": "media/checkout.gif"
    },
    {
      "file": "pods.png",
      "name": "Первые улики",
      "info": "PNG · RU",
      "alt": "Терминал Kube After Dark. Три пода checkout и шлюз готовы, перезапусков нет.",
      "url": "media/pods.png"
    },
    {
      "file": "recovery.png",
      "name": "Восстановление",
      "info": "PNG · RU",
      "alt": "На графике Grafana доля HTTP 503 падает со 100% до нуля в 02:18.",
      "url": "media/recovery.png"
    },
    {
      "file": "ledger.png",
      "name": "Сбой Ledger",
      "info": "PNG · RU",
      "alt": "Инцидент Ledger в 05:28. Все поды готовы, но сервис потерял связь с PostgreSQL.",
      "url": "media/ledger.png"
    },
    {
      "file": "duel.png",
      "name": "Вызов другу",
      "info": "PNG · RU",
      "alt": "Создание вызова по первой ночи Checkout с целью в восемь команд.",
      "url": "media/duel.png"
    },
    {
      "file": "interview.png",
      "name": "Интервью",
      "info": "PNG · RU",
      "alt": "Режим интервью. На восстановление сервиса и два вопроса отведено 15 минут.",
      "url": "media/interview.png"
    },
    {
      "file": "timer.png",
      "name": "Таймер интервью",
      "info": "PNG · RU",
      "alt": "Kube After Dark interview timer at 15:00 before the incident starts.",
      "url": "media/timer.png"
    }
  ]
};
