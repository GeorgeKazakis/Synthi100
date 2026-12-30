import { defaultModuleSettings, isEnvelope, isNoise, isOscillator, normalizeModuleSettings } from './catalog.js?v=phone-audio';
import { OUTPUT } from './patch.js?v=phone-audio';
import { BARS, BAR, pieceNotes, SIXTEENTH } from './invention.js?v=phone-audio';
import { ASTURIAS_LOOP, ASTURIAS_SIXTEENTH, asturiasNotes, ELISE_LENGTH, ELISE_SIXTEENTH, eliseNotes, KING_LOOP, KING_SIXTEENTH, kingNotes } from './classic-songs.js?v=phone-audio';
import { flightNotes, FLIGHT_SIXTEENTH, machineNotes, MACHINE_SIXTEENTH } from './electronic-songs.js?v=phone-audio';

// "Oscillator → LP → VCA" shorthand: each pair is [from, id, port].
const wire = pairs => pairs.map(([from, id, port]) => ({ from, id, port }));

// Maps score time (0 to length) to played time. `tempo` is [start, end] relative to the written tempo.
function pace(length, [from, to] = [1, 1]) {
  const change = to - from;
  return time => Math.abs(change) < 1e-9 ? time / from : length / change * Math.log(1 + change * time / (length * from));
}

