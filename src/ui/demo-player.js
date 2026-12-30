import { acceptsPin, OUTPUT, patchName, portLabel } from '../audio/patch.js?v=phone-audio';
import { isEnvelope, isFilter, isNoise, isOscillator } from '../audio/catalog.js?v=phone-audio';
import { ChainEngine } from '../audio/chain-engine.js?v=phone-audio';
import { DemoPerformer, SONGS } from '../audio/demo-performance.js?v=phone-audio';
import { EventScheduler } from '../audio/event-scheduler.js?v=phone-audio';

const VISIBLE = 32; // sixteenths in the piano roll
const hertz = new Intl.NumberFormat('el-GR', { maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat('el-GR', { maximumFractionDigits: 1 });
const short = id => isOscillator(id) ? `OSC ${id}` : isEnvelope(id) ? `ENV ${id.at(-1)}` : patchName(id);

// The demo owns its engine and settings. It never reads or writes the workshop patch.
export function createDemoPlayer({ beforePlay, load }) {
  const $ = id => document.getElementById(id);
  const engine = new ChainEngine();
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const canvas = $('demo-roll');
  let scheduler = null, frame = 0, lastDraw = 0, current = -1, request = 0;

  let song, notes, low, high, modules;

  $('demo-songs').insertAdjacentHTML('beforeend', SONGS.map((item, index) => `<label><input type="radio" name="demo-song" value="${index}"${index ? '' : ' checked'}><span><strong>${item.title}</strong><small>${item.style}</small></span></label>`).join(''));

  function chooseSong(index) {
    song = SONGS[index];
    current = -1;
    notes = song.events.filter(event => event.type === 'note');
    const pitches = notes.filter(note => note.name).map(note => Math.log2(note.frequency));
    low = Math.min(...pitches);high = Math.max(...pitches);
    const rows = [];
    for (const { id, port } of song.pins) if (!rows.some(row => row.id === id && row.port === port)) rows.push({ id, port });
    rows.sort((a, b) => (a.id === OUTPUT) - (b.id === OUTPUT));
    $('demo-steps').innerHTML = song.steps.map((step, i) => `<li><button type="button" data-step="${i}">${step.title}<i></i></button></li>`).join('');
    $('demo-modules').innerHTML = song.order.map(id => `<div class="demo-module" data-id="${id}" data-kind="${isOscillator(id) || isNoise(id) ? 'osc' : isEnvelope(id) ? 'env' : isFilter(id) ? 'filter' : 'vca'}"><span>${patchName(id)}</span><strong>—</strong><i></i></div>`).join('');
    $('demo-matrix').innerHTML = `<table><thead><tr><th scope="col"><span class="matrix-corner">IN / OUT</span></th>${song.order.map(id => `<th scope="col">${short(id)}</th>`).join('')}</tr></thead>
      <tbody>${rows.map(({ id, port }) => `<tr><th scope="row">${id === OUTPUT ? 'Master' : short(id)} <small>${id === OUTPUT ? 'OUT' : portLabel(id, port)}</small></th>${song.order.map(from => {
        const pin = song.pins.findIndex(item => item.from === from && item.id === id && item.port === port);
        return `<td>${acceptsPin(from, id, port) ? `<span class="demo-pin"${pin < 0 ? '' : ` data-pin="${pin}"`} data-signal="${isEnvelope(from) || port === 'pitch' ? 'cv' : 'audio'}"></span>` : '·'}</td>`;
      }).join('')}</tr>`).join('')}</tbody></table>`;
    $('demo-credit').innerHTML = song.credit;
    modules = new Map(song.order.map(id => {
      const element = $('demo-modules').querySelector(`[data-id="${id}"]`);
      return [id, { element, value: element.querySelector('strong'), meter: element.querySelector('i') }];
    }));
  }

  function showStep(index) {
    if (index === current) return;
    current = index;
    const step = song.steps[index];
    $('demo-caption').textContent = step.caption;
    $('demo-steps').querySelectorAll('button').forEach((button, i) => {
      if (i === index) button.setAttribute('aria-current', 'step');else button.removeAttribute('aria-current');
    });
    for (const [id, { element }] of modules) {
      element.classList.toggle('active', step.active.includes(id));
      element.classList.toggle('fresh', step.fresh.includes(id));
    }
    const previous = index ? song.steps[index - 1].pins : 0;
    $('demo-matrix').querySelectorAll('[data-pin]').forEach(pin => {
      pin.classList.toggle('on', Number(pin.dataset.pin) < step.pins);
      pin.classList.toggle('fresh', Number(pin.dataset.pin) >= previous && Number(pin.dataset.pin) < step.pins);
    });
  }

  function readModule(id, step, position) {
    if (!step.active.includes(id)) return ['—', 0];
    const settings = step.state.find(item => item.id === id) ?? song.settings().get(id);
    if (isNoise(id)) return [`Level ${Math.round(settings.level * 100)}%`, settings.level];
    if (isOscillator(id)) {
      // A low-frequency source has no notes of its own.
      if (!Object.values(song.voices).some(voice => voice.source === id)) return [`${decimal.format(settings.frequency)} Hz · LFO`, settings.depth];
      const note = notes.findLast(item => song.voices[item.voice].source === id && item.time <= position && item.time >= step.start);
      if (!note) return ['—', 0];
      if (note.glideTo) return [`${hertz.format(note.frequency)} → ${hertz.format(note.glideTo)} Hz`, position < note.time + note.duration ? 1 : 0];
      return [`${note.name} · ${hertz.format(note.frequency)} Hz`, (Math.log2(note.frequency) - low) / (high - low)];
    }
    if (isFilter(id)) {
      const filter = engine.readFilter(id);
      if (!filter) return ['—', 0];
      if (settings.enabled === false) return ['Bypass', 0];
      return [`${hertz.format(filter.cutoff)} Hz`, Math.log2(filter.cutoff / 100) / Math.log2(120)];
    }
    const level = isEnvelope(id) || settings.envelope ? engine.readEnvelope(isEnvelope(id) ? id : settings.envelope)?.level ?? 0 : settings.gain;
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
    const visible = VISIBLE * song.sixteenth;
    // Reduced motion turns pages instead of scrolling.
    const left = reducedMotion.matches ? Math.floor(position / visible) * visible : position - visible * 0.25;
    const x = time => (time - left) / visible * width;
    context.fillStyle = '#8fae93';
    for (const step of song.steps) context.fillRect(x(step.start), 0, 1, height);
    for (const note of notes) {
      if (note.time + note.duration < left || note.time > left + visible) continue;
      const sounding = position >= note.time && position < note.time + note.duration;
      // Drum hits sit on their own line below the pitched notes.
      const y = note.name ? 8 + (1 - (Math.log2(note.frequency) - low) / (high - low)) * (height - 38) : height - (note.frequency ? 11 : 20);
      context.globalAlpha = sounding ? 1 : 0.5;
      context.fillStyle = sounding ? '#ffffff' : song.voices[note.voice].colour;
      context.fillRect(x(note.time), y, Math.max(2, note.duration / visible * width - 2), 6);
    }
    context.globalAlpha = 1;
    context.fillStyle = '#eaf2e9';
    context.fillRect(x(position), 0, 2, height);
  }

  function draw() {
    const position = Math.max(0, scheduler?.position ?? 0);
    const index = Math.max(0, song.steps.findLastIndex(step => step.start <= position + 1e-6));
    const step = song.steps[index];
    showStep(index);
    $('demo-steps').querySelectorAll('i').forEach((bar, i) => {
      const { start, end } = song.steps[i];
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
    if (!engine.playing || engine.paused) return;
    if (time - lastDraw > (reducedMotion.matches ? 250 : 33)) { draw();lastDraw = time; }
    frame = requestAnimationFrame(animate);
  }

  const LABELS = { idle: ['▶', 'Παίξε το demo'], playing: ['❚❚', 'Παύση'], paused: ['▶', 'Συνέχεια'], ended: ['▶', 'Παίξε το ξανά'] };
  function setState(state) {
    const [icon, label] = LABELS[state];
    $('demo-play').innerHTML = `<span aria-hidden="true">${icon}</span> ${label}`;
    $('demo-restart').hidden = state === 'idle' || state === 'ended';
  }
  function pause() {
    if (!engine.playing || engine.paused) return;
    engine.pause();
    cancelAnimationFrame(frame);
    setState('paused');
  }
  async function resume() {
    beforePlay();
    await engine.resume();
    if (!engine.playing || engine.paused) return;
    setState('playing');
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(animate);
  }
  function stop() {
    ++request;
    scheduler?.stop();
    cancelAnimationFrame(frame);
    if (engine.playing) engine.stop();
    setState('idle');
  }
  async function play(index = 0) {
    stop();
    beforePlay();
    const id = ++request;
    $('demo-error').hidden = true;
    $('demo-stage').hidden = false;
    try {
      const settings = song.settings();
      // Begin in the state of the chosen step, before the first event arrives.
      for (const item of song.steps[index].state) settings.set(item.id, item);
      await engine.start(song.chain.map(key => settings.get(key)), song.controls.map(key => settings.get(key)), null,
        song.pins, { autoTrigger: false });
      if (id !== request) { engine.stop();return; }
      const performer = new DemoPerformer(engine, song);
      scheduler = new EventScheduler(engine.context, song.events, (event, when) => performer.dispatch(event, when), {
        duration: song.duration,
        onEnd: () => {
          stop();
          setState('ended');
          $('demo-caption').textContent = `Αυτό ήταν όλο: ${song.order.length} μονάδες και ${song.pins.length} συνδέσεις. Δοκίμασε τώρα να τις αλλάξεις.`;
        }
      });
      scheduler.start(song.steps[index].start);
      setState('playing');
      frame = requestAnimationFrame(animate);
    } catch (error) {
      stop();
      $('demo-error').textContent = error.message;
      $('demo-error').hidden = false;
    }
  }
  engine.onStateChange = playing => { if (!playing) { scheduler?.stop();setState('idle'); } };

  $('demo-play').addEventListener('click', () => {
    if (!engine.playing) play();
    else if (engine.paused) resume();
    else pause();
  });
  $('demo-restart').addEventListener('click', () => { play();$('demo-play').focus({ preventScroll: true }); });
  $('demo-steps').addEventListener('click', event => {
    const button = event.target.closest('[data-step]');
    if (button) play(Number(button.dataset.step));
  });
  $('demo-load').addEventListener('click', () => { stop();load(song); });
  $('demo-songs').addEventListener('change', event => {
    chooseSong(Number(event.target.value));
    play();
  });
  chooseSong(Number(document.querySelector('[name=demo-song]:checked').value));
  return { stop, pause };
}
