import { isEnvelope, isFilter, isNoise, isOctaveBank, isOscillator, isRingModulator, isTrack, isVCA } from '../audio/catalog.js?v=phone-audio';
import { acceptsPin, OUTPUT, patchInputs, patchName, portLabel, samePin, signalPath } from '../audio/patch.js?v=phone-audio';

const isControl = port => ['pitch', 'cutoff', 'gain', 'trigger'].includes(port);
const shortName = id => isOscillator(id) ? `OSC ${id}` : isEnvelope(id) ? `ENV ${id.at(-1)}` : isTrack(id) ? `SEQ ${patchName(id).at(-1)}` : isRingModulator(id) ? 'RING' : patchName(id);
const readId = value => /^\d+$/.test(value) ? Number(value) : value;
const family = id => {
  if (isOscillator(id)) return ['osc', 'Oscillator'];
  if (isNoise(id)) return ['noise', 'Noise'];
  if (isFilter(id) || isOctaveBank(id)) return ['filter', 'Filter'];
  if (isVCA(id)) return ['vca', 'Amplifier'];
  if (isEnvelope(id)) return ['env', 'Envelope'];
  if (isTrack(id)) return ['seq', 'Sequencer'];
  if (isRingModulator(id)) return ['ring', 'Ring modulation'];
  return ['out', 'Output'];
};
const controlPath = (pins, edge) => {
  if (isControl(edge.port)) return true;
  if (edge.port !== 'in') return false;
  const seen = new Set([edge.id]);
  for (const id of seen) {
    for (const pin of pins.filter(item => item.from === id)) {
      if (pin.port === 'pitch') return true;
      if (pin.port === 'in') seen.add(pin.id);
    }
  }
  return false;
};

