import { clamp } from './vco.js';

export const OCTAVE_BAND_CENTERS = Object.freeze([62.5, 125, 250, 500, 1000, 2000, 4000, 8000]);
export const DEFAULT_OCTAVE_LEVELS = Object.freeze(OCTAVE_BAND_CENTERS.map(() => 1));

export class OctaveFilterBank {
  constructor(context) {
    this.context = context;
    this.input = context.createGain();
    this.output = context.createGain();
    this.bands = OCTAVE_BAND_CENTERS.map(frequency => {
      const filter = context.createBiquadFilter();
      const level = context.createGain();
      filter.type = 'bandpass';
      filter.frequency.value = frequency;
      filter.Q.value = Math.SQRT2;
      this.input.connect(filter);
      filter.connect(level);
      level.connect(this.output);
      return { filter, level };
    });
  }

  setLevels(levels, immediate = false, solo = null) {
    const now = this.context.currentTime;
    this.bands.forEach(({ level }, index) => {
      const active = solo === null || solo === index;
      const value = active && Number.isFinite(levels[index]) ? clamp(levels[index], 0, 1) : 0;
      if (immediate) level.gain.setValueAtTime(value, now);
      else level.gain.setTargetAtTime(value, now, 0.015);
    });
  }

  dispose() {
    this.input.disconnect();
    for (const { filter, level } of this.bands) {
      filter.disconnect();
      level.disconnect();
    }
    this.output.disconnect();
  }
}
