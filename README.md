# Kube After Dark

**02:17 UTC. The pods are green. Every checkout returns 503.**
The same alert comes back tomorrow. Will the same fix work?

Three pairs of Kubernetes incidents in a browser. Each pair starts with the same page and the same terminal output. Find two pieces of evidence, pick an intervention and verify recovery. Clear both nights to see the lines that changed.

## Play offline

[Download the ZIP](https://github.com/escloseeysss/kube-after-dark/archive/refs/heads/main.zip), extract it and open `docs/index.html`. English and Russian are built in.

Pick a check or type a supported `kubectl` command. Try `k get pods`, use Tab to complete commands and ↑ / ↓ for history. The terminal replays short synthetic outputs. It never runs a shell or reads a kubeconfig.

## Test

```sh
node --test tests/*.test.cjs
```

The test suite checks the paired incidents, parser and scoring. CI also plays all six incidents in offline Chrome with desktop and mobile layouts. To repeat that locally with Chrome and Node.js 22+ installed, run `npm ci --prefix tests --ignore-scripts` followed by `node tests/browser.mjs`.

[Manrope](https://github.com/google/fonts/tree/main/ofl/manrope) is bundled under the [SIL Open Font License](docs/font/OFL.txt).
