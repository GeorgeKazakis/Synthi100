// J. S. Bach, Invention No. 8 in F major, BWV 779 (public domain).
// Notes from the Mutopia Project edition (Bach-Gesellschaft source, CC0).
// One string per 3/4 bar. Each token is note:length in sixteenths; "-" is a rest.
// The final chord (A3 C4 F4) is reduced to its top note, because each voice is one oscillator.
export const UPPER = [
  '-:2 F4:2 A4:2 F4:2 C5:2 F4:2', // 1
  'F5:2 E5:1 D5:1 C5:1 D5:1 C5:1 Bb4:1 A4:1 Bb4:1 A4:1 G4:1', // 2
  'F4:2 A4:2 C5:2 A4:2 F5:2 C5:2', // 3
  'A5:1 C6:1 Bb5:1 C6:1 A5:1 C6:1 Bb5:1 C6:1 A5:1 C6:1 Bb5:1 C6:1', // 4
  'F5:1 A5:1 G5:1 A5:1 F5:1 A5:1 G5:1 A5:1 F5:1 A5:1 G5:1 A5:1', // 5
  'D5:1 F5:1 E5:1 F5:1 D5:1 F5:1 E5:1 F5:1 D5:1 F5:1 E5:1 F5:1', // 6
  'B4:2 G4:2 D5:2 B4:2 F5:2 D5:2', // 7
  'G5:1 A5:1 G5:1 F5:1 E5:1 F5:1 E5:1 D5:1 C5:1 D5:1 C5:1 Bb4:1', // 8
  'A4:2 D5:1 C5:1 B4:1 C5:1 B4:1 A4:1 G4:1 A4:1 G4:1 F4:1', // 9
  'E4:1 F4:1 E4:1 D4:1 C4:2 C5:1 B4:1 C5:2 E4:2', // 10
  'F4:2 C5:2 E4:2 C5:2 D4:2 B4:2', // 11
  'C5:4 -:8', // 12
  '-:2 C5:2 E5:2 C5:2 G5:2 C5:2', // 13
  'C6:2 B5:1 A5:1 G5:1 A5:1 G5:1 F5:1 E5:1 F5:1 E5:1 D5:1', // 14
  'C5:1 Bb4:1 C5:1 A5:1 C5:1 A5:1 Bb4:1 A5:1 C5:1 A5:1 A4:1 A5:1', // 15
  'Bb4:2 G4:2 Bb4:2 G4:2 D5:2 G4:2', // 16
  'G5:2 F5:1 Eb5:1 D5:1 Eb5:1 D5:1 C5:1 Bb4:1 C5:1 Bb4:1 A4:1', // 17
  'G4:2 Bb4:2 D5:2 Bb4:2 G5:2 D5:2', // 18
  'Bb5:2 C#5:2 Bb5:2 C#5:2 Bb5:2 C#5:2', // 19
  'D5:2 A4:2 F5:2 D5:2 A5:2 F5:2', // 20
  'G5:1 F5:1 G5:1 Bb5:1 C5:1 Bb5:1 D5:1 Bb5:1 E5:1 Bb5:1 C5:1 Bb5:1', // 21
  'F5:1 E5:1 F5:1 A5:1 B4:1 A5:1 C#5:1 A5:1 D5:1 A5:1 B4:1 A5:1', // 22
  'E5:1 D5:1 E5:1 G5:1 A4:1 G5:1 B4:1 G5:1 C#5:1 G5:1 A4:1 G5:1', // 23
  'F5:2 D5:2 Bb4:2 D5:2 G4:2 F5:2', // 24
  'E5:2 C5:2 A4:2 C5:2 F4:2 Eb5:2', // 25
  'D5:1 F5:1 Eb5:1 F5:1 D5:1 F5:1 Eb5:1 F5:1 D5:1 F5:1 Eb5:1 F5:1', // 26
  'Bb4:1 D5:1 C5:1 D5:1 Bb4:1 D5:1 C5:1 D5:1 Bb4:1 D5:1 C5:1 D5:1', // 27
  'G4:1 Bb4:1 A4:1 Bb4:1 G4:1 Bb4:1 A4:1 Bb4:1 G4:1 Bb4:1 A4:1 Bb4:1', // 28
  'E4:2 C4:2 G4:2 E4:2 Bb4:2 G4:2', // 29
  'C5:1 D5:1 C5:1 Bb4:1 A4:1 Bb4:1 A4:1 G4:1 F4:1 G4:1 F4:1 Eb4:1', // 30
  'D4:2 G4:1 F4:1 E4:1 F4:1 E4:1 D4:1 C4:1 D4:1 C4:1 Bb3:1', // 31
  'A3:1 Bb3:1 A3:1 G3:1 F3:2 F4:1 E4:1 F4:2 A3:2', // 32
  'Bb3:2 F4:2 A3:2 F4:2 G3:2 E4:2', // 33
  'F4:4 -:8', // 34
];
export const LOWER = [
  '-:12', // 1
  '-:2 F3:2 A3:2 F3:2 C4:2 F3:2', // 2
  'F4:2 E4:1 D4:1 C4:1 D4:1 C4:1 Bb3:1 A3:1 Bb3:1 A3:1 G3:1', // 3
  'F3:2 A3:2 C4:2 A3:2 F4:2 C4:2', // 4
  'A4:1 C5:1 Bb4:1 C5:1 A4:1 C5:1 Bb4:1 C5:1 A4:1 C5:1 Bb4:1 C5:1', // 5
  'F4:1 A4:1 G4:1 A4:1 F4:1 A4:1 G4:1 A4:1 F4:1 A4:1 G4:1 A4:1', // 6
  'D4:1 F4:1 E4:1 F4:1 D4:1 F4:1 E4:1 F4:1 D4:1 F4:1 E4:1 F4:1', // 7
  'B3:2 G3:2 C4:2 G3:2 E4:2 C4:2', // 8
  'F4:1 G4:1 F4:1 E4:1 D4:1 E4:1 D4:1 C4:1 B3:1 C4:1 B3:1 A3:1', // 9
  'G3:2 C4:1 B3:1 A3:1 B3:1 A3:1 G3:1 F3:1 G3:1 F3:1 E3:1', // 10
  'D3:1 E3:1 D3:1 C3:1 G3:1 F3:1 E3:1 F3:1 G3:2 G2:2', // 11
  '-:2 C3:2 E3:2 C3:2 G3:2 C3:2', // 12
  'C4:2 B3:1 A3:1 G3:1 A3:1 G3:1 F3:1 E3:1 F3:1 E3:1 D3:1', // 13
  'C3:2 E3:2 G3:2 E3:2 C4:2 G3:2', // 14
  'Eb4:2 F#3:2 Eb4:2 F#3:2 Eb4:2 F#3:2', // 15
  'G3:2 F3:1 Eb3:1 D3:1 Eb3:1 D3:1 C3:1 Bb2:1 C3:1 Bb2:1 A2:1', // 16
  'G2:2 G3:2 Bb3:2 G3:2 D4:2 G3:2', // 17
  'G4:2 F4:1 Eb4:1 D4:1 Eb4:1 D4:1 C4:1 Bb3:1 C4:1 Bb3:1 A3:1', // 18
  'G3:1 F3:1 G3:1 E4:1 G3:1 E4:1 F3:1 E4:1 G3:1 E4:1 E3:1 E4:1', // 19
  'F3:1 E3:1 F3:1 D4:1 F3:1 D4:1 E3:1 D4:1 F3:1 D4:1 D3:1 D4:1', // 20
  'Bb3:2 G3:2 E3:2 G3:2 C3:2 E3:2', // 21
  'A3:2 F3:2 D3:2 F3:2 B2:2 D3:2', // 22
  'G3:2 E3:2 C#3:2 E3:2 A2:2 C#3:2', // 23
  'D2:1 D3:1 C3:1 D3:1 G2:1 D3:1 A2:1 D3:1 Bb2:1 D3:1 G2:1 D3:1', // 24
  'C2:1 C3:1 Bb2:1 C3:1 F2:1 C3:1 G2:1 C3:1 A2:1 C3:1 F2:1 C3:1', // 25
  'Bb2:2 D3:2 F3:2 D3:2 Bb3:2 F3:2', // 26
  'D4:1 F4:1 Eb4:1 F4:1 D4:1 F4:1 Eb4:1 F4:1 D4:1 F4:1 Eb4:1 F4:1', // 27
  'Bb3:1 D4:1 C4:1 D4:1 Bb3:1 D4:1 C4:1 D4:1 Bb3:1 D4:1 C4:1 D4:1', // 28
  'G3:1 Bb3:1 A3:1 Bb3:1 G3:1 Bb3:1 A3:1 Bb3:1 G3:1 Bb3:1 A3:1 Bb3:1', // 29
  'E3:2 C3:2 F3:2 C3:2 A3:2 F3:2', // 30
  'Bb3:1 C4:1 Bb3:1 A3:1 G3:1 A3:1 G3:1 F3:1 E3:1 F3:1 E3:1 D3:1', // 31
  'C3:2 F3:1 E3:1 D3:1 E3:1 D3:1 C3:1 Bb2:1 C3:1 Bb2:1 A2:1', // 32
  'G2:1 A2:1 G2:1 F2:1 C3:1 Bb2:1 A2:1 Bb2:1 C3:2 C2:2', // 33
  'F2:4 -:8', // 34
];

export const TEMPO = 112;
export const SIXTEENTH = 60 / TEMPO / 4;
export const BAR = 12 * SIXTEENTH;
export const BARS = UPPER.length;

const PITCH = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export function noteFrequency(name) {
  const [, letter, accidental, octave] = /^([A-G])([#b]?)(\d)$/.exec(name);
  const midi = 12 * (Number(octave) + 1) + PITCH[letter] + (accidental === '#' ? 1 : accidental === 'b' ? -1 : 0);
  return 440 * 2 ** ((midi - 69) / 12);
}

// Notes of the given bars (0-based, end exclusive), with times in seconds from the first bar.
export function pieceNotes(from = 0, to = BARS, voices = ['upper', 'lower']) {
  const notes = [];
  for (const voice of voices) {
    let position = 0;
    for (const token of (voice === 'upper' ? UPPER : LOWER).slice(from, to).join(' ').split(' ')) {
      const [name, length] = token.split(':');
      if (name !== '-') notes.push({ type: 'note', voice, name, frequency: noteFrequency(name),
        time: position * SIXTEENTH, duration: Number(length) * SIXTEENTH });
      position += Number(length);
    }
  }
  return notes.sort((a, b) => a.time - b.time);
}
