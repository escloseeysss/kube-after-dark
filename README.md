# Kube After Dark

**02:17 UTC. All pods are Ready. Every checkout returns 503.** Can you fix it twice?

[**▶ Play Night 1**](https://escloseeysss.github.io/kube-after-dark/#checkout-1) · [Играть на русском](https://escloseeysss.github.io/kube-after-dark/?lang=ru#checkout-1) · [Daily Challenge](https://escloseeysss.github.io/kube-after-dark/?mode=daily) · [All modes](https://escloseeysss.github.io/kube-after-dark/)

[![Kube After Dark — Same 503. Different root cause. Play the first night.](docs/preview.png)](https://escloseeysss.github.io/kube-after-dark/#checkout-1)

A Kubernetes on-call game in your browser. No signup, install or cluster required. Start with `k get pods`, find two clues and verify recovery. On Night 2 the same alert has a different root cause.

[11-second demo](https://escloseeysss.github.io/kube-after-dark/launch/media/checkout.mp4) · [Presentation in Russian](https://escloseeysss.github.io/kube-after-dark/launch/) · [Press kit](https://escloseeysss.github.io/kube-after-dark/launch/#media)

| UTC | Incident | First call | Same alert, new cause |
| --- | --- | --- | --- |
| 02:17 | Every checkout returns 503 | [Night 1](https://escloseeysss.github.io/kube-after-dark/#checkout-1) | [Night 2](https://escloseeysss.github.io/kube-after-dark/#checkout-2) |
| 03:42 | Invoice workers keep restarting | [Night 1](https://escloseeysss.github.io/kube-after-dark/#worker-1) | [Night 2](https://escloseeysss.github.io/kube-after-dark/#worker-2) |
| 04:53 | An exchange rate rollout stalls | [Night 1](https://escloseeysss.github.io/kube-after-dark/#rollout-1) | [Night 2](https://escloseeysss.github.io/kube-after-dark/#rollout-2) |
| 05:28 | Ledger loses PostgreSQL connectivity | [Night 1](https://escloseeysss.github.io/kube-after-dark/#ledger-1) | [Night 2](https://escloseeysss.github.io/kube-after-dark/#ledger-2) |

## Take the pager

- [**Interview Mode**](https://escloseeysss.github.io/kube-after-dark/?mode=interview) — Restore one random service and answer two incident-specific questions in 15 minutes. Finish both parts with 80/100 to pass. Download your assessment as Markdown.
- **Practice** — Use hints and command completion. Type `help` to explore the simulated shell.
- [**Senior DevOps**](https://escloseeysss.github.io/kube-after-dark/?mode=senior#checkout-1) — Investigate DNS, network policies and failed rollouts with kubectl, Argo CD, Helm, PromQL and Loki. Change one Helm value and verify both cluster health and customer impact.
- [**Daily Challenge**](https://escloseeysss.github.io/kube-after-dark/?mode=daily) — Beat the command target in one resumable attempt per browser per UTC day. Shared scorecards reopen the same challenge. Past days are practice only and never change your streak.
- [**Challenge a Friend**](https://escloseeysss.github.io/kube-after-dark/?mode=friend) — Set a command target or share your Senior score. Your friend plays the same incident and can challenge you back. Higher scores win, with fewer commands breaking ties. Links carry the rules and optional score, never the solution. Scores are self-reported.

<a href="https://escloseeysss.github.io/kube-after-dark/?mode=senior#checkout-1">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="assets/checkout.png">
    <img src="assets/checkout.gif" alt="Senior DevOps gameplay. kubectl shows healthy pods, Prometheus shows a spike in 503s, and the alert returns on Night 2.">
  </picture>
</a>

[**Open monitoring**](https://escloseeysss.github.io/kube-after-dark/?case=worker-1#monitoring) · [Example postmortem](https://escloseeysss.github.io/kube-after-dark/?example=worker-2#postmortem) · [Shift summary](https://escloseeysss.github.io/kube-after-dark/?example=summary#results)

Replay metrics and compare nights offline. Export CSV or Grafana dashboard JSON, or run the [Prometheus and Grafana lab](monitoring/README.md) with Docker Compose.

**Seen two outages trigger the same alert?** [Suggest an incident pair](https://github.com/escloseeysss/kube-after-dark/issues/new?template=incident-pair.yml).

<details>
<summary>Offline play and local progress</summary>

[Download the ZIP](https://github.com/escloseeysss/kube-after-dark/archive/refs/heads/main.zip), extract it and open `docs/index.html`. The shell simulates a subset of each tool. Each mode saves progress and up to 100 recent commands in your browser. Export Markdown reports or a PNG scorecard.

</details>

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
