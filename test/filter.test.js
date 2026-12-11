import test from 'node:test';
import assert from 'node:assert/strict';
import { FilterExampleEngine, FILTER_DEFAULTS, FILTER_SOURCE, normalizeFilter, resonanceToQ } from '../src/audio/filter-example.js';

class Param {
  constructor(value = 0) { this.value = value; }
  cancelScheduledValues() {}
  cancelAndHoldAtTime() {}
  setValueAtTime(value) { this.value = value; }
  setTargetAtTime(value) { this.value = value; }
  linearRampToValueAtTime(value) { this.value = value; }
}
class Node {
  constructor() { this.connections = [];this.frequency = new Param();this.detune = new Param();this.Q = new Param();this.gain = new Param();this.stopTimes = []; }
  connect(node) { this.connections.push(node);return node; }
  disconnect() { this.connections = []; }
  start() {}
  stop(time) { this.stopTimes.push(time); }
}
class Context {
  constructor() { this.currentTime = 1;this.state = 'suspended';this.destination = new Node();this.oscillators = []; }
  createOscillator() { const node = new Node();this.oscillators.push(node);return node; }
  createGain() { return new Node(); }
  createWaveShaper() { return new Node(); }
  createAnalyser() { return new Node(); }
  createBiquadFilter() { return new Node(); }
  async resume() { this.state = 'running'; }
}

test('filter settings stay bounded and resonance mapping has a flat baseline and a limited peak', () => {
  assert.deepEqual(normalizeFilter({}), FILTER_DEFAULTS);
  assert.deepEqual(normalizeFilter({ cutoff: -1, resonance: 200, enabled: false }), { cutoff: 50, resonance: 100, enabled: false });
  assert.equal(normalizeFilter({ cutoff: Infinity }).cutoff, 5000);
  assert.equal(normalizeFilter({ cutoff: 1e9 }).cutoff, 12000);
  assert.ok(Math.abs(10 ** (resonanceToQ(0) / 20) - Math.SQRT1_2) < 1e-10);
  assert.ok(resonanceToQ(100) < 12);
});

test('the source is fixed while wet/dry switching changes only the filter path', async () => {
  const context = new Context();let created = 0;
  const engine = new FilterExampleEngine(() => { created++;return context; });
  assert.equal(created, 0);await engine.start(FILTER_DEFAULTS);
  const { voice, before, filter, dry, wet } = engine.graph;
  assert.equal(context.oscillators.length, 1);
  assert.deepEqual(voice.settings, FILTER_SOURCE);
  assert.equal(filter.type, 'lowpass');assert.equal(filter.frequency.value, 5000);
  assert.deepEqual(voice.output.connections, [before]);
  assert.deepEqual(before.connections, [dry, filter]);
  assert.deepEqual(filter.connections, [wet]);
  assert.deepEqual(dry.connections, [engine.after]);assert.deepEqual(wet.connections, [engine.after]);
  assert.equal(dry.gain.value, 0);assert.equal(wet.gain.value, 1);
  engine.update({ enabled: false, cutoff: 700, resonance: 40 });
  assert.equal(dry.gain.value, 1);assert.equal(wet.gain.value, 0);
  assert.equal(filter.frequency.value, 700);
  assert.equal(voice.oscillator.frequency.value, 440);assert.equal(voice.level.gain.value, 0.25);
  engine.update({ enabled: true });assert.equal(wet.gain.value, 1);assert.equal(dry.gain.value, 0);
  engine.stop();
});

test('stopping fades the output, ends the oscillator and disconnects the entire filter graph', async () => {
  const context = new Context(), engine = new FilterExampleEngine(() => context);
  await engine.start(FILTER_DEFAULTS);const graph = engine.graph;
  engine.stop();assert.equal(engine.playing, false);assert.equal(engine.graph, null);assert.equal(engine.master.gain.value, 0);
  assert.equal(graph.voice.oscillator.stopTimes[0], 1.03);graph.voice.oscillator.onended();
  for (const node of [graph.voice.output, graph.before, graph.filter, graph.dry, graph.wet]) assert.deepEqual(node.connections, []);
  await engine.start({ cutoff: 700, resonance: 0, enabled: true });assert.equal(engine.graph.filter.frequency.value, 700);engine.stop();
});

test('Stop wins during audio resume and suspension never restarts sound', async () => {
  const context = new Context();let finish;
  context.resume = () => new Promise(resolve => { finish = () => { context.state = 'running';resolve(); }; });
  const engine = new FilterExampleEngine(() => context);
  const pending = engine.start(FILTER_DEFAULTS);engine.stop();finish();
  assert.equal(await pending, false);assert.equal(context.oscillators.length, 0);
  context.resume = async () => { context.state = 'running'; };
  await engine.start(FILTER_DEFAULTS);context.state = 'suspended';context.onstatechange();
  assert.equal(engine.playing, false);context.state = 'running';context.onstatechange();assert.equal(engine.playing, false);
});
