import { defaultModuleSettings, isEnvelope, normalizeModuleSettings } from './catalog.js?v=octave-bank';
import { OUTPUT } from './patch.js?v=octave-bank';
import { BARS, BAR, pieceNotes, SIXTEENTH } from './invention.js';
import { flightNotes, FLIGHT_SIXTEENTH, machineNotes, MACHINE_SIXTEENTH } from './electronic-songs.js';

// "Oscillator → LP → VCA" shorthand: each pair is [from, id, port].
const wire = pairs => pairs.map(([from, id, port]) => ({ from, id, port }));

// A song is data: a patch, a note source, and steps. Each step shows the first `pins` pins.
// `state` overrides the full patch until that step; `hold` keeps envelopes open.
function createSong({ modules, voices, steps, pins, notes, bar, sixteenth, loopBars, ...info }) {
  const ids = Object.keys(modules).map(key => /^\d+$/.test(key) ? Number(key) : key);
  const order = [...new Set([...pins.flatMap(pin => [pin[0], pin[1]])])].filter(id => id !== OUTPUT);
  const settings = () => new Map(ids.map(id => [id, normalizeModuleSettings({ ...defaultModuleSettings(id), ...modules[id] })]));
  const touched = [...new Set(steps.flatMap(step => [...Object.keys(step.state ?? {}), ...Object.keys(step.sweep?.(0) ?? {})]))];
  const stateOf = changes => touched.map(id => ({ ...settings().get(id), ...changes?.[id] }));
  const events = [], timeline = [];
  let start = 0;
  steps.forEach((step, index) => {
    const [from, to] = step.bars, length = (to - from) * bar, state = stateOf(step.state);
    timeline.push({ ...step, start, end: start + length, state,
      active: steps.slice(0, index + 1).flatMap(item => item.fresh) });
    events.push({ type: 'step', time: start, hold: step.hold ?? [], state });
    for (const note of notes(from, to, step.voices)) events.push({ ...note, time: note.time + start });
    if (step.sweep) {
      const count = Math.round(length / sixteenth);
      for (let i = 1; i < count; i++) events.push({ type: 'state', time: start + i * sixteenth, state: stateOf(step.sweep(i / count)) });
    }
    start += length;
  });
  // State comes before notes at the same instant (stable sort).
  events.sort((a, b) => a.time - b.time || (a.type === 'note') - (b.type === 'note'));
  return Object.freeze({ ...info, voices, settings, order, sixteenth,
    chain: ids.filter(id => !isEnvelope(id)), controls: ids.filter(isEnvelope), pins: wire(pins),
    steps: timeline, events, duration: start + 0.4,
    piece: { events: notes(0, loopBars, Object.keys(voices)), duration: loopBars * bar } });
}

const swell = progress => Math.sin(2 * Math.PI * progress) ** 2;
const bypass = cutoff => ({ enabled: false, cutoff, envelopePeak: cutoff });

