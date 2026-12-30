import { heardTime, INTERVAL, lookahead } from './event-scheduler.js?v=phone-audio';

// Unlike EventScheduler, this clock asks for each step only when it is due. Edits to the grid
// and the tempo are therefore heard within the lookahead, without restarting.
export class StepSequencer {
  constructor(context, { sequence, only = () => null, play }) {
    this.context = context;
    this.sequence = sequence; // () => the sequence to read
    this.only = only; // () => index of one pattern to repeat, or null for all of them
    this.play = play; // (pattern index, step, audio-clock time)
    this.timer = null;
    this.queued = [];
    this.heard = heardTime(context);
  }

  start() {
    this.stop();
    this.pattern = this.only() ?? 0;
    this.step = 0;
    this.next = this.context.currentTime + 0.1;
    this.timer = setInterval(() => this.tick(), INTERVAL);
    this.tick();
  }

  tick() {
    const now = this.context.currentTime, ahead = lookahead(this.context);
    if (this.next < now - ahead) this.next = now; // After a long stall, continue instead of rushing to catch up.
    while (this.next <= now + ahead) {
      const { steps, patterns, tempo } = this.sequence();
      if (this.step >= steps) {
        this.step = 0;
        this.pattern = this.only() ?? this.pattern + 1;
      }
      if (this.pattern >= patterns.length) this.pattern = 0;
      const when = Math.max(now, this.next);
      this.play(this.pattern, this.step, when);
      this.queued.push({ pattern: this.pattern, step: this.step, when });
      this.step++;
      this.next += 15 / tempo; // One step is a sixteenth note.
    }
  }

  // The step being heard now, for the moving light.
  get current() {
    const now = this.heard();
    while (this.queued.length > 1 && this.queued[1].when <= now) this.queued.shift();
    return this.timer && this.queued[0]?.when <= now ? this.queued[0] : null;
  }

  stop() { clearInterval(this.timer); this.timer = null; this.queued = []; }
}

// Sends one step along the pins. `pins` are the track pins; `drops` holds the tracks with a kick-style pitch drop.
export function playStep(engine, { notes, pins, drops }, when) {
  const triggered = new Set();
  for (const { from, id, port } of pins) {
    const frequency = notes.get(from);
    if (frequency === undefined) continue;
    if (port === 'trigger') triggered.add(id);
    else if (drops.has(from)) engine.voices.get(id)?.setFrequencyAt(frequency * 3.3, when, frequency);
    else engine.voices.get(id)?.setFrequencyAt(frequency, when);
  }
  for (const id of triggered) engine.envelopes.get(id)?.trigger(when);
}
