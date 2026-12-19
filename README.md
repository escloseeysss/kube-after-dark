# Kube After Dark

**02:17 UTC. The pods are green. Every checkout returns 503.** The same alert comes back tomorrow. Will the same fix work?

[**▶ Play in English**](https://escloseeysss.github.io/kube-after-dark/) · [**Играть на русском**](https://escloseeysss.github.io/kube-after-dark/?lang=ru) · [Download for offline play](https://github.com/escloseeysss/kube-after-dark/archive/refs/heads/main.zip)

[![Checkout incident with healthy pods in the simulated terminal](assets/checkout.png)](https://escloseeysss.github.io/kube-after-dark/)

Each pair starts with the same alert and the same terminal output. Find two pieces of evidence, pick an intervention and verify recovery. Clear both nights to see the lines that changed.

| UTC | Pager | First shift | Same alert, new cause |
| --- | --- | --- | --- |
| 02:17 | Every order fails | [Night 1](https://escloseeysss.github.io/kube-after-dark/#checkout-1) | [Night 2](https://escloseeysss.github.io/kube-after-dark/#checkout-2) |
| 03:42 | Invoice workers keep restarting | [Night 1](https://escloseeysss.github.io/kube-after-dark/#worker-1) | [Night 2](https://escloseeysss.github.io/kube-after-dark/#worker-2) |
| 04:53 | An exchange rate rollout stalls | [Night 1](https://escloseeysss.github.io/kube-after-dark/#rollout-1) | [Night 2](https://escloseeysss.github.io/kube-after-dark/#rollout-2) |

## Take a shift

- Pick a check, press its number or type a supported `kubectl` command. Try `k get pods` in the first incident. Tab completes commands and ↑ / ↓ browse history.
- Start each night with 100 points. Checks are free. A hint costs 15 points and a wrong fix costs 20. Share a challenge from the footer or copy your score after recovery.
- For a team drill, give two people opposite nights of the same alert. Ask them to agree on a fix before they compare logs.

For offline play, extract the ZIP and open `docs/index.html`. The app uses local assets and short synthetic command outputs. It never runs a shell or reads a kubeconfig. Best scores stay in your browser.

## Test

[![CI](https://github.com/escloseeysss/kube-after-dark/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/escloseeysss/kube-after-dark/actions/workflows/ci.yml)

Run `node --test tests/*.test.cjs` with Node.js 22+ to check the scenarios, command parser and scoring. CI also plays all six incidents in offline Chrome with desktop and mobile layouts. With Chrome installed, run `npm ci --prefix tests --ignore-scripts` followed by `node tests/browser.mjs` to repeat the run.

Have another pair in mind? [Suggest two causes for one alert](https://github.com/escloseeysss/kube-after-dark/issues/new?template=incident-pair.yml). Please use fictional examples.

[Manrope](https://github.com/google/fonts/tree/main/ofl/manrope) is bundled under the [SIL Open Font License](docs/font/OFL.txt).
