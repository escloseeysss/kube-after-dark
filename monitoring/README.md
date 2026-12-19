# Local replay

Run from this directory with Docker Compose.

```sh
docker compose config --quiet
docker compose up -d
curl -fsSG http://127.0.0.1:9095/api/v1/query --data-urlencode 'query=up{job="kube-after-dark"}'
```

Wait for the target to return 1. Open [Grafana](http://127.0.0.1:3300/) and select **Incidents** and **Night**, or explore [Prometheus](http://127.0.0.1:9095/). Both ports bind to loopback. Grafana grants anonymous viewer access.

The exporter replays all twenty scripted traces together, advancing one simulated minute every five seconds. Each 150-second loop reaches the simulated alert at 115 seconds. Each service holds its last recovered sample until the loop restarts. Browser progress stays independent.

On the Ledger dashboard, switch nights at the alert. Compare `ledger_dns_nxdomain_1m` with `ledger_tcp_timeouts_1m` to distinguish two causes of the same PostgreSQL outage.

The web app exports the same Grafana dashboards. For a separate Grafana instance, import the JSON, select a Prometheus source scraping this lab and preserve the `night` and `instance` labels. Each service has a stable UID across both nights.

Run `docker compose down` to stop the lab and keep its named volumes.
