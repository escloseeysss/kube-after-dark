# One alert, two causes

[Open the workshop](https://escloseeysss.github.io/kube-after-dark/community/) to play a pair or [suggest an idea without code](https://github.com/escloseeysss/kube-after-dark/issues/new?template=incident-pair.yml). All you need is the shared alert and a cause for each night. Use fictional data. Leave out production logs, private addresses and secrets.

## First pair

**A worker Pod has been Pending for 10 minutes.** Both nights begin with the same alert. The dispatcher is healthy. Inspect the worker's scheduling events.

| Night | Evidence | Fix |
| --- | --- | --- |
| 01 | `FailedScheduling`, `Insufficient cpu`. The worker requests 8 CPUs. Every eligible node has 4 allocatable. | Restore the workload's verified 2 CPU request. |
| 02 | `FailedScheduling`, `untolerated taint {dedicated: jobs}`. The request fits the designated pool. | Restore the approved toleration for this worker on the jobs pool. |

**Recovery** — Verify the worker is scheduled, becomes Ready and processes a test job exactly once. [Draft this issue](https://github.com/escloseeysss/kube-after-dark/issues/new?template=incident-pair.yml) or see [a complete CronJob pair](incidents/report.yaml).

## Build a pair

From the repository root with Bun 1.4.4, choose an unused ID of 2–11 lowercase letters or digits starting with a letter. Replace `cache` throughout.

```sh
bun run incidents --new cache
bun run preview cache
```

1. Edit `incidents/cache.yaml`. The starter is a playable copy of the CronJob pair. Replace its story, commands and evidence in both languages.
2. Open [the local workshop](http://127.0.0.1:8080/community/?pair=cache&lang=en) and choose **Reload YAML** after saving. It compiles in memory and identifies invalid fields. Set `PORT` to change the port. [Night 1](http://127.0.0.1:8080/?lang=en#cache-1) and [Night 2](http://127.0.0.1:8080/?lang=en#cache-2) open directly in Practice.
3. Test both nights in Practice and Senior DevOps, in English and Russian. Check the clues, wrong answers, fix and recovery on a narrow screen. Restart an earlier attempt before retesting.
4. Run `bun run incidents` and the checks below. Submit your YAML and the generated `docs/assets/community.js` together in one pull request. The journal picks up both nights automatically. Daily rotations are versioned separately.

### YAML checklist

- Use one shared alert. For each night provide a distinct read-only `cmd` without `kubectl`, `healthy` and `fault` output (2–10 lines, 76 columns), a matching log and a unique metric suffix. Set `after` if recovered output differs from the baseline.
- Use a different Helm `section.field` per night with quoted `broken` and `desired` values. Provide a plausible wrong Practice fix (`decoy`) and its `feedback`. Explain separately in `scale` why extra replicas would fail.
- Write one or two service events in `recoveryLog`, up to 62 columns each. Timestamps are automatic. Reserve `fail` and `pass` for the end-to-end probe.
- Choose `checkout`, `worker`, `rollout` or `ledger` for `terrain`. For `docs` use an HTTPS path on exactly `kubernetes.io`, `cert-manager.io`, `argo-cd.readthedocs.io`, `prometheus.io` or `developer.hashicorp.com`.

### Ticket conflicts

Keep published IDs, tickets and evidence order stable. If two branches claim the same ticket, bring in the latest YAML from `main`. Keep both source files. For an incoming pair named `queue`, run `bun run incidents --renumber queue`. This assigns the next free pair to the incoming YAML and regenerates `docs/assets/community.js`, replacing any conflict markers there. Review the diff and rerun the checks. Never renumber a published pair.

## Development

```sh
bun run incidents --check
bun test scripts/incidents.test.mjs
npm ci --prefix tests --ignore-scripts
node --test tests/*.test.cjs
node tests/browser.mjs
```

Use Node 24 and Chrome for browser checks. For CSS changes, run `bun install --frozen-lockfile --ignore-scripts` then `bun --bun run build`. GitHub Pages serves `docs/` from `main`.