// A song is data: a patch, a note source, and steps. Each step shows the first `pins` pins.
// `state` overrides the full patch until that step; `hold` keeps envelopes open.
// `tempo` speeds a step up or down. `loop` is the part opened in the sequencer, in sixteenths.
function createSong({ level = 1, modules, voices, steps, pins, notes, bar, sixteenth, loopBars, ...info }) {
  const readId = key => /^\d+$/.test(key) ? Number(key) : key; // Object keys are strings; oscillator IDs are numbers.
  const ids = Object.keys(modules).map(readId);
  const order = [...new Set([...pins.flatMap(pin => [pin[0], pin[1]])])].filter(id => id !== OUTPUT);
  // `level` evens out loudness between songs by scaling the audible sources, not the LFOs.
  const levelled = id => {
    const value = { ...modules[id] };
    if (isNoise(id)) value.level *= level;
    if (isOscillator(id) && id < 10) value.amplitude *= level;
    return value;
  };
  const settings = () => new Map(ids.map(id => [id, normalizeModuleSettings({ ...defaultModuleSettings(id), ...levelled(id) })]));
  const touched = [...new Set(steps.flatMap(step => [...Object.keys(step.state ?? {}), ...Object.keys(step.sweep?.(0) ?? {})]))].map(readId);
  const stateOf = changes => touched.map(id => ({ ...settings().get(id), ...changes?.[id] }));
  const events = [], timeline = [];
  let start = 0;
  steps.forEach((step, index) => {
    const [from, to] = step.bars, written = (to - from) * bar, played = pace(written, step.tempo), length = played(written), state = stateOf(step.state);
    timeline.push({ ...step, start, end: start + length, state,
      active: steps.slice(0, index + 1).flatMap(item => item.fresh) });
    events.push({ type: 'step', time: start, hold: step.hold ?? [], state });
    for (const note of notes(from, to, step.voices)) {
      const time = played(note.time);
      events.push({ ...note, time: start + time, duration: played(note.time + note.duration) - time });
    }
    if (step.sweep) {
      const count = Math.round(written / sixteenth);
      for (let i = 1; i < count; i++) events.push({ type: 'state', time: start + played(i * sixteenth), state: stateOf(step.sweep(i / count)) });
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
  id: 'flight', loop: { from: 0, patterns: 8, steps: 16 }, level: 0.82, title: 'Νυχτερινή πτήση', style: 'Synth της δεκαετίας του ’80', credit: 'Πρωτότυπο κομμάτι για το Synthi100.',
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
  id: 'machine', loop: { from: 0, patterns: 8, steps: 16 }, level: 0.68, title: 'Μηχανοστάσιο', style: 'Techno', credit: 'Πρωτότυπο κομμάτι για το Synthi100.',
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
  id: 'bach', loop: { from: 0, patterns: 8, steps: 12 }, level: 0.65, title: 'Bach, Invention αρ. 8', style: 'Κλασική μουσική σε synthesizer',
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

const king = createSong({
  id: 'king', loop: { from: 0, patterns: 8, steps: 16 }, level: 0.76, title: 'Grieg, Στο παλάτι του βασιλιά του βουνού', style: 'Peer Gynt, 1875 · όλο και πιο γρήγορα',
  credit: 'E. Grieg, «In the Hall of the Mountain King», έργο 46 αρ. 4 (κοινό κτήμα). Διασκευή για το Synthi100, με νότες από το <a href="https://www.mutopiaproject.org/" target="_blank" rel="noopener noreferrer">Mutopia Project</a>.',
  bar: 16 * KING_SIXTEENTH, sixteenth: KING_SIXTEENTH, loopBars: KING_LOOP, notes: kingNotes,
  voices: {
    theme: { source: 1, envelopes: ['env1'], colour: '#c6eb9c' },
    octave: { source: 3, envelopes: [], colour: '#8bd2ab' },
    bass: { source: 2, envelopes: ['env2'], colour: '#f3bb83' },
    kick: { source: 4, envelopes: [], colour: '#8bbfd2' },
    hat: { source: 'noise1', envelopes: ['env3'], colour: '#d9c3e8' }
  },
  modules: {
    1: { waveform: 'sawtooth', amplitude: 0.8 },
    3: { waveform: 'sawtooth', amplitude: 0.5 },
    lp1: { cutoff: 700, envelopePeak: 3500, resonance: 40, envelope: 'env1' },
    vca1: { envelope: 'env1' },
    2: { waveform: 'sawtooth', amplitude: 0.8, frequency: 61.74 },
    lp2: { cutoff: 600, resonance: 20 },
    vca2: { envelope: 'env2' },
    4: { waveform: 'sine', amplitude: 1, frequency: 50 },
    vca3: { envelope: 'env2' },
    noise1: { level: 0.5 },
    hp1: { cutoff: 5000 },
    vca4: { envelope: 'env3' },
    env1: { delay: 0, attack: 0.01, on: 0.05, decay: 0.16 },
    env2: { delay: 0, attack: 0.01, on: 0.05, decay: 0.2 },
    env3: { delay: 0, attack: 0.01, on: 0.05, decay: 0.07 }
  },
  pins: [
    [1, 'lp1', 'in'], ['lp1', 'vca1', 'in'], ['vca1', OUTPUT, 'out'], ['env1', 'vca1', 'gain'], ['env1', 'lp1', 'cutoff'],
    [2, 'lp2', 'in'], ['lp2', 'vca2', 'in'], ['vca2', OUTPUT, 'out'], ['env2', 'vca2', 'gain'],
    [4, 'vca3', 'in'], ['vca3', OUTPUT, 'out'], ['env2', 'vca3', 'gain'],
    ['noise1', 'hp1', 'in'], ['hp1', 'vca4', 'in'], ['vca4', OUTPUT, 'out'], ['env3', 'vca4', 'gain'],
    [3, 'lp1', 'in']
  ],
  steps: [
    { title: 'Θέμα', bars: [0, 4], tempo: [0.72, 0.78], voices: ['theme'], fresh: [1, 'lp1', 'vca1', 'env1'], pins: 5,
      caption: 'Ένα σκοτεινό saw με σύντομο envelope περπατά στις μύτες των ποδιών.',
      state: { lp1: { cutoff: 350, envelopePeak: 1000 }, 3: { amplitude: 0 }, vca3: { gain: 0 } } },
    { title: '+ Μπάσο', bars: [4, 8], tempo: [0.78, 0.86], voices: ['theme', 'bass'], fresh: [2, 'lp2', 'vca2', 'env2'], pins: 9,
      caption: 'Δεύτερος oscillator για το μπάσο. Το θέμα ανεβαίνει μία οκτάβα και το tempo αρχίζει να ανεβαίνει.',
      state: { lp1: { cutoff: 450, envelopePeak: 1800 }, 3: { amplitude: 0 }, vca3: { gain: 0 } } },
    { title: '+ Kick', bars: [8, 12], tempo: [0.86, 0.96], voices: ['theme', 'bass', 'kick'], fresh: [4, 'vca3', 'env2'], pins: 12,
      caption: 'Το Envelope 2 ανοίγει τώρα δύο VCA μαζί: ένα για το μπάσο και ένα για το kick.',
      state: { lp1: { cutoff: 600, envelopePeak: 2600 }, 3: { amplitude: 0 } } },
    { title: '+ Hi-hat', bars: [12, 16], tempo: [0.96, 1.08], voices: ['theme', 'bass', 'kick', 'hat'], fresh: ['noise1', 'hp1', 'vca4', 'env3'], pins: 16,
      caption: 'Θόρυβος μέσα από high-pass, ανάμεσα στους χτύπους. Ο ρυθμός γίνεται πιο πιεστικός.', state: { 3: { amplitude: 0 } } },
    { title: '+ Οκτάβα και κουμπιά', bars: [16, 33], tempo: [1.08, 1.5], voices: ['theme', 'octave', 'bass', 'kick', 'hat'], fresh: [3, 'lp1'], pins: 17,
      caption: 'Ένας oscillator διπλασιάζει το θέμα μία οκτάβα ψηλότερα, το φίλτρο ανοίγει και το tempo ξεφεύγει.',
      sweep: x => ({ lp1: { cutoff: 700 * 3 ** x, envelopePeak: 3500 * 3 ** x, resonance: 40 + 20 * x } }) }
  ]
});

const elise = createSong({
  id: 'elise', loop: { from: 0, patterns: 4, steps: 12 }, level: 0.46, title: 'Beethoven, Für Elise', style: 'Κλασική μελωδία με vibrato από LFO',
  credit: 'L. van Beethoven, WoO 59 (κοινό κτήμα). Διασκευή για το Synthi100, με νότες από το <a href="https://www.mutopiaproject.org/" target="_blank" rel="noopener noreferrer">Mutopia Project</a>.',
  bar: 4 * ELISE_SIXTEENTH, sixteenth: ELISE_SIXTEENTH, loopBars: ELISE_LENGTH, notes: eliseNotes,
  voices: {
    right: { source: 7, envelopes: ['env1', 'env3'], colour: '#c6eb9c' },
    left: { source: 2, envelopes: ['env2'], colour: '#f3bb83' }
  },
  modules: {
    7: { waveform: 'square', amplitude: 0.45 },
    lp1: { cutoff: 700, envelopePeak: 3800, resonance: 20, envelope: 'env3' },
    vca1: { envelope: 'env1' },
    2: { waveform: 'sawtooth', amplitude: 0.5, frequency: 220 },
    lp2: { cutoff: 900, resonance: 10 },
    vca2: { envelope: 'env2' },
    10: { waveform: 'triangle', frequency: 5.5, amplitude: 1, depth: 0.25 },
    env1: { delay: 0, attack: 0.01, on: 0.08, decay: 0.5 },
    env2: { delay: 0, attack: 0.01, on: 0.08, decay: 0.6 },
    env3: { delay: 0, attack: 0.01, on: 0.05, decay: 0.35 }
  },
  pins: [
    [7, 'lp1', 'in'], ['lp1', 'vca1', 'in'], ['vca1', OUTPUT, 'out'], ['env1', 'vca1', 'gain'],
    [2, 'lp2', 'in'], ['lp2', 'vca2', 'in'], ['vca2', OUTPUT, 'out'], ['env2', 'vca2', 'gain'],
    [10, 7, 'pitch'], ['env3', 'lp1', 'cutoff']
  ],
  steps: [
    { title: 'Μελωδία', bars: [0, 12], voices: ['right'], fresh: [7, 'lp1', 'vca1', 'env1'], pins: 4,
      caption: 'Ένα square, ένα σταθερό φίλτρο και ένα envelope που σβήνει αργά, σαν μουσικό κουτί.',
      state: { lp1: { cutoff: 1500, envelopePeak: 1500, resonance: 0 }, 10: { enabled: false } } },
    { title: '+ Αριστερό χέρι', bars: [12, 23], voices: ['right', 'left'], fresh: [2, 'lp2', 'vca2', 'env2'], pins: 8,
      caption: 'Ένας δεύτερος oscillator παίζει τη συνοδεία, με δικό του φίλτρο και envelope.',
      state: { lp1: { cutoff: 1500, envelopePeak: 1500, resonance: 0 }, 10: { enabled: false } } },
    { title: '+ Vibrato', bars: [23, 33], voices: ['right', 'left'], fresh: [10], pins: 9,
      caption: 'Ο Oscillator 10 δεν ακούγεται. Κουνά ελαφρά τη συχνότητα του Oscillator 7, 5,5 φορές το δευτερόλεπτο.',
      state: { lp1: { cutoff: 1500, envelopePeak: 1500, resonance: 0 } } },
    { title: '+ Κίνηση', bars: [33, 45], voices: ['right', 'left'], fresh: ['env3', 'lp1'], pins: 10,
      caption: 'Το Envelope 3 ανοίγει το φίλτρο σε κάθε νότα. Η μελωδία αποκτά ηλεκτρονικό χαρακτήρα.' },
    { title: '+ Κουμπιά', bars: [23, 45], voices: ['right', 'left'], fresh: ['lp1', 10], pins: 10,
      caption: 'Ίδιες συνδέσεις. Αλλάζουν το cutoff, το resonance και το βάθος του vibrato.',
      sweep: x => ({ lp1: { cutoff: 700 * 3 ** swell(x), envelopePeak: 3800 * 2 ** swell(x), resonance: 20 + 45 * swell(x) }, 10: { depth: 0.25 + 0.35 * swell(x) } }) }
  ]
});

const quiet = { cutoff: 700, envelopePeak: 700, resonance: 0 };
const asturias = createSong({
  id: 'asturias', loop: { from: 288, patterns: 8, steps: 12 }, level: 1, title: 'Albéniz, Asturias', style: 'Ισπανική κιθάρα σε synthesizer',
  credit: 'I. Albéniz, «Asturias (Leyenda)», 1892 (κοινό κτήμα). Διασκευή του πρώτου μέρους για το Synthi100, από <a href="https://archive.org/details/31761034227918" target="_blank" rel="noopener noreferrer">παλιά έκδοση για πιάνο</a>.',
  bar: 12 * ASTURIAS_SIXTEENTH, sixteenth: ASTURIAS_SIXTEENTH, loopBars: ASTURIAS_LOOP, notes: asturiasNotes,
  voices: {
    melody: { source: 1, envelopes: ['env1'], colour: '#c6eb9c' },
    pedal: { source: 2, envelopes: ['env2'], colour: '#f3bb83' },
    octave: { source: 3, envelopes: [], colour: '#f3bb83' },
    chordBass: { source: 4, envelopes: ['env3'], colour: '#8bbfd2' },
    chordLow: { source: 5, envelopes: [], colour: '#8bbfd2' },
    chordHigh: { source: 6, envelopes: [], colour: '#8bbfd2' }
  },
  modules: {
    1: { waveform: 'sawtooth', amplitude: 1 },
    lp1: { cutoff: 500, envelopePeak: 4000, resonance: 30, envelope: 'env1' },
    vca1: { envelope: 'env1' },
    2: { waveform: 'sawtooth', amplitude: 0.7 },
    3: { waveform: 'sawtooth', amplitude: 0.45 },
    lp2: { cutoff: 500, envelopePeak: 3200, resonance: 20, envelope: 'env2' },
    vca2: { envelope: 'env2' },
    4: { waveform: 'sawtooth', amplitude: 1 },
    5: { waveform: 'sawtooth', amplitude: 0.7 },
    6: { waveform: 'sawtooth', amplitude: 0.7 },
    lp3: { cutoff: 400, envelopePeak: 5000, resonance: 15, envelope: 'env3' },
    vca3: { envelope: 'env3' },
    env1: { delay: 0, attack: 0.01, on: 0.05, decay: 0.2 },
    env2: { delay: 0, attack: 0.01, on: 0.05, decay: 0.12 },
    env3: { delay: 0, attack: 0.01, on: 0.08, decay: 0.7 }
  },
  pins: [
    [1, 'lp1', 'in'], ['lp1', 'vca1', 'in'], ['vca1', OUTPUT, 'out'], ['env1', 'vca1', 'gain'],
    [2, 'lp2', 'in'], ['lp2', 'vca2', 'in'], ['vca2', OUTPUT, 'out'], ['env2', 'vca2', 'gain'],
    ['env1', 'lp1', 'cutoff'], ['env2', 'lp2', 'cutoff'],
    [3, 'lp2', 'in'],
    [4, 'lp3', 'in'], [5, 'lp3', 'in'], [6, 'lp3', 'in'], ['lp3', 'vca3', 'in'], ['vca3', OUTPUT, 'out'], ['env3', 'vca3', 'gain'], ['env3', 'lp3', 'cutoff']
  ],
  steps: [
    { title: 'Μελωδία', bars: [0, 4], voices: ['melody'], fresh: [1, 'lp1', 'vca1', 'env1'], pins: 4,
      caption: 'Η μελωδία που παίζει ο αντίχειρας: ένα saw, ένα κλειστό φίλτρο και ένα σύντομο envelope.', state: { lp1: quiet, lp2: quiet, 3: { amplitude: 0 } } },
    { title: '+ Ισοκράτης', bars: [0, 8], voices: ['melody', 'pedal'], fresh: [2, 'lp2', 'vca2', 'env2'], pins: 8,
      caption: 'Ένας δεύτερος oscillator χτυπά την ίδια νότα, το ρε, ανάμεσα στις νότες της μελωδίας.', state: { lp1: quiet, lp2: quiet, 3: { amplitude: 0 } } },
    { title: '+ Νύξη χορδής', bars: [8, 16], voices: ['melody', 'pedal'], fresh: ['lp1', 'lp2'], pins: 10,
      caption: 'Κάθε envelope ανοίγει τώρα και το φίλτρο του. Η νότα ξεκινά φωτεινή και σβήνει, όπως μια χορδή που τσιμπάς.', state: { 3: { amplitude: 0 } } },
    { title: '+ Οκτάβα', bars: [16, 24], voices: ['melody', 'pedal', 'octave'], fresh: [3], pins: 11,
      caption: 'Ένας τρίτος oscillator διπλασιάζει την επαναλαμβανόμενη νότα μία οκτάβα ψηλότερα. Η ένταση ανεβαίνει.' },
    { title: '+ Συγχορδίες', bars: [24, 51], voices: ['melody', 'pedal', 'octave', 'chordBass', 'chordLow', 'chordHigh'], fresh: [4, 5, 6, 'lp3', 'vca3', 'env3'], pins: 18,
      caption: 'Τρεις oscillators μοιράζονται ένα φίλτρο, ένα VCA και ένα envelope για τις μεγάλες συγχορδίες. Τα φίλτρα ανοίγουν στην κορύφωση.',
      sweep: x => ({ lp1: { cutoff: 500 * 2.4 ** swell(x / 2), envelopePeak: 4000 * 2 ** swell(x / 2), resonance: 30 + 20 * swell(x / 2) }, lp2: { cutoff: 500 * 2.4 ** swell(x / 2), envelopePeak: 3200 * 2 ** swell(x / 2) } }) }
  ]
});

export const SONGS = Object.freeze([flight, machine, asturias, king, elise, bach]);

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
    for (const item of event.state) {
      const module = engine.filters.get(item.id) ?? engine.vcas.get(item.id);
      if (module) module.setParameters(item, false, when);
      else engine.update(item); // Oscillator level and modulation depth change at once.
    }
  }
}
