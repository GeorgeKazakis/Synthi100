import { normalizeModuleSettings } from './catalog.js';
import { envelopeLevel } from './envelope-example.js';

export class TrapezoidEnvelope {
  constructor(context, settings) {
    this.context = context;this.settings = normalizeModuleSettings(settings);this.note = null;this.held = 0;
    this.source = context.createConstantSource();this.source.offset.setValueAtTime(0, context.currentTime);
    this.output = context.createAnalyser();this.output.fftSize = 256;this.samples = new Float32Array(256);
    this.source.connect(this.output);this.source.start();
  }
  // "when" may lie ahead on the audio clock, for sequenced notes.
  trigger(when = this.context.currentTime) {
    const now = when, param = this.source.offset;
    const current = this.note ? envelopeLevel(now - this.note.start, this.note.settings) : this.held;
    param.cancelScheduledValues(now);
    // A future retrigger must keep the ramp it interrupts, up to the moment of the new note.
    if (when > this.context.currentTime) param.linearRampToValueAtTime(current, now);
    else param.setValueAtTime(current, now);
    const start = now + (current > 0.0001 ? 0.005 : 0);
    param.linearRampToValueAtTime(0, start);
    this.note = { start, settings: { ...this.settings } };
    const { delay, attack, on, decay } = this.settings;
    param.setValueAtTime(0, start + delay);param.linearRampToValueAtTime(1, start + delay + attack);
    param.setValueAtTime(1, start + delay + attack + on);param.linearRampToValueAtTime(0, start + delay + attack + on + decay);
  }
  // Hold a fixed level until the next trigger.
  setLevelAt(level, when) {
    const param = this.source.offset;
    const current = this.note ? envelopeLevel(when - this.note.start, this.note.settings) : this.held;
    this.note = null;
    this.held = level;
    param.cancelScheduledValues(when);
    param.setValueAtTime(current, when);
    param.linearRampToValueAtTime(level, when + 0.015);
  }
  setParameters(settings) { this.settings = normalizeModuleSettings(settings); }
  readControl() {
    this.output.getFloatTimeDomainData(this.samples);
    return { level: Math.min(1, Math.max(0, this.samples.at(-1))), elapsed: this.note ? this.context.currentTime - this.note.start : null,
      settings: { ...(this.note?.settings ?? this.settings), enabled: true } };
  }
  stop(time) { this.source.stop(time); }
  dispose() { this.source.disconnect();this.output.disconnect(); }
}

export class IdealVCA {
  constructor(context, settings, envelope = null) {
    this.context = context;this.input = context.createGain();this.output = context.createGain();this.input.connect(this.output);
    this.control = envelope ? context.createGain() : null;
    this.inputs = { gain: this.output.gain };
    if (envelope) { this.output.gain.setValueAtTime(0, context.currentTime);envelope.output.connect(this.control);this.control.connect(this.output.gain); }
    this.setParameters(settings, true);
  }
  setParameters(settings, immediate = false, when = this.context.currentTime) {
    this.settings = normalizeModuleSettings(settings);
    const now = when, param = this.control?.gain ?? this.output.gain;
    param.cancelScheduledValues(now);
    if (immediate) param.setValueAtTime(this.settings.gain, now);else param.setTargetAtTime(this.settings.gain, now, 0.015);
  }
  dispose() { this.input.disconnect();this.output.disconnect();this.control?.disconnect(); }
}