export function createPatchWorkbench({ select, connect, deploy, announce, describe }) {
  const $ = id => document.getElementById(id);
  const matrix = $('patch-matrix'), board = $('patch-board'), trace = $('patch-trace');
  const positions = new Map();
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let state, activePin = null, tracing = false, picked = null, cableDrag = null, skipClick = false;
  let frame = 0, lastFrame = 0;

  function chosenPin() {
    return state.pins.find(pin => activePin && samePin(activePin, pin)) ??
      state.pins.find(pin => pin.id === OUTPUT) ?? state.pins[0];
  }

  function renderMatrix({ ids, pins, selected }, selectedEdge) {
    // Trigger rows need a sequencer track to be useful.
    const sockets = [...ids, OUTPUT].flatMap(id => patchInputs(id).map(port => ({ id, port }))).filter(({ port }) => port !== 'trigger' || ids.some(isTrack));
    const columns = new Map(ids.map((id, index) => [id, index + 1]));
    const cells = new Map(pins.map(pin => [`${pin.from}:${pin.id}:${pin.port}`, pin]));
    const axis = id => `<button type="button" class="patch-axis" data-family="${family(id)[0]}" data-module="${id}" aria-label="${patchName(id)}" aria-pressed="${id === selected}">${shortName(id)}</button>`;
    matrix.innerHTML = ids.length ? `<table>
      <thead><tr><th scope="col"><span class="matrix-corner">IN / OUT</span></th>${ids.map(id => `<th scope="col" data-column="${columns.get(id)}">${axis(id)}</th>`).join('')}</tr></thead>
      <tbody>${sockets.map(({ id, port }, index) => `<tr class="${sockets[index - 1]?.id !== id ? 'socket-group' : ''}"><th scope="row">${id === OUTPUT ? '<span class="speaker-label">Master</span>' : axis(id)} <small>${id === OUTPUT ? 'OUT' : portLabel(id, port)}</small></th>${ids.map(from => {
        const col = columns.get(from);
        if (!acceptsPin(from, id, port)) return `<td data-column="${col}" class="patch-incompatible" aria-label="Ασύμβατες θύρες">·</td>`;
        const pin = cells.get(`${from}:${id}:${port}`);
        const current = tracing && pin && pin === selectedEdge;
        const signal = (pin ? controlPath(pins, pin) : isControl(port)) ? 'cv' : 'audio';
        const label = `${patchName(from)} → ${patchName(id)} · ${portLabel(id, port)}`;
        return `<td data-column="${col}"><button type="button" class="patch-pin${current ? ' current' : ''}" data-signal="${signal}" aria-label="${label}" aria-pressed="${Boolean(pin)}" data-from="${from}" data-to="${id}" data-port="${port}"><span></span></button></td>`;
      }).join('')}</tr>`).join('')}</tbody></table>` : '<p class="patch-empty">Πρόσθεσε μια μονάδα από τον κατάλογο.</p>';
  }

  function tracedPins() {
    return new Set(signalPath(state.pins, chosenPin()));
  }

  function renderBoard(selectedEdge) {
    const { ids, pins, selected } = state;
    const nodes = [...ids, OUTPUT];
    const highlighted = tracedPins();
    const activeNodes = new Set([...highlighted].flatMap(pin => [pin.from, pin.id]));
    const levels = new Map(), rows = new Map();
    function rank(id) {
      if (!levels.has(id)) {
        const input = pins.filter(pin => pin.id === id);
        levels.set(id, input.length ? 1 + Math.max(...input.map(pin => rank(pin.from))) : 0);
      }
      return levels.get(id);
    }
    const defaultPoints = nodes.map(id => {
      const col = rank(id), row = rows.get(col) ?? 0;
      rows.set(col, row + 1);
      return { x: 18 + col * 191, y: 22 + row * 146 };
    });
    const points = nodes.map((id, index) => positions.get(id) ?? defaultPoints[index]);
    const bounds = [...defaultPoints, ...points];
    const width = Math.max(...bounds.map(point => point.x + 168));
    const height = Math.max(...bounds.map(point => point.y + 137));
    board.innerHTML = `<div class="patch-canvas" style="width:${width}px;height:${height}px"><canvas aria-hidden="true"></canvas>${nodes.map((id, index) => {
      const { x, y } = points[index];
      const [kind, label] = family(id);
      const inputs = patchInputs(id).map(port => {
        const connected = pins.some(pin => pin.id === id && pin.port === port);
        return `<button type="button" data-wire-input="${id}:${port}" data-to="${id}" data-port="${port}" data-connected="${connected}" data-signal="${isControl(port) ? 'cv' : 'audio'}" aria-label="${patchName(id)} · ${portLabel(id, port)}"><i></i>${portLabel(id, port)}</button>`;
      }).join('');
      const output = id === OUTPUT ? '' : `<button type="button" data-source="${id}" aria-label="Έξοδος ${patchName(id)}" aria-pressed="${picked === id}" data-connected="${pins.some(pin => pin.from === id)}">Out<i></i></button>`;
      const title = id === OUTPUT ? `<strong class="patch-node-title">${patchName(id)}</strong>` : `<button type="button" class="patch-node-title" aria-pressed="${id === selected}" data-module="${id}">${patchName(id)}</button>`;
      return `<article class="patch-node${id === selected ? ' selected' : ''}${selectedEdge && !activeNodes.has(id) && id !== selected && id !== picked ? ' outside-path' : ''}" data-family="${kind}" data-node="${id}" style="left:${x}px;top:${y}px">
        <div class="patch-node-head">${title}<span>${label}</span></div>
        <p class="patch-node-value">${describe(id)}</p>
        <div class="patch-node-ports"><div>${inputs}</div><div>${output}</div></div>
      </article>`;
    }).join('')}</div>`;
    drawWires();
  }

  function drawWires(time = 0) {
    const canvas = board.querySelector('canvas'), surface = canvas.parentElement;
    const rect = surface.getBoundingClientRect(), ratio = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.round(rect.width * ratio), height = Math.round(rect.height * ratio);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);
    ctx.lineCap = 'round';
    const chosen = chosenPin();
    const lit = tracedPins();
    for (const pin of [...state.pins].sort((a, b) => Number(lit.has(a)) - Number(lit.has(b)))) {
      const from = surface.querySelector(`[data-source="${pin.from}"] i`).getBoundingClientRect();
      const to = surface.querySelector(`[data-wire-input="${pin.id}:${pin.port}"] i`).getBoundingClientRect();
      const x = from.left + from.width / 2 - rect.left, y = from.top + from.height / 2 - rect.top;
      const endX = to.left + to.width / 2 - rect.left, endY = to.top + to.height / 2 - rect.top;
      const bend = Math.max(32, Math.abs(endX - x) * 0.47);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.bezierCurveTo(x + bend, y, endX - bend, endY, endX, endY);
      ctx.lineWidth = pin === chosen ? 7 : 6;
      ctx.strokeStyle = '#0a140c';
      ctx.stroke();
      ctx.lineWidth = pin === chosen ? 4 : 2.5;
      const cv = controlPath(state.pins, pin), highlighted = lit.has(pin);
      ctx.setLineDash(cv ? [6, 4] : []);
      ctx.strokeStyle = !highlighted ? '#5d7763' : cv ? '#f0b879' : '#c8ed8f';
      ctx.stroke();
      ctx.setLineDash([]);
      if (time && highlighted) {
        const progress = (time % 1450) / 1450, remaining = 1 - progress;
        const px = remaining ** 3 * x + 3 * remaining ** 2 * progress * (x + bend) +
          3 * remaining * progress ** 2 * (endX - bend) + progress ** 3 * endX;
        const py = remaining ** 2 * (1 + 2 * progress) * y + progress ** 2 * (3 - 2 * progress) * endY;
        ctx.beginPath();
        ctx.arc(px, py, 3.2, 0, 2 * Math.PI);
        ctx.fillStyle = cv ? '#ffe4ba' : '#f1ffce';
        ctx.fill();
      }
    }
    if (cableDrag?.moved) {
      const from = surface.querySelector(`[data-source="${cableDrag.source}"] i`).getBoundingClientRect();
      const x = from.left + from.width / 2 - rect.left, y = from.top + from.height / 2 - rect.top;
      const endX = cableDrag.x - rect.left, endY = cableDrag.y - rect.top;
      const bend = Math.max(34, Math.abs(endX - x) / 2);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.bezierCurveTo(x + bend, y, endX - bend, endY, endX, endY);
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#e6f4ce';
      ctx.setLineDash([6, 4]);
      ctx.stroke();
    }
  }

  function updateAnimation() {
    cancelAnimationFrame(frame);
    frame = 0;
    if (!tracing || !state?.playing || reducedMotion.matches || document.hidden) return;
    function tick(time) {
      if (time - lastFrame >= 33) {
        drawWires(time);
        lastFrame = time;
      }
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
  }
  reducedMotion.addEventListener('change', () => {
    updateAnimation();
    if (tracing && reducedMotion.matches) drawWires();
  });

  function render(next = state) {
    state = next;
    if (picked !== null && !state.ids.includes(picked)) picked = null;
    const edge = chosenPin();
    $('trace-pin').disabled = !state.ids.length;
    $('trace-pin').textContent = tracing ? 'Κλείσε τη διαδρομή' : 'Δες τη διαδρομή';
    $('trace-pin').setAttribute('aria-expanded', tracing);
    $('pin-name').textContent = edge ? `${patchName(edge.from)} → ${patchName(edge.id)} · ${portLabel(edge.id, edge.port)}` : 'Σύνδεσε δύο θύρες για να δεις τη διαδρομή.';
    trace.hidden = !tracing;
    renderMatrix(state, edge);
    if (tracing) renderBoard(edge);
    updateAnimation();
  }

  function setPin(pin) {
    if (!connect(pin)) return;
    activePin = pin;
    render();
  }

  function highlight(target) {
    const column = target?.closest('[data-column]')?.dataset.column;
    for (const cell of matrix.querySelectorAll('.matrix-cross')) cell.classList.remove('matrix-cross');
    if (!column) return;
    for (const cell of matrix.querySelectorAll(`[data-column="${column}"]`)) cell.classList.add('matrix-cross');
  }
  matrix.addEventListener('pointerover', event => highlight(event.target));
  matrix.addEventListener('pointerleave', () => highlight(document.activeElement));
  matrix.addEventListener('focusin', event => highlight(event.target));
  matrix.addEventListener('focusout', event => highlight(event.relatedTarget));

  matrix.onclick = event => {
    const pin = event.target.closest('[data-from]');
    if (pin) {
      const { from, to, port } = pin.dataset;
      const edge = { from: readId(from), id: readId(to), port };
      if (tracing && state.pins.some(item => samePin(item, edge))) {
        activePin = edge;
        render();
      } else setPin(edge);
      matrix.querySelector(`[data-from="${from}"][data-to="${to}"][data-port="${port}"]`)?.focus({ preventScroll: true });
    } else {
      const axis = event.target.closest('[data-module]');
      if (!axis) return;
      const section = axis.closest('thead') ? 'thead' : 'tbody';
      select(readId(axis.dataset.module));
      matrix.querySelector(`${section} [data-module="${axis.dataset.module}"]`)?.focus({ preventScroll: true });
    }
  };
  $('trace-pin').onclick = () => {
    tracing = !tracing;
    picked = null;
    render();
    if (tracing) trace.scrollIntoView({ block: 'start' });
  };
  $('reset-layout').onclick = () => { positions.clear(); render(); };

  board.onclick = event => {
    if (skipClick) return;
    const button = event.target.closest('button');
    if (!button) return;
    const { source, to, port, module } = button.dataset;
    if (source !== undefined) {
      const id = readId(source);
      picked = picked === id ? null : id;
      announce(picked === null ? 'Η επιλογή εξόδου ακυρώθηκε.' : `Επίλεξε είσοδο για την έξοδο ${patchName(id)}.`);
      render();
      board.querySelector(`[data-source="${source}"]`)?.focus({ preventScroll: true });
    } else if (to !== undefined) {
      if (picked === null) { announce('Επίλεξε πρώτα μια έξοδο.'); return; }
      const from = picked;
      picked = null;
      setPin({ from, id: readId(to), port });
      render();
      board.querySelector(`[data-wire-input="${to}:${port}"]`)?.focus({ preventScroll: true });
    } else if (module !== undefined) {
      select(readId(module));
      board.querySelector(`[data-module="${module}"]`)?.focus({ preventScroll: true });
    }
  };

  board.addEventListener('pointerdown', event => {
    const source = event.target.closest('[data-source]');
    if (source && event.button === 0) {
      cableDrag = { source: readId(source.dataset.source), x: event.clientX, y: event.clientY, moved: false };
      let target;
      source.setPointerCapture(event.pointerId);
      source.onpointermove = move => {
        if (!cableDrag.moved && Math.hypot(move.clientX - cableDrag.x, move.clientY - cableDrag.y) < 6) return;
        cableDrag.moved = true;
        cableDrag.x = move.clientX;
        cableDrag.y = move.clientY;
        target?.classList.remove('socket-target');
        const under = document.elementFromPoint(move.clientX, move.clientY)?.closest('[data-wire-input]');
        target = under && board.contains(under) && acceptsPin(cableDrag.source, readId(under.dataset.to), under.dataset.port) ? under : null;
        target?.classList.add('socket-target');
        drawWires();
      };
      source.onlostpointercapture = end => {
        if (!cableDrag) return;
        const { moved, source: from } = cableDrag;
        cableDrag = null;
        source.onpointermove = null;
        target?.classList.remove('socket-target');
        if (!moved) return;
        skipClick = true;
        setTimeout(() => { skipClick = false; }, 0);
        picked = null;
        if (target && end.type === 'lostpointercapture') setPin({ from, id: readId(target.dataset.to), port: target.dataset.port });
        render();
      };
      source.onpointercancel = () => { target = null; };
      return;
    }
    const header = event.target.closest('.patch-node-head');
    if (!header || event.button !== 0 || !event.isPrimary) return;
    const node = header.closest('.patch-node');
    const surface = node.parentElement;
    const id = readId(node.dataset.node);
    const start = node.getBoundingClientRect();
    const offsetX = event.clientX - start.left;
    const offsetY = event.clientY - start.top;
    const handle = event.target;
    let moved = false;

    handle.setPointerCapture(event.pointerId);
    handle.onpointermove = move => {
      if (move.pointerId !== event.pointerId) return;
      if (!moved && Math.hypot(move.clientX - event.clientX, move.clientY - event.clientY) < 6) return;
      moved = true;
      const rect = surface.getBoundingClientRect();
      const x = Math.max(3, Math.min(surface.clientWidth - node.offsetWidth, move.clientX - rect.left - offsetX));
      const y = Math.max(3, Math.min(surface.clientHeight - node.offsetHeight, move.clientY - rect.top - offsetY));
      positions.set(id, { x, y });
      node.style.left = x + 'px';
      node.style.top = y + 'px';
      drawWires();
    };
    handle.onlostpointercapture = () => {
      handle.onpointermove = null;
      if (!moved) return;
      skipClick = true;
      setTimeout(() => { skipClick = false; }, 0);
    };
  });

  board.addEventListener('dragover', event => {
    if (event.dataTransfer.types.includes('application/x-synthi-module')) event.preventDefault();
  });
  board.addEventListener('drop', event => {
    const value = event.dataTransfer.getData('application/x-synthi-module');
    if (!value) return;
    event.preventDefault();
    const id = readId(value), rect = board.getBoundingClientRect();
    positions.set(id, { x: Math.max(3, event.clientX - rect.left + board.scrollLeft - 50), y: Math.max(3, event.clientY - rect.top + board.scrollTop - 14) });
    deploy(id);
  });

  new ResizeObserver(() => {
    if (state && tracing) drawWires();
  }).observe(board);

  // Marks the pins and modules a sequencer note passes through, in the colour of its track.
  function flash({ pins, ids }, colour) {
    if (reducedMotion.matches) return;
    const glow = [{ boxShadow: `0 0 0 3px ${colour}, 0 0 12px ${colour}` }, { boxShadow: '0 0 0 0 transparent' }];
    const elements = [
      ...pins.map(({ from, id, port }) => matrix.querySelector(`[data-from="${from}"][data-to="${id}"][data-port="${port}"] span`)),
      ...ids.flatMap(id => [...matrix.querySelectorAll(`[data-module="${id}"]`), ...(tracing ? [board.querySelector(`[data-node="${id}"]`)] : [])])
    ];
    for (const element of elements) element?.animate(glow, { duration: 320, easing: 'ease-out' });
  }

  return {
    render,
    flash,
    updateReadout(id) {
      const value = board.querySelector(`[data-node="${id}"] .patch-node-value`);
      if (value) value.textContent = describe(id);
    },
    reset() { positions.clear(); activePin = null; picked = null; }
  };
}
