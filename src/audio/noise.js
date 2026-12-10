import { clamp } from './vco.js';

export const NOISE_BUFFER_SECONDS = 4;

// Independent uniform samples give ideal white noise in expectation. A short
// loop keeps this teaching source buildless; it is not an analogue noise model.
export function createWhiteNoiseBuffer(context, random = Math.random) {
  const buffer = context.createBuffer(1, Math.round(context.sampleRate * NOISE_BUFFER_SECONDS), context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = random() * 2 - 1;
  return buffer;
}

export class IdealNoise {
  constructor(context, amplitude = 0.25, random = Math.random) {
    this.source = context.createBufferSource();this.source.buffer = createWhiteNoiseBuffer(context, random);this.source.loop = true;
    this.output = context.createGain();
    this.output.gain.setValueAtTime(Number.isFinite(amplitude) ? clamp(amplitude, 0, 1) : 0.25, context.currentTime);
    this.source.connect(this.output);this.source.start();
  }
  dispose() { this.source.disconnect();this.output.disconnect(); }
}
