import { clamp } from './vco.js';

export const NOISE_BUFFER_SECONDS = 4;
export const NOISE_SOURCE_DEFAULTS = Object.freeze({ colour: 0, level: 0.25 });
export const NOISE_COLOUR_CUTOFF = 1000;

export function normalizeNoiseSource(value = {}) {
  return { colour: Number.isFinite(value.colour) ? clamp(value.colour, -1, 1) : 0,
    level: Number.isFinite(value.level) ? clamp(value.level, 0, 1) : 0.25 };
}

// Independent uniform samples give ideal white noise in expectation. A short
// loop keeps this teaching source buildless; it is not an analogue noise model.
export function createWhiteNoiseBuffer(context, random = Math.random) {
  const buffer = context.createBuffer(1, Math.round(context.sampleRate * NOISE_BUFFER_SECONDS), context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = random() * 2 - 1;
  return buffer;
}

export class IdealNoise {
  constructor(context, settings = {}, random = Math.random) {
    this.context = context;
    this.source = context.createBufferSource();this.source.buffer = createWhiteNoiseBuffer(context, random);this.source.loop = true;
    this.white = context.createGain();this.dark = context.createGain();this.bright = context.createGain();
    this.lowpass = context.createBiquadFilter();this.highpass = context.createBiquadFilter();
    for (const [filter, type] of [[this.lowpass, 'lowpass'], [this.highpass, 'highpass']]) {
      filter.type = type;filter.frequency.setValueAtTime(Math.min(NOISE_COLOUR_CUTOFF, context.sampleRate * 0.49), context.currentTime);
      filter.Q.setValueAtTime(-3.01029995664, context.currentTime);
    }
    this.output = context.createGain();
    this.source.connect(this.white);this.white.connect(this.output);
    this.source.connect(this.lowpass);this.lowpass.connect(this.dark);this.dark.connect(this.output);
    this.source.connect(this.highpass);this.highpass.connect(this.bright);this.bright.connect(this.output);
    this.setParameters(settings, true);this.source.start();
  }
  setParameters(value, immediate = false) {
    this.settings = normalizeNoiseSource({ ...this.settings, ...value });
    const now = this.context.currentTime, { colour, level } = this.settings;
    // At centre the source is exactly white. Move continuously toward a fixed
    // LP or HP colour inside the generator, before its independent Level gain.
    for (const [param, target] of [[this.white.gain, 1 - Math.abs(colour)],
      [this.dark.gain, Math.max(0, -colour)], [this.bright.gain, Math.max(0, colour)], [this.output.gain, level]]) {
      if (!immediate && param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(now);else param.cancelScheduledValues(now);
      if (immediate) param.setValueAtTime(target, now);else param.setTargetAtTime(target, now, 0.015);
    }
  }
  dispose() { for (const node of [this.source, this.white, this.dark, this.bright, this.lowpass, this.highpass, this.output]) node.disconnect(); }
}
