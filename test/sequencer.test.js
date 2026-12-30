import test from 'node:test';
import assert from 'node:assert/strict';
import { applyKnob, emptySequence, lockedNote, moveNote, normalizeSequence, noteFrequency } from '../src/audio/sequence.js';
import { playStep, StepSequencer } from '../src/audio/step-sequencer.js';
import { decodePatch, encodePatch } from '../src/audio/patch-link.js';
import { songPatch, STARTER } from '../src/audio/starter-melody.js';
import { SONGS } from '../src/audio/demo-performance.js';
import { OUTPUT, togglePin, trackPath, validatePins } from '../src/audio/patch.js';

test('Pitch takes one melody and one oscillator; Trigger takes several tracks', () => {
  const ids = [1, 10, 'env1', 'vca1', 'seq1', 'seq2'];
  let pins = [{ from: 1, id: OUTPUT, port: 'out' }];
  for (const from of [10, 'seq1', 'seq2']) pins = togglePin(pins, { from, id: 1, port: 'pitch' });
  assert.deepEqual(pins.filter(pin => pin.port === 'pitch').map(pin => pin.from), [10, 'seq2']);
  for (const from of ['seq1', 'seq2']) pins = togglePin(pins, { from, id: 'env1', port: 'trigger' });
  validatePins(ids, pins);
  assert.equal(pins.filter(pin => pin.port === 'trigger').length, 2);
  assert.throws(() => validatePins(ids, [...pins, { from: 'seq1', id: 1, port: 'pitch' }]), /Μη έγκυρη/);
  assert.throws(() => validatePins(ids, [{ from: 'seq1', id: OUTPUT, port: 'out' }]), /Μη έγκυρη/);
  assert.throws(() => validatePins(ids, [{ from: 10, id: 'env1', port: 'trigger' }]), /Μη έγκυρη/);
});

test('scale lock snaps what is heard and moves by scale notes', () => {
  const minor = { root: 9, scale: 'minor' };
  assert.equal(noteFrequency(69), 440);
  assert.equal(lockedNote(69, minor), 69);
  assert.equal(lockedNote(70, minor), 69);
  assert.equal(moveNote(69, 1, minor), 71);
  assert.equal(moveNote(69, 1, { root: 0, scale: 'free' }), 70);
  assert.equal(moveNote(96, 1, { root: 0, scale: 'free' }), 96);
});

test('the clock keeps exact times, reads edits live and repeats one pattern', t => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const context = { currentTime: 0 }, sequence = { ...emptySequence(), steps: 8, tempo: 150 }, played = [];
  sequence.patterns.push(sequence.patterns[0]);
  let only = null;
  const clock = new StepSequencer(context, { sequence: () => sequence, only: () => only, play: (...step) => played.push(step) });
  const run = seconds => { for (let i = 0; i < seconds * 40; i++) { context.currentTime += 0.025;t.mock.timers.tick(25); } };
  clock.start();
  run(1.7);
  assert.deepEqual(played.slice(0, 17).map(([pattern, step]) => `${pattern}:${step}`), [...Array(8).keys()].map(i => `0:${i}`).concat([...Array(8).keys()].map(i => `1:${i}`), '0:0'));
  played.slice(0, 17).forEach(([, , when], index) => assert.ok(Math.abs(when - 0.1 - index * 0.1) < 1e-9));
  only = 1;
  sequence.tempo = 75;
  played.length = 0;
  run(4);
  assert.ok(Math.abs(played[2][2] - played[1][2] - 0.2) < 1e-9);
  assert.ok(played.slice(10).every(([pattern]) => pattern === 1));
  clock.stop();
  const count = played.length;
  run(1);
  assert.equal(played.length, count);
});

test('a step follows its pins and triggers a shared envelope once', () => {
  const calls = [];
  const engine = { voices: new Map([[1, { setFrequencyAt: (...args) => calls.push(args) }]]), envelopes: new Map([['env1', { trigger: when => calls.push(['env1', when]) }]]) };
  const pins = [{ from: 'seq1', id: 1, port: 'pitch' }, { from: 'seq1', id: 'env1', port: 'trigger' }, { from: 'seq2', id: 'env1', port: 'trigger' }];
  playStep(engine, { notes: new Map([['seq1', 50], ['seq2', 60]]), pins, drops: new Set(['seq1']) }, 2);
  assert.deepEqual(calls, [[165, 2, 50], ['env1', 2]]);
});

test('the knob row starts from the visitor\'s own setting', () => {
  const item = { cutoff: 500, envelopePeak: 2000 };
  assert.deepEqual(applyKnob(item, 'cutoff', 0), item);
  assert.deepEqual(applyKnob(item, 'cutoff', 50), { cutoff: 2000, envelopePeak: 8000 });
  assert.equal(applyKnob({ gain: 0.8 }, 'gain', 50).gain, 0.4);
});

test('demo songs open as loops with every note, and survive a link', async () => {
  for (const patch of [STARTER, ...SONGS.map(songPatch)]) {
    const decoded = await decodePatch(await encodePatch(patch));
    assert.deepEqual(decoded.sequence, patch.sequence);
    assert.deepEqual(decoded.pins, patch.pins);
    assert.ok(decoded.sequence.patterns.every(pattern => pattern.notes.flat().some(note => note !== null)));
  }
  for (const song of SONGS) {
    const { from, patterns, steps } = song.loop, end = from + patterns * steps;
    const expected = song.piece.events.filter(({ time }) => { const step = Math.round(time / song.sixteenth);return step >= from && step < end; }).length;
    assert.equal(songPatch(song).sequence.patterns.flatMap(pattern => pattern.notes.flat()).filter(note => note !== null).length, expected, song.id);
  }
});

test('damaged links are refused and odd values are bounded', async () => {
  const link = await encodePatch(STARTER);
  await assert.rejects(decodePatch(link.slice(0, -40)), /σύνδεσμος/);
  await assert.rejects(decodePatch('#p1=%%%'), /σύνδεσμος/);
  await assert.rejects(decodePatch(await encodePatch({ ...STARTER, pins: [{ from: 'seq1', id: 'nope', port: 'in' }] })), /σύνδεσμος/);
  await assert.rejects(decodePatch(await encodePatch({ ...STARTER, sequence: 'x'.repeat(300000) })), /σύνδεσμος/);
  const odd = normalizeSequence({ tempo: 9999, steps: 7, scale: 'constructor', knobTarget: { id: 'lp1', name: 'gain' }, patterns: Array(50).fill({ notes: [[1000, '<b>', 60]] }) });
  assert.deepEqual([odd.tempo, odd.steps, odd.scale, odd.knobTarget, odd.patterns.length, odd.patterns[0].notes[0].slice(0, 3)], [220, 16, 'free', null, 8, [null, null, 60]]);
});

test('a track path names the components it drives', () => {
  const lead = trackPath(STARTER.pins, 'seq1'), hat = trackPath(STARTER.pins, 'seq3');
  assert.deepEqual([lead.levels, lead.envelopes, lead.audible], [[[1], ['lp1'], ['vca1'], [OUTPUT]], ['env1'], true]);
  assert.deepEqual([hat.levels, hat.envelopes], [[['noise1'], ['hp1'], ['vca3'], [OUTPUT]], ['env3']]);
  assert.equal(lead.pins.length, 7);
  assert.deepEqual(trackPath([], 'seq1').levels, []);
});
