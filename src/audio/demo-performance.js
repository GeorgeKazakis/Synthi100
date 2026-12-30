import { defaultModuleSettings } from './catalog.js?v=octave-bank';
import { OUTPUT } from './patch.js?v=octave-bank';
import { BAR, BARS, pieceNotes, SIXTEENTH } from './invention.js';

export const VOICES = Object.freeze({
  upper: Object.freeze({ oscillator: 1, envelopes: ['env1', 'env3'] }),
  lower: Object.freeze({ oscillator: 2, envelopes: ['env2'] })
});
export const DEMO_CHAIN = Object.freeze([1, 'lp1', 'vca1', 2, 'lp2', 'vca2']);
export const DEMO_CONTROLS = Object.freeze(['env1', 'env2', 'env3']);
export const DEMO_PINS = Object.freeze([
  { from: 1, id: 'lp1', port: 'in' },
  { from: 'lp1', id: 'vca1', port: 'in' },
  { from: 'vca1', id: OUTPUT, port: 'out' },
  { from: 'env1', id: 'vca1', port: 'gain' },
  { from: 'env3', id: 'lp1', port: 'cutoff' },
  { from: 2, id: 'lp2', port: 'in' },
  { from: 'lp2', id: 'vca2', port: 'in' },
  { from: 'vca2', id: OUTPUT, port: 'out' },
  { from: 'env2', id: 'vca2', port: 'gain' }
].map(Object.freeze));

const SWEPT = { cutoff: 600, envelopePeak: 4200, resonance: 25 };

// The complete patch, as the workshop loads it.
export function demoSettings() {
  const values = {
    1: { frequency: 440, waveform: 'sawtooth', amplitude: 0.5 },
    2: { frequency: 220, waveform: 'sawtooth', amplitude: 0.5 },
    lp1: { ...SWEPT, envelope: 'env3' },
    lp2: { cutoff: 1100, resonance: 15 },
    vca1: { envelope: 'env1' },
    vca2: { envelope: 'env2' },
    env1: { delay: 0, attack: 0.01, on: 0.05, decay: 0.2 },
    env2: { delay: 0, attack: 0.01, on: 0.06, decay: 0.24 },
    env3: { delay: 0, attack: 0.01, on: 0.05, decay: 0.16 }
  };
  return new Map([...DEMO_CHAIN, ...DEMO_CONTROLS].map(id => [id, { ...defaultModuleSettings(id), ...values[id] }]));
}

const PHRASE = 4;
const STEPS = [
  { id: 'oscillator', title: 'Oscillator', bars: [0, PHRASE], fresh: [1, 'lp1', 'vca1'], pins: 3,
    caption: 'Ένας oscillator αλλάζει συχνότητα και παίζει μελωδία. Ο ήχος είναι ωμός και δεν σταματά ποτέ ανάμεσα στις νότες.',
    open: true, filter: { enabled: false, cutoff: 900, envelopePeak: 900 } },
  { id: 'envelope', title: '+ Envelope', bars: [0, PHRASE], fresh: ['env1'], pins: 4,
    caption: 'Το Envelope 1 ανοίγει και κλείνει το VCA. Τώρα κάθε νότα έχει αρχή και τέλος.',
    filter: { enabled: false, cutoff: 900, envelopePeak: 900 } },
  { id: 'filter', title: '+ Φίλτρο', bars: [0, PHRASE], fresh: ['lp1'], pins: 4,
    caption: 'Το LP 1 κόβει τις υψηλές αρμονικές. Ίδιες νότες, πιο στρογγυλός ήχος.',
    filter: { cutoff: 900, envelopePeak: 900, resonance: 0 } },
  { id: 'sweep', title: '+ Κίνηση', bars: [0, PHRASE], fresh: ['env3'], pins: 5,
    caption: 'Το Envelope 3 κινεί το cutoff σε κάθε νότα. Έτσι προκύπτει ο κλασικός ήχος synthesizer.', filter: SWEPT },
  { id: 'voices', title: '+ Δεύτερη φωνή', bars: [0, 11], fresh: [2, 'lp2', 'vca2', 'env2'], pins: 9,
    caption: 'Ένας δεύτερος oscillator μιμείται τον πρώτο, ένα μέτρο αργότερα. Αυτή είναι η Invention αρ. 8 του Bach.', filter: SWEPT },
  { id: 'knobs', title: '+ Κινήσεις στα κουμπιά', bars: [11, BARS], fresh: ['lp1'], pins: 9,
    caption: 'Οι συνδέσεις μένουν ίδιες. Αλλάζουν μόνο το cutoff και το resonance, σαν να τα γυρίζει κάποιος με το χέρι.', filter: SWEPT }
];

function buildDemo() {
  const events = [], steps = [];
  let start = 0;
  STEPS.forEach((step, index) => {
    const [from, to] = step.bars, length = (to - from) * BAR;
    const filter = { ...demoSettings().get('lp1'), ...step.filter };
    steps.push({ ...step, start, end: start + length, active: STEPS.slice(0, index + 1).flatMap(item => item.fresh) });
    events.push({ type: 'step', time: start, open: Boolean(step.open), filter });
    const voices = step.pins === DEMO_PINS.length ? ['upper', 'lower'] : ['upper'];
    for (const note of pieceNotes(from, to, voices)) events.push({ ...note, time: note.time + start });
    if (step.id === 'knobs') {
      // Two slow swells, ending where they began.
      const count = Math.round(length / SIXTEENTH);
      for (let i = 1; i < count; i++) {
        const swell = Math.sin(2 * Math.PI * i / count) ** 2;
        events.push({ type: 'filter', time: start + i * SIXTEENTH, filter: { ...filter,
          cutoff: 600 * 4 ** swell, envelopePeak: 4200 * 2.4 ** swell, resonance: 25 + 45 * swell } });
      }
    }
    start += length;
  });
  // Steps come before notes at the same instant (stable sort).
  events.sort((a, b) => a.time - b.time || (a.type === 'note') - (b.type === 'note'));
  return { events, steps, duration: start + 0.4 };
}
export const DEMO = Object.freeze(buildDemo());
export const PIECE = Object.freeze({ events: pieceNotes(), duration: BARS * BAR });

// Notes reach only the modules present in the running patch.
export function playNote(engine, note, when) {
  const { oscillator, envelopes } = VOICES[note.voice];
  engine.voices.get(oscillator)?.setFrequencyAt(note.frequency, when);
  for (const id of envelopes) engine.envelopes.get(id)?.trigger(when);
}

export class DemoPerformer {
  constructor(engine) { this.engine = engine; this.open = false; }
  dispatch(event, when) {
    const { engine } = this;
    if (event.type === 'step') {
      this.open = event.open;
      // The first step holds VCA 1 open, so the raw oscillator is heard without gaps.
      engine.envelopes.get('env1')?.setLevelAt(event.open ? 1 : 0, when);
    }
    if (event.filter) engine.filters.get('lp1')?.setParameters(event.filter, false, when);
    if (event.type !== 'note') return;
    if (this.open) engine.voices.get(1)?.setFrequencyAt(event.frequency, when);
    else playNote(engine, event, when);
  }
}
