export class LFOMonitor {
  constructor(canvas, getState, getEngine, report) {
    this.canvas = canvas;
    this.context = canvas.getContext('2d');
    this.getState = getState;
    this.getEngine = getEngine;
    this.report = report;
    this.history = [];
    this.lastSource = null;
    this.resizeObserver = new ResizeObserver(() => this.draw());
    this.resizeObserver.observe(canvas);
  }

  draw() {
    const engine = this.getEngine();
    const state = this.getState();
    const reading = engine.readModulation();
    if (this.lastSource !== engine.lfo) {
      this.history = [];
      this.lastSource = engine.lfo;
    }
    if (reading) {
      const last = this.history[this.history.length - 1];
      if (!last || reading.time > last.time) this.history.push(reading);
      while (this.history.length && this.history[0].time < reading.time - 4) this.history.shift();
    }
    this.report(reading);
    const ctx = this.context;
    if (!ctx) return;
    const width = this.canvas.clientWidth, height = this.canvas.clientHeight;
    if (!width || !height) return;
    const dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
    if (this.canvas.width !== Math.round(width * dpr) || this.canvas.height !== Math.round(height * dpr)) {
      this.canvas.width = Math.round(width * dpr);
      this.canvas.height = Math.round(height * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const left = 34, right = width - 18, top = 20, bottom = height - 33;
    const middle = (top + bottom) / 2, scale = (bottom - top) / 2;
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#354237';
    for (let i = 0; i <= 4; i++) {
      const x = left + i / 4 * (right - left);
      ctx.beginPath();ctx.moveTo(x, top);ctx.lineTo(x, bottom);ctx.stroke();
    }
    for (const y of [top, middle, bottom]) {
      ctx.beginPath();ctx.moveTo(left, y);ctx.lineTo(right, y);ctx.stroke();
    }
    ctx.font = '11px "Segoe UI", sans-serif';
    ctx.fillStyle = '#a9b5ab';
    ctx.textAlign = 'left';ctx.fillText('+1', 5, top + 4);ctx.fillText('0', 12, middle + 4);ctx.fillText('−1', 5, bottom + 4);
    ctx.fillText(reading ? '−4 s' : '0 s', left, height - 8);
    ctx.textAlign = 'center';ctx.fillText(reading ? '−2 s' : '2 s', (left + right) / 2, height - 8);
    ctx.textAlign = 'right';ctx.fillText(reading ? 'τώρα' : '4 s', right, height - 8);
    ctx.strokeStyle = '#f0bb7a';ctx.lineWidth = 2;
    ctx.beginPath();
    if (reading) {
      this.history.forEach((point, i) => {
        const x = right - (reading.time - point.time) / 4 * (right - left);
        const y = middle - point.cv * scale;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
    } else {
      for (let i = 0; i <= 400; i++) {
        const x = left + i / 400 * (right - left);
        const y = middle - Math.sin(2 * Math.PI * state.lfoRate * i / 400 * 4) * scale;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
    }
    ctx.stroke();
    if (reading) {
      ctx.fillStyle = '#f0bb7a';ctx.beginPath();ctx.arc(right, middle - reading.cv * scale, 4, 0, 2 * Math.PI);ctx.fill();
    }
  }
}
