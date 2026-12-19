"use strict";

const seniorHelp = /^help(?: (?:kubectl|helm|argocd|metrics|promql|loki))?$/;

// The two recovery checks can arrive in either order. Only checks after the change count.
class SeniorShift extends Shift {
  constructor(pair, index) {
    super(pair, index);
    this.checked.clear();
    this.log = [];
    this.milestones = [];
    this.proofs = [];
    this.commandCount = 0;
  }

  read(command, after = this.phase !== "inspect") {
    if (typeof command !== "string" || !command || command.length > 160 || /[\r\n]/.test(command)) return null;
    const context = {pair: this.pair, index: this.index, night: this.night, phase: after ? "verify" : "inspect"};
    return releaseCommand(context, command) || telemetryCommand(context, command) || clusterCommand(context, command);
  }

  execute(command) {
    if (this.phase === "done") return false;
    const after = this.phase === "verify";
    const result = this.read(command);
    if (!result) return false;
    if (this.commandCount !== null) this.commandCount++;
    const {check, fix, signal, output} = result;
    const entry = {command, after};
    if (fix !== undefined) {
      if (after) entry.status = "locked";
      else if (!this.ready) entry.status = "pending";
      else if (this.misses.has(fix)) entry.status = "repeated";
      else {
        this.apply(fix, entry);
        this.milestones.push(command);
        if (this.phase === "verify") {
          this.change = command;
          entry.status = "applied";
          return true;
        } else entry.status = "rejected";
      }
    } else if (!after) {
      if (this.night.evidence.includes(check) && !this.checked.has(check)) {
        this.checked.add(check);
        this.commands.set(check, command);
        this.milestones.push(command);
      }
    } else {
      const kind = signal ? "signal" : check === this.night.verify ? "cluster" : null;
      if (kind && !this.proofs.some(proof => proof.kind === kind)) {
        this.proofs.push({kind, cmd: command, output});
        this.milestones.push(command);
        if (this.proofs.length === 2) this.phase = "done";
      }
    }
    this.log.push(entry);
    return true;
  }
}

function readSenior(pair, index, data, limit) {
  if (!Array.isArray(data.milestones) || data.milestones.length > 7 ||
      !Array.isArray(data.log) || data.log.length > limit ||
      !Array.isArray(data.history) || data.history.length > limit) return;
  const shift = new SeniorShift(pair, index);
  // Replay only state-changing commands. Neither the browser's score nor its scrollback is authoritative.
  for (const cmd of data.milestones) {
    if (!shift.execute(cmd)) return;
  }
  if (shift.phase !== data.phase || shift.milestones.length !== data.milestones.length) return;
  // Older Senior saves lack a complete count. Never share a guess as a score.
  shift.commandCount = Number.isSafeInteger(data.count) && data.count >= shift.milestones.length ? data.count : null;
  shift.history = data.history.filter(cmd => typeof cmd === "string" &&
    (seniorHelp.test(cmd) || cmd === "clear" || cmd === "history" || shift.read(cmd) || shift.read(cmd, false)));
  shift.log = [];
  for (const entry of data.log) {
    if (typeof entry.tool === "string" && seniorHelp.test(entry.tool)) shift.log.push({tool: entry.tool});
    else if (entry.tool === "history" && typeof entry.lines === "string") {
      shift.log.push({tool: "history", lines: entry.lines});
    } else {
      const {command, after, status} = entry;
      if (typeof after !== "boolean" || (after && shift.phase === "inspect")) return;
      const result = shift.read(command, after);
      if (!result) return;
      if (result.fix !== undefined) {
        if (!["applied", "pending", "locked", "rejected", "repeated"].includes(status)) return;
        if (status === "applied" && command !== shift.change) return;
      } else if (status !== undefined) return;
      shift.log.push({command, after, status});
    }
  }
  return shift;
}
