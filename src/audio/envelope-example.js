import { IdealVCO, clamp } from './vco.js';

export const ENVELOPE_SOURCE = Object.freeze({ frequency: 440, amplitude: 0.25, waveform: 'sine' });
export const ENVELOPE_DEFAULTS = Object.freeze({ delay: 0, attack: 0.15, on: 0.5, decay: 0.8, enabled: true, manualGain: 1 });
export const ENVELOPE_RANGES = Object.freeze({ delay: [0, 2], attack: [0.01, 2], on: [0.05, 2], decay: [0.02, 3] });
export const ENVELOPE_MASTER_GAIN = 0.18;

export function normalizeEnvelope(value = {}) {
  const result = {};
  for (const [key, [min, max]] of Object.entries(ENVELOPE_RANGES)) {
    result[key] = Number.isFinite(value[key]) ? clamp(value[key], min, max) : ENVELOPE_DEFAULTS[key];
  }
  result.enabled = typeof value.enabled === 'boolean' ? value.enabled : true;
  result.manualGain = Number.isFinite(value.manualGain) ? clamp(value.manualGain, 0, 1) : 1;
  return result;
}
export const envelopeDuration = settings => settings.delay + settings.attack + settings.on + settings.decay;
export function envelopeLevel(elapsed, settings) {
  if (elapsed < settings.delay) return 0;
  const attackEnd = settings.delay + settings.attack;
  if (elapsed < attackEnd) return (elapsed - settings.delay) / settings.attack;
  if (elapsed < attackEnd + settings.on) return 1;
  return clamp(1 - (elapsed - attackEnd - settings.on) / settings.decay, 0, 1);
}
export function envelopeStage(elapsed, settings) {
  if (elapsed < 0) return 'Ετοιμασία';
  if (elapsed < settings.delay) return 'Delay · αναμονή';
  if (elapsed < settings.delay + settings.attack) return 'Attack · άνοδος';
  if (elapsed < settings.delay + settings.attack + settings.on) return 'On · παραμονή';
  if (elapsed < envelopeDuration(settings)) return 'Decay · σβήσιμο';
  return 'Ολοκληρώθηκε · VCA κλειστό';
}

export class EnvelopeExampleEngine {
  constructor(createContext = () => {
    const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Context) throw new Error('Χρειάζεται browser με υποστήριξη Web Audio.');
    return new Context();
  }) {
    this.createContext = createContext;this.context = null;this.graph = null;
    this.playing = false;this.generation = 0;this.note = null;
    this.settings = { ...ENVELOPE_DEFAULTS };this.onStateChange = () => {};
    this.samples = new Float32Array(256);
  }

  async start(value) {
    this.settings = normalizeEnvelope(value);
    const generation = ++this.generation;
    this.playing = false;this.mute();
    if (!this.context || this.context.state === 'closed') {
      this.context = this.createContext();this.master = this.context.createGain();
      this.master.gain.setValueAtTime(0, this.context.currentTime);
      this.master.connect(this.context.destination);
      this.context.onstatechange = () => { if (this.context.state !== 'running') this.stop(); };
    }
    await this.context.resume();
    if (generation !== this.generation) return false;
    if (this.context.state !== 'running') throw new Error('Ο ήχος δεν ενεργοποιήθηκε. Δοκίμασε ξανά.');
    try {
      const voice = new IdealVCO(this.context, ENVELOPE_SOURCE);
      const before = this.context.createAnalyser();before.fftSize = 4096;
      const after = this.context.createAnalyser();after.fftSize = 4096;
      const vca = this.context.createGain();vca.gain.setValueAtTime(0, this.context.currentTime);
      const control = this.context.createConstantSource();control.offset.setValueAtTime(0, this.context.currentTime);
      const cv = this.context.createAnalyser();cv.fftSize = 256;
      this.graph = { voice, before, after, vca, control, cv };
      voice.output.connect(before);before.connect(vca);vca.connect(after);after.connect(this.master);
      // The normalized control signal is connected to the VCA's gain AudioParam.
      // Its intrinsic value stays zero: audio × CV is the only signal path.
      control.connect(cv);cv.connect(vca.gain);control.start();
      const now = this.context.currentTime;
      this.master.gain.cancelScheduledValues(now);this.master.gain.setValueAtTime(0, now);
      this.master.gain.linearRampToValueAtTime(ENVELOPE_MASTER_GAIN, now + 0.025);
      this.playing = true;this.trigger();this.onStateChange(true);return true;
    } catch (error) { this.stop();throw error; }
  }

  trigger() {
    if (!this.playing || !this.graph) return;
    const now = this.context.currentTime, param = this.graph.control.offset;
    // Retrigger from the known envelope value, fading to zero to avoid a step.
    const current = this.note ? envelopeLevel(now - this.note.start, this.note.settings) : this.settings.enabled ? 0 : param.value;
    param.cancelScheduledValues(now);param.setValueAtTime(current, now);
    if (!this.settings.enabled) {
      this.note = null;param.linearRampToValueAtTime(this.settings.manualGain, now + 0.015);return;
    }
    const start = now + (current > 0.0001 ? 0.005 : 0);
    param.linearRampToValueAtTime(0, start);
    this.note = { start, settings: { ...this.settings } };
    const { delay, attack, on, decay } = this.settings;
    param.setValueAtTime(0, start + delay);
    param.linearRampToValueAtTime(1, start + delay + attack);
    param.setValueAtTime(1, start + delay + attack + on);
    param.linearRampToValueAtTime(0, start + delay + attack + on + decay);
  }

  update(value) {
    const previous = this.settings;
    this.settings = normalizeEnvelope({ ...previous, ...value });
    if (this.playing && (!this.settings.enabled || previous.enabled !== this.settings.enabled)) this.trigger();
  }
  readControl() {
    if (!this.playing || !this.graph) return null;
    this.graph.cv.getFloatTimeDomainData(this.samples);
    return { level: clamp(this.samples.at(-1), 0, 1), elapsed: this.note ? this.context.currentTime - this.note.start : null,
      settings: this.note?.settings ?? this.settings };
  }
  get before() { return this.graph?.before; }
  get after() { return this.graph?.after; }

  mute() {
    if (!this.context || !this.master) return;
    const now = this.context.currentTime, gain = this.master.gain;
    if (gain.cancelAndHoldAtTime) gain.cancelAndHoldAtTime(now);
    else { const value = gain.value;gain.cancelScheduledValues(now);gain.setValueAtTime(value, now); }
    gain.linearRampToValueAtTime(0, now + 0.025);
    const graph = this.graph;this.graph = null;this.note = null;
    if (graph) {
      graph.voice.oscillator.onended = () => {
        graph.voice.dispose();
        for (const node of [graph.before, graph.after, graph.vca, graph.control, graph.cv]) node.disconnect();
      };
      graph.voice.oscillator.stop(now + 0.03);graph.control.stop(now + 0.03);
    }
  }
  stop() { ++this.generation;this.playing = false;this.mute();this.onStateChange(false); }
}
