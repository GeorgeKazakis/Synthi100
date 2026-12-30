import { acceptsPin, OUTPUT, patchName, portLabel } from '../audio/patch.js?v=octave-bank';
import { isEnvelope, isFilter, isOscillator } from '../audio/catalog.js?v=octave-bank';
import { ChainEngine } from '../audio/chain-engine.js?v=demo';
import { DEMO, DEMO_CHAIN, DEMO_CONTROLS, DEMO_PINS, DemoPerformer, demoSettings } from '../audio/demo-performance.js';
import { EventScheduler } from '../audio/event-scheduler.js';
import { SIXTEENTH } from '../audio/invention.js';

const COLUMNS = [1, 'lp1', 'vca1', 'env1', 'env3', 2, 'lp2', 'vca2', 'env2'];
const ROWS = [['lp1', 'in'], ['lp1', 'cutoff'], ['vca1', 'in'], ['vca1', 'gain'], ['lp2', 'in'], ['vca2', 'in'], ['vca2', 'gain'], [OUTPUT, 'out']];
const WINDOW = 32 * SIXTEENTH; // seconds visible in the piano roll
const NOTES = DEMO.events.filter(event => event.type === 'note');
const PITCHES = NOTES.map(note => Math.log2(note.frequency));
const LOW = Math.min(...PITCHES), HIGH = Math.max(...PITCHES);
const hertz = new Intl.NumberFormat('el-GR', { maximumFractionDigits: 0 });
const short = id => isOscillator(id) ? `OSC ${id}` : isEnvelope(id) ? `ENV ${id.at(-1)}` : patchName(id);

