import { OSCILLATORS, FILTERS, MODULES, oscillatorSpec, moduleSpec, isFilter, defaultModuleSettings, normalizeModuleSettings, chainRoutes } from './audio/catalog.js';
import { ChainEngine } from './audio/chain-engine.js';
import { Scope } from './ui/scope.js';
import { ControlMonitor } from './ui/control-monitor.js';

const $ = id => document.getElementById(id);
const format = new Intl.NumberFormat('el-GR', { maximumFractionDigits: 3 });
const names = { sine: 'Sine', sawtooth: 'Ramp / sawtooth', triangle: 'Triangle', square: 'Square' };
const paths = { sine: 'M2 14C12-2 20-2 32 14S52 30 62 14', sawtooth: 'M2 24 22 4v20L42 4v20L62 4', triangle: 'M2 24 17 4l15 20L47 4l15 20', square: 'M2 24V4h20v20h20V4h20v20' };
const engine = new ChainEngine();
const newSettings = () => new Map(MODULES.map(spec => [spec.id, defaultModuleSettings(spec.id)]));
let settings = newSettings();
let chain = [1], selectedId = 1, starting = false;
const routes = () => chainRoutes(chain);
const outputRoute = () => routes().at(-1);
const controlRoute = () => routes().at(-2);
const last = () => settings.get(outputRoute()?.source) ?? { frequency: 440, amplitude: 0, waveform: 'sine' };
const hasActiveFilters = route => route?.filters.some(id => settings.get(id).enabled);
const valid = () => chain.length > 0 && !isFilter(chain[0]);
const controlSource = () => {
  const source = settings.get(controlRoute()?.source);
  return source ? { ...source, amplitude: !engine.playing && hasActiveFilters(controlRoute()) ? 0 : source.amplitude } : null;
};
const monitor = new ControlMonitor($('control-scope'), controlSource, () => engine);
const scope = new Scope($('scope'), () => ({ ...last(), amplitude: !engine.playing && hasActiveFilters(outputRoute()) ? 0 : last().amplitude }), () => engine, () => {
  monitor.draw();
  const reading = engine.readModulation();
  $('output-current').textContent = outputRoute() ? `${format.format(reading?.frequency ?? last().frequency)} Hz` : '—';
  $('control-value').textContent = reading && controlRoute() ? `${reading.cv < 0 ? '−' : '+'}${format.format(Math.abs(reading.cv))}` : '—';
  if (selectedId && !isFilter(selectedId)) $('selected-current').textContent = `${format.format(engine.readOscillator(selectedId)?.frequency ?? settings.get(selectedId).frequency)} Hz`;
});

