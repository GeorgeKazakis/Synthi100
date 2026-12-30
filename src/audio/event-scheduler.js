export const INTERVAL = 25; // ms between timer wake-ups
export const LOOKAHEAD = 0.15; // seconds queued ahead on the audio clock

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
    const elapsed = this.context.currentTime - (this.context.outputLatency || 0) - this.origin;
    return this.loop ? ((elapsed % this.duration) + this.duration) % this.duration : elapsed;
  }

  tick() {
    const now = this.context.currentTime;
    for (;;) {
      if (this.index === this.events.length) {
        if (!this.loop) break;
        this.index = 0;
        this.origin += this.duration;
      }
      const event = this.events[this.index];
      const when = this.origin + event.time;
      if (when > now + LOOKAHEAD) break;
      this.dispatch(event, Math.max(now, when));
      this.index++;
    }
    if (!this.loop && now >= this.origin + this.duration) { this.stop(); this.onEnd(); }
  }

  stop() { clearInterval(this.timer); this.timer = null; }
}
