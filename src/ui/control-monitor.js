import { idealSample } from '../audio/vco.js';

export class ControlMonitor {
  constructor(canvas, getSource, getEngine) {
    this.canvas = canvas;
    this.context = canvas.getContext('2d');
    this.getSource = getSource;
    this.getEngine = getEngine;
    this.history = [];
    this.lastSource = null;
    this.observer = new ResizeObserver(() => this.draw());
    this.observer.observe(canvas);
  }

  draw() {
    const ctx = this.context, source = this.getSource(), engine = this.getEngine();
    const reading = engine.controlSource && engine.readOscillator(engine.controlSource.target);
    const fast = source && source.frequency > 10;
    const seconds = fast ? 0.01 : 4;
    if (this.lastSource !== engine.controlSource) { this.history = [];this.lastSource = engine.controlSource; }
    if (reading && !fast) {
      const last = this.history.at(-1);
      if (!last || reading.time > last.time) this.history.push(reading);
      while (this.history.length && this.history[0].time < reading.time - 4) this.history.shift();
    }
    const width = this.canvas.clientWidth, height = this.canvas.clientHeight;
    if (!ctx || !width || !height) return;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    if (this.canvas.width !== Math.round(width * dpr) || this.canvas.height !== Math.round(height * dpr)) {
      this.canvas.width = Math.round(width * dpr);this.canvas.height = Math.round(height * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);ctx.clearRect(0, 0, width, height);
    const left = 32, right = width - 16, top = 18, bottom = height - 31;
    const middle = (top + bottom) / 2, scale = (bottom - top) / 2;
    ctx.lineWidth = 1;ctx.strokeStyle = '#354237';
    for (let i = 0; i <= 4; i++) {
      const x = left + i / 4 * (right - left);ctx.beginPath();ctx.moveTo(x, top);ctx.lineTo(x, bottom);ctx.stroke();
    }
    for (const y of [top, middle, bottom]) { ctx.beginPath();ctx.moveTo(left, y);ctx.lineTo(right, y);ctx.stroke(); }
    ctx.font = '11px "Segoe UI",sans-serif';ctx.fillStyle = '#a9b5ab';ctx.textAlign = 'left';
    ctx.fillText('+1', 4, top + 4);ctx.fillText('0', 11, middle + 4);ctx.fillText('−1', 4, bottom + 4);
    ctx.fillText(fast ? '0 ms' : reading ? '−4 s' : '0 s', left, height - 8);
    ctx.textAlign = 'right';ctx.fillText(fast ? '10 ms' : reading ? 'τώρα' : '4 s', right, height - 8);
    ctx.save();ctx.beginPath();ctx.rect(left, top - 4, right - left, bottom - top + 8);ctx.clip();
    ctx.strokeStyle = '#f0bb7a';ctx.lineWidth = 2;ctx.beginPath();
    if (reading && source && !fast) {
      this.history.forEach((point, i) => {
        const x = right - (reading.time - point.time) / 4 * (right - left), y = middle - point.cv * scale;
        if (i === 0) ctx.moveTo(x, y);else ctx.lineTo(x, y);
      });
    } else {
      const samples = engine.controlSource?.samples;
      const count = samples ? Math.min(samples.length - 1, Math.round(engine.context.sampleRate * seconds)) : 0;
      let start = 0;
      if (reading && samples) {
        for (let i = 1; i < samples.length - count; i++) if (samples[i - 1] <= 0 && samples[i] > 0) { start = i;break; }
      }
      for (let i = 0; i <= 500; i++) {
        const fraction = i / 500;
        const value = !source ? 0 : reading && samples ? samples[start + Math.round(fraction * count)]
          : source.amplitude * idealSample(fraction * seconds * source.frequency, source.waveform);
        const x = left + fraction * (right - left), y = middle - value * scale;
        if (i === 0) ctx.moveTo(x, y);else ctx.lineTo(x, y);
      }
    }
    ctx.stroke();ctx.restore();
  }
}
