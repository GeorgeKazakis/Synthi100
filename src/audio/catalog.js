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
import { ENVELOPE_DEFAULTS, normalizeEnvelope } from './envelope-example.js';
import { NOISE_SOURCE_DEFAULTS, normalizeNoiseSource } from './noise.js';
import { DEFAULT_OCTAVE_LEVELS } from './octave-filter-bank.js?v=workshop';
export const NOISE_SOURCES = Object.freeze(Array.from({ length: 2 }, (_, index) => Object.freeze({
  id: `noise${index + 1}`, name: `Noise ${index + 1}`, family: 'Πηγή ήχου',
  description: 'Ανεξάρτητη γεννήτρια θορύβου με Colour και Level.', range: 'Dark · White · Light'
})));
export const VCAS = Object.freeze(Array.from({ length: 8 }, (_, i) => Object.freeze({ id: `vca${i + 1}`, name: `VCA ${i + 1}`, family: 'Στάθμη / gain', description: 'Πολλαπλασιάζει το σήμα με χειροκίνητη στάθμη ή envelope.', range: 'Gain 0–100%' })));
export const ENVELOPES = Object.freeze(Array.from({ length: 3 }, (_, i) => Object.freeze({ id: `env${i + 1}`, name: `Envelope ${i + 1}`, family: 'Πηγή ελέγχου / CV', description: 'Ένας κύκλος Delay → Attack → On → Decay.', range: 'CV 0–1' })));
// Six tracks, after the six control streams of the Synthi 100 sequencer. The input a track is
// patched to decides what it sends: a note to Pitch, or a start signal to Trigger.
export const TRACKS = Object.freeze(Array.from({ length: 6 }, (_, i) => Object.freeze({ id: `seq${i + 1}`, name: `Φωνή ${'ABCDEF'[i]}`, family: 'Sequencer', description: 'Στέλνει νότες σε oscillators και εκκινήσεις σε envelopes.', range: '16 βήματα' })));
export const RING_MODULATOR = Object.freeze({
  id: 'ring1', name: 'Ring Modulator', family: 'Ring modulation',
  description: 'Πολλαπλασιάζει το σήμα της αλυσίδας με την έξοδο ενός oscillator.',
  range: 'Έξοδος A × B'
});
export const OCTAVE_FILTER_BANK = Object.freeze({
  id: 'octave-bank', name: 'Octave Filter Bank', family: 'Band-pass',
  description: 'Οκτώ παράλληλα φίλτρα με ανεξάρτητη στάθμη ανά ζώνη.',
  range: '62,5 Hz–8 kHz'
});
export const CHAIN_MODULES = Object.freeze([...OSCILLATORS, ...NOISE_SOURCES, ...FILTERS, ...VCAS, RING_MODULATOR, OCTAVE_FILTER_BANK]);
export const MODULES = Object.freeze([...CHAIN_MODULES, ...ENVELOPES, ...TRACKS]);
export const isFilter = id => typeof id === 'string' && /^(lp|hp)[1-4]$/.test(id);
export const isRingModulator = id => id === RING_MODULATOR.id;
export const isOctaveBank = id => id === OCTAVE_FILTER_BANK.id;
export const isVCA = id => typeof id === 'string' && /^vca[1-8]$/.test(id);
export const isEnvelope = id => typeof id === 'string' && /^env[1-3]$/.test(id);
export const isTrack = id => typeof id === 'string' && /^seq[1-6]$/.test(id);
export const isOscillator = id => typeof id === 'number';
export const isNoise = id => NOISE_SOURCES.some(spec => spec.id === id);
export const isAudioSource = id => isOscillator(id) || isNoise(id);
export const noiseInControlPath = ids => ids.slice(0, ids.findLastIndex(isOscillator) + 1).some(isNoise);
export const ringInControlPath = ids => ids.indexOf(RING_MODULATOR.id) >= 0 && ids.indexOf(RING_MODULATOR.id) < ids.findLastIndex(isOscillator);
export function moduleSpec(id) {
  const spec = MODULES.find(item => item.id === id);
  if (!spec) throw new RangeError('Άγνωστη μονάδα. Διάλεξε από τη λίστα.');
  return spec;
}
export function defaultModuleSettings(id) {
  const spec = moduleSpec(id);
  if (isNoise(id)) return { id, ...NOISE_SOURCE_DEFAULTS };
  if (isTrack(id)) return { id, drop: false };
  if (isRingModulator(id)) return { id, sourceB: 2, dry: false };
  if (isOctaveBank(id)) return { id, levels: [...DEFAULT_OCTAVE_LEVELS], solo: null };
  if (isVCA(id)) return { id, gain: 1, envelope: null };
  if (isEnvelope(id)) { const { delay, attack, on, decay } = ENVELOPE_DEFAULTS;return { id, delay, attack, on, decay }; }
  return isFilter(id) ? { id, cutoff: spec.type === 'lowpass' ? 5000 : 200, resonance: 0, enabled: true, envelope: null, envelopePeak: spec.type === 'lowpass' ? 20000 : 2000 } : defaultSettings(id);
}
export function normalizeModuleSettings(value) {
  const spec = moduleSpec(value.id);
  if (isNoise(value.id)) return { id: spec.id, ...normalizeNoiseSource(value) };
  if (isTrack(value.id)) return { id: spec.id, drop: value.drop === true };
  if (isOctaveBank(value.id)) {
    return {
      id: spec.id,
      levels: DEFAULT_OCTAVE_LEVELS.map((fallback, index) => {
        const level = Array.isArray(value.levels) ? value.levels[index] : undefined;
        return Number.isFinite(level) ? Math.min(1, Math.max(0, level)) : fallback;
      }),
      solo: Number.isInteger(value.solo) && value.solo >= 0 && value.solo < DEFAULT_OCTAVE_LEVELS.length ? value.solo : null
    };
  }
  if (isRingModulator(value.id)) {
    return { id: spec.id, sourceB: OSCILLATORS.some(item => item.id === value.sourceB) ? value.sourceB : 2, dry: value.dry === true };
  }
  if (isVCA(value.id)) return { id: value.id, gain: Number.isFinite(value.gain) ? Math.min(1, Math.max(0, value.gain)) : 1,
    envelope: ENVELOPES.some(item => item.id === value.envelope) ? value.envelope : null };
  if (isEnvelope(value.id)) { const { delay, attack, on, decay } = normalizeEnvelope(value);return { id: value.id, delay, attack, on, decay }; }
  if (!isFilter(value.id)) return normalizeSettings(value);
  const defaults = defaultModuleSettings(value.id);
  const bounded = (number, fallback, min, max) => Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
  const cutoff = bounded(value.cutoff, defaults.cutoff, spec.min, spec.max);
  return { id: spec.id, cutoff,
    resonance: bounded(value.resonance, 0, 0, 100), enabled: typeof value.enabled === 'boolean' ? value.enabled : true,
    envelope: ENVELOPES.some(item => item.id === value.envelope) ? value.envelope : null,
    envelopePeak: bounded(value.envelopePeak, Math.max(cutoff, defaults.envelopePeak), cutoff, spec.max) };
}

