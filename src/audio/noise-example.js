import { IdealNoise, NOISE_SOURCE_DEFAULTS, normalizeNoiseSource } from './noise.js';
import { IdealFilter } from './filter.js';
import { IdealVCA, TrapezoidEnvelope } from './dynamics.js';
import { normalizeEnvelope } from './envelope-example.js';
import { clamp } from './vco.js';

export const NOISE_DEFAULTS = Object.freeze({ ...NOISE_SOURCE_DEFAULTS, type: 'lowpass', cutoff: 1200, resonance: 0, filterEnabled: true,
  envelopeEnabled: true, delay: 0, attack: 1.2, on: 0.8, decay: 2 });
export const NOISE_PRESETS = Object.freeze({
  breath: NOISE_DEFAULTS,
  source: Object.freeze({ ...NOISE_DEFAULTS, filterEnabled: false, envelopeEnabled: false }),
  hit: Object.freeze({ ...NOISE_DEFAULTS, type: 'highpass', cutoff: 1500, attack: 0.01, on: 0.05, decay: 0.2 })
});

export function normalizeNoise(value = {}) {
  const candidate = { ...NOISE_DEFAULTS, ...value };
  for (const key of ['delay', 'attack', 'on', 'decay']) if (!Number.isFinite(candidate[key])) candidate[key] = NOISE_DEFAULTS[key];
  const { delay, attack, on, decay } = normalizeEnvelope(candidate);
  return { ...normalizeNoiseSource(candidate), type: candidate.type === 'highpass' ? 'highpass' : 'lowpass',
    cutoff: Number.isFinite(candidate.cutoff) ? clamp(candidate.cutoff, 50, 12000) : NOISE_DEFAULTS.cutoff,
    resonance: Number.isFinite(candidate.resonance) ? clamp(candidate.resonance, 0, 100) : 0,
    filterEnabled: typeof candidate.filterEnabled === 'boolean' ? candidate.filterEnabled : true,
    envelopeEnabled: typeof candidate.envelopeEnabled === 'boolean' ? candidate.envelopeEnabled : true,
    delay, attack, on, decay };
}

export class NoiseExampleEngine {
  constructor(createContext = () => {
    const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Context) throw new Error('Χρειάζεται browser με υποστήριξη Web Audio.');
    return new Context();
  }, random = Math.random) {
    this.createContext = createContext;this.random = random;this.context = null;this.graph = null;
    this.settings = { ...NOISE_DEFAULTS };this.playing = false;this.generation = 0;this.onStateChange = () => {};
  }
  async start(value) {
    this.settings = normalizeNoise(value);
    const generation = ++this.generation;this.playing = false;this.mute();
    if (!this.context || this.context.state === 'closed') {
      this.context = this.createContext();this.master = this.context.createGain();
      this.master.gain.setValueAtTime(0, this.context.currentTime);this.master.connect(this.context.destination);
      this.context.onstatechange = () => { if (this.context.state !== 'running') this.stop(); };
    }
    await this.context.resume();
    if (generation !== this.generation) return false;
    if (this.context.state !== 'running') throw new Error('Ο ήχος δεν ενεργοποιήθηκε. Δοκίμασε ξανά.');
    this.settings.cutoff = Math.min(this.settings.cutoff, this.context.sampleRate * 0.49);
    try {
      const noise = new IdealNoise(this.context, this.settings, this.random);
      const raw = this.context.createAnalyser();raw.fftSize = 4096;
      const filtered = this.context.createAnalyser();filtered.fftSize = 4096;
      const after = this.context.createAnalyser();after.fftSize = 4096;
      const filter = new IdealFilter(this.context, { id: this.settings.type === 'lowpass' ? 'lp1' : 'hp1',
        cutoff: this.settings.cutoff, resonance: this.settings.resonance, enabled: this.settings.filterEnabled });
      const envelope = new TrapezoidEnvelope(this.context, { id: 'env1', ...this.settings });
      const vca = new IdealVCA(this.context, { id: 'vca1', gain: 1, envelope: this.settings.envelopeEnabled ? 'env1' : null },
        this.settings.envelopeEnabled ? envelope : null);
      this.graph = { noise, raw, filtered, after, filter, envelope, vca };
      noise.output.connect(raw);raw.connect(filter.input);filter.output.connect(filtered);
      filtered.connect(vca.input);vca.output.connect(after);after.connect(this.master);
      const now = this.context.currentTime;
      this.master.gain.cancelScheduledValues(now);this.master.gain.setValueAtTime(0, now);this.master.gain.linearRampToValueAtTime(0.18, now + 0.025);
      this.playing = true;this.trigger();this.onStateChange(true);return true;
    } catch (error) { this.stop();throw error; }
  }
  trigger() { if (this.playing && this.settings.envelopeEnabled) this.graph?.envelope.trigger(); }
  updateSource(value) {
    const source = normalizeNoiseSource({ ...this.settings, ...value });
    Object.assign(this.settings, source);this.graph?.noise.setParameters(source);
  }
  get note() { return this.graph?.envelope.note ?? null; }
  get raw() { return this.graph?.raw; }
  get filtered() { return this.graph?.filtered; }
  get after() { return this.graph?.after; }
  readControl() {
    if (!this.playing || !this.graph) return null;
    const reading = this.graph.envelope.readControl();
    return { ...reading, level: this.settings.envelopeEnabled ? reading.level : this.graph.vca.inputs.gain.value,
      settings: { ...reading.settings, enabled: this.settings.envelopeEnabled, manualGain: 1 } };
  }
  mute() {
    if (!this.context || !this.master) return;
    const now = this.context.currentTime, gain = this.master.gain;
    if (gain.cancelAndHoldAtTime) gain.cancelAndHoldAtTime(now);
    else { const value = gain.value;gain.cancelScheduledValues(now);gain.setValueAtTime(value, now); }
    gain.linearRampToValueAtTime(0, now + 0.025);
    const graph = this.graph;this.graph = null;
    if (graph) {
      graph.noise.source.onended = () => {
        for (const module of [graph.noise, graph.filter, graph.vca, graph.envelope]) module.dispose();
        for (const node of [graph.raw, graph.filtered, graph.after]) node.disconnect();
      };
      graph.noise.source.stop(now + 0.03);graph.envelope.stop(now + 0.03);
    }
  }
  stop() { ++this.generation;this.playing = false;this.mute();this.onStateChange(false); }
}
