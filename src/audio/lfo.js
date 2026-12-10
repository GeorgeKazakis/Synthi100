export const LFO_DEFAULTS = Object.freeze({ lfoEnabled: false, lfoRate: 0.5, lfoDepth: 2 });
export const MIN_LFO_RATE = 0.1;
export const MAX_LFO_RATE = 10;
export const MAX_LFO_DEPTH = 12;
const bound = (value, min, max) => Math.min(max, Math.max(min, value));

// Educational pitch mapping: normalized CV, depth in semitones. No physical V/oct claim.
export function frequencyAtCV(baseFrequency, depth, cv) {
  return baseFrequency * 2 ** (depth * bound(cv, -1, 1) / 12);
}

export class LowFrequencyOscillator {
  constructor(context, destination, settings = LFO_DEFAULTS) {
    this.context = context;
    this.settings = { ...LFO_DEFAULTS };
    this.oscillator = context.createOscillator();
    this.oscillator.type = 'sine';
    this.analyser = context.createAnalyser();
    this.analyser.fftSize = 1024;
    this.samples = new Float32Array(this.analyser.fftSize);
    this.level = context.createGain();
    this.output = this.level;
    this.oscillator.connect(this.analyser);
    this.analyser.connect(this.level);
    // Audio-rate control of the carrier's pitch. The LFO has no speaker connection.
    this.output.connect(destination);
    this.setParameters(settings, true);
    this.oscillator.start();
    this.stopped = false;
  }

  setParameters(settings, immediate = false) {
    if (typeof settings.lfoEnabled === 'boolean') this.settings.lfoEnabled = settings.lfoEnabled;
    if (Number.isFinite(settings.lfoRate)) this.settings.lfoRate = bound(settings.lfoRate, MIN_LFO_RATE, MAX_LFO_RATE);
    if (Number.isFinite(settings.lfoDepth)) this.settings.lfoDepth = bound(settings.lfoDepth, 0, MAX_LFO_DEPTH);
    const now = this.context.currentTime;
    const cents = this.settings.lfoEnabled ? this.settings.lfoDepth * 100 : 0;
    for (const [param, value] of [[this.oscillator.frequency, this.settings.lfoRate], [this.level.gain, cents]]) {
      param.cancelScheduledValues(now);
      if (immediate) param.setValueAtTime(value, now);
      else param.setTargetAtTime(value, now, 0.015);
    }
  }

  readControl() {
    this.analyser.getFloatTimeDomainData(this.samples);
    const cv = bound(this.samples[this.samples.length - 1], -1, 1);
    return { cv, semitones: cv * this.level.gain.value / 100 };
  }

  stop(time = this.context.currentTime) {
    if (this.stopped) return;
    this.stopped = true;
    this.oscillator.onended = () => {
      this.oscillator.disconnect();
      this.analyser.disconnect();
      this.level.disconnect();
    };
    this.oscillator.stop(time);
  }
}