const flight = createSong({
  id: 'flight', title: 'Νυχτερινή πτήση', style: 'Synth της δεκαετίας του ’80', credit: 'Πρωτότυπο κομμάτι για το Synthi100.',
  bar: 16 * FLIGHT_SIXTEENTH, sixteenth: FLIGHT_SIXTEENTH, loopBars: 8, notes: flightNotes,
  voices: {
    arp: { source: 1, envelopes: ['env1'], colour: '#c6eb9c' },
    bass: { source: 2, envelopes: ['env2'], colour: '#f3bb83' },
    padLow: { source: 3, envelopes: [], colour: '#8bbfd2' },
    padHigh: { source: 4, envelopes: [], colour: '#8bbfd2' },
    snare: { source: 'noise1', envelopes: ['env3'], colour: '#d9c3e8' }
  },
  modules: {
    1: { waveform: 'sawtooth', amplitude: 0.7 },
    lp1: { cutoff: 500, envelopePeak: 4500, resonance: 35, envelope: 'env1' },
    vca1: { envelope: 'env1' },
    2: { waveform: 'sawtooth', amplitude: 1, frequency: 73.42 },
    lp2: { cutoff: 180, envelopePeak: 1500, resonance: 25, envelope: 'env2' },
    vca2: { envelope: 'env2' },
    3: { waveform: 'sawtooth', amplitude: 0.5, frequency: 146.83 },
    4: { waveform: 'sawtooth', amplitude: 0.5, frequency: 220 },
    lp3: { cutoff: 700, resonance: 10 },
    vca3: { gain: 0.6 },
    noise1: { level: 0.7 },
    hp1: { cutoff: 1300 },
    vca4: { envelope: 'env3' },
    env1: { delay: 0, attack: 0.01, on: 0.05, decay: 0.22 },
    env2: { delay: 0, attack: 0.01, on: 0.1, decay: 0.25 },
    env3: { delay: 0, attack: 0.01, on: 0.05, decay: 0.16 }
  },
  pins: [
    [1, 'lp1', 'in'], ['lp1', 'vca1', 'in'], ['vca1', OUTPUT, 'out'],
    ['env1', 'vca1', 'gain'], ['env1', 'lp1', 'cutoff'],
    [2, 'lp2', 'in'], ['lp2', 'vca2', 'in'], ['vca2', OUTPUT, 'out'], ['env2', 'vca2', 'gain'], ['env2', 'lp2', 'cutoff'],
    [3, 'lp3', 'in'], [4, 'lp3', 'in'], ['lp3', 'vca3', 'in'], ['vca3', OUTPUT, 'out'],
    ['noise1', 'hp1', 'in'], ['hp1', 'vca4', 'in'], ['vca4', OUTPUT, 'out'], ['env3', 'vca4', 'gain']
  ],
  steps: [
    { title: 'Oscillator', bars: [0, 2], voices: ['arp'], fresh: [1, 'lp1', 'vca1'], pins: 3, hold: ['env1'],
      caption: 'Ένας oscillator αλλάζει νότα 16 φορές σε κάθε μέτρο. Ακόμα ακούγεται σαν βόμβος.',
      state: { lp1: bypass(900), vca3: { gain: 0 } } },
    { title: '+ Envelope', bars: [0, 2], voices: ['arp'], fresh: ['env1'], pins: 4,
      caption: 'Το Envelope 1 ανοιγοκλείνει το VCA. Ο βόμβος γίνεται ρυθμικό arpeggio.', state: { lp1: bypass(900), vca3: { gain: 0 } } },
    { title: '+ Φίλτρο', bars: [0, 4], voices: ['arp'], fresh: ['lp1'], pins: 5,
      caption: 'Το ίδιο envelope κινεί τώρα και το cutoff του LP 1. Κάθε νότα ξεκινά φωτεινή και σκοτεινιάζει.', state: { vca3: { gain: 0 } } },
    { title: '+ Μπάσο', bars: [0, 4], voices: ['arp', 'bass'], fresh: [2, 'lp2', 'vca2', 'env2'], pins: 10,
      caption: 'Ίδια συνταγή, πιο χαμηλά: oscillator, φίλτρο, VCA και ένα envelope.', state: { vca3: { gain: 0 } } },
    { title: '+ Pad', bars: [0, 4], voices: ['arp', 'bass', 'padLow', 'padHigh'], fresh: [3, 4, 'lp3', 'vca3'], pins: 14,
      caption: 'Δύο oscillators κρατούν μια συνεχή συγχορδία πίσω από ένα σκοτεινό φίλτρο.' },
    { title: '+ Snare', bars: [0, 4], voices: ['arp', 'bass', 'padLow', 'padHigh', 'snare'], fresh: ['noise1', 'hp1', 'vca4', 'env3'], pins: 18,
      caption: 'Λευκός θόρυβος, high-pass και ένα σύντομο envelope: αυτό είναι όλο το snare.' },
    { title: '+ Κουμπιά', bars: [4, 16], voices: ['arp', 'bass', 'padLow', 'padHigh', 'snare'], fresh: ['lp1', 'lp3'], pins: 18,
      caption: 'Οι συνδέσεις μένουν ίδιες. Αλλάζουν μόνο τα φίλτρα, σαν να τα γυρίζει κάποιος με το χέρι.',
      sweep: x => ({ lp1: { cutoff: 500 * 3 ** swell(x), envelopePeak: 4500 * 2.2 ** swell(x), resonance: 35 + 30 * swell(x) }, lp3: { cutoff: 700 * 3 ** swell(x) } }) }
  ]
});