const readId = value => /^\d+$/.test(value) ? Number(value) : value;
function renderCatalog() {
  const cards = specs => specs.map(spec => `<article class="catalog-item ${isFilter(spec.id) ? 'filter-item' : spec.id >= 10 ? 'low' : ''}"><div class="catalog-name"><h3>${spec.name}</h3><span>${spec.family}</span></div><p>${spec.description}</p><p class="catalog-range">${spec.range}</p><button type="button" data-catalog-id="${spec.id}" aria-label="Προσθήκη ${spec.name}">Προσθήκη</button></article>`).join('');
  $('catalog').innerHTML = cards(OSCILLATORS);
  $('filter-catalog').innerHTML = cards(FILTERS);
}
function routeFor(id) { return routes().find(route => route.source === id || route.filters.includes(id)); }
function roleFor(id) {
  const route = routeFor(id);
  if (!route) return 'Χρειάζεται oscillator στην αρχή';
  if (isFilter(id)) return route.target ? `Φιλτράρει το CV προς Osc ${route.target}` : 'Φιλτράρει τον ήχο προς το ηχείο';
  return route.target ? `Ελέγχει τον Osc ${route.target}${route.filters.length ? ' μέσω φίλτρων' : ''}` : 'Πηγή του ήχου που ακούμε';
}
function renderChain() {
  for (const button of document.querySelectorAll('[data-catalog-id]')) {
    const id = readId(button.dataset.catalogId), used = chain.includes(id);
    button.textContent = used ? 'Ρυθμίσεις' : 'Προσθήκη';
    button.setAttribute('aria-label', `${used ? 'Ρυθμίσεις' : 'Προσθήκη'} ${moduleSpec(id).name}`);
    button.closest('article').classList.toggle('used', used);
  }
  $('chain-count').textContent = `${chain.length} / 20`;
  $('empty-chain').hidden = chain.length !== 0;
  $('chain-warning').hidden = !chain.length || valid();
  $('chain').innerHTML = chain.map((id, i) => {
    const final = i === chain.length - 1, item = settings.get(id), spec = moduleSpec(id), route = routeFor(id);
    const detail = isFilter(id) ? `${format.format(item.cutoff)} Hz · resonance ${Math.round(item.resonance)}%${item.enabled ? '' : ' · bypass'}` : `${format.format(item.frequency)} Hz · ${names[item.waveform]}`;
    const link = !route ? 'ΧΩΡΙΣ ΠΗΓΗ ΣΗΜΑΤΟΣ' : isFilter(id) ? `${route.target ? 'CV' : 'AUDIO'} · ${item.enabled ? spec.type === 'lowpass' ? 'LOW-PASS' : 'HIGH-PASS' : 'BYPASS'}` : route.target ? `CV · ${item.enabled ? `βάθος ±${format.format(item.depth)}` : 'ανενεργό'}` : 'AUDIO · ΠΡΟΣ ΤΗΝ ΕΞΟΔΟ';
    return `<li class="chain-item ${id === selectedId ? 'selected' : ''} ${isFilter(id) ? 'filter-item' : ''}"><button class="chain-select" data-action="select" data-id="${id}" type="button" aria-pressed="${id === selectedId}" aria-label="Ρύθμιση ${spec.name}"><span class="chain-role">${roleFor(id)}</span><strong>${spec.name}</strong><span>${detail}</span></button><div class="chain-actions"><button type="button" data-action="before" data-id="${id}" aria-label="Μετακίνηση ${spec.name} πριν" ${i === 0 ? 'disabled' : ''}>Πριν</button><button type="button" data-action="after" data-id="${id}" aria-label="Μετακίνηση ${spec.name} μετά" ${final ? 'disabled' : ''}>Μετά</button><button type="button" data-action="remove" data-id="${id}" aria-label="Αφαίρεση ${spec.name}">Αφαίρεση</button></div><p class="chain-link">${link}${final ? ' · ΗΧΕΙΟ' : ' →'}</p></li>`;
  }).join('');
}
function setRange(id, value, max = 100) {
  $(id).value = value;$(id).style.setProperty('--progress', `${value / max * 100}%`);
}
function renderEditor() {
  const item = settings.get(selectedId), exists = Boolean(item && chain.includes(selectedId));
  $('editor-content').hidden = !exists || isFilter(selectedId);
  $('filter-content').hidden = !exists || !isFilter(selectedId);
  $('no-selection').hidden = exists;
  if (!exists) { $('selected-name').textContent = 'Διάλεξε μονάδα';$('selected-role').textContent = 'Κενή αλυσίδα';return; }
  const spec = moduleSpec(selectedId), route = routeFor(selectedId), final = !route?.target;
  $('selected-name').textContent = spec.name;
  $('selected-role').textContent = roleFor(selectedId);
  if (isFilter(selectedId)) {
    $('filter-description').textContent = `${spec.family} · ${spec.description} Ο τύπος είναι σταθερός.`;
    const position = Math.log(item.cutoff / spec.min) / Math.log(spec.max / spec.min) * 1000;
    setRange('cutoff', position, 1000);
    $('cutoff').setAttribute('aria-valuetext', `${format.format(item.cutoff)} Hz`);
    $('cutoff-number').value = item.cutoff;
    setRange('resonance', item.resonance);
    $('resonance-value').textContent = `${Math.round(item.resonance)}%`;
    $('filter-enabled').checked = item.enabled;
    $('filter-route').textContent = roleFor(selectedId) + '. ' + (route?.target ? 'Το cutoff είναι σε Hz του σήματος ελέγχου, όχι της νότας. Ένα HP στα 5 Hz μπορεί να αφαιρέσει σχεδόν όλο ένα αργό LFO 0,5 Hz.' : 'Αλλάζει το φάσμα του ήχου μετά τον τελευταίο oscillator.');
    return;
  }
  $('selected-description').textContent = `${spec.family} · ${spec.description} · ${spec.range}`;
  if ($('wave-options').dataset.oscillator !== String(selectedId)) {
    $('wave-options').dataset.oscillator = selectedId;
    $('wave-options').innerHTML = spec.waveforms.map(wave => `<label><input type="radio" name="bank-waveform" value="${wave}"><span><svg viewBox="0 0 64 28" aria-hidden="true"><path d="${paths[wave]}"/></svg>${names[wave]}</span></label>`).join('');
  }
  document.querySelector(`input[name="bank-waveform"][value="${item.waveform}"]`).checked = true;
  const position = Math.log(item.frequency / spec.min) / Math.log(spec.max / spec.min) * 1000;
  setRange('frequency', position, 1000);
  $('frequency').setAttribute('aria-valuetext', `${format.format(item.frequency)} Hz`);
  Object.assign($('frequency-number'), { min: spec.min, max: spec.max, step: selectedId >= 10 ? 0.001 : 0.01, value: item.frequency });
  $('frequency-min').textContent = `${format.format(spec.min)} Hz`;
  $('frequency-max').textContent = `${format.format(spec.max)} Hz`;
  setRange('amplitude', item.amplitude * 100);
  $('amplitude-value').textContent = `${Math.round(item.amplitude * 100)}%`;
  $('amplitude-label').textContent = final ? 'Πλάτος ήχου' : 'Πλάτος σήματος ελέγχου';
  $('amplitude-help').textContent = final ? 'Το μέγεθος του σήματος πριν από τυχόν φίλτρα της εξόδου.' : 'Το μέγεθος του CV πριν από τυχόν φίλτρα και το βάθος ελέγχου.';
  $('connection-controls').hidden = final;
  $('link-enabled').checked = item.enabled;
  setRange('depth', item.depth, 12);
  $('depth-value').textContent = `±${format.format(item.depth)}`;
  $('depth-help').textContent = `Ημιτόνια για CV ±1, μετά από τυχόν φίλτρα. Χωρίς φίλτρο και με πλάτος ${Math.round(item.amplitude * 100)}%, η μεταβολή είναι περίπου ±${format.format(item.amplitude * item.depth)} ημιτόνια.`;
  $('selected-current').textContent = `${format.format(engine.readOscillator(selectedId)?.frequency ?? item.frequency)} Hz`;
}
function render() {
  renderChain();renderEditor();
  $('start').disabled = starting || engine.playing || !valid();
  $('stop').disabled = !starting && !engine.playing;
  const output = outputRoute(), control = controlRoute(), source = controlSource();
  $('output-title').textContent = output ? `Ήχος: Osc ${output.source}${output.filters.length ? ' → ' + output.filters.map(id => moduleSpec(id).name).join(' → ') : ''}` : 'Δεν υπάρχει πηγή ήχου';
  const filteredPreview = hasActiveFilters(output);
  $('scope-mode').textContent = engine.playing ? 'ΖΩΝΤΑΝΟ AUDIO · 10 ms' : filteredPreview ? 'ΕΝΑΡΞΗ ΓΙΑ ΦΙΛΤΡΑΡΙΣΜΕΝΑ ΔΕΙΓΜΑΤΑ' : 'ΠΡΟΕΠΙΣΚΟΠΗΣΗ · ΧΩΡΙΣ ΗΧΟ';
  $('scope').setAttribute('aria-label', engine.playing ? 'Πραγματικά δείγματα μετά από όλα τα φίλτρα της ακουστικής εξόδου.' : filteredPreview ? 'Η φιλτραρισμένη κυματομορφή εμφανίζεται με την Έναρξη.' : 'Ιδανική προεπισκόπηση στη συχνότητα βάσης, χωρίς διαμόρφωση.');
  $('control-title').textContent = control ? `CV: Osc ${control.source}${control.filters.map(id => ' → ' + moduleSpec(id).name).join('')} → Osc ${control.target}` : 'Πρόσθεσε έναν oscillator για έλεγχο';
  const window = source && source.frequency > 10 ? '10 ms' : '4 s';
  $('control-mode').textContent = `${engine.playing ? 'ΔΕΙΓΜΑΤΑ' : hasActiveFilters(control) ? 'ΕΝΑΡΞΗ ΓΙΑ ΔΕΙΓΜΑΤΑ' : 'ΠΡΟΕΠΙΣΚΟΠΗΣΗ'} · ${window}`;
  $('control-scope').setAttribute('aria-label', control ? `Τελευταίο CV μετά από τυχόν φίλτρα, προς Oscillator ${control.target}. Παράθυρο ${window}.` : 'Δεν υπάρχει σήμα ελέγχου.');
  $('scope-caption').textContent = engine.playing ? 'Πάνω: πραγματική ακουστική έξοδος μετά τα φίλτρα. Κάτω: το τελευταίο CV μετά τα φίλτρα του. Τα Hz αφορούν τη στιγμιαία συχνότητα του oscillator που παράγει τον ήχο, με καθυστέρηση απεικόνισης.' : 'Χωρίς ήχο: ιδανική προεπισκόπηση στις βασικές συχνότητες. Οι διαδρομές με ενεργά φίλτρα σχεδιάζονται μόνο όταν παίζει ο ήχος. Πάτησε Έναρξη για πραγματικά δείγματα.';
  $('low-output-note').hidden = !output || last().frequency >= 20;
  scope.update();
}

