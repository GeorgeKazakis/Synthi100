import test from 'node:test';
import assert from 'node:assert/strict';
import { OSCILLATORS, defaultSettings, normalizeSettings, validateChain, frequencyAtCV } from '../src/audio/catalog.js';
import { ChainEngine, MASTER_GAIN } from '../src/audio/chain-engine.js';

class Param {
  constructor(value = 0) { this.value = value; }
  cancelScheduledValues() {}
  cancelAndHoldAtTime() {}
  setValueAtTime(value) { this.value = value; }
  setTargetAtTime(value) { this.value = value; }
  linearRampToValueAtTime(value) { this.value = value; }
}
class Node {
  constructor() { this.connections = [];this.frequency = new Param();this.detune = new Param();this.gain = new Param();this.sample = 0;this.stopTimes = []; }
  connect(node) { this.connections.push(node);return node; }
  disconnect() { this.connections = []; }
  start() { this.started = true; }
  stop(time) { this.stopTimes.push(time); }
  getFloatTimeDomainData(array) { array.fill(this.sample); }
}
class Context {
  constructor() { this.currentTime = 1;this.state = 'suspended';this.sampleRate = 48000;this.destination = new Node();this.oscillators = []; }
  createOscillator() { const node = new Node();this.oscillators.push(node);return node; }
  createGain() { return new Node(); }
  createAnalyser() { return new Node(); }
  createWaveShaper() { return new Node(); }
  async resume() { this.state = 'running'; }
}

test('catalogue has the twelve distinct IDs, 6/3/3 families, and nominal ranges', () => {
  assert.deepEqual(OSCILLATORS.map(item => item.id), Array.from({ length: 12 }, (_, i) => i + 1));
  assert.equal(OSCILLATORS.filter(item => item.waveforms.includes('sine')).length, 6);
  assert.equal(OSCILLATORS.filter(item => item.max === 10000).length, 9);
  assert.equal(OSCILLATORS.filter(item => item.min === 0.025 && item.max === 500).length, 3);
  for (const id of [1, 6]) assert.deepEqual(OSCILLATORS[id - 1].waveforms, ['sine', 'sawtooth']);
  for (const id of [7, 9, 10, 12]) assert.deepEqual(OSCILLATORS[id - 1].waveforms, ['triangle', 'square']);
});

test('invalid waveform and non-finite/out-of-range parameters stay within that unit’s family', () => {
  assert.equal(normalizeSettings({ id: 1, frequency: 20000, waveform: 'square' }).frequency, 10000);
  assert.equal(normalizeSettings({ id: 1, waveform: 'triangle' }).waveform, 'sine');
  assert.equal(normalizeSettings({ id: 10, frequency: 0.001, waveform: 'sine', amplitude: 5, depth: -1 }).frequency, 0.025);
  const invalid = normalizeSettings({ id: 10, frequency: NaN, amplitude: Infinity, depth: Infinity });
  assert.equal(invalid.frequency, 0.5);assert.equal(invalid.amplitude, 1);assert.equal(invalid.depth, 2);
  assert.equal(normalizeSettings({ id: 12, frequency: 800, waveform: 'sawtooth' }).frequency, 500);
  assert.throws(() => normalizeSettings({ id: 13 }), RangeError);
});

test('chain validation rejects duplicates, unknown IDs, empty and oversized patches', () => {
  assert.throws(() => validateChain([]), RangeError);
  assert.throws(() => validateChain([defaultSettings(1), defaultSettings(1)]), RangeError);
  assert.throws(() => validateChain([{ id: 13 }]), RangeError);
  assert.throws(() => validateChain(Array(13).fill(defaultSettings(1))), RangeError);
  assert.equal(validateChain(OSCILLATORS.map(item => defaultSettings(item.id))).length, 12);
  assert.equal(frequencyAtCV(440, 12, -1), 220);assert.equal(frequencyAtCV(440, 12, 1), 880);
});

