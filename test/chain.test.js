import test from 'node:test';
import assert from 'node:assert/strict';
import { OSCILLATORS, FILTERS, VCAS, ENVELOPES, NOISE_SOURCES, CHAIN_MODULES, MODULES, defaultSettings, normalizeSettings, validateChain, frequencyAtCV, defaultModuleSettings, normalizeModuleSettings } from '../src/audio/catalog.js';
import { ChainEngine, MASTER_GAIN } from '../src/audio/chain-engine.js';
import { OUTPUT, presetPins, signalPath, togglePin, validatePins } from '../src/audio/patch.js';
import { resonanceGain } from '../src/audio/filter.js';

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
  constructor() { this.currentTime = 1;this.state = 'suspended';this.sampleRate = 48000;this.destination = new Node();this.oscillators = []; }
  createOscillator() { const node = new Node();this.oscillators.push(node);return node; }
  createGain() { return new Node(); }
  createAnalyser() { return new Node(); }
  createWaveShaper() { return new Node(); }
  createBiquadFilter() { return new Node(); }
  createConstantSource() { return new Node(); }
  createBufferSource() { return new Node(); }
  createBuffer(channels, length) {
    const data = new Float32Array(length);
    return { getChannelData: () => data };
  }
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
  const [volumeStage] = engine.master.connections;
  const [limiter] = volumeStage.connections;
  assert.deepEqual(limiter.connections, [context.destination]);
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

test('eight fixed filter types have independent bounded settings and require an upstream source', () => {
  assert.equal(FILTERS.length, 8);
  assert.equal(FILTERS.filter(item => item.type === 'lowpass').length, 4);
  assert.equal(FILTERS.filter(item => item.type === 'highpass').length, 4);
  assert.equal(new Set(MODULES.map(item => item.id)).size, 35);
  assert.deepEqual(normalizeModuleSettings({ id: 'hp4', cutoff: Infinity, resonance: -1 }), { id: 'hp4', cutoff: 200, resonance: 0, enabled: true, envelope: null, envelopePeak: 2000 });
  assert.equal(normalizeModuleSettings({ id: 'lp1', cutoff: 0, resonance: 200 }).cutoff, 5);
  assert.equal(normalizeModuleSettings({ id: 'lp1', cutoff: 1e6, resonance: 200 }).resonance, 100);
  assert.throws(() => validateChain([defaultModuleSettings('lp1')]), /oscillator/);
  assert.throws(() => validateChain([1, 'lp1', 'lp1'].map(defaultModuleSettings)), /μία φορά/);
});

test('filters between oscillators process CV; filters after the last oscillator process audio', async () => {
  const engine = new ChainEngine(() => new Context());
  await engine.start([10, 'lp1', 'hp1', 1, 'lp2', 'hp2'].map(defaultModuleSettings));
  const [cvLP, cvHP, audioLP, audioHP] = ['lp1', 'hp1', 'lp2', 'hp2'].map(id => engine.filters.get(id));
  assert.equal(engine.links.length, 1);
  assert.deepEqual(engine.links[0].filters, ['lp1', 'hp1']);
  assert.deepEqual(engine.voices.get(10).output.connections, [cvLP.input]);
  assert.deepEqual(cvLP.output.connections, [cvHP.input]);
  assert.deepEqual(cvHP.output.connections, [engine.links[0].limiter]);
  assert.deepEqual(engine.links[0].gain.connections, [engine.voices.get(1).inputs.detune]);
  assert.deepEqual(engine.voices.get(1).output.connections, [audioLP.input]);
  assert.deepEqual(audioLP.output.connections, [audioHP.input]);
  assert.deepEqual(audioHP.output.connections, [engine.analyser]);
  assert.equal(engine.readModulation().frequency, 440);
  assert.equal(cvLP.filter.type, 'lowpass');assert.equal(cvHP.filter.type, 'highpass');
  engine.update({ id: 'lp1', cutoff: 700, resonance: 100, enabled: false });
  assert.equal(cvLP.filter.frequency.value, 700);assert.equal(cvLP.dry.gain.value, 1);assert.equal(cvLP.wet.gain.value, 0);
  assert.equal(audioLP.filter.frequency.value, 5000);
  engine.update({ id: 'lp1', cutoff: 800, resonance: 100, enabled: true });
  assert.equal(cvLP.dry.gain.value, 0);assert.equal(cvLP.wet.gain.value, resonanceGain(100));
  assert.ok(cvLP.wet.gain.value < 0.26);
  const voices = [...engine.voices.values()], filters = [...engine.filters.values()];
  engine.stop();assert.equal(engine.filters.size, 0);
  for (const voice of voices) voice.oscillator.onended();
  for (const filter of filters) for (const node of [filter.input, filter.output, filter.filter, filter.dry, filter.wet]) assert.deepEqual(node.connections, []);
});