// The demo owns its engine and settings. It never reads or writes the workshop patch.
export function createDemoPlayer({ beforePlay, load }) {
  const $ = id => document.getElementById(id);
  const engine = new ChainEngine();
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const canvas = $('demo-roll');
  let scheduler = null, frame = 0, lastDraw = 0, current = -1, request = 0;

  $('demo-steps').innerHTML = DEMO.steps.map((step, index) => `<li><button type="button" data-step="${index}">${step.title}<i></i></button></li>`).join('');
  $('demo-modules').innerHTML = COLUMNS.map(id => `<div class="demo-module" data-id="${id}" data-kind="${isOscillator(id) ? 'osc' : isEnvelope(id) ? 'env' : isFilter(id) ? 'filter' : 'vca'}"><span>${patchName(id)}</span><strong>—</strong><i></i></div>`).join('');
  $('demo-matrix').innerHTML = `<table><thead><tr><th scope="col"><span class="matrix-corner">IN / OUT</span></th>${COLUMNS.map(id => `<th scope="col">${short(id)}</th>`).join('')}</tr></thead>
    <tbody>${ROWS.map(([id, port]) => `<tr><th scope="row">${id === OUTPUT ? 'Master' : short(id)} <small>${id === OUTPUT ? 'OUT' : portLabel(id, port)}</small></th>${COLUMNS.map(from => {
      const index = DEMO_PINS.findIndex(pin => pin.from === from && pin.id === id && pin.port === port);
      return `<td>${acceptsPin(from, id, port) ? `<span class="demo-pin"${index < 0 ? '' : ` data-pin="${index}"`} data-signal="${isEnvelope(from) ? 'cv' : 'audio'}"></span>` : '·'}</td>`;
    }).join('')}</tr>`).join('')}</tbody></table>`;
  const modules = new Map(COLUMNS.map(id => {
    const element = $('demo-modules').querySelector(`[data-id="${id}"]`);
    return [id, { element, value: element.querySelector('strong'), meter: element.querySelector('i') }];
  }));

  function showStep(index) {
    if (index === current) return;
    current = index;
    const step = DEMO.steps[index];
    $('demo-caption').textContent = step.caption;
    document.querySelectorAll('[data-step]').forEach((button, i) => {
      if (i === index) button.setAttribute('aria-current', 'step');else button.removeAttribute('aria-current');
    });
    for (const [id, { element }] of modules) {
      element.classList.toggle('active', step.active.includes(id));
      element.classList.toggle('fresh', step.fresh.includes(id));
    }
    const previous = index ? DEMO.steps[index - 1].pins : 0;
    document.querySelectorAll('.demo-pin[data-pin]').forEach(pin => {
      pin.classList.toggle('on', Number(pin.dataset.pin) < step.pins);
      pin.classList.toggle('fresh', Number(pin.dataset.pin) >= previous && Number(pin.dataset.pin) < step.pins);
    });
  }

  function readModule(id, step, position) {
    if (!step.active.includes(id)) return ['—', 0];
    if (isOscillator(id)) {
      const voice = id === 1 ? 'upper' : 'lower';
      const note = NOTES.findLast(item => item.voice === voice && item.time <= position && item.time >= step.start);
      return [note ? `${note.name} · ${hertz.format(note.frequency)} Hz` : '—', note ? (Math.log2(note.frequency) - LOW) / (HIGH - LOW) : 0];
    }
    if (isFilter(id)) {
      const filter = engine.readFilter(id);
      if (!filter) return ['—', 0];
      if (id === 'lp1' && step.filter.enabled === false) return ['Bypass', 0];
      return [`${hertz.format(filter.cutoff)} Hz`, Math.log2(filter.cutoff / 100) / Math.log2(120)];
    }
    const level = engine.readEnvelope(isEnvelope(id) ? id : id === 'vca1' ? 'env1' : 'env2')?.level ?? 0;
    return [`${Math.round(level * 100)}%`, level];
  }

  function drawRoll(position) {
    const width = canvas.clientWidth, height = canvas.clientHeight, context = canvas.getContext('2d');
    if (!width || !context) return;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio);canvas.height = Math.round(height * ratio);
    }
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);
    // Reduced motion turns pages instead of scrolling.
    const left = reducedMotion.matches ? Math.floor(position / WINDOW) * WINDOW : position - WINDOW * 0.25;
    const x = time => (time - left) / WINDOW * width;
    context.fillStyle = '#8fae93';
    for (const step of DEMO.steps) context.fillRect(x(step.start), 0, 1, height);
    for (const note of NOTES) {
      if (note.time + note.duration < left || note.time > left + WINDOW) continue;
      const sounding = position >= note.time && position < note.time + note.duration;
      const y = 8 + (1 - (Math.log2(note.frequency) - LOW) / (HIGH - LOW)) * (height - 22);
      context.globalAlpha = sounding ? 1 : 0.5;
      context.fillStyle = sounding ? '#ffffff' : note.voice === 'upper' ? '#c6eb9c' : '#f3bb83';
      context.fillRect(x(note.time), y, Math.max(2, note.duration / WINDOW * width - 2), 6);
    }
    context.globalAlpha = 1;
    context.fillStyle = '#eaf2e9';
    context.fillRect(x(position), 0, 2, height);
  }

  function draw() {
    const position = Math.max(0, scheduler?.position ?? 0);
    const index = Math.max(0, DEMO.steps.findLastIndex(step => step.start <= position + 1e-6));
    const step = DEMO.steps[index];
    showStep(index);
    document.querySelectorAll('[data-step] i').forEach((bar, i) => {
      const { start, end } = DEMO.steps[i];
      bar.style.transform = `scaleX(${Math.min(1, Math.max(0, (position - start) / (end - start)))})`;
    });
    for (const [id, { value, meter }] of modules) {
      const [text, level] = readModule(id, step, position);
      if (value.textContent !== text) value.textContent = text;
      meter.style.transform = `scaleX(${Math.min(1, Math.max(0, level))})`;
    }
    drawRoll(position);
  }
  function animate(time) {
    if (!engine.playing) return;
    if (time - lastDraw > (reducedMotion.matches ? 250 : 33)) { draw();lastDraw = time; }
    frame = requestAnimationFrame(animate);
  }

  function setPlaying(playing) {
    $('demo-play').hidden = playing;
    $('demo-stop').hidden = !playing;
    $('demo').classList.toggle('playing', playing);
  }
  function stop() {
    ++request;
    scheduler?.stop();
    cancelAnimationFrame(frame);
    if (engine.playing) engine.stop();
    setPlaying(false);
  }
  async function play(index = 0) {
    stop();
    beforePlay();
    const id = ++request;
    $('demo-error').hidden = true;
    $('demo-stage').hidden = false;
    try {
      const settings = demoSettings();
      await engine.start(DEMO_CHAIN.map(key => settings.get(key)), DEMO_CONTROLS.map(key => settings.get(key)), null,
        DEMO_PINS, { autoTrigger: false });
      if (id !== request) { engine.stop();return; }
      const performer = new DemoPerformer(engine);
      scheduler = new EventScheduler(engine.context, DEMO.events, (event, when) => performer.dispatch(event, when), {
        duration: DEMO.duration,
        onEnd: () => {
          stop();
          $('demo-play').innerHTML = '<span aria-hidden="true">▶</span> Παίξε το ξανά';
          $('demo-caption').textContent = 'Αυτό ήταν όλο: εννέα μονάδες και εννέα συνδέσεις. Δοκίμασε τώρα να τις αλλάξεις.';
        }
      });
      scheduler.start(DEMO.steps[index].start);
      setPlaying(true);
      $('demo-stop').focus({ preventScroll: true });
      frame = requestAnimationFrame(animate);
    } catch (error) {
      stop();
      $('demo-error').textContent = error.message;
      $('demo-error').hidden = false;
    }
  }
  engine.onStateChange = playing => { if (!playing) { scheduler?.stop();setPlaying(false); } };

  $('demo-play').addEventListener('click', () => play());
  $('demo-stop').addEventListener('click', () => { stop();$('demo-play').focus({ preventScroll: true }); });
  $('demo-steps').addEventListener('click', event => {
    const button = event.target.closest('[data-step]');
    if (button) play(Number(button.dataset.step));
  });
  $('demo-load').addEventListener('click', () => { stop();load(); });
  return { stop };
}
