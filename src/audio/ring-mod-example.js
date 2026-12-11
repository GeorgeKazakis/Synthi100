import { IdealVCO } from './vco.js';
import { createOutputLimiter, MASTER_GAIN } from './master-output.js';
import { IdealRingModulator } from './ring-modulator.js';

export const RING_FREQUENCIES = Object.freeze({ a: 440, b: 110 });
export const RING_DEFAULTS = Object.freeze({ aLevel: 0.5, bLevel: 1, dry: false });
const FADE_SECONDS = 0.025;

export class RingModExampleEngine {
  constructor(createContext = () => {
    const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Context) throw new Error('Χρειάζεται browser με υποστήριξη Web Audio.');
    return new Context();
  }) {
    this.createContext = createContext;
    this.context = null;
    this.graph = null;
    this.settings = { ...RING_DEFAULTS };
    this.generation = 0;
    this.onStateChange = () => {};
  }

  get playing() { return this.graph !== null; }

  async start() {
    if (this.playing) return true;
    const generation = ++this.generation;
    if (!this.context || this.context.state === 'closed') {
      this.context = this.createContext();
      this.limiter = createOutputLimiter(this.context);
      this.context.onstatechange = () => {
        if (this.context.state !== 'running') this.stop();
      };
    }
    const context = this.context;
    await context.resume();
    if (generation !== this.generation) return false;
    if (context.state !== 'running') throw new Error('Ο ήχος δεν ενεργοποιήθηκε. Δοκίμασε ξανά.');

    const now = context.currentTime;
    const { aLevel, bLevel, dry } = this.settings;
    const a = new IdealVCO(context, { frequency: RING_FREQUENCIES.a, amplitude: aLevel });
    const b = new IdealVCO(context, { frequency: RING_FREQUENCIES.b, amplitude: bLevel });
    const inputA = context.createAnalyser();
    const inputB = context.createAnalyser();
    const output = context.createAnalyser();
    for (const analyser of [inputA, inputB, output]) analyser.fftSize = 4096;

    const ring = new IdealRingModulator(context, dry);
    const master = context.createGain();
    a.output.connect(inputA);
    b.output.connect(inputB);
    inputA.connect(ring.input);
    inputB.connect(ring.inputB);
    ring.output.connect(output);
    output.connect(master).connect(this.limiter);
    master.gain.setValueAtTime(0, now);
    master.gain.linearRampToValueAtTime(MASTER_GAIN, now + FADE_SECONDS);

    this.graph = { a, b, inputA, inputB, output, ring, master };
    this.onStateChange(true);
    return true;
  }

  setLevel(input, amplitude) {
    this.settings[input === 'a' ? 'aLevel' : 'bLevel'] = amplitude;
    this.graph?.[input].setParameters({ amplitude });
  }

  setDry(dry) {
    this.settings.dry = dry;
    this.graph?.ring.setDry(dry);
  }

  stop() {
    ++this.generation;
    const graph = this.graph;
    if (!graph) return;
    this.graph = null;
    const { a, b, inputA, inputB, output, ring, master } = graph;
    const now = this.context.currentTime;
    const gain = master.gain;
    if (gain.cancelAndHoldAtTime) gain.cancelAndHoldAtTime(now);
    else {
      const current = gain.value;
      gain.cancelScheduledValues(now);
      gain.setValueAtTime(current, now);
    }
    gain.linearRampToValueAtTime(0, now + FADE_SECONDS);

    let remaining = 2;
    for (const voice of [a, b]) {
      voice.oscillator.onended = () => {
        voice.dispose();
        if (--remaining === 0) {
          ring.dispose();
          for (const node of [inputA, inputB, output, master]) node.disconnect();
        }
      };
      voice.oscillator.stop(now + FADE_SECONDS);
    }
    this.onStateChange(false);
  }
}
