export class IdealRingModulator {
  constructor(context, dry = false) {
    this.context = context;
    this.input = context.createGain();
    this.multiplier = context.createGain();
    this.wet = context.createGain();
    this.dry = context.createGain();
    this.output = context.createGain();

    // Input B supplies the entire gain value, including negative samples.
    this.multiplier.gain.value = 0;
    this.inputB = this.multiplier.gain;
    this.input.connect(this.multiplier).connect(this.wet).connect(this.output);
    this.input.connect(this.dry).connect(this.output);
    this.wet.gain.value = dry ? 0 : 1;
    this.dry.gain.value = dry ? 1 : 0;
  }

  setDry(dry) {
    const now = this.context.currentTime;
    this.wet.gain.setTargetAtTime(dry ? 0 : 1, now, 0.015);
    this.dry.gain.setTargetAtTime(dry ? 1 : 0, now, 0.015);
  }

  dispose() {
    for (const node of [this.input, this.multiplier, this.wet, this.dry, this.output]) node.disconnect();
  }
}
