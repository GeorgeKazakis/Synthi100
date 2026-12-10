import { idealSample } from '../audio/vco.js';

export class Scope {
  constructor(canvas, getState, getEngine, onDraw = () => {}) {
    this.canvas = canvas;
    this.getState = getState;
    this.getEngine = getEngine;
    this.onDraw = onDraw;
    this.context = canvas.getContext('2d');
    this.samples = new Float32Array(4096);
    this.frame = null;
    this.lastDraw = 0;
    this.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    this.resizeObserver = new ResizeObserver(() => this.draw());
    this.resizeObserver.observe(canvas);
    this.reducedMotion.addEventListener('change', () => this.update());
  }

  update() {
    cancelAnimationFrame(this.frame);
    this.draw();
    if (this.getEngine().playing && !this.reducedMotion.matches && !document.hidden) {
      const tick = time => {
        if (time - this.lastDraw > 1000 / 30) {
          this.draw();
          this.lastDraw = time;
        }
        this.frame = requestAnimationFrame(tick);
      };
      this.frame = requestAnimationFrame(tick);
    }
  }

  draw() {
    this.onDraw();
    const ctx = this.context;
    if (!ctx) return;
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    if (!width || !height) return;
    const dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
    if (this.canvas.width !== Math.round(width * dpr) || this.canvas.height !== Math.round(height * dpr)) {
      this.canvas.width = Math.round(width * dpr);
      this.canvas.height = Math.round(height * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const left = 32, right = width - 14, top = 18, bottom = height - 38;
    const middle = (top + bottom) / 2;
    const scale = (bottom - top) / 2;
    ctx.lineWidth = 1;
    for (let x = 0; x <= 10; x++) {
      const px = left + x / 10 * (right - left);
      ctx.strokeStyle = x === 5 ? '#30402c' : '#203021';
      ctx.beginPath(); ctx.moveTo(px, top); ctx.lineTo(px, bottom); ctx.stroke();
    }
    for (let y = 0; y <= 8; y++) {
      const py = top + y / 8 * (bottom - top);
      ctx.strokeStyle = y === 4 ? '#45583c' : '#203021';
      ctx.beginPath(); ctx.moveTo(left, py); ctx.lineTo(right, py); ctx.stroke();
    }
    const state = this.getState();
    const engine = this.getEngine();
    let start = 0;
    let count = 0;
    if (engine.playing) {
      engine.analyser.getFloatTimeDomainData(this.samples);
      count = Math.min(Math.round(engine.context.sampleRate * 0.01), this.samples.length - 1);
      // Rising zero-crossing trigger stabilizes a real audio trace.
      for (let i = 1; i < this.samples.length - count; i++) {
        if (this.samples[i - 1] <= 0 && this.samples[i] > 0) { start = i; break; }
      }
    }
    ctx.save();
    ctx.beginPath();ctx.rect(left, top - 4, right - left, bottom - top + 8);ctx.clip();
    ctx.strokeStyle = '#c0ed82'; ctx.lineWidth = 2;
    ctx.shadowColor = '#a4db68'; ctx.shadowBlur = 7;
    ctx.beginPath();
    const steps = Math.max(2, Math.floor(right - left));
    for (let i = 0; i <= steps; i++) {
      const fraction = i / steps;
      const value = engine.playing
        ? this.samples[start + Math.round(fraction * count)]
        : state.amplitude * idealSample(fraction * 0.01 * state.frequency, state.waveform);
      const x = left + fraction * (right - left);
      const y = middle - value * scale;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();ctx.restore();
  }
}
