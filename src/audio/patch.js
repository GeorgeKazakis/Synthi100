import { chainRoutes, isAudioSource, isEnvelope, isFilter, isNoise, isOctaveBank, isOscillator, isRingModulator, isVCA, moduleSpec, RING_MODULATOR } from './catalog.js?v=octave-bank';

export const OUTPUT = 'speaker';
export const portKey = ({ id, port }) => id + ':' + port;
export const samePin = (a, b) => a.from === b.from && a.id === b.id && a.port === b.port;

export function patchInputs(id) {
  if (id === OUTPUT) return ['out'];
  if (isOscillator(id)) return ['pitch'];
  if (isFilter(id)) return ['in', 'cutoff'];
  if (isVCA(id)) return ['in', 'gain'];
  if (isOctaveBank(id)) return ['in'];
  return isRingModulator(id) ? ['in', 'b'] : [];
}

export function portLabel(id, port) {
  return { out: 'Έξοδος', in: isRingModulator(id) ? 'A' : 'In', b: 'B', pitch: 'Pitch', cutoff: 'Cutoff', gain: 'Gain' }[port];
}

export const patchName = id => id === OUTPUT ? 'Ηχείο' : moduleSpec(id).name;

export function acceptsPin(from, id, port) {
  if (from === OUTPUT || from === id || !patchInputs(id).includes(port)) return false;
  if (port === 'cutoff' || port === 'gain') return isEnvelope(from);
  if (port === 'b') return isOscillator(from);
  return !isEnvelope(from);
}

export function togglePin(pins, pin) {
  if (pins.some(item => samePin(item, pin))) return pins.filter(item => !samePin(item, pin));
  // These parameter inputs accept one source. Signal inputs can sum.
  return [...pins.filter(item => ['in', 'out'].includes(pin.port) || portKey(item) !== portKey(pin)), pin];
}

export function signalSources(pins, id) {
  const sources = new Set(), visited = new Set();
  function visit(node) {
    if (visited.has(node)) return;
    visited.add(node);
    if (isAudioSource(node)) sources.add(node);
    else for (const pin of pins) {
      if (pin.id === node && pin.port === 'in') visit(pin.from);
    }
  }
  visit(id);
  return [...sources];
}

export function validatePins(ids, pins) {
  const adjacency = new Map(ids.map(id => [id, []]));
  const keys = new Set(), occupied = new Set();
  for (const pin of pins) {
    const { from, id, port } = pin;
    const input = portKey(pin);
    const key = from + '>' + input;
    if (!adjacency.has(from) || (id !== OUTPUT && !adjacency.has(id)) || !acceptsPin(from, id, port) ||
        keys.has(key) || (!['in', 'out'].includes(port) && occupied.has(input))) {
      throw new RangeError('Μη έγκυρη σύνδεση στη μήτρα.');
    }
    keys.add(key);
    occupied.add(input);
    adjacency.get(from).push(id);
  }
  const visiting = new Set(), visited = new Set();
  function visit(id) {
    if (visited.has(id)) return;
    if (visiting.has(id)) throw new RangeError('Η σύνδεση σχηματίζει βρόχο ανάδρασης.');
    visiting.add(id);
    for (const next of adjacency.get(id) ?? []) visit(next);
    visiting.delete(id);
    visited.add(id);
  }
  for (const id of ids) visit(id);
  for (const { from, port } of pins) {
    if (port !== 'pitch') continue;
    const sources = signalSources(pins, from);
    if (sources.length > 1 || sources.some(source => !isOscillator(source))) {
      throw new RangeError('Η είσοδος Pitch δέχεται έναν oscillator, απευθείας ή μέσω επεξεργασίας.');
    }
  }
}

export function presetPins(ids, settings) {
  const pins = [];
  for (const route of chainRoutes(ids)) {
    let source = route.source;
    let noise = [];
    for (const id of route.processors) {
      if (isNoise(id)) { noise.push(id); continue; }
      for (const from of [source, ...noise]) pins.push({ from, id, port: 'in' });
      source = id;
      noise = [];
    }
    for (const from of [source, ...noise]) pins.push({ from, id: route.target ?? OUTPUT, port: route.target ? 'pitch' : 'out' });
  }
  for (const id of ids) {
    const item = settings.get(id);
    if (item.envelope) pins.push({ from: item.envelope, id, port: isFilter(id) ? 'cutoff' : 'gain' });
    if (id === RING_MODULATOR.id) pins.push({ from: item.sourceB, id, port: 'b' });
  }
  return pins;
}

export function signalPath(pins, edge) {
  if (!edge) return pins;
  const route = new Set([edge]);
  const walk = (id, upstream, seen = new Set()) => {
    if (seen.has(id)) return;
    seen.add(id);
    for (const pin of pins) {
      if ((upstream ? pin.id : pin.from) !== id) continue;
      route.add(pin);
      walk(upstream ? pin.from : pin.id, upstream, seen);
    }
  };
  walk(edge.from, true);
  walk(edge.id, false);
  return [...route];
}
