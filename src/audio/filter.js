import { moduleSpec, normalizeModuleSettings } from './catalog.js';

// Web Audio low/high-pass Q is in dB, from Butterworth Q≈0.707 to Q≈3.98.
export function resonanceToQ(value) { return -3.01029995664 + Math.min(100, Math.max(0, value)) * 0.15; }

export function resonanceGain(resonance) {
  const q = 10 ** (resonanceToQ(resonance) / 20);
  const peak = q > Math.SQRT1_2 ? q / Math.sqrt(1 - 1 / (4 * q * q)) : 1;
  return 1 / peak;
}

export class IdealFilter {
  constructor(context, settings, envelope = null) {
    this.context = context;
    this.input = context.createGain();
    this.filter = context.createBiquadFilter();
    this.filter.type = moduleSpec(settings.id).type;
    this.dry = context.createGain();this.wet = context.createGain();this.output = context.createGain();
    this.input.connect(this.filter);this.filter.connect(this.wet);this.wet.connect(this.output);
    this.input.connect(this.dry);this.dry.connect(this.output);
    this.inputs = { cutoff: this.filter.frequency, detune: this.filter.detune, resonance: this.filter.Q };
    this.control = envelope ? context.createGain() : null;
    this.inputs.detune.setValueAtTime(0, context.currentTime);
    if (envelope) { envelope.output.connect(this.control);this.control.connect(this.inputs.detune); }
    this.setParameters(settings, true);
  }

  setParameters(value, immediate = false, when = this.context.currentTime) {
    this.settings = normalizeModuleSettings(value);
    const now = when, { cutoff, resonance, enabled, envelopePeak } = this.settings;
    const ceiling = Math.min(20000, this.context.sampleRate * 0.49);
    const base = Math.min(cutoff, ceiling), peak = Math.min(envelopePeak, ceiling);
    const parameters = [[this.filter.frequency, base],
      [this.filter.Q, resonanceToQ(resonance)], [this.dry.gain, enabled ? 0 : 1],
      [this.wet.gain, enabled ? resonanceGain(resonance) : 0]];
    // Normalized CV 0–1 moves cutoff logarithmically from base to peak.
    if (this.control) parameters.push([this.control.gain, 1200 * Math.log2(peak / base)]);
    for (const [param, number] of parameters) {
      param.cancelScheduledValues(now);
      if (immediate) param.setValueAtTime(number, now);else param.setTargetAtTime(number, now, 0.015);
    }
  }

  dispose() {
    for (const node of [this.input, this.filter, this.dry, this.wet, this.output, this.control]) node?.disconnect();
  }
}
