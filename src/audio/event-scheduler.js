export const INTERVAL = 25; // ms between timer wake-ups
const LOOKAHEAD = 0.15; // seconds queued ahead on the audio clock

// The clock advances one buffer at a time, so a larger buffer needs notes queued further ahead.
export const lookahead = context => LOOKAHEAD + 2 * (context.baseLatency || 0);

// The time being heard, for drawing. Fills in between buffer steps so movement stays smooth.
export function heardTime(context) {
  let last = -1, since = 0;
  return () => {
    const time = context.currentTime, now = performance.now();
    if (time !== last) { last = time;since = now; }
    return time + Math.min((now - since) / 1000, context.baseLatency || 0) - (context.outputLatency || 0);
  };
}

// Timers only decide when to queue events. Each event carries its exact audio-clock time,
// so a late timer or a busy UI does not shift the notes.
export class EventScheduler {
  constructor(context, events, dispatch, { duration, loop = false, onEnd = () => {} }) {
    this.context = context;
    this.events = [...events].sort((a, b) => a.time - b.time);
    this.dispatch = dispatch;
    this.duration = duration;
    this.loop = loop;
    this.onEnd = onEnd;
    this.timer = null;
    this.heard = heardTime(context);
  }

  start(offset = 0) {
    this.stop();
    this.origin = this.context.currentTime + 0.1 - offset;
    this.index = this.events.findIndex(event => event.time >= offset - 1e-6);
    if (this.index < 0) this.index = this.events.length;
    this.timer = setInterval(() => this.tick(), INTERVAL);
    this.tick();
  }

  // Position of what is being heard, for drawing.
  get position() {
    const elapsed = this.heard() - this.origin;
    return this.loop ? ((elapsed % this.duration) + this.duration) % this.duration : elapsed;
  }

  tick() {
    const now = this.context.currentTime, ahead = lookahead(this.context);
    for (;;) {
      if (this.index === this.events.length) {
        if (!this.loop) break;
        this.index = 0;
        this.origin += this.duration;
      }
      const event = this.events[this.index];
      const when = this.origin + event.time;
      if (when > now + ahead) break;
      this.dispatch(event, Math.max(now, when));
      this.index++;
    }
    if (!this.loop && now >= this.origin + this.duration) { this.stop(); this.onEnd(); }
  }

  stop() { clearInterval(this.timer); this.timer = null; }
}
