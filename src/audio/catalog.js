export const OSCILLATORS = Object.freeze(Array.from({ length: 12 }, (_, index) => {
  const id = index + 1;
  const low = id >= 10;
  return Object.freeze({ id, name: `Oscillator ${id}`,
    family: low ? 'LFO / έλεγχος' : 'Audio / ήχος', min: low ? 0.025 : 1, max: low ? 500 : 10000,
    waveforms: Object.freeze(id <= 6 ? ['sine', 'sawtooth'] : ['triangle', 'square']),
    description: id <= 6 ? 'Sine και ramp / sawtooth' : 'Triangle και square / pulse',
    range: low ? '0,025–500 Hz' : '1–10.000 Hz' });
}));

// LP/HP labels identify the teaching modules, not physical rack/socket numbering.
export const FILTERS = Object.freeze(['lowpass', 'highpass'].flatMap(type =>
  Array.from({ length: 4 }, (_, index) => Object.freeze({
    id: `${type === 'lowpass' ? 'lp' : 'hp'}${index + 1}`, type,
    name: `${type === 'lowpass' ? 'LP' : 'HP'} ${index + 1}`,
    family: type === 'lowpass' ? 'Low-pass / χαμηλοπερατό' : 'High-pass / υψιπερατό',
    description: type === 'lowpass' ? 'Μειώνει τις συχνότητες πάνω από το cutoff.' : 'Μειώνει τις συχνότητες κάτω από το cutoff.',
    min: 5, max: 20000, range: '5–20.000 Hz'
  }))));
export const MODULES = Object.freeze([...OSCILLATORS, ...FILTERS]);
export const isFilter = id => typeof id === 'string';
export function moduleSpec(id) {
  const spec = MODULES.find(item => item.id === id);
  if (!spec) throw new RangeError('Άγνωστη μονάδα. Διάλεξε από τη λίστα.');
  return spec;
}
export function defaultModuleSettings(id) {
  const spec = moduleSpec(id);
  return isFilter(id) ? { id, cutoff: spec.type === 'lowpass' ? 5000 : 200, resonance: 0, enabled: true } : defaultSettings(id);
}
export function normalizeModuleSettings(value) {
  const spec = moduleSpec(value.id);
  if (!isFilter(value.id)) return normalizeSettings(value);
  const defaults = defaultModuleSettings(value.id);
  const bounded = (number, fallback, min, max) => Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
  return { id: spec.id, cutoff: bounded(value.cutoff, defaults.cutoff, spec.min, spec.max),
    resonance: bounded(value.resonance, 0, 0, 100), enabled: typeof value.enabled === 'boolean' ? value.enabled : true };
}

// Each oscillator generates a new signal. Intervening filters process that signal
// before it reaches either the next oscillator's pitch input or the audio output.
export function chainRoutes(ids) {
  const routes = [];
  for (const id of ids) {
    if (isFilter(id)) { routes.at(-1)?.filters.push(id);continue; }
    if (routes.length) routes.at(-1).target = id;
    routes.push({ source: id, filters: [], target: null });
  }
  return routes;
}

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
  if (!Array.isArray(chain) || chain.length < 1 || chain.length > 20) throw new RangeError('Η αλυσίδα χρειάζεται 1 έως 20 μονάδες.');
  const normalized = chain.map(normalizeModuleSettings);
  if (new Set(normalized.map(item => item.id)).size !== normalized.length) throw new RangeError('Κάθε μονάδα μπορεί να χρησιμοποιηθεί μία φορά.');
  if (isFilter(normalized[0].id)) throw new RangeError('Βάλε έναν oscillator στην αρχή: το φίλτρο επεξεργάζεται σήμα, δεν παράγει δικό του.');
  return normalized;
}

export function frequencyAtCV(base, depth, cv) {
  return base * 2 ** (depth * Math.min(1, Math.max(-1, cv)) / 12);
}
