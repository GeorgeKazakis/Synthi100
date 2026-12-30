import { LowFrequencyOscillator } from './lfo.js';
import { createMasterOutput, MASTER_GAIN } from './master-output.js';

export const DEFAULTS = Object.freeze({ frequency: 440, amplitude: 0.25, waveform: 'sine' });
export const WAVEFORMS = Object.freeze(['sine', 'sawtooth', 'square', 'triangle']);
export const MIN_FREQUENCY = 20;
export const MAX_FREQUENCY = 2000;
export { MASTER_GAIN };
const FADE_SECONDS = 0.025;

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

// Normalized waveform preview only. Playback uses the browser's band-limited OscillatorNode.
export function idealSample(phase, waveform) {
  const cycle = ((phase % 1) + 1) % 1;
  switch (waveform) {
    case 'sawtooth': return 2 * cycle - 1;
    case 'square': return cycle < 0.5 ? 1 : -1;
    case 'triangle': return 1 - 4 * Math.abs(cycle - 0.5);
    default: return Math.sin(2 * Math.PI * cycle);
  }
}

// One module with a public output and AudioParam inputs for future patching.
// Context creation belongs to the app and happens only after a Start gesture.
export class IdealVCO {
  constructor(context, settings = DEFAULTS, range = { min: MIN_FREQUENCY, max: MAX_FREQUENCY }) {
    this.context = context;
    this.range = range;
    this.oscillator = context.createOscillator();
    this.level = context.createGain();
    this.output = this.level;
    this.inputs = { frequency: this.oscillator.frequency, detune: this.oscillator.detune, amplitude: this.level.gain };
    this.settings = { ...DEFAULTS };
    this.setParameters(settings, true);
    this.oscillator.connect(this.level);
    this.oscillator.start();
    this.stopped = false;
  }

  setParameters(settings, immediate = false) {
    const previous = this.settings.frequency;
    if (Number.isFinite(settings.frequency)) this.settings.frequency = clamp(settings.frequency, this.range.min, this.range.max);
    if (Number.isFinite(settings.amplitude)) this.settings.amplitude = clamp(settings.amplitude, 0, 1);
    if (WAVEFORMS.includes(settings.waveform)) this.settings.waveform = settings.waveform;
    const now = this.context.currentTime;
    for (const [param, value] of [[this.oscillator.frequency, this.settings.frequency], [this.level.gain, this.settings.amplitude]]) {
      // Leave queued notes alone when only another parameter changed.
      if (!immediate && param === this.oscillator.frequency && this.settings.frequency === previous) continue;
      param.cancelScheduledValues(now);
      if (immediate) param.setValueAtTime(value, now);
      else param.setTargetAtTime(value, now, 0.01);
    }
    this.oscillator.type = this.settings.waveform;
  }

  // Sequenced pitch at an audio-clock time. The manual base frequency in settings stays unchanged.
  // An optional glide target gives a fast pitch drop, as in a kick drum.
  setFrequencyAt(frequency, when, glideTo = null) {
    const bounded = value => clamp(value, this.range.min, this.range.max);
    this.oscillator.frequency.setValueAtTime(bounded(frequency), when);
    if (glideTo) this.oscillator.frequency.exponentialRampToValueAtTime(bounded(glideTo), when + 0.07);
  }

  dispose() {
    if (this.stopped) return;
    this.stopped = true;
    this.oscillator.stop();
    this.oscillator.disconnect();
    this.level.disconnect();
  }
}

export class AudioEngine {
  constructor(createContext = () => {
    const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Context) throw new Error('Ο browser δεν υποστηρίζει Web Audio. Δοκίμασε έναν σύγχρονο browser.');
    return new Context();
  }) {
    this.createContext = createContext;
    this.context = null;
    this.voice = null;
    this.lfo = null;
    this.generation = 0;
    this.playing = false;
    this.onStateChange = () => {};
  }

  async start(settings) {
    const generation = ++this.generation;
    this.playing = false;
    this.mute();
    if (!this.context || this.context.state === 'closed') {
      this.context = this.createContext();
      this.analyser = this.context.createAnalyser();
      this.analyser.fftSize = 4096;
      this.master = createMasterOutput(this.context);
      this.analyser.connect(this.master);
      this.context.onstatechange = () => {
        if (this.context.state !== 'running') this.stop();
      };
    }
    await this.context.resume();
    if (generation !== this.generation) return false;
    if (this.context.state !== 'running') throw new Error('Δεν ενεργοποιήθηκε ο ήχος. Πάτησε ξανά Έναρξη.');
    this.voice = new IdealVCO(this.context, settings);
    this.voice.output.connect(this.analyser);
    this.lfo = new LowFrequencyOscillator(this.context, this.voice.inputs.detune, settings);
    const now = this.context.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(0, now);
    this.master.gain.linearRampToValueAtTime(MASTER_GAIN, now + FADE_SECONDS);
    this.playing = true;
    this.onStateChange(true);
    return true;
  }

  mute() {
    if (!this.context || !this.master) return;
    const now = this.context.currentTime;
    const gain = this.master.gain;
    if (gain.cancelAndHoldAtTime) gain.cancelAndHoldAtTime(now);
    else {
      const current = gain.value;
      gain.cancelScheduledValues(now);
      gain.setValueAtTime(current, now);
    }
    gain.linearRampToValueAtTime(0, now + FADE_SECONDS);
    const voice = this.voice;
    const lfo = this.lfo;
    this.voice = null;
    this.lfo = null;
    lfo?.stop(now + FADE_SECONDS + 0.005);
    if (voice) {
      voice.oscillator.onended = () => voice.dispose();
      // Audio-clock scheduling still silences the voice if a background tab throttles JS timers.
      voice.oscillator.stop(now + FADE_SECONDS + 0.005);
    }
  }

  stop() {
    ++this.generation;
    this.playing = false;
    this.mute();
    this.onStateChange(false);
  }

  setParameters(settings) {
    this.voice?.setParameters(settings);
    this.lfo?.setParameters(settings);
  }

  readModulation() {
    if (!this.playing || !this.lfo || !this.voice) return null;
    const control = this.lfo.readControl();
    return {
      ...control,
      time: this.context.currentTime,
      frequency: this.voice.oscillator.frequency.value * 2 ** (control.semitones / 12)
    };
  }
}

