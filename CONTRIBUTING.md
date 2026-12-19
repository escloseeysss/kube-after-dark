# One alert, two causes

[Suggest an incident pair](https://github.com/escloseeysss/kube-after-dark/issues/new?template=incident-pair.yml) or build a playable example. Use fictional names, data and logs. Keep private infrastructure details and credentials out of submissions.

## Example issue

**Alert** — At 06:00 UTC finance is missing the 05:55 settlement file. The watcher pods are Ready on both nights.

**Night 1** — `kubectl describe cronjob export` shows `Suspend: True`. The watcher logged a skipped tick. Resume scheduling within the missed-start deadline.

**Night 2** — The schedule is enabled. `kubectl get jobs` shows the 05:50 Job is still running. The upload succeeded but cleanup stalled. With `Forbid`, a new run cannot overlap the old one. Verify the previous upload before releasing the blocked run. Reconcile only the missing time slot.

**Proof** — The new Job completed, the latest file is for 05:55 and there is exactly one copy with a valid checksum. The Helm recovery hook and the probe are simulated for this exercise.

[Playable YAML](incidents/report.yaml) · [CronJob scheduling](https://kubernetes.io/docs/concepts/workloads/controllers/cron-jobs/) · [Evidence tests](tests/community.test.cjs)

## Add a pair

1. Run `bun run incidents --new cache` with a short, unused service ID. It copies the example to `incidents/cache.yaml` with the next two tickets. Keep published IDs, ticket numbers and evidence order stable.
2. Replace the example in English and Russian. Use one alert, two different read-only commands and a distinct reason for each failure. Pick a terrain from `checkout`, `worker`, `rollout` or `ledger`.
3. Each night supplies a `cmd`, healthy and faulty terminal output, a matching service log, a unique metric suffix, a Helm `section.field` and two values written as strings. Set `after` when the recovered output differs from the healthy baseline. Use a primary HTTPS source for `docs`. Keep command output within 76 columns.
4. Set `fail` and `pass` to concrete end-to-end checks. The generator adds shared pod status, service logs, events, a simulated `probe`, charts, interview questions and translated feedback. The second night must require different evidence and a different fix.
5. Run `bun run incidents`. Open `docs/index.html?lang=en#cache-1` through a local server or navigate in the journal. Play both nights in Practice and Senior. Check the mobile layout and recovery in both languages.
6. Submit the YAML and generated `docs/assets/community.js` together in a pull request. Run the tests below. New pairs join the journal immediately. Daily rotations are versioned separately to preserve old links.

## Development

```sh
bun install --frozen-lockfile --ignore-scripts
bun --bun run build
bun run incidents --check
npm ci --prefix tests --ignore-scripts
node --test tests/*.test.cjs
node tests/browser.mjs
```

Use Bun with `Bun.YAML` support and Node 24. Browser checks need Chrome. GitHub Pages serves `docs/` from `main`. Keep the checked-in stylesheet and generated scenarios in sync. Run `python3 -m http.server 8080 --bind 127.0.0.1 --directory docs` for a local preview.
