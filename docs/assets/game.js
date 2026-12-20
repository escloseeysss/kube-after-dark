"use strict";

const pairs = [];
const scoring = {maximum: 100, hint: 15, mistake: 20};

function registerPair(pair) {
  pairs.push(pair);
}

// Presentation order is independent of the stable IDs in saves, reports and handoffs.
function shuffledOrder(size, random = Math.random) {
  const order = Array.from({length: size}, (_, i) => i);
  for (let i = size - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

function validOrder(order, size) {
  return Array.isArray(order) && order.length === size && new Set(order).size === size &&
    Array.from(order).every(i => Number.isInteger(i) && i >= 0 && i < size);
}

function practiceOrder(pair) {
  // The first command is already displayed when the terminal opens.
  return {
    checks: [0, ...shuffledOrder(pair.commands.length - 1).map(i => i + 1)],
    fixes: shuffledOrder(pair.fixes.length)
  };
}

class Shift {
  constructor(pair, index) {
    this.pair = pair;
    this.index = index;
    this.night = pair.nights[index];
    this.id = pair.id + "-" + (index + 1);
    this.phase = "inspect";
    this.history = [];
    this.commands = new Map();
    this.log = [{check: 0}];
    this.checked = new Set([0]);
    this.hint = false;
    this.misses = new Set();
  }

  get clues() {
    return this.night.evidence.filter(i => this.checked.has(i)).length;
  }

  get ready() {
    return this.clues === this.night.evidence.length;
  }

  get score() {
    return scoring.maximum - (this.hint ? scoring.hint : 0) - scoring.mistake * this.misses.size;
  }

  read(command, after = this.phase !== "inspect") {
    const {pair, index, night} = this;
    const result = clusterCommand({pair, index, night, phase: after ? "verify" : "inspect"}, command);
    // Accept equivalent commands only when they show the full verification evidence.
    if (after && result && (result.check !== night.verify || result.output !== night.recovered)) {
      return {output: result.output};
    }
    return result;
  }

  inspect(check) {
    if (!this.pair.commands[check] || this.phase === "done") return false;
    if (this.phase === "verify") {
      if (check !== this.night.verify) return false;
      this.log.push({check, recovered: true});
      this.phase = "done";
    } else {
      this.log.push({check});
      this.checked.add(check);
    }
    return true;
  }

  apply(index, receipt = {applied: index}) {
    if (this.phase !== "inspect" || !this.ready || !this.pair.fixes[index]) return;
    if (index !== this.night.fix) {
      this.misses.add(index);
      return;
    }
    this.phase = "verify";
    this.log.push(receipt);
  }
}