function announce(message) { $('patch-status').textContent = message; }
function stop(message = 'Ο ήχος είναι κλειστός.') { starting = false;engine.stop();$('audio-status').textContent = message;render(); }
engine.onStateChange = playing => {
  if (!playing) starting = false;
  $('audio-status').textContent = playing ? 'Η αλυσίδα παίζει.' : 'Ο ήχος είναι κλειστός.';render();
};
function changeTopology(next, selection, message) {
  stop();chain = next;selectedId = selection;render();announce(`${message} ${valid() ? 'Πάτησε Έναρξη για να ακούσεις τη νέα αλυσίδα.' : 'Βάλε έναν oscillator στην αρχή για να δημιουργήσεις σήμα.'}`);
}
function updateSelected(update) {
  if (!selectedId) return;
  const item = normalizeModuleSettings({ ...settings.get(selectedId), ...update });
  settings.set(selectedId, item);engine.update(item);render();
}
function addFromCatalog(event) {
  const button = event.target.closest('[data-catalog-id]');
  if (!button) return;
  const id = readId(button.dataset.catalogId);
  if (chain.includes(id)) { selectedId = id;render(); }
  else {
    const next = [...chain];
    // Filters append to the audible path. Oscillators insert before the final
    // sound source, retaining any filters already attached to that source.
    const insert = isFilter(id) ? next.length : !valid() ? 0 : next.indexOf(outputRoute().source);
    next.splice(insert, 0, id);
    changeTopology(next, id, `Προστέθηκε: ${moduleSpec(id).name}.`);
  }
  $('editor').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
}
$('catalog').addEventListener('click', addFromCatalog);
$('filter-catalog').addEventListener('click', addFromCatalog);
$('chain').addEventListener('click', event => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const id = readId(button.dataset.id), index = chain.indexOf(id), action = button.dataset.action;
  if (action === 'select') { selectedId = id;render();document.querySelector(`[data-action="select"][data-id="${id}"]`)?.focus({ preventScroll: true });return; }
  if (action === 'remove') {
    const next = chain.filter(item => item !== id);
    changeTopology(next, selectedId === id ? next.at(-1) ?? null : selectedId, `Αφαιρέθηκε: ${moduleSpec(id).name}.`);
  } else {
    const next = [...chain], other = index + (action === 'before' ? -1 : 1);
    if (other < 0 || other >= chain.length) return;
    [next[index], next[other]] = [next[other], next[index]];
    changeTopology(next, id, `Άλλαξε η θέση: ${moduleSpec(id).name}.`);
  }
  document.querySelector(`[data-action="select"][data-id="${selectedId}"]`)?.focus();
});
$('clear-chain').addEventListener('click', () => changeTopology([], null, 'Η αλυσίδα άδειασε.'));
document.querySelectorAll('[data-preset]').forEach(button => button.addEventListener('click', () => {
  settings = newSettings();
  const preset = button.dataset.preset;
  settings.get(10).depth = 7;settings.get(11).depth = 12;
  let ids = preset === 'single' ? [1] : preset === 'pair' ? [10, 1] : [11, 10, 1];
  if (preset === 'lowpass' || preset === 'highpass') {
    const filter = preset === 'lowpass' ? 'lp1' : 'hp1';
    ids = [1, filter];settings.get(1).waveform = 'sawtooth';settings.get(filter).cutoff = 700;
  }
  changeTopology(ids, ids.at(-1), `Φορτώθηκε το παράδειγμα «${button.textContent}».`);
}));
$('frequency').addEventListener('input', event => {
  const spec = oscillatorSpec(selectedId);
  const value = spec.min * (spec.max / spec.min) ** (Number(event.target.value) / 1000);
  updateSelected({ frequency: Number(value.toFixed(selectedId >= 10 ? 3 : 2)) });
});
$('cutoff').addEventListener('input', event => {
  const spec = moduleSpec(selectedId);
  updateSelected({ cutoff: Number((spec.min * (spec.max / spec.min) ** (Number(event.target.value) / 1000)).toFixed(2)) });
});
for (const [id, key] of [['frequency-number', 'frequency'], ['cutoff-number', 'cutoff']]) {
  $(id).addEventListener('change', event => {
    const value = Number(event.target.value);
    if (event.target.value.trim() && Number.isFinite(value)) updateSelected({ [key]: value });else renderEditor();
  });
  $(id).addEventListener('keydown', event => { if (event.key === 'Enter') event.target.blur(); });
}
$('resonance').addEventListener('input', event => updateSelected({ resonance: Number(event.target.value) }));
$('filter-enabled').addEventListener('change', event => updateSelected({ enabled: event.target.checked }));
$('amplitude').addEventListener('input', event => updateSelected({ amplitude: Number(event.target.value) / 100 }));
$('depth').addEventListener('input', event => updateSelected({ depth: Number(event.target.value) }));
$('link-enabled').addEventListener('change', event => updateSelected({ enabled: event.target.checked }));
$('wave-options').addEventListener('change', event => { if (event.target.matches('input')) updateSelected({ waveform: event.target.value }); });
$('start').addEventListener('click', async () => {
  if (starting || engine.playing || !valid()) return;
  starting = true;$('audio-status').classList.remove('error');render();
  try {
    await engine.start(chain.map(id => settings.get(id)));
    if (engine.playing) for (const id of chain) engine.update(settings.get(id));
  } catch (error) { stop();$('audio-status').classList.add('error');$('audio-status').textContent = error.message; }
  finally { starting = false;render(); }
});
$('stop').addEventListener('click', () => stop());
document.addEventListener('visibilitychange', () => { if (document.hidden) stop('Ο ήχος σταμάτησε επειδή άλλαξες καρτέλα.');else render(); });
addEventListener('pagehide', () => stop());
addEventListener('keydown', event => { if (event.key === 'Escape') stop(); });
renderCatalog();render();
