import { isEnvelope, isTrack, MODULES, normalizeModuleSettings } from './catalog.js?v=phone-audio';
import { validatePins } from './patch.js?v=phone-audio';
import { normalizeSequence } from './sequence.js?v=phone-audio';

// A link carries the whole patch and melody after "#", which browsers do not send to the server.
const PREFIX = '#p1=';
const MAX_LINK = 20000, MAX_TEXT = 200000;

const toBase64 = bytes => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
const fromBase64 = text => Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), char => char.charCodeAt(0));

async function pipe(bytes, transform) {
  const reader = new Blob([bytes]).stream().pipeThrough(transform).getReader(), chunks = [];
  for (let size = 0;;) {
    const { done, value } = await reader.read();
    if (done) return new Uint8Array(await new Blob(chunks).arrayBuffer());
    size += value.length;
    if (size > MAX_TEXT) { reader.cancel();throw new RangeError('Ο σύνδεσμος είναι πολύ μεγάλος.'); }
    chunks.push(value);
  }
}

export const hasPatchLink = hash => hash.startsWith(PREFIX);

export async function encodePatch({ modules, pins, sequence }) {
  const text = JSON.stringify({ m: modules, p: pins.map(({ from, id, port }) => [from, id, port]), s: sequence });
  return PREFIX + toBase64(await pipe(new TextEncoder().encode(text), new CompressionStream('deflate-raw')));
}

// Everything is checked again here: a link can be edited or cut short.
export async function decodePatch(hash) {
  try {
    if (!hasPatchLink(hash) || hash.length > MAX_LINK) throw new RangeError('Μη έγκυρος σύνδεσμος.');
    const bytes = await pipe(fromBase64(hash.slice(PREFIX.length)), new DecompressionStream('deflate-raw'));
    const { m, p, s } = JSON.parse(new TextDecoder().decode(bytes));
    if (!Array.isArray(m) || !Array.isArray(p) || m.length > MODULES.length || p.length > 500) throw new RangeError('Μη έγκυρος σύνδεσμος.');
    const modules = m.map(normalizeModuleSettings), ids = modules.map(item => item.id);
    if (new Set(ids).size !== ids.length) throw new RangeError('Μη έγκυρος σύνδεσμος.');
    const pins = p.map(([from, id, port]) => ({ from, id, port }));
    validatePins(ids, pins);
    return { modules, pins, sequence: normalizeSequence(s),
      chain: ids.filter(id => !isEnvelope(id) && !isTrack(id)), controls: ids.filter(isEnvelope), tracks: ids.filter(isTrack) };
  } catch (error) {
    throw new Error('Ο σύνδεσμος δεν περιέχει έγκυρη μελωδία. Ίσως κόπηκε στην αντιγραφή.', { cause: error });
  }
}
