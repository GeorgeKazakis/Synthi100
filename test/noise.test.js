import test from 'node:test';
import assert from 'node:assert/strict';
import { createWhiteNoiseBuffer, NOISE_BUFFER_SECONDS } from '../src/audio/noise.js';
import { NoiseExampleEngine, NOISE_DEFAULTS, NOISE_PRESETS, normalizeNoise } from '../src/audio/noise-example.js';

function seeded(seed = 123) { return () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;return seed / 4294967296; }; }
class Param {
  constructor(value = 0) { this.value = value; }
  cancelScheduledValues() {}
  cancelAndHoldAtTime() {}
  setValueAtTime(value) { this.value = value; }
  setTargetAtTime(value) { this.value = value; }
  linearRampToValueAtTime(value) { this.value = value; }
}
class Node {
  constructor() { this.connections = [];this.frequency = new Param();this.detune = new Param();this.Q = new Param();this.gain = new Param();this.offset = new Param();this.sample = 0;this.stopTimes = []; }
  connect(node) { this.connections.push(node);return node; }
  disconnect() { this.connections = []; }
  start() { this.started = true; }
  stop(time) { this.stopTimes.push(time); }
  getFloatTimeDomainData(array) { array.fill(this.sample); }
}
class Context {
  constructor() { this.sampleRate = 48000;this.currentTime = 1;this.state = 'suspended';this.destination = new Node();this.sources = []; }
  createGain() { return new Node(); }
  createAnalyser() { return new Node(); }
  createBiquadFilter() { return new Node(); }
  createConstantSource() { return new Node(); }
  createBufferSource() { const node = new Node();this.sources.push(node);return node; }
  createBuffer(numberOfChannels, length, sampleRate) { const data = new Float32Array(length);return { numberOfChannels, length, sampleRate, getChannelData: () => data }; }
  async resume() { this.state = 'running'; }
}

test('noise controls normalize to bounded independent filter and envelope settings', () => {
  assert.deepEqual(normalizeNoise(), NOISE_DEFAULTS);
  const invalid = normalizeNoise({ type: 'square', cutoff: Infinity, resonance: -1, attack: NaN, filterEnabled: false, envelopeEnabled: false });
  assert.equal(invalid.type, 'lowpass');assert.equal(invalid.cutoff, 1200);assert.equal(invalid.resonance, 0);assert.equal(invalid.attack, 1.2);
  assert.equal(invalid.filterEnabled, false);assert.equal(invalid.envelopeEnabled, false);
  assert.equal(normalizeNoise({ cutoff: 100000, attack: -1, decay: 100 }).cutoff, 12000);
  assert.equal(normalizeNoise({ attack: -1 }).attack, 0.01);assert.equal(normalizeNoise({ decay: 100 }).decay, 3);
  assert.equal(NOISE_PRESETS.hit.type, 'highpass');assert.equal(NOISE_PRESETS.hit.decay, 0.2);
});

test('white-noise buffer contains bounded zero-mean uncorrelated samples at the context sample rate', () => {
  const context = new Context(), buffer = createWhiteNoiseBuffer(context, seeded());
  assert.equal(buffer.length, context.sampleRate * NOISE_BUFFER_SECONDS);assert.equal(buffer.numberOfChannels, 1);
  const data = buffer.getChannelData(0);let sum = 0, squares = 0, adjacent = 0;
  for (let i = 0; i < data.length; i++) { assert.ok(Number.isFinite(data[i]) && Math.abs(data[i]) <= 1);sum += data[i];squares += data[i] ** 2;if (i) adjacent += data[i] * data[i - 1]; }
  assert.ok(Math.abs(sum / data.length) < 0.005);assert.ok(Math.abs(squares / data.length - 1 / 3) < 0.005);assert.ok(Math.abs(adjacent / (data.length - 1)) < 0.005);
});

test('noise flows through filter then CV-driven VCA, and retrigger preserves its running source', async () => {
  const context = new Context();let creations = 0;
  const engine = new NoiseExampleEngine(() => { creations++;return context; }, seeded());
  assert.equal(creations, 0);await engine.start(NOISE_DEFAULTS);
  const { noise, raw, filtered, filter, vca, after, envelope } = engine.graph;
  assert.equal(noise.source.loop, true);assert.equal(noise.output.gain.value, 0.25);assert.equal(engine.master.gain.value, 0.18);
  assert.deepEqual(noise.output.connections, [raw]);assert.deepEqual(raw.connections, [filter.input]);assert.deepEqual(filter.output.connections, [filtered]);
  assert.deepEqual(filtered.connections, [vca.input]);assert.deepEqual(vca.output.connections, [after]);assert.deepEqual(after.connections, [engine.master]);
  assert.deepEqual(envelope.output.connections, [vca.control]);assert.deepEqual(vca.control.connections, [vca.inputs.gain]);assert.equal(vca.inputs.gain.value, 0);
  assert.equal(filter.settings.cutoff, 1200);const note = engine.note, buffer = noise.source.buffer;
  envelope.output.sample = 0.4;assert.ok(Math.abs(engine.readControl().level - 0.4) < 1e-6);
  engine.trigger();assert.notEqual(engine.note, note);assert.equal(noise.source.buffer, buffer);assert.equal(context.sources.length, 1);
  engine.stop();noise.source.onended();
  for (const node of [noise.source, noise.output, raw, filtered, filter.output, vca.output, vca.control, after, envelope.source, envelope.output]) assert.deepEqual(node.connections, []);
  assert.equal(noise.source.stopTimes[0], 1.03);assert.equal(envelope.source.stopTimes[0], 1.03);assert.equal(engine.readControl(), null);
});

test('filter bypass and continuous VCA mode remain independent, and restart honours a new patch', async () => {
  const context = new Context(), engine = new NoiseExampleEngine(() => context, seeded());
  await engine.start({ ...NOISE_PRESETS.hit, envelopeEnabled: false, filterEnabled: false });
  const first = engine.graph;assert.equal(first.filter.filter.type, 'highpass');assert.equal(first.filter.dry.gain.value, 1);assert.equal(first.filter.wet.gain.value, 0);
  assert.equal(first.vca.control, null);assert.equal(first.vca.inputs.gain.value, 1);assert.equal(engine.note, null);assert.equal(engine.readControl().level, 1);
  engine.trigger();assert.equal(engine.note, null);engine.stop();first.noise.source.onended();
  await engine.start(NOISE_DEFAULTS);assert.ok(engine.note);assert.equal(engine.graph.filter.filter.type, 'lowpass');assert.notEqual(engine.graph.noise.source.buffer, first.noise.source.buffer);engine.stop();
});

test('Stop wins during resume, failed resumes create no noise, and suspension never autoplays', async () => {
  const context = new Context();let finish;
  context.resume = () => new Promise(resolve => { finish = () => { context.state = 'running';resolve(); }; });
  const engine = new NoiseExampleEngine(() => context, seeded());
  const pending = engine.start(NOISE_DEFAULTS);engine.stop();finish();assert.equal(await pending, false);assert.equal(context.sources.length, 0);
  context.resume = async () => { throw new Error('Denied'); };
  await assert.rejects(engine.start(NOISE_DEFAULTS), /Denied/);assert.equal(context.sources.length, 0);
  context.resume = async () => { context.state = 'running'; };await engine.start(NOISE_DEFAULTS);
  context.state = 'suspended';context.onstatechange();assert.equal(engine.playing, false);assert.equal(engine.graph, null);
  context.state = 'running';context.onstatechange();assert.equal(engine.playing, false);
});
