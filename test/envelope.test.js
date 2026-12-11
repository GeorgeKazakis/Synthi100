import test from 'node:test';
import assert from 'node:assert/strict';
import { EnvelopeExampleEngine, ENVELOPE_DEFAULTS, ENVELOPE_SOURCE, normalizeEnvelope, envelopeLevel, envelopeDuration, envelopeStage } from '../src/audio/envelope-example.js';
import { MASTER_GAIN } from '../src/audio/master-output.js';

class Param {
  constructor(value = 0) { this.value = value;this.events = []; }
  cancelScheduledValues(time) { this.events.push(['cancel', time]); }
  cancelAndHoldAtTime(time) { this.events.push(['hold', time]); }
  setValueAtTime(value, time) { this.value = value;this.events.push(['set', value, time]); }
  setTargetAtTime(value, time) { this.value = value;this.events.push(['target', value, time]); }
  linearRampToValueAtTime(value, time) { this.value = value;this.events.push(['ramp', value, time]); }
}
class Node {
  constructor() { this.connections = [];this.frequency = new Param();this.detune = new Param();this.gain = new Param();this.offset = new Param();this.stopTimes = [];this.sample = 0; }
  connect(node) { this.connections.push(node);return node; }
  disconnect() { this.connections = []; }
  start() { this.started = true; }
  stop(time) { this.stopTimes.push(time); }
  getFloatTimeDomainData(array) { array.fill(this.sample); }
}
class Context {
  constructor() { this.currentTime = 1;this.state = 'suspended';this.destination = new Node();this.oscillators = [];this.controls = []; }
  createOscillator() { const node = new Node();this.oscillators.push(node);return node; }
  createConstantSource() { const node = new Node();this.controls.push(node);return node; }
  createGain() { return new Node(); }
  createWaveShaper() { return new Node(); }
  createAnalyser() { return new Node(); }
  async resume() { this.state = 'running'; }
}

test('DAOD parameters are bounded and the model has silent, rising, held and falling stages', () => {
  assert.deepEqual(normalizeEnvelope(), ENVELOPE_DEFAULTS);
  const bounded = normalizeEnvelope({ delay: -1, attack: 0, on: 100, decay: NaN, manualGain: 4 });
  assert.equal(bounded.delay, 0);assert.equal(bounded.attack, 0.01);assert.equal(bounded.on, 2);assert.equal(bounded.decay, 0.8);assert.equal(bounded.manualGain, 1);
  const settings = { delay: 0.2, attack: 0.2, on: 0.4, decay: 0.4 };
  assert.equal(envelopeLevel(0.1, settings), 0);
  assert.ok(Math.abs(envelopeLevel(0.3, settings) - 0.5) < 1e-10);
  assert.equal(envelopeLevel(0.6, settings), 1);
  assert.ok(Math.abs(envelopeLevel(1, settings) - 0.5) < 1e-10);
  assert.equal(envelopeLevel(2, settings), 0);assert.ok(Math.abs(envelopeDuration(settings) - 1.2) < 1e-10);
  assert.match(envelopeStage(2, settings), /κλειστό/);
});

test('a fixed oscillator passes through a VCA whose zero intrinsic gain is driven only by the CV signal', async () => {
  const context = new Context();let created = 0;
  const engine = new EnvelopeExampleEngine(() => { created++;return context; });
  assert.equal(created, 0);await engine.start(ENVELOPE_DEFAULTS);
  const { voice, before, vca, after, control, cv } = engine.graph;
  assert.deepEqual(voice.settings, ENVELOPE_SOURCE);
  assert.deepEqual(voice.output.connections, [before]);assert.deepEqual(before.connections, [vca]);assert.deepEqual(vca.connections, [after]);
  assert.deepEqual(after.connections, [engine.master]);
  const [volumeStage] = engine.master.connections;
  const [limiter] = volumeStage.connections;
  assert.deepEqual(limiter.connections, [context.destination]);
  assert.equal(vca.gain.value, 0);assert.deepEqual(control.connections, [cv]);assert.deepEqual(cv.connections, [vca.gain]);
  assert.equal(control.started, true);assert.equal(engine.master.gain.value, MASTER_GAIN);
  cv.sample = 0.5;assert.equal(engine.readControl().level, 0.5);
  const ramps = control.offset.events.filter(e => e[0] === 'ramp');
  assert.deepEqual(ramps, [['ramp', 0, 1], ['ramp', 1, 1.15], ['ramp', 0, 2.45]]);
  engine.stop();
});

test('retrigger cancels old events, resets smoothly, and starts a fresh single envelope', async () => {
  const context = new Context(), engine = new EnvelopeExampleEngine(() => context);
  await engine.start({ ...ENVELOPE_DEFAULTS, attack: 1 });
  const param = engine.graph.control.offset;context.currentTime = 1.5;param.events = [];
  engine.trigger();
  assert.deepEqual(param.events.slice(0, 3), [['cancel', 1.5], ['set', 0.5, 1.5], ['ramp', 0, 1.505]]);
  assert.equal(engine.note.start, 1.505);assert.equal(context.oscillators.length, 1);
  engine.stop();
});

test('manual VCA gain can change without altering source frequency or amplitude', async () => {
  const engine = new EnvelopeExampleEngine(() => new Context());
  await engine.start({ ...ENVELOPE_DEFAULTS, enabled: false, manualGain: 0.25 });
  assert.equal(engine.note, null);assert.equal(engine.graph.control.offset.value, 0.25);
  engine.update({ manualGain: 0 });assert.equal(engine.graph.control.offset.value, 0);
  assert.equal(engine.graph.voice.oscillator.frequency.value, 440);assert.equal(engine.graph.voice.level.gain.value, 0.25);
  engine.stop();
});

test('Stop fades and disposes both audio and CV sources, and wins over an unfinished resume', async () => {
  const context = new Context(), engine = new EnvelopeExampleEngine(() => context);
  await engine.start(ENVELOPE_DEFAULTS);const graph = engine.graph;
  engine.stop();assert.equal(engine.playing, false);assert.equal(engine.graph, null);assert.equal(engine.master.gain.value, 0);
  assert.equal(graph.voice.oscillator.stopTimes[0], 1.03);assert.equal(graph.control.stopTimes[0], 1.03);
  graph.voice.oscillator.onended();
  for (const node of [graph.voice.output, graph.before, graph.after, graph.vca, graph.control, graph.cv]) assert.deepEqual(node.connections, []);
  let finish;context.resume = () => new Promise(resolve => { finish = resolve; });
  const pending = engine.start(ENVELOPE_DEFAULTS);engine.stop();finish();assert.equal(await pending, false);
  assert.equal(context.oscillators.length, 1);
  context.resume = async () => { throw new Error('Denied'); };
  await assert.rejects(engine.start(ENVELOPE_DEFAULTS), /Denied/);assert.equal(engine.graph, null);
});

test('suspension closes both sources and resuming never starts audio automatically', async () => {
  const context = new Context(), engine = new EnvelopeExampleEngine(() => context);
  await engine.start(ENVELOPE_DEFAULTS);context.state = 'suspended';context.onstatechange();
  assert.equal(engine.playing, false);assert.equal(engine.readControl(), null);
  context.state = 'running';context.onstatechange();assert.equal(engine.playing, false);
});
