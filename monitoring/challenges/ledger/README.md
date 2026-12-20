# Ledger · One alert, two nights

**05:28 UTC · 100 failed payments.** On [Night 1](https://escloseeysss.github.io/kube-after-dark/ledger/#ledger-1) DNS returns NXDOMAIN. On [Night 2](https://escloseeysss.github.io/kube-after-dark/ledger/#ledger-2) TCP connections time out.

Change only `expr` in [alerts.yml](alerts.yml). Fire `LedgerDNSFailure` on the first failed lookup and clear it when DNS recovers. Keep the source labels. The second test swaps the nights.

Run here with `promtool` from Prometheus. The starter fails because it alerts on both nights.

```sh
promtool test rules test.yml
```

[test.yml](test.yml) replays 30 samples per series from the [exporter](../../lab.cjs) without waiting. Expect only Night 1 to fire from 90s through 120s and no alerts at 125s.

[Try it in the browser](https://escloseeysss.github.io/kube-after-dark/ledger/alert/) · [Check the solution](solution/README.md) · [Watch both nights in Grafana](../../README.md)

To refresh the download after editing this exercise, run `python3 scripts/ledger-zip.py` from the repository root.