test('all twelve can form eleven CV links with only the final oscillator routed to the speaker path', async () => {
  const context = new Context();let creations = 0;
  const engine = new ChainEngine(() => { creations++;return context; });
  assert.equal(creations, 0);
  const chain = [10, 11, 12, 2, 3, 4, 5, 6, 7, 8, 9, 1].map(defaultSettings);
  chain[0].frequency = 0.025;chain[3].frequency = 10000;
  await engine.start(chain);
  assert.equal(creations, 1);assert.equal(context.oscillators.length, 12);assert.equal(engine.links.length, 11);
  assert.equal(engine.voices.get(10).oscillator.frequency.value, 0.025);
  assert.equal(engine.voices.get(2).oscillator.frequency.value, 10000);
  for (let i = 0; i < engine.links.length; i++) {
    const link = engine.links[i];
    assert.equal(link.source, chain[i].id);assert.equal(link.target, chain[i + 1].id);
    assert.deepEqual(engine.voices.get(link.source).output.connections, [link.limiter]);
    assert.deepEqual(link.gain.connections, [engine.voices.get(link.target).inputs.detune]);
    assert.deepEqual([...link.limiter.curve], [-1, 0, 1]);
  }
  assert.deepEqual(engine.voices.get(1).output.connections, [engine.analyser]);
  assert.deepEqual(engine.analyser.connections, [engine.master]);
  assert.deepEqual(engine.master.connections, [context.destination]);
  assert.equal(engine.master.gain.value, MASTER_GAIN);
  engine.stop();
});

test('bypass and zero depth stop pitch control while source amplitude remains meaningful', async () => {
  const engine = new ChainEngine(() => new Context());
  const source = { ...defaultSettings(10), depth: 12 }, target = defaultSettings(1);
  await engine.start([source, target]);
  engine.links[0].analyser.sample = 1;assert.equal(engine.readModulation().frequency, 880);
  engine.links[0].analyser.sample = -1;assert.equal(engine.readModulation().frequency, 220);
  engine.links[0].analyser.sample = 0.5;assert.ok(Math.abs(engine.readModulation().frequency - 440 * Math.sqrt(2)) < 1e-8);
  engine.update({ ...source, enabled: false });assert.equal(engine.readModulation().frequency, 440);
  engine.update({ ...source, depth: 0 });assert.equal(engine.readModulation().frequency, 440);
  engine.update({ ...source, amplitude: 0.25 });assert.equal(engine.voices.get(10).level.gain.value, 0.25);
  engine.stop();
});

test('stop schedules every source and disconnects the complete graph, and restart honours a new order', async () => {
  const context = new Context(), engine = new ChainEngine(() => context);
  await engine.start([11, 10, 1].map(defaultSettings));
  const voices = [...engine.voices.values()], links = [...engine.links];
  engine.stop();
  assert.equal(engine.playing, false);assert.equal(engine.voices.size, 0);assert.equal(engine.links.length, 0);
  assert.equal(engine.master.gain.value, 0);assert.equal(engine.readModulation(), null);
  for (const voice of voices) { assert.ok(Math.abs(voice.oscillator.stopTimes[0] - 1.03) < 1e-8);voice.oscillator.onended();assert.deepEqual(voice.output.connections, []); }
  for (const link of links) { assert.deepEqual(link.limiter.connections, []);assert.deepEqual(link.analyser.connections, []);assert.deepEqual(link.gain.connections, []); }
  await engine.start([1, 10].map(defaultSettings));
  assert.equal(engine.links[0].source, 1);assert.equal(engine.links[0].target, 10);
  assert.deepEqual(engine.voices.get(10).output.connections, [engine.analyser]);engine.stop();
});

test('Stop wins during resume, and rejected resumes do not create any sources', async () => {
  const context = new Context();let finish;
  context.resume = () => new Promise(resolve => { finish = () => { context.state = 'running';resolve(); }; });
  const engine = new ChainEngine(() => context);
  const pending = engine.start([1].map(defaultSettings));engine.stop();finish();
  assert.equal(await pending, false);assert.equal(context.oscillators.length, 0);
  context.resume = async () => { throw new Error('Denied'); };
  await assert.rejects(engine.start([defaultSettings(1)]), /Denied/);
  assert.equal(engine.playing, false);assert.equal(context.oscillators.length, 0);
});

test('browser suspension stops all oscillators and returning never autoplays', async () => {
  const context = new Context(), engine = new ChainEngine(() => context);
  await engine.start([10, 1].map(defaultSettings));
  context.state = 'suspended';context.onstatechange();
  assert.equal(engine.playing, false);assert.equal(engine.voices.size, 0);
  context.state = 'running';context.onstatechange();assert.equal(engine.playing, false);
});
