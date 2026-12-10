import { IdealVCO } from './vco.js';
import { oscillatorSpec, validateChain, normalizeModuleSettings, isFilter, chainRoutes } from './catalog.js';
import { IdealFilter } from './filter.js';

export const MASTER_GAIN = 0.18;
const FADE = 0.025;

export class ChainEngine {
  constructor(createContext = () => {
    const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Context) throw new Error('Χρειάζεται browser με υποστήριξη Web Audio.');
    return new Context();
  }) {
    this.createContext = createContext;
    this.context = null;
    this.voices = new Map();
    this.filters = new Map();
    this.links = [];
    this.chain = [];
    this.playing = false;
    this.generation = 0;
    this.onStateChange = () => {};
  }

  async start(chain) {
    const settings = validateChain(chain);
    const generation = ++this.generation;
    this.playing = false;
    this.mute();
    if (!this.context || this.context.state === 'closed') {
      this.context = this.createContext();
      this.analyser = this.context.createAnalyser();
      this.analyser.fftSize = 4096;
      this.master = this.context.createGain();
      this.master.gain.setValueAtTime(0, this.context.currentTime);
      this.analyser.connect(this.master);
      this.master.connect(this.context.destination);
      this.context.onstatechange = () => { if (this.context.state !== 'running') this.stop(); };
    }
    await this.context.resume();
    if (generation !== this.generation) return false;
    if (this.context.state !== 'running') throw new Error('Ο ήχος δεν ενεργοποιήθηκε. Δοκίμασε ξανά Έναρξη.');
    this.chain = settings;
    try {
      for (const item of settings) {
        if (isFilter(item.id)) this.filters.set(item.id, new IdealFilter(this.context, item));
        else this.voices.set(item.id, new IdealVCO(this.context, item, oscillatorSpec(item.id)));
      }
      const routes = chainRoutes(settings.map(item => item.id));
      this.outputId = routes.at(-1).source;
      for (const route of routes) {
        const source = settings.find(item => item.id === route.source);
        let output = this.voices.get(source.id).output;
        for (const id of route.filters) {
          const filter = this.filters.get(id);output.connect(filter.input);output = filter.output;
        }
        if (route.target === null) { output.connect(this.analyser);continue; }
        const limiter = this.context.createWaveShaper();
        // Keep normalized control in ±1, including digital square/saw edge overshoot.
        limiter.curve = new Float32Array([-1, 0, 1]);
        const analyser = this.context.createAnalyser();
        analyser.fftSize = 1024;
        const gain = this.context.createGain();
        gain.gain.setValueAtTime(source.enabled ? source.depth * 100 : 0, this.context.currentTime);
        output.connect(limiter);
        limiter.connect(analyser);analyser.connect(gain);
        gain.connect(this.voices.get(route.target).inputs.detune);
        this.links.push({ source: source.id, target: route.target, filters: route.filters, limiter, analyser, gain, samples: new Float32Array(1024) });
      }
      const now = this.context.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setValueAtTime(0, now);
      this.master.gain.linearRampToValueAtTime(MASTER_GAIN, now + FADE);
      this.playing = true;
      this.onStateChange(true);
      return true;
    } catch (error) { this.stop();throw error; }
  }

  update(value) {
    const setting = normalizeModuleSettings(value);
    this.voices.get(setting.id)?.setParameters(setting);
    this.filters.get(setting.id)?.setParameters(setting);
    const index = this.chain.findIndex(item => item.id === setting.id);
    if (index >= 0) this.chain[index] = setting;
    const link = this.links.find(item => item.source === setting.id);
    if (link) {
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

  mute() {
    if (!this.context || !this.master) return;
    const now = this.context.currentTime, gain = this.master.gain;
    if (gain.cancelAndHoldAtTime) gain.cancelAndHoldAtTime(now);
    else { const value = gain.value;gain.cancelScheduledValues(now);gain.setValueAtTime(value, now); }
    gain.linearRampToValueAtTime(0, now + FADE);
    const voices = this.voices, links = this.links, filters = this.filters;
    this.voices = new Map();this.links = [];this.filters = new Map();
    let remaining = voices.size;
    const disposeFilters = () => { for (const filter of filters.values()) filter.dispose(); };
    if (!remaining) disposeFilters();
    for (const [id, voice] of voices) {
      voice.oscillator.onended = () => {
        voice.dispose();
        if (--remaining === 0) disposeFilters();
        for (const link of links.filter(item => item.source === id)) {
          link.limiter.disconnect();link.analyser.disconnect();link.gain.disconnect();
        }
      };
      voice.oscillator.stop(now + FADE + 0.005);
    }
  }

  stop() { ++this.generation;this.playing = false;this.mute();this.onStateChange(false); }
}
