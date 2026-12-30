// Two public-domain classics, arranged for the modules of the workshop.
// Notes follow the Mutopia Project editions, both marked public domain by their typesetters.
import { noteFrequency } from './invention.js?v=songs';

// Tokens are note:length in sixteenths; "-" is a rest.
function readNotes(voice, text, step) {
  let position = 0;
  return text.split(' ').flatMap(token => {
    const [name, length] = token.split(':'), time = position * step;
    position += Number(length);
    return name === '-' ? [] : [{ type: 'note', voice, name, frequency: noteFrequency(name), time, duration: length * step }];
  });
}
const slice = (notes, from, to, voices) => notes.filter(note => voices.includes(note.voice) && note.time >= from - 1e-6 && note.time < to - 1e-6)
  .map(note => ({ ...note, time: note.time - from }));

// L. van Beethoven, "Für Elise", WoO 59: theme twice, middle part, theme. One "bar" here is a quarter note.
export const ELISE_SIXTEENTH = 60 / 72 / 4;
export const ELISE_LENGTH = 45;
const E_RIGHT_THEME = 'E5:1 Eb5:1 E5:1 Eb5:1 E5:1 B4:1 D5:1 C5:1 A4:2 -:1 C4:1 E4:1 A4:1 B4:2 -:1 E4:1 G#4:1 B4:1 C5:2 -:1 E4:1 E5:1 Eb5:1 E5:1 Eb5:1 E5:1 B4:1 D5:1 C5:1 A4:2 -:1 C4:1 E4:1 A4:1 B4:2 -:1 E4:1 C5:1 B4:1';
const E_RIGHT_MIDDLE = 'A4:2 -:1 B4:1 C5:1 D5:1 E5:3 G4:1 F5:1 E5:1 D5:3 F4:1 E5:1 D5:1 C5:3 E4:1 D5:1 C5:1 B4:2 -:1 E4:1 E5:1 -:2 E5:1 E6:1 -:2 Eb5:1 E5:2 -:1 Eb5:1';
const E_RIGHT_CLOSE = 'A4:4';
const E_LEFT_THEME = '-:8 A2:1 E3:1 A3:1 -:3 E2:1 E3:1 G#3:1 -:3 A2:1 E3:1 A3:1 -:9 A2:1 E3:1 A3:1 -:3 E2:1 E3:1 G#3:1 -:3';
const E_LEFT_MIDDLE = 'A2:1 E3:1 A3:1 -:3 C3:1 G3:1 C4:1 -:3 G2:1 G3:1 B3:1 -:3 A2:1 E3:1 A3:1 -:3 E2:1 E3:1 E4:1 -:2 E4:1 E5:1 -:2 Eb5:1 E5:1 -:2 Eb5:1 E5:1 -:1';
const E_LEFT_CLOSE = 'A2:1 E3:1 A3:1 -:1';
const form = (theme, middle, close) => [theme, close, theme, middle, theme, close].join(' ');
const ELISE = [
  ...readNotes('right', form(E_RIGHT_THEME, E_RIGHT_MIDDLE, E_RIGHT_CLOSE), ELISE_SIXTEENTH),
  ...readNotes('left', form(E_LEFT_THEME, E_LEFT_MIDDLE, E_LEFT_CLOSE), ELISE_SIXTEENTH)
].sort((a, b) => a.time - b.time);
export const eliseNotes = (from, to, voices) => slice(ELISE, from * 4 * ELISE_SIXTEENTH, to * 4 * ELISE_SIXTEENTH, voices);

// E. Grieg, "In the Hall of the Mountain King", Op. 46 No. 4: both themes, one octave above the piano edition.
export const KING_SIXTEENTH = 60 / 140 / 4;
export const KING_LOOP = 32;
const THEME_A = 'B2:2 C#3:2 D3:2 E3:2 F#3:2 D3:2 F#3:4 F3:2 C#3:2 F3:4 E3:2 C3:2 E3:4 B2:2 C#3:2 D3:2 E3:2 F#3:2 D3:2 F#3:2 B3:2 A3:2 F#3:2 D3:2 F#3:2 A3:8';
const THEME_B = 'F#3:2 G#3:2 Bb3:2 B3:2 C#4:2 Bb3:2 C#4:4 D4:2 Bb3:2 D4:4 C#4:2 Bb3:2 C#4:4 F#3:2 G#3:2 Bb3:2 B3:2 C#4:2 Bb3:2 C#4:4 D4:2 Bb3:2 D4:4 C#4:8';
const BASS_A = 'B1:4 F#2:4 B1:4 F#2:4 B1:4 F#2:4 B1:4 F#2:4 B1:4 F#2:4 B1:4 F#2:4 D2:4 A2:4 D2:4 A2:4';
const BASS_B = 'F#2:4 C#3:4 F#2:4 C#3:4 D2:4 Bb2:4 F#2:4 C#3:4 F#2:4 C#3:4 F#2:4 C#3:4 D2:4 Bb2:4 F#2:4 C#3:4';
const up = text => text.replace(/(\d):/g, (_, octave) => `${Number(octave) + 1}:`);
const LINE = [THEME_A, up(THEME_A), THEME_B, up(THEME_B), up(THEME_A), up(THEME_B), up(THEME_A), up(THEME_A), 'B3:16'].join(' ');
const BASS = [BASS_A, BASS_A, BASS_B, BASS_B, BASS_A, BASS_B, BASS_A, BASS_A, 'B1:16'].join(' ');
const theme = readNotes('theme', LINE, KING_SIXTEENTH), bass = readNotes('bass', BASS, KING_SIXTEENTH);
const KING = [
  ...theme, ...theme.map(note => ({ ...note, voice: 'octave', name: up(`${note.name}:`).slice(0, -1), frequency: note.frequency * 2 })),
  ...bass,
  ...bass.map(({ time, duration }) => ({ type: 'note', voice: 'kick', frequency: 150, glideTo: 50, time, duration: duration / 2 })),
  ...bass.slice(0, -1).map(({ time }) => ({ type: 'note', voice: 'hat', time: time + 2 * KING_SIXTEENTH, duration: KING_SIXTEENTH }))
].sort((a, b) => a.time - b.time);
export const kingNotes = (from, to, voices) => slice(KING, from * 16 * KING_SIXTEENTH, to * 16 * KING_SIXTEENTH, voices);
