export const OSCILLATORS = Object.freeze(Array.from({ length: 12 }, (_, index) => {
  const id = index + 1;
  const low = id >= 10;
  return Object.freeze({ id, name: `Oscillator ${id}`,
    family: low ? 'LFO / έλεγχος' : 'Audio / ήχος', min: low ? 0.025 : 1, max: low ? 500 : 10000,
    waveforms: Object.freeze(id <= 6 ? ['sine', 'sawtooth'] : ['triangle', 'square']),
    description: id <= 6 ? 'Sine και ramp / sawtooth' : 'Triangle και square / pulse',
    range: low ? '0,025–500 Hz' : '1–10.000 Hz' });
}));

export function oscillatorSpec(id) {
  const spec = OSCILLATORS.find(item => item.id === id);
  if (!spec) throw new RangeError('Άγνωστος oscillator. Διάλεξε έναν από τους 12.');
  return spec;
}

export function defaultSettings(id) {
  const spec = oscillatorSpec(id);
  return { id, frequency: id === 11 ? 0.1 : id === 12 ? 5 : id >= 10 ? 0.5 : 440,
    amplitude: id >= 10 ? 1 : 0.25, waveform: spec.waveforms[0], depth: 2, enabled: true };
}

export function normalizeSettings(value) {
  const spec = oscillatorSpec(value.id), defaults = defaultSettings(value.id);
  const bounded = (number, fallback, min, max) => Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
  return { id: spec.id,
    frequency: bounded(value.frequency, defaults.frequency, spec.min, spec.max),
    amplitude: bounded(value.amplitude, defaults.amplitude, 0, 1),
    waveform: spec.waveforms.includes(value.waveform) ? value.waveform : defaults.waveform,
    depth: bounded(value.depth, defaults.depth, 0, 12),
    enabled: typeof value.enabled === 'boolean' ? value.enabled : true };
}

export function validateChain(chain) {
  if (!Array.isArray(chain) || chain.length < 1 || chain.length > 12) throw new RangeError('Η αλυσίδα χρειάζεται 1 έως 12 oscillators.');
  const normalized = chain.map(normalizeSettings);
  if (new Set(normalized.map(item => item.id)).size !== normalized.length) throw new RangeError('Κάθε oscillator μπορεί να χρησιμοποιηθεί μία φορά.');
  return normalized;
}

export function frequencyAtCV(base, depth, cv) {
  return base * 2 ** (depth * Math.min(1, Math.max(-1, cv)) / 12);
}