test('all twenty unique modules can coexist without creating extra CV links for filters', async () => {
  const engine = new ChainEngine(() => new Context());
  await engine.start([...OSCILLATORS, ...FILTERS].map(spec => defaultModuleSettings(spec.id)));
  assert.equal(engine.voices.size, 12);assert.equal(engine.filters.size, 8);assert.equal(engine.links.length, 11);
  assert.deepEqual(engine.voices.get(12).output.connections, [engine.filters.get('lp1').input]);
  assert.deepEqual(engine.filters.get('hp4').output.connections, [engine.analyser]);
  assert.equal(engine.readModulation().frequency, 5);engine.stop();
});

test('eight VCA and three envelopes use separate signal and control connections across all 35 modules', async () => {
  assert.equal(VCAS.length, 8);assert.equal(ENVELOPES.length, 3);assert.equal(CHAIN_MODULES.length, 32);
  assert.throws(() => validateChain([defaultModuleSettings('env1')]), /ξεχωριστές/);
  assert.throws(() => validateChain([defaultModuleSettings('vca1')]), /oscillator/);
  const context = new Context(), engine = new ChainEngine(() => context);
  const chain = CHAIN_MODULES.map(spec => ({ ...defaultModuleSettings(spec.id), ...(spec.id.startsWith?.('vca') ? { envelope: `env${(Number(spec.id.slice(3)) - 1) % 3 + 1}` } : {}) }));
  await engine.start(chain, ENVELOPES.map(spec => defaultModuleSettings(spec.id)));
  assert.equal(engine.voices.size, 12);assert.equal(engine.filters.size, 8);assert.equal(engine.vcas.size, 8);assert.equal(engine.envelopes.size, 3);
  assert.equal(engine.links.length, 11);
  assert.deepEqual(engine.filters.get('hp4').output.connections, [engine.vcas.get('vca1').input]);
  assert.deepEqual(engine.vcas.get('vca8').output.connections, [engine.ring.module.input]);
  const octaveBank = engine.octaveBanks.get('octave-bank');
  assert.deepEqual(engine.ring.module.output.connections, [octaveBank.input]);
  assert.deepEqual(octaveBank.output.connections, [engine.mixNodes.at(-1)]);
  assert.deepEqual(engine.mixNodes.at(-1).connections, [engine.analyser]);
  for (const [id, vca] of engine.vcas) {
    assert.equal(vca.output.gain.value, 0);
    assert.deepEqual(vca.control.connections, [vca.inputs.gain]);
    assert.ok(engine.envelopes.get(vca.settings.envelope).output.connections.includes(vca.control));
  }
  const sources = [...engine.envelopes.values()], processors = [...engine.vcas.values()], voices = [...engine.voices.values()];
  const noises = [...engine.noises.values()], mixNodes = engine.mixNodes;
  assert.ok(sources.every(source => source.note));
  engine.stop();assert.equal(engine.envelopes.size, 0);assert.equal(engine.vcas.size, 0);
  for (const source of sources) assert.ok(Math.abs(source.source.stopTimes[0] - 1.03) < 1e-8);
  for (const voice of voices) voice.oscillator.onended();
  for (const noise of noises) noise.source.onended();
  for (const node of mixNodes) assert.deepEqual(node.connections, []);
  for (const source of sources) { assert.deepEqual(source.output.connections, []);assert.deepEqual(source.source.connections, []); }
  for (const vca of processors) { assert.deepEqual(vca.output.connections, []);assert.deepEqual(vca.control.connections, []); }
});

