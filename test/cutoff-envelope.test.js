import test from 'node:test';
import assert from 'node:assert/strict';
import { CutoffEnvelopeEngine, CUTOFF_ENV_SOURCE, CUTOFF_ENV_DEFAULTS, normalizeCutoffEnvelope, cutoffAtCV } from '../src/audio/cutoff-envelope-example.js';
import { MASTER_GAIN } from '../src/audio/master-output.js';

class Param {
  constructor(value = 0) { this.value = value; }
  cancelScheduledValues() {}
  cancelAndHoldAtTime() {}
  setValueAtTime(value) { this.value = value; }
  setTargetAtTime(value) { this.value = value; }
  linearRampToValueAtTime(value) { this.value = value; }
}
class Node {
  constructor() { this.connections = [];this.frequency = new Param();this.detune = new Param();this.Q = new Param();this.gain = new Param();this.offset = new Param();this.stopTimes = [];this.sample = 0; }
  connect(node) { this.connections.push(node);return node; }
  disconnect() { this.connections = []; }
  start() { this.started = true; }
  stop(time) { this.stopTimes.push(time); }
  getFloatTimeDomainData(array) { array.fill(this.sample); }
}
class Context {
  constructor() { this.currentTime = 1;this.state = 'suspended';this.sampleRate = 48000;this.destination = new Node();this.oscillators = []; }
  createOscillator() { const node = new Node();this.oscillators.push(node);return node; }
  createConstantSource() { return new Node(); }
  createGain() { return new Node(); }
  createWaveShaper() { return new Node(); }
  createAnalyser() { return new Node(); }
  createBiquadFilter() { return new Node(); }
  async resume() { this.state = 'running'; }
}

test('cutoff endpoints and times stay bounded, with peak at or above base and logarithmic CV mapping', () => {
  assert.deepEqual(normalizeCutoffEnvelope(), CUTOFF_ENV_DEFAULTS);
  assert.equal(normalizeCutoffEnvelope({ base: 4000, peak: 100 }).peak, 4000);
  assert.equal(normalizeCutoffEnvelope({ base: 1e6, peak: -1 }).base, 12000);
  assert.equal(normalizeCutoffEnvelope({ base: 0, peak: Infinity, attack: 0 }).base, 50);
  assert.equal(normalizeCutoffEnvelope({ attack: NaN }).attack, 0.25);
  assert.equal(cutoffAtCV(500, 5000, 0), 500);assert.equal(cutoffAtCV(500, 5000, 1), 5000);
  assert.ok(Math.abs(cutoffAtCV(500, 5000, 0.5) - Math.sqrt(500 * 5000)) < 1e-8);
});

test('envelope CV drives only filter detune while oscillator frequency and amplitude remain fixed', async () => {
  let created = 0;const engine = new CutoffEnvelopeEngine(() => { created++;return new Context(); });
  assert.equal(created, 0);await engine.start(CUTOFF_ENV_DEFAULTS);
  const { voice, before, after, filter, envelope, depth } = engine.graph;
  assert.deepEqual(voice.settings, CUTOFF_ENV_SOURCE);
  assert.deepEqual(voice.output.connections, [before]);assert.deepEqual(before.connections, [filter.input]);
  assert.deepEqual(filter.output.connections, [after]);assert.deepEqual(after.connections, [engine.master]);
  assert.deepEqual(envelope.output.connections, [depth]);assert.deepEqual(depth.connections, [filter.inputs.detune]);
  assert.equal(filter.filter.type, 'lowpass');assert.equal(filter.inputs.cutoff.value, 500);
  assert.ok(Math.abs(depth.gain.value - 1200 * Math.log2(10)) < 1e-8);assert.equal(engine.master.gain.value, MASTER_GAIN);
  envelope.output.sample = 0.5;assert.ok(Math.abs(engine.readControl().cutoff - Math.sqrt(500 * 5000)) < 1e-3);
  const first = engine.note;engine.context.currentTime = 1.1;engine.trigger();assert.notEqual(engine.note, first);
  assert.equal(voice.oscillator.frequency.value, 440);assert.equal(voice.level.gain.value, 0.25);engine.stop();
});

test('disabled envelope leaves the filter active at its base cutoff and does not trigger a cycle', async () => {
  const engine = new CutoffEnvelopeEngine(() => new Context());
  await engine.start({ ...CUTOFF_ENV_DEFAULTS, enabled: false });
  assert.equal(engine.note, null);assert.equal(engine.readControl().cutoff, 500);assert.equal(engine.readControl().settings.enabled, false);
  assert.equal(engine.graph.filter.settings.enabled, true);assert.equal(engine.graph.envelope.source.offset.value, 0);
  engine.trigger();assert.equal(engine.note, null);engine.stop();
});

test('Stop fades and disposes audio, filter and envelope nodes, and restart honours new endpoints', async () => {
  const engine = new CutoffEnvelopeEngine(() => new Context());await engine.start(CUTOFF_ENV_DEFAULTS);
  const graph = engine.graph;engine.stop();assert.equal(engine.graph, null);assert.equal(engine.master.gain.value, 0);
  assert.equal(graph.voice.oscillator.stopTimes[0], 1.03);assert.equal(graph.envelope.source.stopTimes[0], 1.03);
  graph.voice.oscillator.onended();
  for (const node of [graph.voice.output, graph.before, graph.after, graph.filter.input, graph.filter.filter, graph.filter.output, graph.depth, graph.envelope.source, graph.envelope.output]) assert.deepEqual(node.connections, []);
  await engine.start({ ...CUTOFF_ENV_DEFAULTS, base: 1000, peak: 1000 });assert.equal(engine.graph.depth.gain.value, 0);engine.stop();
});

test('Stop wins during resume, failed resumes create no sources, and suspension never autoplays', async () => {
  const context = new Context(), engine = new CutoffEnvelopeEngine(() => context);let finish;
  context.resume = () => new Promise(resolve => { finish = resolve; });
  const pending = engine.start(CUTOFF_ENV_DEFAULTS);engine.stop();finish();assert.equal(await pending, false);assert.equal(context.oscillators.length, 0);
  context.resume = async () => { throw new Error('Denied'); };await assert.rejects(engine.start(CUTOFF_ENV_DEFAULTS), /Denied/);
  assert.equal(context.oscillators.length, 0);
  context.resume = async () => { context.state = 'running'; };await engine.start(CUTOFF_ENV_DEFAULTS);
  context.state = 'suspended';context.onstatechange();assert.equal(engine.playing, false);
  context.state = 'running';context.onstatechange();assert.equal(engine.playing, false);
});
