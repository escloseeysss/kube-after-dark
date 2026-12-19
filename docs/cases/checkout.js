{
  const pods = `NAME                        READY   STATUS    RESTARTS   AGE
checkout-76d8f6cd9b-4rj7n   1/1     Running   0          4m
checkout-76d8f6cd9b-b8x2q   1/1     Running   0          4m
checkout-76d8f6cd9b-jv6kc   1/1     Running   0          4m
gateway-67655894d9-w9f6p    1/1     Running   0          6d`;

  const service = endpoints => `Name:              checkout
Namespace:         shop
Selector:          app=checkout-api
Type:              ClusterIP
IP:                10.96.14.20
Port:              http  80/TCP
TargetPort:        8081/TCP
Endpoints:         ${endpoints}
Events:            <none>`;

  const labels = app => `NAME                        READY   STATUS    RESTARTS   AGE   APP
checkout-76d8f6cd9b-4rj7n   1/1     Running   0          4m    ${app}
checkout-76d8f6cd9b-b8x2q   1/1     Running   0          4m    ${app}
checkout-76d8f6cd9b-jv6kc   1/1     Running   0          4m    ${app}
gateway-67655894d9-w9f6p    1/1     Running   0          6d    gateway`;

  const startup = port => `Found 3 pods, using pod/checkout-76d8f6cd9b-4rj7n
02:13:09 INFO connected to orders database
02:13:10 INFO HTTP listening on 0.0.0.0:${port}
02:16:47 INFO GET /ready 200
02:16:57 INFO GET /ready 200`;

  const gateway = `02:16:53 POST /checkout 503 upstream=checkout:80
02:16:55 POST /checkout 503 upstream=checkout:80
02:16:59 POST /checkout 503 upstream=checkout:80`;

  const recovered = `02:18:02 POST /checkout 201 upstream=checkout:80
02:18:04 POST /checkout 201 upstream=checkout:80
02:18:05 POST /checkout 201 upstream=checkout:80`;

  const usage = `NAME                        CPU(cores)   MEMORY(bytes)
checkout-76d8f6cd9b-4rj7n   6m           82Mi
checkout-76d8f6cd9b-b8x2q   5m           80Mi
checkout-76d8f6cd9b-jv6kc   6m           81Mi
gateway-67655894d9-w9f6p    45m          119Mi`;

  registerPair({
    id: "checkout",
    title: {en: "Checkout returns 503", ru: "Ошибка 503 при оформлении заказа"},
    alert: {
      en: "The flash sale just went live. Shoppers can fill their carts, but the gateway rejects every order.",
      ru: "Стартовала распродажа. Товары добавляются в корзину, но шлюз отклоняет все заказы."
    },
    namespace: "shop",
    time: "02:17",
    severity: "SEV1",
    metric: {
      label: {en: "HTTP 503", ru: "HTTP 503"},
      value: "100%",
      normal: "0%",
      samples: [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,12,47,83,100,100,100,100]
    },
    commands: [
      {cmd: "get pods", label: {en: "Pods", ru: "Поды"}},
      {cmd: "describe svc checkout", label: {en: "Service", ru: "Сервис"}},
      {cmd: "get pods -L app", label: {en: "Pod labels", ru: "Метки подов"}},
      {cmd: "logs deploy/checkout --tail=4", label: {en: "Checkout logs", ru: "Логи checkout"}},
      {cmd: "logs deploy/gateway --tail=3", label: {en: "Gateway logs", ru: "Логи шлюза"}},
      {cmd: "top pods", label: {en: "Resource usage", ru: "Нагрузка"}}
    ],
    fixes: [
      {en: "Change the Service selector to app=checkout.", ru: "Поменять селектор сервиса на app=checkout."},
      {en: "Set the Service targetPort to 8080.", ru: "Указать 8080 в поле targetPort сервиса."},
      {en: "Scale checkout from three replicas to six.", ru: "Увеличить число реплик checkout с трёх до шести."}
    ],
    nights: [
      {
        outputs: [pods, service("<none>"), labels("checkout"), startup(8081), gateway, usage],
        evidence: [1, 2],
        hint: {
          en: "Which pods does the Service select? Compare its selector with the APP column on the pods.",
          ru: "Какие поды выбирает сервис? Сравни его селектор со столбцом APP в списке меток подов."
        },
        fix: 0,
        feedback: [
          null,
          {en: "Checkout already listens on 8081. Changing the port leaves the Service with no endpoints.",
           ru: "Checkout уже слушает 8081. После смены порта у сервиса по-прежнему не будет адресов подов."},
          {en: "Each new replica will have the same label. The Service will skip all six.",
           ru: "У новых реплик будет та же метка. Сервис пропустит все шесть подов."}
        ],
        verify: 4,
        recovered,
        cause: {
          en: "The Service selected app=checkout-api, but all three pods had app=checkout. With no matching endpoints, the gateway returned 503.",
          ru: "Сервис искал app=checkout-api, а у всех трёх подов была метка app=checkout. Шлюзу было некуда отправлять заказы, и он возвращал 503."
        },
        prevent: {
          en: "In CI, render the chart and check that every Service selector matches the intended pod template.",
          ru: "В CI рендери чарт и проверяй, что селекторы сервисов совпадают с метками нужных подов."
        },
        docs: "https://kubernetes.io/docs/tasks/debug/debug-application/debug-service/"
      },
      {
        outputs: [
          pods, service("10.2.1.7:8081,10.2.2.8:8081,10.2.3.9:8081"),
          labels("checkout-api"), startup(8080), gateway, usage
        ],
        evidence: [1, 3],
        hint: {
          en: "Compare the Service targetPort with the listening address in the checkout startup logs.",
          ru: "Сравни targetPort сервиса с портом, который checkout открыл при запуске. Адрес есть в логах."
        },
        fix: 1,
        feedback: [
          {en: "The Service already lists three endpoints. Changing the selector would drop all of them.",
           ru: "У сервиса уже есть адреса трёх подов. С новым селектором он потеряет их все."},
          null,
          {en: "New replicas will also listen on 8080. The Service will still send traffic to 8081.",
           ru: "Новые реплики тоже будут слушать 8080. Сервис продолжит отправлять запросы на 8081."}
        ],
        verify: 4,
        recovered,
        cause: {
          en: "The Service found all three pods but forwarded requests to 8081. Checkout listened on 8080, so the gateway returned 503 when connections failed.",
          ru: "Сервис нашёл все три пода, но направлял запросы на 8081. Checkout слушал 8080, поэтому шлюз не мог подключиться и возвращал 503."
        },
        prevent: {
          en: "Use a named targetPort and run a smoke test through the Service after each rollout.",
          ru: "Используй именованный targetPort и после каждой выкатки проверяй запрос через сервис."
        },
        docs: "https://kubernetes.io/docs/concepts/services-networking/service/#port-definitions"
      }
    ]
  });
}
