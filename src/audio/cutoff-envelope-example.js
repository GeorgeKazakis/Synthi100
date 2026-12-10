import { IdealVCO, clamp } from './vco.js';
import { IdealFilter } from './filter.js';
import { TrapezoidEnvelope } from './dynamics.js';
import { normalizeEnvelope } from './envelope-example.js';

export const CUTOFF_ENV_SOURCE = Object.freeze({ frequency: 440, amplitude: 0.25, waveform: 'sawtooth' });
export const CUTOFF_ENV_DEFAULTS = Object.freeze({ base: 500, peak: 5000, delay: 0, attack: 0.25, on: 0.4, decay: 1.2, enabled: true });
export const CUTOFF_ENV_MIN = 50;
export const CUTOFF_ENV_MAX = 12000;
export const CUTOFF_ENV_RESONANCE = 20;

export function normalizeCutoffEnvelope(value = {}) {
  const candidate = { ...CUTOFF_ENV_DEFAULTS, ...value };
  for (const key of ['delay', 'attack', 'on', 'decay']) if (!Number.isFinite(candidate[key])) candidate[key] = CUTOFF_ENV_DEFAULTS[key];
  const envelope = normalizeEnvelope(candidate);
  const base = Number.isFinite(value.base) ? clamp(value.base, CUTOFF_ENV_MIN, CUTOFF_ENV_MAX) : CUTOFF_ENV_DEFAULTS.base;
  const peak = Number.isFinite(value.peak) ? clamp(value.peak, base, CUTOFF_ENV_MAX) : Math.max(base, CUTOFF_ENV_DEFAULTS.peak);
  return { base, peak, delay: envelope.delay, attack: envelope.attack, on: envelope.on, decay: envelope.decay, enabled: envelope.enabled };
}
export function cutoffAtCV(base, peak, cv) { return base * (peak / base) ** clamp(cv, 0, 1); }

export class CutoffEnvelopeEngine {
  constructor(createContext = () => {
    const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Context) throw new Error('Χρειάζεται browser με υποστήριξη Web Audio.');
    return new Context();
  }) {
    this.createContext = createContext;this.context = null;this.graph = null;
    this.playing = false;this.generation = 0;this.onStateChange = () => {};
    this.settings = { ...CUTOFF_ENV_DEFAULTS };
  }
  async start(value) {
    this.settings = normalizeCutoffEnvelope(value);
    const generation = ++this.generation;
    this.playing = false;this.mute();
    if (!this.context || this.context.state === 'closed') {
      this.context = this.createContext();this.master = this.context.createGain();
      this.master.gain.setValueAtTime(0, this.context.currentTime);this.master.connect(this.context.destination);
      this.context.onstatechange = () => { if (this.context.state !== 'running') this.stop(); };
    }
    await this.context.resume();
    if (generation !== this.generation) return false;
    if (this.context.state !== 'running') throw new Error('Ο ήχος δεν ενεργοποιήθηκε. Δοκίμασε ξανά.');
    const ceiling = Math.min(CUTOFF_ENV_MAX, this.context.sampleRate * 0.49);
    this.settings.base = Math.min(this.settings.base, ceiling);this.settings.peak = Math.min(this.settings.peak, ceiling);
    try {
      const voice = new IdealVCO(this.context, CUTOFF_ENV_SOURCE);
      const before = this.context.createAnalyser();before.fftSize = 4096;
      const after = this.context.createAnalyser();after.fftSize = 4096;
      const filter = new IdealFilter(this.context, { id: 'lp1', cutoff: this.settings.base, resonance: CUTOFF_ENV_RESONANCE, enabled: true });
      const envelope = new TrapezoidEnvelope(this.context, { id: 'env1', ...this.settings });
      const depth = this.context.createGain();
      depth.gain.setValueAtTime(1200 * Math.log2(this.settings.peak / this.settings.base), this.context.currentTime);
      this.graph = { voice, before, after, filter, envelope, depth };
      voice.output.connect(before);before.connect(filter.input);filter.output.connect(after);after.connect(this.master);
      // Exponential cutoff control: base × 2^(detuneCents / 1200).
      // This modulates the filter, leaving oscillator pitch and amplitude fixed.
      filter.inputs.detune.setValueAtTime(0, this.context.currentTime);
      envelope.output.connect(depth);depth.connect(filter.inputs.detune);
      const now = this.context.currentTime;
      this.master.gain.cancelScheduledValues(now);this.master.gain.setValueAtTime(0, now);
      this.master.gain.linearRampToValueAtTime(0.18, now + 0.025);
      this.playing = true;this.trigger();this.onStateChange(true);return true;
    } catch (error) { this.stop();throw error; }
  }
  trigger() { if (this.playing && this.settings.enabled) this.graph?.envelope.trigger(); }
  readControl() {
    if (!this.playing || !this.graph) return null;
    const reading = this.graph.envelope.readControl();
    return { ...reading, cutoff: cutoffAtCV(this.settings.base, this.settings.peak, reading.level),
      settings: { ...reading.settings, enabled: this.settings.enabled, manualGain: 0 } };
  }
  get note() { return this.graph?.envelope.note ?? null; }
  get before() { return this.graph?.before; }
  get after() { return this.graph?.after; }
  mute() {
    if (!this.context || !this.master) return;
    const now = this.context.currentTime, gain = this.master.gain;
    if (gain.cancelAndHoldAtTime) gain.cancelAndHoldAtTime(now);
    else { const value = gain.value;gain.cancelScheduledValues(now);gain.setValueAtTime(value, now); }
    gain.linearRampToValueAtTime(0, now + 0.025);
    const graph = this.graph;this.graph = null;
    if (graph) {
      graph.voice.oscillator.onended = () => {
        graph.voice.dispose();graph.before.disconnect();graph.after.disconnect();
        graph.filter.dispose();graph.envelope.dispose();graph.depth.disconnect();
      };
      graph.voice.oscillator.stop(now + 0.03);graph.envelope.stop(now + 0.03);
    }
  }
  stop() { ++this.generation;this.playing = false;this.mute();this.onStateChange(false); }
}
