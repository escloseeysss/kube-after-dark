# Kube After Dark

**02:17 UTC. All three pods are Ready. Every checkout returns 503. What would you check next?**

[**Play Night 1 →**](https://escloseeysss.github.io/kube-after-dark/#checkout-1) · [**Prometheus + Grafana lab**](monitoring/README.md) · [11-second demo](https://escloseeysss.github.io/kube-after-dark/launch/media/checkout.mp4) · [Play in Russian](https://escloseeysss.github.io/kube-after-dark/?lang=ru#checkout-1)

[![Kube After Dark. Same 503. Different root cause.](docs/preview.png)](https://escloseeysss.github.io/kube-after-dark/#checkout-1)

**20 incidents, 10 pairs.** Find two clues, fix the service and verify recovery. On [Night 2](https://escloseeysss.github.io/kube-after-dark/#checkout-2) the same alert fires for a different reason. The browser simulates the tools and saves progress locally. No signup or cluster required.

| Take the pager | What to try |
| --- | --- |
| [Senior DevOps](https://escloseeysss.github.io/kube-after-dark/?mode=senior#report-1) | Find the missing CronJob report. Change one Helm value, then check the cluster and the customer metric. |
| [Shift Handoff](https://escloseeysss.github.io/kube-after-dark/#checkout-1) | Solve the first night and send two observations to a teammate. Compare both causes after their shift. |
| [Daily](https://escloseeysss.github.io/kube-after-dark/daily/) · [Duel](https://escloseeysss.github.io/kube-after-dark/duel/) | Beat a command target or send a friend your scorecard. Scores are self-reported. |
| [Interview](https://escloseeysss.github.io/kube-after-dark/interview/) | Restore a service and answer two questions in 15 minutes. Pass at 80/100. |

[![Senior terminal and monitoring demo](assets/checkout.gif)](https://escloseeysss.github.io/kube-after-dark/?mode=senior#checkout-1)

**Try [Ledger](https://escloseeysss.github.io/kube-after-dark/ledger/).** All 100 transactions failed. Compare `ledger_dns_nxdomain_1m` with `ledger_tcp_timeouts_1m` across both nights in [Grafana](https://escloseeysss.github.io/kube-after-dark/?case=ledger-1#monitoring). Export the dashboard or replay the traces in the [Compose lab](monitoring/README.md).

[Postmortem](https://escloseeysss.github.io/kube-after-dark/?example=worker-2#postmortem) · [Shift summary](https://escloseeysss.github.io/kube-after-dark/?example=summary#results) · [Suggest an alert](https://github.com/escloseeysss/kube-after-dark/issues/new?template=incident-pair.yml) · [Build a pair in YAML](CONTRIBUTING.md)

**Offline** · [Download the source](https://github.com/escloseeysss/kube-after-dark/archive/refs/heads/main.zip), extract it and open `docs/index.html`. [Build and test](CONTRIBUTING.md#development) · [CI](https://github.com/escloseeysss/kube-after-dark/actions/workflows/ci.yml) · [MIT](LICENSE) · [Fonts](docs/assets/fonts/SOURCES.md) · [QR library](docs/assets/vendor/qrcode.LICENSE.txt)
