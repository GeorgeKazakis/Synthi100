import { OUTPUT } from './patch.js?v=phone-audio';
import { emptyPattern, frequencyNote, normalizeSequence } from './sequence.js?v=phone-audio';
import { isOscillator, TRACKS } from './catalog.js?v=phone-audio';

const names = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const line = text => text.split(' ').map(name => name === '.' ? null : names[name[0]] + 12 * (Number(name[1]) + 1));
const pins = list => list.map(([from, id, port]) => ({ from, id, port }));

// An original two-pattern loop: lead, bass and hi-hat, one track and one envelope each.
export const STARTER = Object.freeze({
  title: 'Η πρώτη σου μελωδία',
  modules: [
    { id: 1, waveform: 'sawtooth', amplitude: 0.4, frequency: 440 },
    { id: 'lp1', cutoff: 500, envelopePeak: 3200, resonance: 30, envelope: 'env1' }, { id: 'vca1', envelope: 'env1' },
    { id: 2, waveform: 'sawtooth', amplitude: 0.48, frequency: 110 },
    { id: 'lp2', cutoff: 200, envelopePeak: 1300, resonance: 20, envelope: 'env2' }, { id: 'vca2', envelope: 'env2' },
    { id: 'noise1', level: 0.28 }, { id: 'hp1', cutoff: 6500 }, { id: 'vca3', envelope: 'env3' },
    { id: 'env1', delay: 0, attack: 0.01, on: 0.05, decay: 0.25 },
    { id: 'env2', delay: 0, attack: 0.01, on: 0.1, decay: 0.25 },
    { id: 'env3', delay: 0, attack: 0.01, on: 0.05, decay: 0.06 },
    { id: 'seq1' }, { id: 'seq2' }, { id: 'seq3' }
  ],
  pins: pins([
    [1, 'lp1', 'in'], ['lp1', 'vca1', 'in'], ['vca1', OUTPUT, 'out'], ['env1', 'vca1', 'gain'], ['env1', 'lp1', 'cutoff'],
    [2, 'lp2', 'in'], ['lp2', 'vca2', 'in'], ['vca2', OUTPUT, 'out'], ['env2', 'vca2', 'gain'], ['env2', 'lp2', 'cutoff'],
    ['noise1', 'hp1', 'in'], ['hp1', 'vca3', 'in'], ['vca3', OUTPUT, 'out'], ['env3', 'vca3', 'gain'],
    ['seq1', 1, 'pitch'], ['seq1', 'env1', 'trigger'], ['seq2', 2, 'pitch'], ['seq2', 'env2', 'trigger'], ['seq3', 'env3', 'trigger']
  ]),
  sequence: normalizeSequence({
    tempo: 112, steps: 16, root: 9, scale: 'minor', knobTarget: { id: 'lp1', name: 'cutoff' },
    patterns: [
      { notes: [line('A4 . C5 . E5 . D5 C5 . A4 . G4 A4 . . .'), line('A2 . . A2 . . A2 . F2 . . F2 . . G2 .'), line('. . A4 . . . A4 . . . A4 . . . A4 .')],
        knob: [0] },
      { notes: [line('A4 . C5 . E5 . G5 E5 . D5 . C5 D5 . E5 .'), line('D2 . . D2 . . D2 . E2 . . E2 . . G2 .'), line('. . A4 . . . A4 . . . A4 . A4 . A4 .')],
        knob: [0, null, 10, null, 20, null, 30, null, 40, null, 30, null, 20, null, 10] }
    ]
  })
});

// Opens part of a demo song as an editable loop, with one track per voice.
export function songPatch(song) {
  const { from, patterns, steps } = song.loop, voices = Object.entries(song.voices);
  const loop = Array.from({ length: patterns }, () => emptyPattern()), drops = new Set();
  for (const { voice, time, frequency, glideTo } of song.piece.events) {
    const position = Math.round(time / song.sixteenth) - from, pattern = Math.floor(position / steps);
    if (position < 0 || pattern >= patterns) continue;
    const track = voices.findIndex(([name]) => name === voice);
    if (glideTo) drops.add(track);
    loop[pattern].notes[track][position % steps] = frequency ? frequencyNote(glideTo ?? frequency) : 69;
  }
  const tracks = voices.map((_, index) => ({ id: TRACKS[index].id, drop: drops.has(index) }));
  return {
    title: song.title,
    modules: [...[...song.settings()].map(([id, value]) => ({ ...value, id })), ...tracks],
    pins: [...song.pins.map(pin => ({ ...pin })), ...voices.flatMap(([, { source, envelopes }], index) => [
      ...(isOscillator(source) ? [{ from: tracks[index].id, id: source, port: 'pitch' }] : []),
      ...envelopes.map(id => ({ from: tracks[index].id, id, port: 'trigger' }))
    ])],
    sequence: normalizeSequence({ tempo: Math.round(15 / song.sixteenth), steps, knobTarget: { id: 'lp1', name: 'cutoff' }, patterns: loop })
  };
}
