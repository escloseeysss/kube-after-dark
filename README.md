# Kube After Dark

**02:17 UTC · Checkout** — All three pods are Ready. Every order returns **503**. What do you check first?

[**Play Night 1**](https://escloseeysss.github.io/kube-after-dark/#checkout-1) · [**Play Night 2**](https://escloseeysss.github.io/kube-after-dark/#checkout-2) · [**Handoff →**](https://escloseeysss.github.io/kube-after-dark/?mode=handoff&v=1&case=report-2&notes=01&level=practice&lang=en)

[![Same 503. Different root cause. Play Night 1.](docs/preview.png)](https://escloseeysss.github.io/kube-after-dark/#checkout-1)

**20 Kubernetes incidents in 10 pairs.** Start on either night. Find two clues, fix the service and verify recovery. Your browser saves progress locally. No signup or cluster required.

[11-second demo](https://escloseeysss.github.io/kube-after-dark/launch/media/checkout.mp4) · [Russian](https://escloseeysss.github.io/kube-after-dark/?lang=ru#checkout-1) · [Grafana lab](monitoring/README.md)

> **[Shift Handoff · Night 2 →](https://escloseeysss.github.io/kube-after-dark/?mode=handoff&v=1&case=report-2&notes=01&level=practice&lang=en)**
>
> **06:00 UTC · INC-010** — Yesterday the export was suspended. The 05:55 file is missing again. Finance closes in ten minutes. Your teammate left two notes. What changed?

- **[Senior DevOps](https://escloseeysss.github.io/kube-after-dark/?mode=senior#report-1)** — Trace the missing report with `kubectl`. Change one Helm value.
- **[Daily Challenge](https://escloseeysss.github.io/kube-after-dark/daily/)** — Meet today's command target.
- **[Challenge a Friend](https://escloseeysss.github.io/kube-after-dark/duel/)** — Share a scorecard. Compare self-reported scores and command counts.
- **[Interview](https://escloseeysss.github.io/kube-after-dark/interview/)** — Restore a service and answer two questions in 15 minutes. Pass at 80/100.

[![Senior DevOps terminal and monitoring demo](assets/checkout.gif)](https://escloseeysss.github.io/kube-after-dark/?mode=senior#checkout-1)

**[Ledger](https://escloseeysss.github.io/kube-after-dark/ledger/) · 100 payments failed.** [Test a Prometheus alert](https://escloseeysss.github.io/kube-after-dark/ledger/alert/) that catches DNS failures and ignores TCP timeouts. Compare both nights in [Grafana](https://escloseeysss.github.io/kube-after-dark/?case=ledger-1#monitoring).

[Rule exercise](monitoring/challenges/ledger/) · [Prometheus + Grafana lab](monitoring/README.md) · [Postmortem](https://escloseeysss.github.io/kube-after-dark/?example=worker-2#postmortem) · [Shift summary](https://escloseeysss.github.io/kube-after-dark/?example=summary#results)

**[Incident workshop](https://escloseeysss.github.io/kube-after-dark/community/)** · [Suggest an alert](https://github.com/escloseeysss/kube-after-dark/issues/new?template=incident-pair.yml) · [Build a pair in YAML](CONTRIBUTING.md)

**Play offline** · [Download v1.0.0 (ZIP, 3.16 MB)](https://github.com/escloseeysss/kube-after-dark/releases/download/v1.0.0/kube-after-dark-v1.0.0-offline.zip), extract it and open `index.html` in the root folder.

[Source ZIP](https://github.com/escloseeysss/kube-after-dark/archive/refs/heads/main.zip) · [Build and test](CONTRIBUTING.md#development) · [CI](https://github.com/escloseeysss/kube-after-dark/actions/workflows/ci.yml) · [MIT](LICENSE) · [Fonts](docs/assets/fonts/SOURCES.md) · [QR library](docs/assets/vendor/qrcode.LICENSE.txt)
