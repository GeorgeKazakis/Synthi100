import { envelopeLevel, envelopeDuration } from '../audio/envelope-example.js';

export class EnvelopeMonitor {
  constructor(canvas, getSettings, getEngine) {
    this.canvas = canvas;this.context = canvas.getContext('2d');
    this.getSettings = getSettings;this.getEngine = getEngine;
    this.observer = new ResizeObserver(() => this.draw());this.observer.observe(canvas);
  }
  draw(reading = this.getEngine().readControl()) {
    const ctx = this.context, canvas = this.canvas, width = canvas.clientWidth, height = canvas.clientHeight;
    if (!ctx || !width || !height) return;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);canvas.height = Math.round(height * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);ctx.clearRect(0, 0, width, height);
    const settings = reading?.settings ?? this.getSettings(), duration = envelopeDuration(settings);
    const left = 30, right = width - 18, top = 26, bottom = height - 33;
    const x = time => left + time / duration * (right - left), y = value => bottom - value * (bottom - top);
    ctx.strokeStyle = '#354237';ctx.lineWidth = 1;
    for (const value of [0, 0.5, 1]) { ctx.beginPath();ctx.moveTo(left, y(value));ctx.lineTo(right, y(value));ctx.stroke(); }
    const ends = [0, settings.delay, settings.delay + settings.attack, settings.delay + settings.attack + settings.on, duration];
    ctx.font = '10px "Segoe UI",sans-serif';ctx.textAlign = 'center';
    if (settings.enabled) {
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = i % 2 ? '#f0bb7a0d' : '#f0bb7a06';ctx.fillRect(x(ends[i]), top, x(ends[i + 1]) - x(ends[i]), bottom - top);
        ctx.fillStyle = '#a9b5ab';
        if (x(ends[i + 1]) - x(ends[i]) > 25) ctx.fillText(['Delay', 'Attack', 'On', 'Decay'][i], x((ends[i] + ends[i + 1]) / 2), 14);
      }
    }
    ctx.strokeStyle = '#f0bb7a';ctx.lineWidth = 2;ctx.beginPath();
    for (let i = 0; i <= 500; i++) {
      const time = i / 500 * duration, level = settings.enabled ? envelopeLevel(time, settings) : reading?.level ?? settings.manualGain;
      if (i === 0) ctx.moveTo(x(time), y(level));else ctx.lineTo(x(time), y(level));
    }
    ctx.stroke();
    // The curve is the scheduled model. Only the dot/readout comes from real CV samples.
    if (reading?.elapsed !== null && reading?.elapsed !== undefined && reading.elapsed >= 0) {
      const px = x(Math.min(duration, reading.elapsed));
      ctx.strokeStyle = '#f0bb7a66';ctx.lineWidth = 1;ctx.beginPath();ctx.moveTo(px, top);ctx.lineTo(px, bottom);ctx.stroke();
      ctx.fillStyle = '#f0bb7a';ctx.beginPath();ctx.arc(px, y(reading.level), 4, 0, Math.PI * 2);ctx.fill();
    }
    ctx.fillStyle = '#a9b5ab';ctx.textAlign = 'left';ctx.fillText('1', 9, top + 4);ctx.fillText('0', 9, bottom + 3);ctx.fillText('0 s', left, height - 9);
    ctx.textAlign = 'right';ctx.fillText(`${duration.toFixed(2)} s`, right, height - 9);
  }
}
