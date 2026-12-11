import { acceptsPin, OUTPUT, patchInputs, patchName, portLabel, samePin, signalPath } from '../audio/patch.js';

export function createPatchWorkbench({ select, connect, deploy, announce }) {
  const $ = id => document.getElementById(id);
  const matrix = $('patch-matrix'), board = $('patch-board'), trace = $('patch-trace');
  const positions = new Map();
  let state, view = 'matrix', activePin = null, tracing = false, picked = null;

  function renderMatrix({ ids, pins, selected }) {
    const sources = ids, sockets = [...ids, OUTPUT].flatMap(id => patchInputs(id).map(port => ({ id, port })));
    const axis = id => `<button type="button" class="patch-axis" data-module="${id}" aria-pressed="${id === selected}">${patchName(id)}</button>`;
    matrix.innerHTML = sources.length ? `<table>
      <thead><tr><th scope="col">Είσοδος / Έξοδος</th>${sources.map(id => `<th scope="col">${axis(id)}</th>`).join('')}</tr></thead>
      <tbody>${sockets.map(({ id, port }) => `<tr><th scope="row">${id === OUTPUT ? patchName(id) : axis(id)} <small>${id === OUTPUT ? '' : portLabel(id, port)}</small></th>${sources.map(from => {
        if (!acceptsPin(from, id, port)) return '<td><span class="patch-incompatible" aria-label="Ασύμβατες θύρες">·</span></td>';
        const pin = { from, id, port };
        const pinned = pins.some(item => samePin(item, pin));
        const active = activePin && samePin(activePin, pin);
        const label = `${patchName(from)} → ${patchName(id)} · ${portLabel(id, port)}`;
        return `<td><button type="button" class="patch-pin${active ? ' current' : ''}" aria-label="${label}" aria-pressed="${pinned}" data-from="${from}" data-to="${id}" data-port="${port}"><span></span></button></td>`;
      }).join('')}</tr>`).join('')}</tbody></table>` : '<p class="patch-empty">Πρόσθεσε μια μονάδα από τον κατάλογο.</p>';
  }

  function renderBoard(container, ids, pins, selected, interactive) {
    const nodes = interactive || pins.some(pin => pin.id === OUTPUT) ? [...ids, OUTPUT] : ids;
    const defaults = new Map();
    const columns = Math.max(2, Math.floor((container.clientWidth - 24) / 160));
    const levels = new Map();
    function rank(id) {
      if (!levels.has(id)) {
        const input = pins.filter(pin => pin.id === id);
        levels.set(id, input.length ? 1 + Math.max(...input.map(pin => rank(pin.from))) : 0);
      }
      return levels.get(id);
    }
    const rows = new Map();
    for (const id of nodes) {
      const col = rank(id), row = rows.get(col) ?? 0;
      defaults.set(id, { x: 16 + (col % columns) * 160, y: 16 + (row + Math.floor(col / columns) * nodes.length) * 84 });
      rows.set(col, row + 1);
    }
    // Compress empty vertical lanes when long patches wrap.
    const allRows = [...new Set([...defaults.values()].map(point => point.y))].sort((a, b) => a - b);
    for (const point of defaults.values()) point.y = 16 + allRows.indexOf(point.y) * 84;
    const points = nodes.map(id => interactive ? positions.get(id) ?? defaults.get(id) : defaults.get(id));
    const width = Math.max(container.clientWidth - 2, ...points.map(point => point.x + 150));
    const height = Math.max(interactive ? 280 : 100, ...points.map(point => point.y + 83));
    container.innerHTML = `<div class="patch-canvas" style="width:${width}px;height:${height}px"><canvas aria-hidden="true"></canvas>${nodes.map((id, index) => {
      const { x, y } = points[index];
      const inputs = patchInputs(id);
      const output = id !== OUTPUT;
      const title = interactive && output ? `<button type="button" class="patch-node-title" aria-pressed="${id === selected}" data-module="${id}">${patchName(id)}</button>` : `<strong class="patch-node-title">${patchName(id)}</strong>`;
      const ports = inputs.map(port => interactive ? `<button type="button" data-to="${id}" data-port="${port}" data-wire-input="${id}:${port}" aria-label="${patchName(id)} · ${portLabel(id, port)}">${portLabel(id, port)}</button>` : `<span data-wire-input="${id}:${port}">${portLabel(id, port)}</span>`).join('');
      return `<div class="patch-node${id === selected ? ' selected' : ''}" data-node="${id}" style="left:${x}px;top:${y}px">${title}<div class="patch-node-ports">${ports}${output ? interactive ? `<button type="button" data-source="${id}" aria-label="Έξοδος ${patchName(id)}" aria-pressed="${picked === id}">Out</button>` : '<span data-wire-output>Out</span>' : ''}</div></div>`;
    }).join('')}</div>`;
    drawWires(container, pins);
  }

  function drawWires(container, pins) {
    const canvas = container.querySelector('canvas'), surface = canvas.parentElement;
    const rect = surface.getBoundingClientRect(), ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(rect.width * ratio);
    canvas.height = Math.round(rect.height * ratio);
    const ctx = canvas.getContext('2d');
    ctx.scale(ratio, ratio);
    for (const pin of pins) {
      const from = surface.querySelector(`[data-node="${pin.from}"] [data-source], [data-node="${pin.from}"] [data-wire-output]`)?.getBoundingClientRect();
      const to = surface.querySelector(`[data-wire-input="${pin.id}:${pin.port}"]`)?.getBoundingClientRect();
      if (!from || !to) continue;
      const x = from.right - rect.left, y = from.bottom - rect.top - 3;
      const endX = to.left - rect.left, endY = to.bottom - rect.top - 3;
      const bend = Math.max(24, Math.abs(endX - x) / 2);
      ctx.beginPath();
      ctx.strokeStyle = ['in', 'out', 'b'].includes(pin.port) ? '#b5eb82' : '#f0ad72';
      ctx.lineWidth = 2;
      ctx.moveTo(x, y);
      ctx.bezierCurveTo(x + bend, y + 34, endX - bend, endY + 34, endX, endY);
      ctx.stroke();
    }
  }

  function render(next = state) {
    state = next;
    if (picked !== null && !state.ids.includes(picked)) picked = null;
    const selectedEdge = state.pins.find(pin => activePin && samePin(activePin, pin)) ?? state.pins.find(pin => pin.id === OUTPUT) ?? state.pins[0];
    $('trace-pin').disabled = !selectedEdge;
    $('trace-pin').textContent = tracing && selectedEdge ? 'Επιστροφή στα pins' : 'Δες τη διαδρομή';
    $('trace-pin').setAttribute('aria-expanded', Boolean(selectedEdge && tracing));
    $('matrix-instructions').textContent = tracing && selectedEdge
      ? 'Πάτησε ένα υπάρχον pin για να δεις τη διαδρομή του.'
      : 'Έξοδοι επάνω, είσοδοι αριστερά. Πάτησε μια θέση για να προσθέσεις ή να αφαιρέσεις pin.';
    $('pin-name').textContent = selectedEdge ? `${patchName(selectedEdge.from)} → ${patchName(selectedEdge.id)} · ${portLabel(selectedEdge.id, selectedEdge.port)}` : '';
    trace.hidden = !selectedEdge || !tracing;
    if (view === 'matrix') {
      renderMatrix(state);
      if (!trace.hidden) {
        const pins = signalPath(state.pins, selectedEdge);
        const ids = [...new Set(pins.flatMap(pin => [pin.from, pin.id]))].filter(id => id !== OUTPUT);
        renderBoard(trace, ids, pins, selectedEdge.id, false);
      }
    } else {
      renderBoard(board, state.ids, state.pins, state.selected, true);
    }
  }

  function show(next) {
    view = next;
    picked = null;
    for (const name of ['matrix', 'board']) {
      $(name + '-view').hidden = name !== view;
      $(name + '-tab').setAttribute('aria-pressed', name === view);
    }
    render();
  }

  const moduleId = value => /^\d+$/.test(value) ? Number(value) : value;
  function setPin(pin) {
    if (!connect(pin)) return;
    if (!state.pins.some(item => samePin(item, pin))) tracing = false;
    activePin = pin;
    render();
  }

  matrix.onclick = event => {
    const pin = event.target.closest('[data-from]');
    if (pin) {
      const { from, to, port } = pin.dataset;
      const edge = { from: moduleId(from), id: moduleId(to), port };
      if (tracing && state.pins.some(item => samePin(item, edge))) {
        activePin = edge;
        tracing = true;
        render();
      } else setPin(edge);
      matrix.querySelector(`[data-from="${from}"][data-to="${to}"][data-port="${port}"]`)?.focus({ preventScroll: true });
    } else {
      const axis = event.target.closest('[data-module]');
      if (!axis) return;
      const column = Boolean(axis.closest('thead'));
      select(moduleId(axis.dataset.module));
      matrix.querySelector(`${column ? 'thead' : 'tbody'} [data-module="${axis.dataset.module}"]`)?.focus({ preventScroll: true });
    }
  };
  $('trace-pin').onclick = () => { tracing = !tracing; render(); };
  $('matrix-tab').onclick = () => show('matrix');
  $('board-tab').onclick = () => show('board');

  board.onclick = event => {
    const button = event.target.closest('button');
    if (!button) return;
    const { source, to, port, module } = button.dataset;
    if (source !== undefined) {
      const id = moduleId(source);
      picked = picked === id ? null : id;
      announce(picked === null ? 'Η επιλογή εξόδου ακυρώθηκε.' : `Επίλεξε είσοδο για την έξοδο ${patchName(id)}.`);
      render();
      board.querySelector(`[data-source="${source}"]`)?.focus({ preventScroll: true });
    } else if (to !== undefined) {
      if (picked === null) { announce('Επίλεξε πρώτα μια έξοδο.'); return; }
      const from = picked;
      picked = null;
      setPin({ from, id: moduleId(to), port });
      render();
      board.querySelector(`[data-wire-input="${to}:${port}"]`)?.focus({ preventScroll: true });
    } else if (module !== undefined) {
      select(moduleId(module));
      board.querySelector(`[data-module="${module}"]`)?.focus({ preventScroll: true });
    }
  };

  board.addEventListener('pointerdown', event => {
    const title = event.target.closest('.patch-node-title[data-module]');
    if (!title || event.button !== 0) return;
    const node = title.parentElement, surface = node.parentElement, id = moduleId(title.dataset.module);
    const offsetX = event.clientX - node.offsetLeft, offsetY = event.clientY - node.offsetTop;
    title.setPointerCapture(event.pointerId);
    title.onpointermove = move => {
      const x = Math.max(3, Math.min(surface.clientWidth - node.offsetWidth, move.clientX - offsetX));
      const y = Math.max(3, Math.min(surface.clientHeight - node.offsetHeight, move.clientY - offsetY));
      positions.set(id, { x, y });
      node.style.left = x + 'px';
      node.style.top = y + 'px';
      drawWires(board, state.pins);
    };
    title.onlostpointercapture = () => { title.onpointermove = null; };
  });

  board.addEventListener('dragover', event => {
    if (event.dataTransfer.types.includes('application/x-synthi-module')) event.preventDefault();
  });
  board.addEventListener('drop', event => {
    const value = event.dataTransfer.getData('application/x-synthi-module');
    if (!value) return;
    event.preventDefault();
    const id = moduleId(value), rect = board.getBoundingClientRect();
    positions.set(id, { x: Math.max(3, event.clientX - rect.left + board.scrollLeft - 50), y: Math.max(3, event.clientY - rect.top + board.scrollTop - 14) });
    deploy(id);
  });

  let width = 0;
  new ResizeObserver(() => {
    if (matrix.parentElement.parentElement.clientWidth === width) return;
    width = matrix.parentElement.parentElement.clientWidth;
    if (state) render();
  }).observe(matrix.parentElement.parentElement);

  return { render, reset() { positions.clear(); activePin = null; tracing = false; picked = null; } };
}
