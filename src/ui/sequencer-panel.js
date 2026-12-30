import { OUTPUT, patchName } from '../audio/patch.js?v=phone-audio';
import { TRACKS, moduleSpec } from '../audio/catalog.js?v=phone-audio';
import { copyPattern, emptyPattern, knobName, lockedNote, MAX_PATTERNS, moveNote, NOTE, NOTE_NAMES, noteName, SCALES, STEP_COUNTS, TEMPO, trackIndex } from '../audio/sequence.js?v=phone-audio';

const KNOB = 'knob';
const DRAG = 9; // Pixels of vertical drag per note.
const options = (list, selected) => list.map(([value, label]) => `<option value="${value}"${String(value) === String(selected) ? ' selected' : ''}>${label}</option>`).join('');

// Draws and edits the sequence. The app owns the data and the audio.
// `getState()` returns { sequence, tracks, targets, playing, paused, canPlay, isPitched(id), pathOf(id), current }.
export function createSequencerPanel({ getState, onEdit, onKnobTarget, onPlay, onStarter, onAddTrack, onSelectModule, onStep, onShare }) {
  const $ = id => document.getElementById(id);
  const grid = $('seq-grid');
  let shown = 0, only = false, follow = true, structure = '', cursor = { row: null, step: 0 }, lit = null, frame = 0;
  const lastNotes = new Map();

  $('seq-steps').innerHTML = options(STEP_COUNTS.map(count => [count, count]));
  $('seq-root').innerHTML = options(NOTE_NAMES.map((name, index) => [index, name]));
  $('seq-scale').innerHTML = options(Object.entries(SCALES).map(([id, { name }]) => [id, name]));
  $('seq-tempo').min = TEMPO.min;$('seq-tempo').max = TEMPO.max;

  const pattern = () => getState().sequence.patterns[shown];
  const line = row => row === KNOB ? pattern().knob : pattern().notes[trackIndex(row)];
  const cellAt = (row, step) => grid.querySelector(`[data-row="${row}"][data-step="${step}"]`);
  const rows = () => [...getState().tracks, KNOB];

  function edit(row, step, value) {
    line(row)[step] = value;
    paint();
    onEdit();
  }

  // Rebuilt only when tracks or length change, so a drag or keyboard focus survives other updates.
  function build({ sequence, tracks }) {
    const next = [sequence.steps, ...tracks].join();
    if (next === structure) return;
    structure = next;
    const cells = (row, make) => Array.from({ length: sequence.steps }, (_, step) => `<td class="${step % 4 ? '' : 'beat'}" data-column="${step}">${make(row, step)}</td>`).join('');
    grid.innerHTML = `<table style="--steps:${sequence.steps}"><thead><tr><th scope="col"><span class="visually-hidden">Φωνή</span></th>${Array.from({ length: sequence.steps }, (_, step) => `<th scope="col" class="${step % 4 ? '' : 'beat'}" data-column="${step}">${step + 1}</th>`).join('')}</tr></thead><tbody>${
      tracks.map(id => `<tr class="seq-path" style="--track:var(--track-${trackIndex(id) + 1})"><td colspan="${sequence.steps + 1}"><div data-path="${id}"></div></td></tr><tr style="--track:var(--track-${trackIndex(id) + 1})"><th scope="row"><button type="button" class="seq-track" data-track="${id}"><strong>${moduleSpec(id).name}</strong></button></th>${cells(id, (row, step) => `<button type="button" class="seq-cell" data-row="${row}" data-step="${step}" tabindex="-1"><i></i><span></span></button>`)}</tr>`).join('')
    }<tr class="seq-knob-row"><th scope="row"><label for="seq-knob">Κουμπί</label><select id="seq-knob"></select></th>${cells(KNOB, (row, step) => `<div class="seq-bar" role="slider" aria-valuemin="0" aria-valuemax="100" data-row="${row}" data-step="${step}" tabindex="-1"><i></i><span></span></div>`)}</tr></tbody></table>`;
    lit = null;
  }

  function paint() {
    const { sequence, tracks, isPitched } = getState();
    if (!rows().includes(cursor.row)) cursor.row = tracks[0] ?? KNOB;
    cursor.step = Math.min(cursor.step, sequence.steps - 1);
    for (const cell of grid.querySelectorAll('[data-row]')) {
      const { row } = cell.dataset, step = Number(cell.dataset.step), value = line(row)[step], on = value !== null;
      const selected = row === cursor.row && step === cursor.step;
      cell.classList.toggle('on', on);
      cell.classList.toggle('selected', selected);
      cell.tabIndex = selected ? 0 : -1;
      let text = '', level = 0, spoken = 'κενό';
      if (row === KNOB) {
        if (on) { text = value; level = value; spoken = `${value}%`; }
        cell.setAttribute('aria-valuenow', value ?? 0);
        cell.setAttribute('aria-valuetext', on ? spoken : 'Κενό, κρατά την προηγούμενη τιμή');
        cell.setAttribute('aria-label', `Κουμπί, βήμα ${step + 1}`);
      } else {
        const note = on ? lockedNote(value, sequence) : null, pitched = isPitched(row);
        if (on) { text = pitched ? noteName(note) : '●'; level = pitched ? 12 + 88 * (note - NOTE.min) / (NOTE.max - NOTE.min) : 50; spoken = pitched ? text : 'χτύπημα'; }
        cell.setAttribute('aria-pressed', on);
        cell.setAttribute('aria-label', `${moduleSpec(row).name}, βήμα ${step + 1}, ${spoken}`);
      }
      cell.lastElementChild.textContent = text;
      cell.style.setProperty('--level', `${level}%`);
    }
    paintNoteTools();
  }

  function paintNoteTools() {
    const { sequence, isPitched } = getState(), { row, step } = cursor, value = line(row)?.[step] ?? null;
    const note = row !== KNOB && value !== null && isPitched(row) ? lockedNote(value, sequence) : null;
    $('seq-note').textContent = row === KNOB ? `Κουμπί · βήμα ${step + 1}: ${value === null ? 'κενό' : `${value}%`}` : `${moduleSpec(row).name} · βήμα ${step + 1}: ${value === null ? 'κενό' : note === null ? 'χτύπημα' : noteName(note)}`;
    for (const button of $('seq-note-tools').querySelectorAll('[data-move]')) button.disabled = note === null;
    $('seq-erase').disabled = value === null;
  }

  function select(row, step, focus = false) {
    cursor = { row, step };
    follow = false;
    paint();
    if (focus) cellAt(row, step)?.focus();
  }

  const defaultNote = row => lastNotes.get(row) ?? line(row).find(value => value !== null) ?? [69, 45, 57, 64, 72, 76][trackIndex(row)];
  function press(row, step) {
    const wasSelected = cursor.row === row && cursor.step === step, value = line(row)[step];
    select(row, step);
    if (row === KNOB) { if (value === null) edit(row, step, 50);return; }
    if (value === null) edit(row, step, lockedNote(defaultNote(row), getState().sequence));
    // A pitched note is selected first, so it can be changed without being erased.
    else if (wasSelected || !getState().isPitched(row)) edit(row, step, null);
  }
  function move(row, step, direction, count = 1) {
    let note = line(row)[step];
    if (note === null) return;
    for (let i = 0; i < count; i++) note = moveNote(note, direction, getState().sequence);
    lastNotes.set(row, note);
    edit(row, step, note);
  }
  // An octave keeps the note name, so it stays in the scale.
  function octave(row, step, direction) {
    const note = lockedNote(line(row)[step], getState().sequence) + 12 * direction;
    if (note < NOTE.min || note > NOTE.max) return;
    lastNotes.set(row, note);
    edit(row, step, note);
  }

  function dragNote(event, cell) {
    const { row } = cell.dataset, step = Number(cell.dataset.step), start = line(row)[step], { sequence, isPitched } = getState();
    if (start === null || !isPitched(row)) return;
    let moved = false;
    cell.setPointerCapture(event.pointerId);
    cell.onpointermove = pointer => {
      const count = Math.trunc((event.clientY - pointer.clientY) / DRAG);
      if (!moved && !count) return;
      if (!moved) { moved = true;select(row, step); }
      let note = lockedNote(start, sequence);
      for (let i = 0; i < Math.abs(count); i++) note = moveNote(note, Math.sign(count), sequence);
      lastNotes.set(row, note);
      if (line(row)[step] !== note) edit(row, step, note);
    };
    cell.onlostpointercapture = () => {
      cell.onpointermove = cell.onlostpointercapture = null;
      if (moved) { skipClick = true;setTimeout(() => { skipClick = false; }, 0); }
    };
  }

  // The knob row can be drawn in one stroke across several steps.
  function drawKnob(event, start) {
    const set = pointer => {
      const cell = document.elementFromPoint(pointer.clientX, start.getBoundingClientRect().top + 5)?.closest('.seq-bar');
      if (!cell) return;
      const box = cell.getBoundingClientRect(), step = Number(cell.dataset.step);
      const value = Math.round(Math.min(1, Math.max(0, (box.bottom - pointer.clientY) / box.height)) * 20) * 5;
      if (cursor.row !== KNOB || cursor.step !== step) select(KNOB, step);
      if (line(KNOB)[step] !== value) edit(KNOB, step, value);
    };
    start.setPointerCapture(event.pointerId);
    start.onpointermove = set;
    start.onlostpointercapture = () => { start.onpointermove = start.onlostpointercapture = null; };
    set(event);
  }

  let skipClick = false;
  grid.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !event.isPrimary) return;
    const cell = event.target.closest('[data-row]');
    if (!cell) return;
    follow = false;
    if (cell.dataset.row === KNOB) { drawKnob(event, cell);cell.focus({ preventScroll: true });event.preventDefault(); }
    else dragNote(event, cell);
  });
  grid.addEventListener('click', event => {
    if (skipClick) return;
    const track = event.target.closest('[data-track]');
    if (track) { onSelectModule(track.dataset.track);return; }
    const chip = event.target.closest('[data-chip]');
    if (chip) { onSelectModule(/^\d+$/.test(chip.dataset.chip) ? Number(chip.dataset.chip) : chip.dataset.chip);return; }
    const cell = event.target.closest('.seq-cell');
    if (cell) press(cell.dataset.row, Number(cell.dataset.step));
  });
  grid.addEventListener('keydown', event => {
    const cell = event.target.closest('[data-row]');
    if (!cell || event.ctrlKey || event.metaKey || event.altKey) return;
    const { row } = cell.dataset, step = Number(cell.dataset.step), all = rows(), { steps } = getState().sequence;
    const value = line(row)[step], up = event.key === 'ArrowUp', vertical = up || event.key === 'ArrowDown';
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') select(row, (step + (event.key === 'ArrowRight' ? 1 : steps - 1)) % steps, true);
    else if (vertical && row === KNOB && value !== null && !event.shiftKey) edit(row, step, Math.min(100, Math.max(0, value + (up ? 5 : -5))));
    else if (vertical && value !== null && !event.shiftKey && getState().isPitched(row)) move(row, step, up ? 1 : -1);
    else if (vertical) select(all[(all.indexOf(row) + (up ? all.length - 1 : 1)) % all.length], step, true);
    else if (event.key === 'Delete' || event.key === 'Backspace') edit(row, step, null);
    else if (row === KNOB && [' ', 'Enter'].includes(event.key)) edit(row, step, value === null ? 50 : null);
    else return;
    event.preventDefault();
  });
  grid.addEventListener('change', event => {
    if (event.target.id !== 'seq-knob') return;
    const [id, name] = event.target.value.split(':');
    onKnobTarget(name ? { id: /^\d+$/.test(id) ? Number(id) : id, name } : null);
  });

  $('seq-note-tools').addEventListener('click', event => {
    const { move: kind } = event.target.closest('[data-move]')?.dataset ?? {};
    if (!kind) return;
    const direction = kind.startsWith('+') ? 1 : -1;
    if (kind.endsWith('8')) octave(cursor.row, cursor.step, direction);else move(cursor.row, cursor.step, direction);
  });
  $('seq-erase').onclick = () => edit(cursor.row, cursor.step, null);

  function renderTempo() {
    const { tempo } = getState().sequence, slider = $('seq-tempo');
    slider.value = tempo;
    slider.style.setProperty('--progress', `${(tempo - TEMPO.min) / (TEMPO.max - TEMPO.min) * 100}%`);
    $('seq-tempo-value').textContent = `${Math.round(tempo)} BPM`;
  }
  const setting = (id, key) => $(id).addEventListener('change', event => {
    const value = Number(event.target.value);
    getState().sequence[key] = key === 'scale' ? event.target.value : value;
    onEdit();
    render();
  });
  setting('seq-steps', 'steps');setting('seq-root', 'root');setting('seq-scale', 'scale');
  $('seq-tempo').addEventListener('input', event => {
    getState().sequence.tempo = Number(event.target.value);
    renderTempo();
    onEdit();
  });
  $('seq-only').onchange = event => { only = event.target.checked; };

  $('seq-patterns').addEventListener('click', event => {
    const button = event.target.closest('[data-pattern]');
    if (!button) return;
    shown = Number(button.dataset.pattern);
    follow = false;
    render();
    $('seq-patterns').querySelector(`[data-pattern="${shown}"]`).focus();
  });
  const changePatterns = change => { follow = false;change(getState().sequence.patterns);onEdit();render(); };
  $('seq-copy').onclick = () => changePatterns(patterns => patterns.splice(++shown, 0, copyPattern(patterns[shown - 1])));
  $('seq-delete').onclick = () => changePatterns(patterns => {
    if (patterns.length === 1) patterns[0] = emptyPattern();
    else { patterns.splice(shown, 1);shown = Math.min(shown, patterns.length - 1); }
  });

  $('seq-play').onclick = onPlay;
  $('seq-starter').onclick = $('seq-starter-empty').onclick = onStarter;
  $('seq-add').onclick = $('seq-add-empty').onclick = onAddTrack;
  $('seq-share').onclick = onShare;

  function pathMarkup({ levels, envelopes, audible }) {
    const chip = id => id === OUTPUT ? `<span class="seq-speaker">${patchName(id)}</span>` : `<button type="button" class="seq-chip" data-chip="${id}" aria-label="Ρυθμίσεις ${patchName(id)}">${patchName(id).replace('Oscillator', 'Osc').replace('Envelope', 'Env')}</button>`;
    if (!levels.length) return '<em>Χωρίς ήχο: σύνδεσέ τη στη μήτρα με το Pitch ενός oscillator.</em>';
    return `<span aria-hidden="true">♪ →</span> ${levels.map(level => level.map(chip).join(' + ')).join(' <span aria-hidden="true">→</span> ')}${audible ? '' : ' <em>· δεν φτάνει στο ηχείο</em>'}${envelopes.length ? ` <span class="seq-starts">ξεκινά ${envelopes.map(chip).join(' + ')}</span>` : ''}`;
  }

  // Shows which components each sounding track drives.
  function flash({ pattern: index, step }) {
    const { sequence, tracks } = getState();
    const sounding = tracks.filter(id => sequence.patterns[index]?.notes[trackIndex(id)][step] !== null);
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) for (const id of sounding) for (const chip of grid.querySelectorAll(`[data-path="${id}"] :is(.seq-chip, .seq-speaker)`)) {
      chip.animate([{ background: 'var(--track)', color: '#0a150e' }, {}], { duration: 320, easing: 'ease-out' });
    }
    onStep(sounding);
  }

  function light(current) {
    const key = current ? `${current.pattern}:${current.step}` : null;
    if (key === lit) return;
    lit = key;
    if (current && getState().playing && !getState().paused) flash(current);
    if (current && follow && current.pattern !== shown) { shown = current.pattern;renderPatterns();paint(); }
    for (const cell of grid.querySelectorAll('.now')) cell.classList.remove('now');
    if (current?.pattern === shown) for (const cell of grid.querySelectorAll(`[data-column="${current.step}"]`)) cell.classList.add('now');
    for (const button of $('seq-patterns').children) button.classList.toggle('now', Number(button.dataset.pattern) === current?.pattern);
  }
  function animate() {
    cancelAnimationFrame(frame);
    const { playing, current } = getState();
    light(current);
    if (playing) frame = requestAnimationFrame(animate);
  }

  function renderPatterns() {
    const { patterns } = getState().sequence;
    $('seq-patterns').innerHTML = patterns.map((_, index) => `<button type="button" data-pattern="${index}" aria-pressed="${index === shown}" aria-label="Μοτίβο ${index + 1}">${index + 1}</button>`).join('');
    $('seq-copy').disabled = patterns.length >= MAX_PATTERNS;
    $('seq-delete').textContent = patterns.length === 1 ? 'Άδειασμα' : 'Διαγραφή';
  }

  function render() {
    const state = getState(), { sequence, tracks, targets, playing, paused, canPlay, isPitched } = state;
    $('seq-empty').hidden = tracks.length > 0;
    $('seq-body').hidden = $('seq-actions').hidden = !tracks.length;
    shown = Math.min(shown, sequence.patterns.length - 1);
    if (!tracks.length) { cancelAnimationFrame(frame);return; }
    build(state);
    $('seq-play').innerHTML = playing && !paused ? '<span aria-hidden="true">❚❚</span> Παύση' : `<span aria-hidden="true">▶</span> ${paused ? 'Συνέχεια' : 'Παίξε'}`;
    $('seq-play').disabled = !canPlay;
    renderTempo();
    $('seq-steps').value = sequence.steps;$('seq-root').value = sequence.root;$('seq-scale').value = sequence.scale;
    $('seq-root').disabled = sequence.scale === 'free';
    $('seq-add').disabled = tracks.length === TRACKS.length;
    const target = sequence.knobTarget;
    $('seq-knob').innerHTML = options([['', 'Κανένα'], ...targets.map(({ id, name }) => [`${id}:${name}`, `${moduleSpec(id).name} · ${knobName(name)}`])], target ? `${target.id}:${target.name}` : '');
    for (const path of grid.querySelectorAll('[data-path]')) path.innerHTML = pathMarkup(state.pathOf(path.dataset.path));
    renderPatterns();
    paint();
    lit = null;
    animate();
  }

  return {
    render,
    onlyPattern: () => only ? shown : null,
    reset() { shown = 0;follow = true;structure = '';lastNotes.clear();cursor = { row: null, step: 0 };only = $('seq-only').checked = false; },
    follow() { follow = true; }
  };
}