const machine = createSong({
  id: 'machine', title: 'Μηχανοστάσιο', style: 'Techno', credit: 'Πρωτότυπο κομμάτι για το Synthi100.',
  bar: 16 * MACHINE_SIXTEENTH, sixteenth: MACHINE_SIXTEENTH, loopBars: 8, notes: machineNotes,
  voices: {
    kick: { source: 1, envelopes: ['env1'], colour: '#8bbfd2' },
    acid: { source: 2, envelopes: ['env2'], colour: '#c6eb9c' },
    hat: { source: 'noise1', envelopes: ['env3'], colour: '#d9c3e8' }
  },
  modules: {
    1: { waveform: 'sine', amplitude: 0.95, frequency: 48 },
    vca1: { envelope: 'env1' },
    2: { waveform: 'sawtooth', amplitude: 0.55, frequency: 82.41 },
    lp1: { cutoff: 220, envelopePeak: 2200, resonance: 75, envelope: 'env2' },
    vca2: { envelope: 'env2' },
    noise1: { level: 0.4 },
    hp1: { cutoff: 7000 },
    vca3: { envelope: 'env3' },
    env1: { delay: 0, attack: 0.01, on: 0.06, decay: 0.2 },
    env2: { delay: 0, attack: 0.01, on: 0.05, decay: 0.13 },
    env3: { delay: 0, attack: 0.01, on: 0.05, decay: 0.06 }
  },
  pins: [
    [1, 'vca1', 'in'], ['vca1', OUTPUT, 'out'], ['env1', 'vca1', 'gain'],
    [2, 'lp1', 'in'], ['lp1', 'vca2', 'in'], ['vca2', OUTPUT, 'out'], ['env2', 'vca2', 'gain'], ['env2', 'lp1', 'cutoff'],
    ['noise1', 'hp1', 'in'], ['hp1', 'vca3', 'in'], ['vca3', OUTPUT, 'out'], ['env3', 'vca3', 'gain']
  ],
  steps: [
    { title: 'Kick', bars: [0, 2], voices: ['kick'], fresh: [1, 'vca1', 'env1'], pins: 3,
      caption: 'Ένα απλό sine που πέφτει γρήγορα από τα 160 στα 48 Hz, με σύντομο envelope. Αυτό είναι το kick.', state: { lp1: bypass(900) } },
    { title: '+ Μπάσο', bars: [0, 4], voices: ['kick', 'acid'], fresh: [2, 'vca2', 'env2', 'lp1'], pins: 7,
      caption: 'Ένα ωμό saw παίζει τη γραμμή του μπάσου. Το φίλτρο είναι ακόμα σε bypass.', state: { lp1: bypass(900) } },
    { title: '+ Φίλτρο', bars: [0, 4], voices: ['kick', 'acid'], fresh: ['lp1'], pins: 8,
      caption: 'Low-pass με υψηλό resonance, που ανοίγει σε κάθε νότα. Έτσι βγαίνει ο ήχος acid.' },
    { title: '+ Hi-hat', bars: [0, 4], voices: ['kick', 'acid', 'hat'], fresh: ['noise1', 'hp1', 'vca3', 'env3'], pins: 12,
      caption: 'Θόρυβος πάνω από τα 7.000 Hz, ανάμεσα στα χτυπήματα του kick.' },
    { title: '+ Κουμπιά', bars: [0, 16], voices: ['kick', 'acid', 'hat'], fresh: ['lp1'], pins: 12,
      caption: 'Η γραμμή δεν αλλάζει. Όλη η ένταση έρχεται από το cutoff και το resonance.',
      sweep: x => ({ lp1: { cutoff: 220 * 4 ** swell(x), envelopePeak: 2200 * 3.5 ** swell(x), resonance: 75 + 15 * swell(x) } }) }
  ]
});

