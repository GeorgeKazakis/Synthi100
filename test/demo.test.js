import test from 'node:test';
import assert from 'node:assert/strict';
import { BARS, LOWER, noteFrequency, pieceNotes, UPPER } from '../src/audio/invention.js';
import { SONGS } from '../src/audio/demo-performance.js';
import { EventScheduler } from '../src/audio/event-scheduler.js';
import { normalizeModuleSettings } from '../src/audio/catalog.js';
import { validatePins } from '../src/audio/patch.js';
import { TrapezoidEnvelope } from '../src/audio/dynamics.js';
import { ChainEngine } from '../src/audio/chain-engine.js';
import { IdealVCO } from '../src/audio/vco.js';

test('both voices fill all 34 bars of 3/4', () => {
  assert.equal(BARS, 34);assert.equal(LOWER.length, BARS);
  for (const bar of [...UPPER, ...LOWER]) assert.equal(bar.split(' ').reduce((sum, token) => sum + Number(token.split(':')[1]), 0), 12);
  assert.equal(noteFrequency('A4'), 440);
  assert.ok(Math.abs(noteFrequency('Bb3') - 233.0819) < 0.001);
  const [first] = pieceNotes(1, 2, ['lower']);
  assert.equal(first.name, 'F3');
});

for (const song of SONGS) test(`${song.id}: valid patch, contiguous steps, and state before notes`, () => {
  validatePins([...song.chain, ...song.controls], song.pins);
  for (const value of song.settings().values()) assert.deepEqual(normalizeModuleSettings(value), value);
  for (const event of song.events) for (const item of event.state ?? []) assert.deepEqual(normalizeModuleSettings(item), item);
  let end = 0;
  for (const step of song.steps) {
    assert.ok(Math.abs(step.start - end) < 1e-9);end = step.end;
    assert.equal(song.events.find(event => event.time >= step.start - 1e-9).type, 'step');
  }
  assert.deepEqual(new Set(song.steps.at(-1).active), new Set(song.order));
  assert.equal(song.steps.at(-1).pins, song.pins.length);
  assert.ok(song.piece.events.every(note => song.voices[note.voice] && note.time < song.piece.duration));
});

test('the scheduler queues exact audio times, resumes at an offset, loops, and stops', t => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const context = { currentTime: 10 }, seen = [];
  const events = [0, 0.5, 1].map(time => ({ time }));
  const run = seconds => { for (let i = 0; i < seconds / 0.025; i++) { context.currentTime += 0.025;t.mock.timers.tick(25); } };
  let ended = 0;
  const once = new EventScheduler(context, events, (event, when) => seen.push([event.time, Number(when.toFixed(6))]), { duration: 1.5, onEnd: () => ended++ });
  once.start(0.5);run(2);
  assert.deepEqual(seen, [[0.5, 10.1], [1, 10.6]]);assert.equal(ended, 1);
  seen.length = 0;context.currentTime = 20;
  const loop = new EventScheduler(context, events, (event, when) => seen.push(Number(when.toFixed(6))), { duration: 1.5, loop: true });
  loop.start();run(2);loop.stop();run(2);
  assert.deepEqual(seen, [20.1, 20.6, 21.1, 21.6, 22.1]);
});

class Param {
  constructor() { this.calls = []; }
  cancelScheduledValues(time) { this.calls.push(['cancel', time]); }
  setValueAtTime(value, time) { this.calls.push(['set', value, time]); }
  setTargetAtTime(value, time) { this.calls.push(['target', value, time]); }
  linearRampToValueAtTime(value, time) { this.calls.push(['ramp', value, time]); }
}
const node = () => ({ offset: new Param(), frequency: new Param(), detune: new Param(), gain: new Param(), connect() {}, start() {} });
const context = { currentTime: 1, createConstantSource: node, createAnalyser: node, createGain: node, createOscillator: node };

test('a scheduled retrigger continues the interrupted decay up to the new note', () => {
  const envelope = new TrapezoidEnvelope(context, { id: 'env1', delay: 0, attack: 0.1, on: 0.1, decay: 0.2 });
  envelope.trigger(2);
  const { calls } = envelope.source.offset;
  calls.length = 0;
  envelope.trigger(2.3);
  assert.deepEqual(calls[0], ['cancel', 2.3]);
  assert.equal(calls[1][0], 'ramp');assert.ok(Math.abs(calls[1][1] - 0.5) < 1e-9);assert.equal(calls[1][2], 2.3);
});

test('changing another oscillator parameter leaves sequenced pitch alone', () => {
  const voice = new IdealVCO(context, { frequency: 440, amplitude: 0.5, waveform: 'sawtooth' });
  voice.setFrequencyAt(330, 1.1);
  const { calls } = voice.inputs.frequency;
  calls.length = 0;
  voice.setParameters({ frequency: 440, amplitude: 0.2, waveform: 'sawtooth' });
  assert.deepEqual(calls, []);assert.equal(voice.settings.frequency, 440);
  voice.setParameters({ frequency: 500 });
  assert.equal(calls.at(-1)[0], 'target');
});

test('songs with a tempo change keep notes in order and inside their step', () => {
  const king = SONGS.find(song => song.id === 'king');
  const lengths = king.steps.slice(0, 4).map(step => step.end - step.start);
  assert.ok(lengths.every((length, i) => !i || length < lengths[i - 1]));
  for (const song of SONGS) for (const note of song.events.filter(event => event.type === 'note')) assert.ok(note.duration > 0 && note.time < song.duration);
});

test('pause suspends without ending playback, resume continues, and stop releases the clock', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const engine = new ChainEngine(), calls = [];
  engine.playing = true;
  engine.master = { gain: Object.assign(new Param(), { value: 1 }) };
  engine.context = { currentTime: 5, suspend: () => calls.push('suspend'), resume: async () => { calls.push('resume'); } };
  engine.pause();engine.pause();t.mock.timers.tick(100);
  assert.deepEqual(calls, ['suspend']);assert.equal(engine.playing, true);assert.equal(engine.paused, true);
  await engine.resume();
  assert.equal(engine.paused, false);assert.ok(engine.master.gain.calls.at(-1)[1] > 0);
  engine.pause();engine.stop();t.mock.timers.tick(100);
  assert.deepEqual(calls, ['suspend', 'resume', 'resume']);assert.equal(engine.playing, false);
});

test('Asturias alternates melody and pedal on every sixteenth', () => {
  const { piece } = SONGS.find(song => song.id === 'asturias');
  const times = piece.events.filter(note => ['melody', 'pedal'].includes(note.voice)).map(note => note.time);
  assert.equal(times.length, 50 * 12);
  assert.equal(new Set(times.map(time => time.toFixed(4))).size, times.length);
});