test('the noise octave-bank preset routes audio and supports live levels, solo and cleanup', async () => {
  const ids = ['noise1', 'octave-bank'];
  const settings = new Map(ids.map(id => [id, defaultModuleSettings(id)]));
  const pins = presetPins(ids, settings);
  assert.deepEqual(pins, [
    { from: 'noise1', id: 'octave-bank', port: 'in' },
    { from: 'octave-bank', id: OUTPUT, port: 'out' }
  ]);
  const engine = new ChainEngine(() => new Context());
  await engine.start([...settings.values()], [], null, pins);
  const bank = engine.octaveBanks.get('octave-bank');
  const noise = engine.noises.get('noise1');
  assert.deepEqual(noise.output.connections, [bank.input]);
  assert.deepEqual(bank.output.connections, [engine.analyser]);

  const levels = [0.25, 0.5, 1, 1, 1, 1, 1, 1];
  engine.update({ id: 'octave-bank', levels, solo: 1 });
  assert.equal(engine.playing, true);
  assert.deepEqual(bank.bands.map(band => band.level.gain.value), [0, 0.5, 0, 0, 0, 0, 0, 0]);
  engine.update({ id: 'octave-bank', levels, solo: null });
  assert.deepEqual(bank.bands.map(band => band.level.gain.value), levels);

  engine.stop();
  noise.source.onended();
  assert.equal(engine.octaveBanks.size, 0);
  for (const node of [bank.input, bank.output, ...bank.bands.flatMap(({ filter, level }) => [filter, level])]) {
    assert.deepEqual(node.connections, []);
  }
});

test('either noise can start the audio path; together they have independent live controls', async () => {
  assert.deepEqual(NOISE_SOURCES.map(spec => spec.id), ['noise1', 'noise2']);
  const engine = new ChainEngine(() => new Context());
  for (const id of ['noise1', 'noise2']) {
    await engine.start([defaultModuleSettings(id)]);
    const noise = engine.noises.get(id);
    assert.deepEqual(noise.output.connections, [engine.analyser]);
    assert.equal(engine.readModulation(), null);
    engine.stop();
    assert.equal(noise.source.stopTimes.length, 1);
    noise.source.onended();
    assert.deepEqual(noise.output.connections, []);
  }
  await engine.start(['noise1', 'noise2', 'lp1', 'vca1'].map(defaultModuleSettings));
  const first = engine.noises.get('noise1'), second = engine.noises.get('noise2');
  const [sum, trim] = engine.mixNodes;
  assert.notEqual(first.source.buffer, second.source.buffer);
  assert.deepEqual(first.output.connections, [sum]);
  assert.deepEqual(second.output.connections, [sum]);
  assert.deepEqual(sum.connections, [engine.filters.get('lp1').input]);
  assert.deepEqual(engine.filters.get('lp1').output.connections, [engine.vcas.get('vca1').input]);
  assert.equal(trim.gain.value, 0.5);
  engine.update({ id: 'noise1', colour: -1, level: 0.7 });
  engine.update({ id: 'noise2', colour: 1, level: 0.1 });
  assert.equal(first.dark.gain.value, 1);
  assert.equal(second.bright.gain.value, 1);
  assert.equal(first.output.gain.value, 0.7);
  assert.equal(second.output.gain.value, 0.1);
  assert.equal(engine.playing, true);
  engine.stop();
  first.source.onended();
  second.source.onended();
  assert.deepEqual(sum.connections, []);
  assert.deepEqual(trim.connections, []);
});

