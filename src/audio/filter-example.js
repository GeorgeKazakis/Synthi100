import { IdealVCO, clamp } from './vco.js';

export const FILTER_DEFAULTS = Object.freeze({ cutoff: 5000, resonance: 0, enabled: true });
export const FILTER_SOURCE = Object.freeze({ frequency: 440, amplitude: 0.25, waveform: 'sawtooth' });
export const MIN_CUTOFF = 50;
export const MAX_CUTOFF = 12000;
export const FILTER_MASTER_GAIN = 0.18;

export function normalizeFilter(value) {
  return {
    cutoff: Number.isFinite(value.cutoff) ? clamp(value.cutoff, MIN_CUTOFF, MAX_CUTOFF) : FILTER_DEFAULTS.cutoff,
    resonance: Number.isFinite(value.resonance) ? clamp(value.resonance, 0, 100) : FILTER_DEFAULTS.resonance,
    enabled: typeof value.enabled === 'boolean' ? value.enabled : FILTER_DEFAULTS.enabled
  };
}

// For Web Audio low/high-pass filters Q is expressed in dB. The bottom is Butterworth Q≈0.707.
export function resonanceToQ(value) { return -3.01029995664 + clamp(value, 0, 100) * 0.15; }

export class FilterExampleEngine {
  constructor(createContext = () => {
    const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Context) throw new Error('Χρειάζεται browser με υποστήριξη Web Audio.');
    return new Context();
  }) {
    this.createContext = createContext;
    this.context = null;this.graph = null;this.playing = false;this.generation = 0;
    this.settings = { ...FILTER_DEFAULTS };
    this.onStateChange = () => {};
  }

  async start(settings) {
    this.settings = normalizeFilter(settings);
    const generation = ++this.generation;
    this.playing = false;this.mute();
    if (!this.context || this.context.state === 'closed') {
      this.context = this.createContext();
      this.after = this.context.createAnalyser();this.after.fftSize = 4096;
      this.master = this.context.createGain();this.master.gain.setValueAtTime(0, this.context.currentTime);
      this.after.connect(this.master);this.master.connect(this.context.destination);
      this.context.onstatechange = () => { if (this.context.state !== 'running') this.stop(); };
    }
    await this.context.resume();
    if (generation !== this.generation) return false;
    if (this.context.state !== 'running') throw new Error('Ο ήχος δεν ενεργοποιήθηκε. Δοκίμασε ξανά.');
    const voice = new IdealVCO(this.context, FILTER_SOURCE);
    const before = this.context.createAnalyser();before.fftSize = 4096;
    const filter = this.context.createBiquadFilter();filter.type = 'lowpass';
    const dry = this.context.createGain(), wet = this.context.createGain();
    this.graph = { voice, before, filter, dry, wet };this.before = before;
    voice.output.connect(before);
    before.connect(dry);dry.connect(this.after);
    before.connect(filter);filter.connect(wet);wet.connect(this.after);
    this.update(this.settings, true);
    const now = this.context.currentTime;
    this.master.gain.cancelScheduledValues(now);this.master.gain.setValueAtTime(0, now);
    this.master.gain.linearRampToValueAtTime(FILTER_MASTER_GAIN, now + 0.025);
    this.playing = true;this.onStateChange(true);return true;
  }

  update(value, immediate = false) {
    this.settings = normalizeFilter({ ...this.settings, ...value });
    if (!this.graph) return;
    const { filter, dry, wet } = this.graph, now = this.context.currentTime;
    for (const [param, number] of [[filter.frequency, this.settings.cutoff], [filter.Q, resonanceToQ(this.settings.resonance)],
      [dry.gain, this.settings.enabled ? 0 : 1], [wet.gain, this.settings.enabled ? 1 : 0]]) {
      param.cancelScheduledValues(now);
      if (immediate) param.setValueAtTime(number, now);else param.setTargetAtTime(number, now, 0.015);
    }
  }

  mute() {
    if (!this.context || !this.master) return;
    const now = this.context.currentTime, gain = this.master.gain;
    if (gain.cancelAndHoldAtTime) gain.cancelAndHoldAtTime(now);
    else { const value = gain.value;gain.cancelScheduledValues(now);gain.setValueAtTime(value, now); }
    gain.linearRampToValueAtTime(0, now + 0.025);
    const graph = this.graph;this.graph = null;
    if (graph) {
      graph.voice.oscillator.onended = () => {
        graph.voice.dispose();graph.before.disconnect();graph.filter.disconnect();graph.dry.disconnect();graph.wet.disconnect();
      };
      graph.voice.oscillator.stop(now + 0.03);
    }
  }

  stop() { ++this.generation;this.playing = false;this.mute();this.onStateChange(false); }
}
