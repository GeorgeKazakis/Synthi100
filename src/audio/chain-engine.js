import { IdealVCO } from './vco.js?v=phone-audio';
import { oscillatorSpec, validateChain, normalizeModuleSettings, isFilter, isVCA, isEnvelope, isNoise, isOctaveBank, isRingModulator, RING_MODULATOR, chainRoutes } from './catalog.js?v=phone-audio';
import { IdealFilter } from './filter.js?v=phone-audio';
import { IdealNoise } from './noise.js';
import { IdealRingModulator } from './ring-modulator.js';
import { OctaveFilterBank } from './octave-filter-bank.js?v=workshop';
import { OUTPUT, signalSources, validatePins } from './patch.js?v=phone-audio';
import { createMasterOutput, MASTER_GAIN } from './master-output.js';
import { IdealVCA, TrapezoidEnvelope } from './dynamics.js?v=phone-audio';

export { MASTER_GAIN };
const FADE = 0.025;

export class ChainEngine {
  constructor(createContext = () => {
    const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Context) throw new Error('Χρειάζεται browser με υποστήριξη Web Audio.');
    // Phones need a larger audio buffer, or short pauses in processing become gaps in the sound.
    // Desktops keep the default, so controls respond at once.
    return globalThis.matchMedia?.('(pointer: coarse)').matches ? new Context({ latencyHint: 0.1 }) : new Context();
  }) {
    this.createContext = createContext;
    this.context = null;
    this.voices = new Map();
    this.noises = new Map();
    this.octaveBanks = new Map();
    this.mixNodes = [];
    this.ring = null;
    this.filters = new Map();
    this.vcas = new Map();this.envelopes = new Map();
    this.links = [];
    this.chain = [];
    this.playing = false;
    this.paused = false;
    this.generation = 0;
    this.onStateChange = () => {};
  }

  async start(chain, envelopeSettings = [], ringSourceSettings = null, pins = null, { autoTrigger = true } = {}) {
    const settings = pins ? chain.map(item => {
      if (isVCA(item.id) || isFilter(item.id)) {
        const envelope = pins.find(pin => pin.id === item.id && pin.port === (isVCA(item.id) ? 'gain' : 'cutoff'))?.from ?? null;
        return normalizeModuleSettings({ ...item, envelope });
      }
      if (isRingModulator(item.id)) {
        const sourceB = pins.find(pin => pin.id === item.id && pin.port === 'b')?.from;
        return normalizeModuleSettings({ ...item, sourceB: sourceB ?? item.sourceB });
      }
      return normalizeModuleSettings(item);
    }) : validateChain(chain);
    if (pins) {
      const ids = [...settings, ...envelopeSettings].map(item => item.id);
      if (settings.some(item => isEnvelope(item.id)) || new Set(ids).size !== ids.length) throw new RangeError('Κάθε μονάδα χρησιμοποιείται μία φορά.');
      validatePins(ids, pins);
    }
    if (!Array.isArray(envelopeSettings) || envelopeSettings.length > 3) throw new RangeError('Διάλεξε έως 3 envelopes.');
    const controls = envelopeSettings.map(normalizeModuleSettings);
    if (controls.some(item => !isEnvelope(item.id)) || new Set(controls.map(item => item.id)).size !== controls.length) throw new RangeError('Κάθε envelope χρησιμοποιείται μία φορά.');
    for (const item of settings.filter(item => isVCA(item.id) || isFilter(item.id))) {
      if (item.envelope && !controls.some(source => source.id === item.envelope)) throw new RangeError('Πρόσθεσε πρώτα το envelope που ελέγχει τη μονάδα.');
    }
    const ringSettings = settings.find(item => isRingModulator(item.id));
    const generation = ++this.generation;
    this.playing = false;
    this.endPause();
    this.mute();
    if (!this.context || this.context.state === 'closed') {
      this.context = this.createContext();
      this.analyser = this.context.createAnalyser();
      this.analyser.fftSize = 4096;
      this.master = createMasterOutput(this.context);
      this.analyser.connect(this.master);
      this.context.onstatechange = () => { if (this.context.state !== 'running' && !this.paused) this.stop(); };
    }
    await this.context.resume();
    if (generation !== this.generation) return false;
    if (this.context.state !== 'running') throw new Error('Ο ήχος δεν ενεργοποιήθηκε. Δοκίμασε ξανά Έναρξη.');
    this.chain = settings;
    try {
      for (const item of controls) this.envelopes.set(item.id, new TrapezoidEnvelope(this.context, item));
      for (const item of settings) {
        if (isFilter(item.id)) this.filters.set(item.id, new IdealFilter(this.context, item, this.envelopes.get(item.envelope)));
        else if (isVCA(item.id)) this.vcas.set(item.id, new IdealVCA(this.context, item, this.envelopes.get(item.envelope)));
        else if (isNoise(item.id)) this.noises.set(item.id, new IdealNoise(this.context, item));
        else if (isOctaveBank(item.id)) {
          const bank = new OctaveFilterBank(this.context);
          this.octaveBanks.set(item.id, bank);
          bank.setLevels(item.levels, true, item.solo);
        }
        else if (!isRingModulator(item.id)) this.voices.set(item.id, new IdealVCO(this.context, item, oscillatorSpec(item.id)));
      }
      if (ringSettings) {
        const { sourceB, dry } = ringSettings;
        if (!pins && !this.voices.has(sourceB)) {
          const settingsB = normalizeModuleSettings({ ...ringSourceSettings, id: sourceB });
          this.voices.set(sourceB, new IdealVCO(this.context, settingsB, oscillatorSpec(sourceB)));
        }
        const module = new IdealRingModulator(this.context, dry);
        this.ring = { module, sourceB };
        if (!pins) this.voices.get(sourceB).output.connect(module.inputB);
      }
      if (pins) this.connectPatch(settings, pins);
      else this.connectChain(settings);

      const now = this.context.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setValueAtTime(0, now);
      this.master.gain.linearRampToValueAtTime(MASTER_GAIN, now + FADE);
      this.playing = true;
      if (autoTrigger) this.triggerEnvelopes();
      this.onStateChange(true);
      return true;
    } catch (error) { this.stop();throw error; }
  }

  connectChain(settings) {
    const routes = chainRoutes(settings.map(item => item.id));
    this.outputId = routes.at(-1).source;
    for (const route of routes) {
      const source = settings.find(item => item.id === route.source);
      let output = (this.voices.get(source.id) ?? this.noises.get(source.id)).output;
      for (const id of route.processors) {
        if (isNoise(id)) {
          const sum = this.context.createGain();
          this.mixNodes.push(sum);
          output.connect(sum);
          this.noises.get(id).output.connect(sum);
          output = sum;
          continue;
        }
        const processor = isRingModulator(id) ? this.ring.module : this.filters.get(id) ?? this.vcas.get(id) ?? this.octaveBanks.get(id);
        output.connect(processor.input);
        output = processor.output;
      }
      if (route.target === null) {
        const sources = 1 + route.processors.filter(isNoise).length;
        if (sources > 1) {
          const trim = this.context.createGain();
          this.mixNodes.push(trim);
          trim.gain.setValueAtTime(1 / sources, this.context.currentTime);
          output.connect(trim);
          output = trim;
        }
        output.connect(this.analyser);
        continue;
      }
      this.connectPitch(output, source, route.target, route.filters);
    }
  }

  connectPitch(output, source, target, filters = []) {
    const limiter = this.context.createWaveShaper();
    // Bound normalized CV, including overshoot from digital square/saw edges.
    limiter.curve = new Float32Array([-1, 0, 1]);
    const analyser = this.context.createAnalyser();
    analyser.fftSize = 1024;
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(source.enabled ? source.depth * 100 : 0, this.context.currentTime);
    output.connect(limiter);
    limiter.connect(analyser);
    analyser.connect(gain);
    gain.connect(this.voices.get(target).inputs.detune);
    this.links.push({ source: source.id, target, filters, limiter, analyser, gain, samples: new Float32Array(1024) });
  }

  connectPatch(settings, pins) {
    const nodes = new Map([...this.voices, ...this.noises, ...this.filters, ...this.vcas, ...this.octaveBanks]);
    if (this.ring) nodes.set(RING_MODULATOR.id, this.ring.module);
    const outputs = pins.filter(pin => pin.id === OUTPUT);
    const sources = outputs.flatMap(pin => signalSources(pins, pin.from));
    this.outputId = new Set(sources).size === 1 ? sources[0] : null;
    // Count parallel paths as well as independent sources for conservative headroom.
    const counts = new Map();
    function pathCount(id) {
      if (!counts.has(id)) counts.set(id, isAudioSourceNode(id) ? 1 :
        pins.filter(pin => pin.id === id && pin.port === 'in').reduce((sum, pin) => sum + pathCount(pin.from), 0));
      return counts.get(id);
    }
    const isAudioSourceNode = id => this.voices.has(id) || this.noises.has(id);
    const paths = outputs.reduce((sum, pin) => sum + pathCount(pin.from), 0);
    let outputBus = this.analyser;
    if (paths > 1) {
      outputBus = this.context.createGain();
      outputBus.gain.setValueAtTime(1 / paths, this.context.currentTime);
      outputBus.connect(this.analyser);
      this.mixNodes.push(outputBus);
    }
    for (const { from, id, port } of pins) {
      if (port === 'gain' || port === 'cutoff') continue; // Wired by the module constructors.
      const output = nodes.get(from).output;
      if (port === 'out') output.connect(outputBus);
      if (port === 'in') output.connect(nodes.get(id).input);
      if (port === 'b') output.connect(this.ring.module.inputB);
      if (port === 'pitch') {
        const [origin] = signalSources(pins, from);
        const source = settings.find(item => item.id === origin);
        if (source) this.connectPitch(output, source, id);
      }
    }
  }

  update(value) {
    const setting = normalizeModuleSettings(value);
    if (this.ring && isRingModulator(setting.id)) {
      if (this.ring.sourceB !== setting.sourceB) this.stop();
      else this.ring.module.setDry(setting.dry);
    }
    const vca = this.vcas.get(setting.id), filter = this.filters.get(setting.id);
    if ((vca ?? filter) && (vca ?? filter).settings.envelope !== setting.envelope) { this.stop();return; }
    this.voices.get(setting.id)?.setParameters(setting);
    this.noises.get(setting.id)?.setParameters(setting);
    this.octaveBanks.get(setting.id)?.setLevels(setting.levels, false, setting.solo);
    this.filters.get(setting.id)?.setParameters(setting);
    vca?.setParameters(setting);this.envelopes.get(setting.id)?.setParameters(setting);
    const index = this.chain.findIndex(item => item.id === setting.id);
    if (index >= 0) this.chain[index] = setting;
    for (const link of this.links.filter(item => item.source === setting.id)) {
      const now = this.context.currentTime;
      link.gain.gain.cancelScheduledValues(now);
      link.gain.gain.setTargetAtTime(setting.enabled ? setting.depth * 100 : 0, now, 0.015);
    }
  }

  readOscillator(id) {
    if (!this.playing) return null;
    const voice = this.voices.get(id);
    if (!voice) return null;
    const incoming = this.links.find(item => item.target === id);
    let cv = 0, semitones = 0;
    if (incoming) {
      incoming.analyser.getFloatTimeDomainData(incoming.samples);
      cv = Math.min(1, Math.max(-1, incoming.samples.at(-1)));
      semitones = cv * incoming.gain.gain.value / 100;
    }
    return { cv, semitones, frequency: voice.oscillator.frequency.value * 2 ** (semitones / 12), time: this.context.currentTime };
  }

  readModulation() { return this.playing ? this.readOscillator(this.outputId) : null; }
  get controlSource() { return this.links.at(-1) ?? null; }
  readEnvelope(id) { return this.playing ? this.envelopes.get(id)?.readControl() ?? null : null; }
  readFilter(id) {
    const filter = this.playing ? this.filters.get(id) : null;
    if (!filter) return null;
    const cv = this.readEnvelope(filter.settings.envelope)?.level ?? 0;
    return { cv, cutoff: filter.filter.frequency.value * 2 ** (cv * (filter.control?.gain.value ?? 0) / 1200), enabled: filter.settings.enabled };
  }
  triggerEnvelope(id) { if (this.playing) this.envelopes.get(id)?.trigger(); }
  triggerEnvelopes() {
    if (!this.playing) return;
    for (const [id, source] of this.envelopes) if (this.chain.some(item => (isVCA(item.id) || isFilter(item.id)) && item.envelope === id)) source.trigger();
  }

  mute() {
    if (!this.context || !this.master) return;
    const now = this.context.currentTime, gain = this.master.gain;
    if (gain.cancelAndHoldAtTime) gain.cancelAndHoldAtTime(now);
    else { const value = gain.value;gain.cancelScheduledValues(now);gain.setValueAtTime(value, now); }
    gain.linearRampToValueAtTime(0, now + FADE);
    const sources = [...this.voices, ...this.noises];
    const ring = this.ring;
    const octaveBanks = this.octaveBanks;
    this.octaveBanks = new Map();
    this.ring = null;
    const links = this.links, filters = this.filters, vcas = this.vcas, envelopes = this.envelopes, mixNodes = this.mixNodes;
    this.voices = new Map();this.noises = new Map();this.mixNodes = [];this.links = [];this.filters = new Map();this.vcas = new Map();this.envelopes = new Map();
    for (const envelope of envelopes.values()) envelope.stop(now + FADE + 0.005);
    let remaining = sources.length;
    const disposeGraph = () => {
      ring?.module.dispose();
      for (const module of [...filters.values(), ...vcas.values(), ...envelopes.values(), ...octaveBanks.values()]) module.dispose();
      for (const node of mixNodes) node.disconnect();
    };
    if (!remaining) disposeGraph();
    for (const [id, voice] of sources) {
      const source = voice.oscillator ?? voice.source;
      source.onended = () => {
        voice.dispose();
        if (--remaining === 0) disposeGraph();
        for (const link of links.filter(item => item.source === id)) {
          link.limiter.disconnect();link.analyser.disconnect();link.gain.disconnect();
        }
      };
      source.stop(now + FADE + 0.005);
    }
  }

  // Suspending the context freezes its clock, so everything already scheduled resumes in place.
  pause() {
    if (!this.playing || this.paused) return;
    this.paused = true;
    this.fadeMaster(0);
    this.pauseTimer = setTimeout(() => { if (this.paused) this.context.suspend(); }, FADE * 1000 + 15);
  }

  async resume() {
    if (!this.paused) return;
    clearTimeout(this.pauseTimer);
    await this.context.resume();
    if (!this.paused) return; // Stopped while waiting.
    this.paused = false;
    this.fadeMaster(MASTER_GAIN);
  }

  // A stopped patch needs a running clock to end its sources. The master is already silent.
  endPause() {
    if (!this.paused) return;
    clearTimeout(this.pauseTimer);
    this.paused = false;
    this.context.resume();
  }

  fadeMaster(target) {
    const now = this.context.currentTime, gain = this.master.gain, value = gain.value;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(value, now);
    gain.linearRampToValueAtTime(target, now + FADE);
  }

  stop() { ++this.generation;this.playing = false;this.endPause();this.mute();this.onStateChange(false); }
}