test('noise can join after processors without changing oscillator CV routes', async () => {
  const engine = new ChainEngine(() => new Context());
  assert.throws(() => validateChain([10, 'noise1', 1].map(defaultModuleSettings)), /τελευταίο oscillator/);
  await engine.start([10, 1, 'lp1', 'noise1', 'vca1'].map(defaultModuleSettings));
  assert.equal(engine.links.length, 1);
  assert.equal(engine.links[0].source, 10);
  assert.equal(engine.links[0].target, 1);
  const [sum] = engine.mixNodes;
  assert.deepEqual(engine.filters.get('lp1').output.connections, [sum]);
  assert.deepEqual(engine.noises.get('noise1').output.connections, [sum]);
  assert.deepEqual(sum.connections, [engine.vcas.get('vca1').input]);
  engine.stop();
});

test('envelopes stay independent, share across VCA, and new timings take effect on the next trigger', async () => {
  const context = new Context(), engine = new ChainEngine(() => context);
  const chain = [defaultSettings(1), { ...defaultModuleSettings('vca1'), envelope: 'env1' }, { ...defaultModuleSettings('vca2'), envelope: 'env2' }];
  await engine.start(chain, [defaultModuleSettings('env1'), defaultModuleSettings('env2')]);
  const first = engine.envelopes.get('env1'), second = engine.envelopes.get('env2'), secondNote = second.note;
  engine.update({ ...defaultModuleSettings('env1'), attack: 1.5 });
  assert.equal(first.note.settings.attack, 0.15);assert.equal(first.settings.attack, 1.5);
  engine.triggerEnvelope('env1');assert.equal(first.note.settings.attack, 1.5);assert.equal(second.note, secondNote);
  first.output.sample = 0.4;assert.ok(Math.abs(engine.readEnvelope('env1').level - 0.4) < 1e-6);
  engine.update({ ...chain[1], gain: 0.25 });assert.equal(engine.vcas.get('vca1').control.gain.value, 0.25);
  assert.equal(engine.voices.get(1).oscillator.frequency.value, 440);engine.stop();
});

test('a missing envelope is rejected before creating audio, and reassignment stops the graph', async () => {
  const engine = new ChainEngine(() => new Context()), vca = { ...defaultModuleSettings('vca1'), envelope: 'env1' };
  await assert.rejects(engine.start([defaultSettings(1), vca]), /envelope/);assert.equal(engine.context, null);
  await engine.start([defaultSettings(1), vca], [defaultModuleSettings('env1')]);
  engine.update({ ...vca, envelope: null });assert.equal(engine.playing, false);assert.equal(engine.envelopes.size, 0);
});

test('filter envelope endpoints stay ordered and invalid assignments stay manual', () => {
  const bounded = normalizeModuleSettings({ id: 'lp1', cutoff: 800, envelopePeak: 100, envelope: 'env2' });
  assert.equal(bounded.envelopePeak, 800);assert.equal(bounded.envelope, 'env2');
  const invalid = normalizeModuleSettings({ id: 'hp1', cutoff: 100000, envelopePeak: Infinity, envelope: 'vca1' });
  assert.equal(invalid.cutoff, 20000);assert.equal(invalid.envelopePeak, 20000);assert.equal(invalid.envelope, null);
  assert.equal(normalizeModuleSettings({ id: 'lp1', cutoff: 500, envelopePeak: 100000 }).envelopePeak, 20000);
});