const bach = createSong({
  id: 'bach', title: 'Bach, Invention αρ. 8', style: 'Κλασική μουσική σε synthesizer',
  credit: 'J. S. Bach, BWV 779. Νότες από την έκδοση CC0 του <a href="https://www.mutopiaproject.org/" target="_blank" rel="noopener noreferrer">Mutopia Project</a>.',
  bar: BAR, sixteenth: SIXTEENTH, loopBars: BARS, notes: pieceNotes,
  voices: {
    upper: { source: 1, envelopes: ['env1', 'env3'], colour: '#c6eb9c' },
    lower: { source: 2, envelopes: ['env2'], colour: '#f3bb83' }
  },
  modules: {
    1: { waveform: 'sawtooth', amplitude: 0.5 },
    lp1: { cutoff: 600, envelopePeak: 4200, resonance: 25, envelope: 'env3' },
    vca1: { envelope: 'env1' },
    2: { frequency: 220, waveform: 'sawtooth', amplitude: 0.5 },
    lp2: { cutoff: 1100, resonance: 15 },
    vca2: { envelope: 'env2' },
    env1: { delay: 0, attack: 0.01, on: 0.05, decay: 0.2 },
    env2: { delay: 0, attack: 0.01, on: 0.06, decay: 0.24 },
    env3: { delay: 0, attack: 0.01, on: 0.05, decay: 0.16 }
  },
  pins: [
    [1, 'lp1', 'in'], ['lp1', 'vca1', 'in'], ['vca1', OUTPUT, 'out'], ['env1', 'vca1', 'gain'], ['env3', 'lp1', 'cutoff'],
    [2, 'lp2', 'in'], ['lp2', 'vca2', 'in'], ['vca2', OUTPUT, 'out'], ['env2', 'vca2', 'gain']
  ],
  steps: [
    { title: 'Oscillator', bars: [0, 4], voices: ['upper'], fresh: [1, 'lp1', 'vca1'], pins: 3, hold: ['env1'],
      caption: 'Ένας oscillator αλλάζει συχνότητα και παίζει μελωδία. Ο ήχος είναι ωμός και δεν σταματά ποτέ ανάμεσα στις νότες.', state: { lp1: bypass(900) } },
    { title: '+ Envelope', bars: [0, 4], voices: ['upper'], fresh: ['env1'], pins: 4,
      caption: 'Το Envelope 1 ανοίγει και κλείνει το VCA. Τώρα κάθε νότα έχει αρχή και τέλος.', state: { lp1: bypass(900) } },
    { title: '+ Φίλτρο', bars: [0, 4], voices: ['upper'], fresh: ['lp1'], pins: 4,
      caption: 'Το LP 1 κόβει τις υψηλές αρμονικές. Ίδιες νότες, πιο στρογγυλός ήχος.', state: { lp1: { cutoff: 900, envelopePeak: 900, resonance: 0 } } },
    { title: '+ Κίνηση', bars: [0, 4], voices: ['upper'], fresh: ['env3'], pins: 5,
      caption: 'Το Envelope 3 κινεί το cutoff σε κάθε νότα. Έτσι προκύπτει ο κλασικός ήχος synthesizer.' },
    { title: '+ Δεύτερη φωνή', bars: [0, 11], voices: ['upper', 'lower'], fresh: [2, 'lp2', 'vca2', 'env2'], pins: 9,
      caption: 'Ένας δεύτερος oscillator μιμείται τον πρώτο, ένα μέτρο αργότερα.' },
    { title: '+ Κουμπιά', bars: [11, BARS], voices: ['upper', 'lower'], fresh: ['lp1'], pins: 9,
      caption: 'Οι συνδέσεις μένουν ίδιες. Αλλάζουν μόνο το cutoff και το resonance, σαν να τα γυρίζει κάποιος με το χέρι.',
      sweep: x => ({ lp1: { cutoff: 600 * 4 ** swell(x), envelopePeak: 4200 * 2.4 ** swell(x), resonance: 25 + 45 * swell(x) } }) }
  ]
});

export const SONGS = Object.freeze([flight, machine, bach]);

// Notes reach only the modules present in the running patch.
export function playNote(engine, song, note, when, held = []) {
  const { source, envelopes } = song.voices[note.voice];
  const voice = engine.voices.get(source);
  if (note.frequency) voice?.setFrequencyAt(note.frequency, when, note.glideTo);
  for (const id of envelopes) if (!held.includes(id)) engine.envelopes.get(id)?.trigger(when);
}

export class DemoPerformer {
  constructor(engine, song) { this.engine = engine; this.song = song; this.held = []; }
  dispatch(event, when) {
    const { engine } = this;
    if (event.type === 'note') { playNote(engine, this.song, event, when, this.held);return; }
    if (event.type === 'step') {
      // A held envelope keeps its VCA open. The first trigger after the step releases it.
      this.held = event.hold;
      for (const id of this.held) engine.envelopes.get(id)?.setLevelAt(1, when);
    }
    for (const item of event.state) (engine.filters.get(item.id) ?? engine.vcas.get(item.id))?.setParameters(item, false, when);
  }
}
