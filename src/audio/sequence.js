import { isFilter, isOscillator, isVCA, TRACKS } from './catalog.js?v=phone-audio';

// The visitor's melody, as plain data. Notes are MIDI numbers (69 = A4 = 440 Hz); null is a rest.
// Every pattern stores 16 steps for all six tracks. `steps` only sets how many of them play.
export const MAX_STEPS = 16;
export const MAX_PATTERNS = 8;
export const STEP_COUNTS = Object.freeze([8, 12, 16]);
export const TEMPO = Object.freeze({ min: 40, max: 220 });
export const NOTE = Object.freeze({ min: 24, max: 96 });
export const NOTE_NAMES = Object.freeze(['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B']);
export const SCALES = Object.freeze({
  free: { name: 'Όλες οι νότες', notes: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] },
  major: { name: 'Ματζόρε', notes: [0, 2, 4, 5, 7, 9, 11] },
  minor: { name: 'Μινόρε', notes: [0, 2, 3, 5, 7, 8, 10] },
  pentatonic: { name: 'Πεντατονική', notes: [0, 3, 5, 7, 10] }
});

const row = () => Array(MAX_STEPS).fill(null);
export const emptyPattern = () => ({ notes: TRACKS.map(row), knob: row() });
export const emptySequence = () => ({ tempo: 110, steps: 16, root: 9, scale: 'free', knobTarget: null, patterns: [emptyPattern()] });
export const copyPattern = ({ notes, knob }) => ({ notes: notes.map(line => [...line]), knob: [...knob] });
export const trackIndex = id => TRACKS.findIndex(track => track.id === id);

export const noteName = note => `${NOTE_NAMES[note % 12]}${Math.floor(note / 12) - 1}`;
export const noteFrequency = note => 440 * 2 ** ((note - 69) / 12);
export const frequencyNote = frequency => Math.round(69 + 12 * Math.log2(frequency / 440));

const inScale = (note, { root, scale }) => SCALES[scale].notes.includes((note - root + 120) % 12);
const inRange = note => note >= NOTE.min && note <= NOTE.max;

// The scale lock changes what is heard and shown, never the stored note, so turning it off restores the melody.
export function lockedNote(note, sequence) {
  for (let distance = 0; distance < 12; distance++) {
    for (const candidate of [note - distance, note + distance]) if (inRange(candidate) && inScale(candidate, sequence)) return candidate;
  }
  return note;
}

// The next allowed note up or down, or the same note at the end of the range.
export function moveNote(note, direction, sequence) {
  const start = lockedNote(note, sequence);
  for (let next = start + direction; inRange(next); next += direction) if (inScale(next, sequence)) return next;
  return start;
}

// The knob row turns one control. Its knob stays the starting point: 0% leaves it there.
const KNOBS = {
  cutoff: { name: 'Cutoff', apply: (item, amount) => {
    const open = value => Math.min(20000, value * 2 ** (4 * amount));
    return { ...item, cutoff: open(item.cutoff), envelopePeak: open(item.envelopePeak) };
  } },
  resonance: { name: 'Resonance', apply: (item, amount) => ({ ...item, resonance: item.resonance + (100 - item.resonance) * amount }) },
  gain: { name: 'Gain', apply: (item, amount) => ({ ...item, gain: item.gain * amount }) },
  amplitude: { name: 'Πλάτος', apply: (item, amount) => ({ ...item, amplitude: item.amplitude * amount }) }
};
export const knobName = name => KNOBS[name].name;
export const knobsOf = id => isFilter(id) ? ['cutoff', 'resonance'] : isVCA(id) ? ['gain'] : isOscillator(id) ? ['amplitude'] : [];
export const applyKnob = (item, name, percent) => KNOBS[name].apply(item, percent / 100);

const whole = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;

// Used for shared links too, so nothing in `value` is trusted.
export function normalizeSequence(value) {
  const base = emptySequence();
  const line = (source, min, max) => row().map((_, step) => whole(source?.[step], min, max) ? source[step] : null);
  const patterns = Array.isArray(value?.patterns) ? value.patterns.slice(0, MAX_PATTERNS) : [];
  const { id, name } = value?.knobTarget ?? {};
  return {
    tempo: Number.isFinite(value?.tempo) ? Math.min(TEMPO.max, Math.max(TEMPO.min, value.tempo)) : base.tempo,
    steps: STEP_COUNTS.includes(value?.steps) ? value.steps : base.steps,
    root: whole(value?.root, 0, 11) ? value.root : base.root,
    scale: Object.hasOwn(SCALES, value?.scale) ? value.scale : base.scale,
    knobTarget: knobsOf(id).includes(name) ? { id, name } : null,
    patterns: patterns.length ? patterns.map(pattern => ({
      notes: TRACKS.map((_, index) => line(pattern?.notes?.[index], NOTE.min, NOTE.max)), knob: line(pattern?.knob, 0, 100)
    })) : base.patterns
  };
}