test('filter-only envelopes trigger, move cutoff exponentially, and leave the oscillator unchanged', async () => {
  const context = new Context(), engine = new ChainEngine(() => context);
  const lp = { ...defaultModuleSettings('lp1'), cutoff: 500, envelopePeak: 5000, envelope: 'env1' };
  await engine.start([defaultSettings(1), lp], [defaultModuleSettings('env1')]);
  const source = engine.envelopes.get('env1'), filter = engine.filters.get('lp1');
  assert.ok(source.note);assert.deepEqual(source.output.connections, [filter.control]);
  assert.deepEqual(filter.control.connections, [filter.inputs.detune]);assert.equal(filter.inputs.detune.value, 0);
  assert.equal(engine.voices.get(1).oscillator.frequency.value, 440);assert.equal(engine.voices.get(1).level.gain.value, 0.25);
  source.output.sample = 0.5;
  assert.ok(Math.abs(engine.readFilter('lp1').cutoff - Math.sqrt(500 * 5000)) < 0.001);
  engine.update({ ...lp, envelopePeak: 2000, enabled: false });source.output.sample = 1;
  assert.ok(Math.abs(engine.readFilter('lp1').cutoff - 2000) < 0.001);
  assert.equal(engine.readFilter('lp1').enabled, false);assert.equal(filter.dry.gain.value, 1);
  engine.update({ ...lp, envelopePeak: 500 });assert.equal(filter.control.gain.value, 0);
  const note = source.note;engine.triggerEnvelopes();assert.notEqual(source.note, note);
  const voice = engine.voices.get(1);engine.stop();voice.oscillator.onended();
  assert.deepEqual(filter.control.connections, []);assert.deepEqual(source.output.connections, []);assert.equal(engine.readFilter('lp1'), null);
});

test('one envelope fans out to LP, HP in the CV path, and VCA while another remains independent', async () => {
  const engine = new ChainEngine(() => new Context());
  const chain = [defaultSettings(10), { ...defaultModuleSettings('hp1'), cutoff: 5, envelopePeak: 50, envelope: 'env1' }, defaultSettings(1),
    { ...defaultModuleSettings('lp1'), cutoff: 500, envelopePeak: 5000, envelope: 'env1' },
    { ...defaultModuleSettings('vca1'), envelope: 'env1' }, { ...defaultModuleSettings('lp2'), envelope: 'env2' }];
  await engine.start(chain, ['env1', 'env2', 'env3'].map(defaultModuleSettings));
  const first = engine.envelopes.get('env1'), second = engine.envelopes.get('env2'), secondNote = second.note;
  assert.equal(first.output.connections.length, 3);assert.ok(first.note && second.note);assert.equal(engine.envelopes.get('env3').note, null);
  assert.deepEqual(engine.filters.get('hp1').output.connections, [engine.links[0].limiter]);
  assert.deepEqual(engine.filters.get('lp1').output.connections, [engine.vcas.get('vca1').input]);
  engine.triggerEnvelope('env1');assert.equal(second.note, secondNote);
  first.output.sample = 0;assert.equal(engine.readFilter('lp1').cutoff, 500);
  first.output.sample = 1;assert.ok(Math.abs(engine.readFilter('hp1').cutoff - 50) < 0.001);
  engine.stop();
});

test('cutoff assignments validate before audio, reassignment stops playback, and endpoints respect sample rate', async () => {
  const context = new Context();context.sampleRate = 22050;
  const engine = new ChainEngine(() => context), filter = { ...defaultModuleSettings('hp1'), cutoff: 5000, envelopePeak: 20000, envelope: 'env1' };
  await assert.rejects(engine.start([defaultSettings(1), filter]), /envelope/);assert.equal(engine.context, null);
  await engine.start([defaultSettings(1), filter], [defaultModuleSettings('env1')]);
  engine.envelopes.get('env1').output.sample = 1;
  assert.ok(Math.abs(engine.readFilter('hp1').cutoff - 22050 * 0.49) < 0.01);
  engine.update({ ...filter, envelope: null });assert.equal(engine.playing, false);
  await engine.start([defaultSettings(1), { ...filter, envelope: null }]);
  assert.equal(engine.filters.get('hp1').control, null);assert.equal(engine.readFilter('hp1').cutoff, 5000);engine.stop();
});

