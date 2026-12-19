# Kube After Dark

**02:17 UTC. The pods are green. Every checkout returns 503.** The same alert comes back tomorrow. Will the same fix work?

[**▶ Play in English**](https://escloseeysss.github.io/kube-after-dark/) · [**Играть на русском**](https://escloseeysss.github.io/kube-after-dark/?lang=ru) · [Download for offline play](https://github.com/escloseeysss/kube-after-dark/archive/refs/heads/main.zip)

[![Start the night shift in Kube After Dark. Checkout is returning HTTP 503 for every order.](assets/checkout.png)](https://escloseeysss.github.io/kube-after-dark/)

Six Kubernetes incidents, three pairs of identical alerts. **Practice** offers hints and command completion. In [**Senior DevOps**](https://escloseeysss.github.io/kube-after-dark/?mode=senior), investigate with simulated kubectl, Argo CD, Helm, PromQL and Loki. Apply one Helm change, then verify cluster health and the customer outcome in either order.

[**Daily Challenge**](https://escloseeysss.github.io/kube-after-dark/?mode=daily) gives everyone the same Senior incident until midnight UTC. Beat the command target, grow your streak and share a spoiler-free scorecard. One resumable attempt per browser each day.

[Example postmortem](https://escloseeysss.github.io/kube-after-dark/?example=worker-2#postmortem) · [Example shift summary](https://escloseeysss.github.io/kube-after-dark/?example=summary#results) · [Suggest an incident pair](https://github.com/escloseeysss/kube-after-dark/issues/new?template=incident-pair.yml)

[**Open monitoring**](https://escloseeysss.github.io/kube-after-dark/?case=worker-1#monitoring) to replay metrics, compare nights and run a subset of PromQL offline. Download the selected interval as CSV or import the dashboard JSON into Grafana. The [optional Docker Compose lab](monitoring/README.md) replays the same traces in Prometheus and Grafana.

| UTC | Pager | First shift | Same alert, new cause |
| --- | --- | --- | --- |
| 02:17 | Every order fails | [Night 1](https://escloseeysss.github.io/kube-after-dark/#checkout-1) | [Night 2](https://escloseeysss.github.io/kube-after-dark/#checkout-2) |
| 03:42 | Invoice workers keep restarting | [Night 1](https://escloseeysss.github.io/kube-after-dark/#worker-1) | [Night 2](https://escloseeysss.github.io/kube-after-dark/#worker-2) |
| 04:53 | An exchange rate rollout stalls | [Night 1](https://escloseeysss.github.io/kube-after-dark/#rollout-1) | [Night 2](https://escloseeysss.github.io/kube-after-dark/#rollout-2) |

Type `help` or `k get pods`. For offline play, extract the ZIP and open `docs/index.html`. The shell supports a subset of each tool and never contacts a cluster. Each mode saves progress and the last 100 commands separately in browser storage. Export Markdown reports or a PNG scorecard.

## Development

[![CI](https://github.com/escloseeysss/kube-after-dark/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/escloseeysss/kube-after-dark/actions/workflows/ci.yml)

```sh
bun install --frozen-lockfile --ignore-scripts
bun --bun run build
npm ci --prefix tests --ignore-scripts
node --test tests/*.test.cjs
node tests/browser.mjs
```

The last step needs Chrome. GitHub Pages serves `docs/` from `main`. [Font licenses](docs/assets/fonts/SOURCES.md).
