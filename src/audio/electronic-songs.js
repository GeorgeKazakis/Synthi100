// Two original pieces written for this site. Times are in seconds from the first bar.
import { noteFrequency } from './invention.js?v=phone-audio';

const STEPS_PER_BAR = 16;
const grid = tempo => 60 / tempo / 4;
const pitched = (voice, name, time, duration) => ({ type: 'note', voice, name, frequency: noteFrequency(name), time, duration });

// "Νυχτερινή πτήση": D minor, eight-bar cycle.
export const FLIGHT_SIXTEENTH = grid(108);
const FLIGHT = [
  { bass: 'D2', arp: ['D4', 'F4', 'A4', 'E5', 'F5'], pad: ['D3', 'A3'] },
  { bass: 'Bb1', arp: ['D4', 'F4', 'Bb4', 'C5', 'F5'], pad: ['D3', 'Bb3'] },
  { bass: 'G1', arp: ['D4', 'G4', 'Bb4', 'D5', 'A5'], pad: ['D3', 'Bb3'] },
  { bass: 'A1', arp: ['C4', 'E4', 'A4', 'B4', 'E5'], pad: ['E3', 'C4'] },
  { bass: 'D2', arp: ['D4', 'A4', 'C5', 'E5', 'A5'], pad: ['F3', 'A3'] },
  { bass: 'F2', arp: ['C4', 'F4', 'A4', 'E5', 'G5'], pad: ['F3', 'C4'] },
  { bass: 'G1', arp: ['D4', 'G4', 'A4', 'Bb4', 'F5'], pad: ['G3', 'Bb3'] },
  { bass: 'A1', arp: ['C#4', 'E4', 'A4', 'D5', 'E5'], pad: ['E3', 'C#4'] }
];
const ARP = [0, 2, 4, 1, 3, 2, 0, 4, 1, 3, 4, 2, 0, 3, 1, 2];
const FLIGHT_BASS = [[0, 3], [3, 3], [6, 2], [10, 2], [12, 2], [14, 2]];

export function flightNotes(from, to, voices) {
  const notes = [], step = FLIGHT_SIXTEENTH;
  for (let bar = from; bar < to; bar++) {
    const chord = FLIGHT[bar % FLIGHT.length], at = (bar - from) * STEPS_PER_BAR;
    if (voices.includes('arp')) ARP.forEach((index, i) => notes.push(pitched('arp', chord.arp[index], (at + i) * step, step)));
    if (voices.includes('bass')) for (const [i, length] of FLIGHT_BASS) notes.push(pitched('bass', chord.bass, (at + i) * step, length * step));
    if (voices.includes('padLow')) chord.pad.forEach((name, i) => notes.push(pitched(i ? 'padHigh' : 'padLow', name, at * step, STEPS_PER_BAR * step)));
    if (voices.includes('snare')) for (const i of bar % 4 === 3 ? [4, 12, 15] : [4, 12]) notes.push({ type: 'note', voice: 'snare', time: (at + i) * step, duration: step });
  }
  return notes.sort((a, b) => a.time - b.time);
}

// "Μηχανοστάσιο": E minor techno, four-bar cycle.
export const MACHINE_SIXTEENTH = grid(126);
const LINE_A = 'E2 - E2 G2 - E3 - D2 E2 - B2 - E2 A2 - G2'.split(' ');
const LINE_B = 'E2 - E2 G2 - E3 - D3 B2 - E2 F2 - E2 D2 F#2'.split(' ');

export function machineNotes(from, to, voices) {
  const notes = [], step = MACHINE_SIXTEENTH;
  for (let bar = from; bar < to; bar++) {
    const at = (bar - from) * STEPS_PER_BAR;
    if (voices.includes('kick')) for (const i of [0, 4, 8, 12]) notes.push({ type: 'note', voice: 'kick', frequency: 160, glideTo: 48, time: (at + i) * step, duration: 2 * step });
    if (voices.includes('acid')) (bar % 4 === 3 ? LINE_B : LINE_A).forEach((name, i) => { if (name !== '-') notes.push(pitched('acid', name, (at + i) * step, step)); });
    if (voices.includes('hat')) for (const i of bar % 4 === 3 ? [2, 6, 10, 13, 14] : [2, 6, 10, 14]) notes.push({ type: 'note', voice: 'hat', time: (at + i) * step, duration: step });
  }
  return notes.sort((a, b) => a.time - b.time);
}
