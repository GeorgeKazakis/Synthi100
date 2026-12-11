import { IdealVCO, MASTER_GAIN } from './vco.js';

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

    // B supplies the entire gain value, including its negative half-cycle.
    const multiplier = context.createGain();
    multiplier.gain.value = 0;
    const wetPath = context.createGain();
    const dryPath = context.createGain();
    wetPath.gain.value = dry ? 0 : 1;
    dryPath.gain.value = dry ? 1 : 0;
    const master = context.createGain();
    a.output.connect(inputA);
    b.output.connect(inputB);
    inputA.connect(multiplier);
    inputB.connect(multiplier.gain);
    multiplier.connect(wetPath).connect(output);
    inputA.connect(dryPath).connect(output);
    output.connect(master).connect(context.destination);
    master.gain.setValueAtTime(0, now);
    master.gain.linearRampToValueAtTime(MASTER_GAIN, now + FADE_SECONDS);

    this.graph = { a, b, inputA, inputB, output, multiplier, wetPath, dryPath, master };
    this.onStateChange(true);
    return true;
  }

  setLevel(input, amplitude) {
    this.settings[input === 'a' ? 'aLevel' : 'bLevel'] = amplitude;
    this.graph?.[input].setParameters({ amplitude });
  }

  setDry(dry) {
    this.settings.dry = dry;
    if (!this.graph) return;
    const { wetPath, dryPath } = this.graph;
    const now = this.context.currentTime;
    wetPath.gain.setTargetAtTime(dry ? 0 : 1, now, 0.015);
    dryPath.gain.setTargetAtTime(dry ? 1 : 0, now, 0.015);
  }

  stop() {
    ++this.generation;
    const graph = this.graph;
    if (!graph) return;
    this.graph = null;
    const { a, b, inputA, inputB, output, multiplier, wetPath, dryPath, master } = graph;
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
          for (const node of [inputA, inputB, output, multiplier, wetPath, dryPath, master]) node.disconnect();
        }
      };
      voice.oscillator.stop(now + FADE_SECONDS);
    }
    this.onStateChange(false);
  }
}
