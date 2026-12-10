import test from 'node:test';
import assert from 'node:assert/strict';
import { AudioEngine, IdealVCO, DEFAULTS, MASTER_GAIN, idealSample, WAVEFORMS } from '../src/audio/vco.js';

class Param {
  constructor(value = 0) { this.value = value; this.events = []; }
  cancelScheduledValues(time) { this.events.push(['cancel', time]); }
  cancelAndHoldAtTime(time) { this.events.push(['hold', time]); }
  setValueAtTime(value, time) { this.value = value; this.events.push(['set', value, time]); }
  setTargetAtTime(value, time, duration) { this.value = value; this.events.push(['target', value, time, duration]); }
  linearRampToValueAtTime(value, time) { this.value = value; this.events.push(['ramp', value, time]); }
}
class Node {
  constructor() { this.connections = []; this.gain = new Param(); this.frequency = new Param(); this.stopTimes = []; }
  connect(node) { this.connections.push(node); return node; }
  disconnect() { this.connections = []; }
  start() { this.started = true; }
  stop(time) { this.stopTimes.push(time); }
}
class Context {
  constructor() { this.currentTime = 1; this.state = 'suspended'; this.destination = new Node(); this.oscillators = []; this.sampleRate = 48000; }
  createOscillator() { const node = new Node(); this.oscillators.push(node); return node; }
  createGain() { return new Node(); }
  createAnalyser() { return new Node(); }
  async resume() { this.state = 'running'; }
}

test('all previews are periodic and stay within the normalized range', () => {
  for (const shape of WAVEFORMS) {
    for (let i = 0; i < 1000; i++) {
      const phase = i / 1000;
      assert.ok(Math.abs(idealSample(phase, shape)) <= 1);
      assert.ok(Math.abs(idealSample(phase, shape) - idealSample(phase + 2, shape)) < 1e-10);
    }
  }
  assert.ok(Math.abs(idealSample(0.25, 'sine') - 1) < 1e-10);
});

test('VCO exposes usable audio ports, bounds parameters, and rejects invalid values', () => {
  const context = new Context();
  const voice = new IdealVCO(context);
  assert.equal(voice.output, voice.level);
  assert.equal(voice.inputs.frequency, voice.oscillator.frequency);
  assert.deepEqual(voice.oscillator.connections, [voice.level]);
  assert.equal(voice.oscillator.started, true);
  voice.setParameters({ frequency: 1e9, amplitude: 6, waveform: 'square' });
  assert.deepEqual(voice.settings, { frequency: 2000, amplitude: 1, waveform: 'square' });
  voice.setParameters({ frequency: -1, amplitude: -5 });
  assert.equal(voice.settings.frequency, 20);
  assert.equal(voice.settings.amplitude, 0);
  voice.setParameters({ frequency: NaN, amplitude: Infinity, waveform: 'invalid' });
  assert.deepEqual(voice.settings, { frequency: 20, amplitude: 0, waveform: 'square' });
  assert.equal(voice.oscillator.frequency.events.at(-1)[0], 'target');
  voice.dispose(); voice.dispose();
  assert.equal(voice.oscillator.stopTimes.length, 1);
});

test('no context exists before explicit start; output is attenuated and smoothly stopped', async () => {
  const context = new Context();
  let created = 0;
  const engine = new AudioEngine(() => { created++; return context; });
  assert.equal(created, 0);
  assert.equal(engine.context, null);
  await engine.start(DEFAULTS);
  assert.equal(created, 1);
  assert.equal(engine.playing, true);
  assert.deepEqual(engine.voice.output.connections, [engine.analyser]);
  assert.deepEqual(engine.analyser.connections, [engine.master]);
  assert.deepEqual(engine.master.connections, [context.destination]);
  assert.equal(engine.master.gain.value, MASTER_GAIN);
  assert.equal(MASTER_GAIN, 0.18);
  engine.stop();
  assert.equal(engine.playing, false);
  assert.equal(engine.voice, null);
  assert.equal(engine.master.gain.value, 0);
  assert.ok(Math.abs(context.oscillators[0].stopTimes[0] - (context.currentTime + 0.03)) < 1e-10);
  context.oscillators[0].onended();
  assert.deepEqual(context.oscillators[0].connections, []);
  await engine.start({ ...DEFAULTS, waveform: 'triangle' });
  assert.equal(created, 1);
  assert.equal(engine.playing, true);
  assert.equal(context.oscillators.length, 2);
  assert.equal(engine.voice.oscillator.type, 'triangle');
  engine.stop();
});

test('Stop wins if the browser is still resuming audio', async () => {
  const context = new Context();
  let finishResume;
  context.resume = () => new Promise(resolve => { finishResume = () => { context.state = 'running'; resolve(); }; });
  const engine = new AudioEngine(() => context);
  const starting = engine.start(DEFAULTS);
  engine.stop();
  finishResume();
  assert.equal(await starting, false);
  assert.equal(engine.playing, false);
  assert.equal(context.oscillators.length, 0);
  assert.equal(engine.master.gain.value, 0);
});

test('overlapping starts produce only the latest requested voice', async () => {
  const context = new Context();
  const resolvers = [];
  context.resume = () => new Promise(resolve => resolvers.push(() => { context.state = 'running'; resolve(); }));
  const engine = new AudioEngine(() => context);
  const first = engine.start(DEFAULTS);
  const second = engine.start({ ...DEFAULTS, frequency: 880 });
  resolvers[0](); resolvers[1]();
  assert.equal(await first, false);
  assert.equal(await second, true);
  assert.equal(context.oscillators.length, 1);
  assert.equal(engine.voice.settings.frequency, 880);
  engine.stop();
});

test('browser suspension stops playback and requires a fresh Start', async () => {
  const context = new Context();
  const engine = new AudioEngine(() => context);
  await engine.start(DEFAULTS);
  context.state = 'suspended'; context.onstatechange();
  assert.equal(engine.playing, false);
  assert.equal(engine.master.gain.value, 0);
  context.state = 'running'; context.onstatechange();
  assert.equal(engine.playing, false);
});

test('a rejected resume leaves the output silent', async () => {
  const context = new Context();
  context.resume = async () => { throw new Error('Playback denied'); };
  const engine = new AudioEngine(() => context);
  await assert.rejects(engine.start(DEFAULTS), /Playback denied/);
  assert.equal(engine.playing, false);
  assert.equal(engine.voice, null);
  assert.equal(engine.master.gain.value, 0);
});
