# LedgerDNSFailure

```promql
ledger_dns_nxdomain_1m > 0
```

At 115s both nights reach 100% database errors. Only Night 1 reports NXDOMAIN. A positive comparison keeps the matching series and its labels. Filtering by `night` would miss the second test when the causes switch.

At 120s the gauge still shows 25 failed lookups. At 125s it reaches zero and the alert clears. Using `> bool 0` would keep a zero-valued series active.

From the [challenge directory](../), run the same tests against the [reference rule](alerts.yml) in a temporary directory. Your rule stays untouched.

```sh
sh solution/check.sh
```