test('the ring modulator receives upstream audio and an independent oscillator and releases both on stop', async () => {
  const engine = new ChainEngine(() => new Context());
  const chain = [1, 'lp1', 'ring1', 'vca1'].map(defaultModuleSettings);
  assert.throws(() => validateChain([1, 'ring1', 2].map(defaultModuleSettings)), /τελευταίο oscillator/);
  assert.throws(() => validateChain([defaultModuleSettings('ring1')]), /στην αρχή/);
  await engine.start(chain, [], { ...defaultSettings(2), frequency: 110 });
  const { module } = engine.ring;
  const sourceB = engine.voices.get(2);
  assert.deepEqual(engine.filters.get('lp1').output.connections, [module.input]);
  assert.deepEqual(sourceB.output.connections, [module.inputB]);
  assert.deepEqual(module.output.connections, [engine.vcas.get('vca1').input]);
  assert.equal(engine.links.length, 0);
  assert.equal(sourceB.oscillator.frequency.value, 110);
  engine.update({ ...defaultSettings(2), frequency: 165, amplitude: 0 });
  assert.equal(sourceB.oscillator.frequency.value, 165);
  assert.equal(sourceB.level.gain.value, 0);
  engine.update({ ...defaultModuleSettings('ring1'), dry: true });
  assert.equal(module.wet.gain.value, 0);
  assert.equal(module.dry.gain.value, 1);
  assert.equal(engine.playing, true);
  const voices = [...engine.voices.values()];
  engine.update({ ...defaultModuleSettings('ring1'), sourceB: 3 });
  assert.equal(engine.playing, false);
  assert.equal(engine.ring, null);
  for (const voice of voices) {
    assert.equal(voice.oscillator.stopTimes.length, 1);
    voice.oscillator.onended();
    assert.deepEqual(voice.output.connections, []);
  }
  for (const node of [module.input, module.multiplier, module.wet, module.dry, module.output]) {
    assert.deepEqual(node.connections, []);
  }
});

test('matrix pins wire parallel audio, processed pitch and envelope controls through existing modules', async () => {
  const engine = new ChainEngine(() => new Context());
  const pins = [
    { from: 10, id: 'lp1', port: 'in' },
    { from: 'lp1', id: 1, port: 'pitch' },
    { from: 1, id: 'vca1', port: 'in' },
    { from: 'env1', id: 'vca1', port: 'gain' },
    { from: 'vca1', id: OUTPUT, port: 'out' },
    { from: 'noise1', id: OUTPUT, port: 'out' }
  ];
  await engine.start([10, 1, 'lp1', 'vca1', 'noise1'].map(defaultModuleSettings), [defaultModuleSettings('env1')], null, pins);
  const filter = engine.filters.get('lp1'), vca = engine.vcas.get('vca1'), envelope = engine.envelopes.get('env1');
  assert.deepEqual(engine.voices.get(10).output.connections, [filter.input]);
  assert.deepEqual(filter.output.connections, [engine.links[0].limiter]);
  assert.deepEqual(engine.links[0].gain.connections, [engine.voices.get(1).inputs.detune]);
  assert.deepEqual(envelope.output.connections, [vca.control]);
  assert.deepEqual(vca.output.connections, [engine.mixNodes[0]]);
  assert.deepEqual(engine.noises.get('noise1').output.connections, [engine.mixNodes[0]]);
  assert.equal(engine.mixNodes[0].gain.value, 0.5);
  assert.equal(engine.readModulation(), null);
  engine.stop();
});

test('both views can toggle pins and trace the selected branch without including unrelated outputs', () => {
  const input = { from: 1, id: 'lp1', port: 'in' };
  const output = { from: 'lp1', id: OUTPUT, port: 'out' };
  const other = { from: 2, id: OUTPUT, port: 'out' };
  const target = { from: 2, id: 1, port: 'pitch' };
  const pins = [input, output, other, target];
  assert.deepEqual(togglePin(pins, { ...input }), [output, other, target]);
  assert.deepEqual(signalPath(pins, input), [input, target, output]);
  assert.throws(() => validatePins([1, 2, 'lp1'], [...pins, { from: 'lp1', id: 2, port: 'pitch' }]), /ανάδρασης/);
  assert.throws(() => validatePins([1, 2, 'lp1', 'noise1'], [...pins, { from: 'noise1', id: 2, port: 'pitch' }]), /Pitch/);
});
