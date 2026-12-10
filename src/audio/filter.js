import { moduleSpec, normalizeModuleSettings } from './catalog.js';

// Web Audio low/high-pass Q is in dB, from Butterworth Q≈0.707 to Q≈3.98.
export function resonanceToQ(value) { return -3.01029995664 + Math.min(100, Math.max(0, value)) * 0.15; }

export function resonanceGain(resonance) {
  const q = 10 ** (resonanceToQ(resonance) / 20);
  const peak = q > Math.SQRT1_2 ? q / Math.sqrt(1 - 1 / (4 * q * q)) : 1;
  return 1 / peak;
}

export class IdealFilter {
  constructor(context, settings) {
    this.context = context;
    this.input = context.createGain();
    this.filter = context.createBiquadFilter();
    this.filter.type = moduleSpec(settings.id).type;
    this.dry = context.createGain();this.wet = context.createGain();this.output = context.createGain();
    this.input.connect(this.filter);this.filter.connect(this.wet);this.wet.connect(this.output);
    this.input.connect(this.dry);this.dry.connect(this.output);
    this.inputs = { cutoff: this.filter.frequency, detune: this.filter.detune, resonance: this.filter.Q };
    this.setParameters(settings, true);
  }

  setParameters(value, immediate = false) {
    this.settings = normalizeModuleSettings(value);
    const now = this.context.currentTime, { cutoff, resonance, enabled } = this.settings;
    for (const [param, number] of [[this.filter.frequency, Math.min(cutoff, this.context.sampleRate * 0.49)],
      [this.filter.Q, resonanceToQ(resonance)], [this.dry.gain, enabled ? 0 : 1],
      [this.wet.gain, enabled ? resonanceGain(resonance) : 0]]) {
      param.cancelScheduledValues(now);
      if (immediate) param.setValueAtTime(number, now);else param.setTargetAtTime(number, now, 0.015);
    }
  }

  dispose() {
    for (const node of [this.input, this.filter, this.dry, this.wet, this.output]) node.disconnect();
  }
}