// Each oscillator starts a new route. Noise can start an audio-only chain
// or be summed into the final route at its position in that chain.
export function chainRoutes(ids) {
  const routes = [];
  for (const id of ids) {
    if (isOscillator(id) || (isNoise(id) && !routes.length)) {
      if (routes.length) routes.at(-1).target = id;
      routes.push({ source: id, filters: [], processors: [], target: null });
      continue;
    }
    const route = routes.at(-1);
    if (route && !isEnvelope(id)) {
      route.processors.push(id);
      if (isFilter(id)) route.filters.push(id);
    }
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
  if (!Array.isArray(chain) || chain.length < 1 || chain.length > CHAIN_MODULES.length) {
    throw new RangeError(`Η αλυσίδα χρειάζεται 1 έως ${CHAIN_MODULES.length} μονάδες ήχου.`);
  }
  const normalized = chain.map(normalizeModuleSettings);
  if (new Set(normalized.map(item => item.id)).size !== normalized.length) throw new RangeError('Κάθε μονάδα μπορεί να χρησιμοποιηθεί μία φορά.');
  if (normalized.some(item => isEnvelope(item.id))) throw new RangeError('Τα envelopes είναι ξεχωριστές πηγές ελέγχου των VCA και φίλτρων.');
  if (!isAudioSource(normalized[0].id)) throw new RangeError('Βάλε έναν oscillator ή μια πηγή θορύβου στην αρχή.');
  const ids = normalized.map(item => item.id);
  if (ringInControlPath(ids)) throw new RangeError('Τοποθέτησε τον ring modulator μετά τον τελευταίο oscillator.');
  if (noiseInControlPath(ids)) throw new RangeError('Τοποθέτησε τις πηγές θορύβου μετά τον τελευταίο oscillator.');
  return normalized;
}

export function frequencyAtCV(base, depth, cv) {
  return base * 2 ** (depth * Math.min(1, Math.max(-1, cv)) / 12);
}
