import { OSCILLATORS, oscillatorSpec, defaultSettings, normalizeSettings } from './audio/catalog.js';
import { ChainEngine } from './audio/chain-engine.js';
import { Scope } from './ui/scope.js';
import { ControlMonitor } from './ui/control-monitor.js';

const $ = id => document.getElementById(id);
const format = new Intl.NumberFormat('el-GR', { maximumFractionDigits: 3 });
const names = { sine: 'Sine', sawtooth: 'Ramp / sawtooth', triangle: 'Triangle', square: 'Square' };
const paths = { sine: 'M2 14C12-2 20-2 32 14S52 30 62 14', sawtooth: 'M2 24 22 4v20L42 4v20L62 4', triangle: 'M2 24 17 4l15 20L47 4l15 20', square: 'M2 24V4h20v20h20V4h20v20' };
const engine = new ChainEngine();
let settings = new Map(OSCILLATORS.map(spec => [spec.id, defaultSettings(spec.id)]));
let chain = [1], selectedId = 1, starting = false;
const last = () => settings.get(chain.at(-1)) ?? { frequency: 440, amplitude: 0, waveform: 'sine' };
const controlSource = () => settings.get(chain.at(-2)) ?? null;
const monitor = new ControlMonitor($('control-scope'), controlSource, () => engine);
const scope = new Scope($('scope'), last, () => engine, () => {
  monitor.draw();
  const reading = engine.readModulation();
  $('output-current').textContent = chain.length ? `${format.format(reading?.frequency ?? last().frequency)} Hz` : '—';
  $('control-value').textContent = reading && chain.length > 1 ? `${reading.cv < 0 ? '−' : '+'}${format.format(Math.abs(reading.cv))}` : '—';
  if (selectedId) $('selected-current').textContent = `${format.format(engine.readOscillator(selectedId)?.frequency ?? settings.get(selectedId).frequency)} Hz`;
});

function renderCatalog() {
  $('catalog').innerHTML = OSCILLATORS.map(spec => `<article class="catalog-item ${spec.id >= 10 ? 'low' : ''}"><div class="catalog-name"><h3>${spec.name}</h3><span>${spec.family}</span></div><p>${spec.description}</p><p class="catalog-range">${spec.range}</p><button type="button" data-catalog-id="${spec.id}" aria-label="Προσθήκη ${spec.name}">Προσθήκη</button></article>`).join('');
}

function renderChain() {
  for (const button of document.querySelectorAll('[data-catalog-id]')) {
    const id = Number(button.dataset.catalogId), used = chain.includes(id);
    button.textContent = used ? 'Ρυθμίσεις' : 'Προσθήκη';
    button.setAttribute('aria-label', `${used ? 'Ρυθμίσεις' : 'Προσθήκη'} Oscillator ${id}`);
    button.closest('article').classList.toggle('used', used);
  }
  $('chain-count').textContent = `${chain.length} / 12`;
  $('empty-chain').hidden = chain.length !== 0;
  $('chain').innerHTML = chain.map((id, i) => {
    const final = i === chain.length - 1;
    const item = settings.get(id);
    return `<li class="chain-item ${id === selectedId ? 'selected' : ''}"><button class="chain-select" data-action="select" data-id="${id}" type="button" aria-pressed="${id === selectedId}" aria-label="Ρύθμιση Oscillator ${id}"><span class="chain-role">${final ? 'ΑΚΟΥΜΕ ΑΥΤΟΝ' : `ΕΛΕΓΧΕΙ ΤΟΝ OSC ${chain[i + 1]}`}</span><strong>Oscillator ${id}</strong><span>${format.format(item.frequency)} Hz · ${names[item.waveform]}</span></button><div class="chain-actions"><button type="button" data-action="before" data-id="${id}" aria-label="Μετακίνηση Oscillator ${id} πριν" ${i === 0 ? 'disabled' : ''}>Πριν</button><button type="button" data-action="after" data-id="${id}" aria-label="Μετακίνηση Oscillator ${id} μετά" ${final ? 'disabled' : ''}>Μετά</button><button type="button" data-action="remove" data-id="${id}" aria-label="Αφαίρεση Oscillator ${id}">Αφαίρεση</button></div><p class="chain-link">${final ? 'AUDIO · ΗΧΕΙΟ' : `CV · ${item.enabled ? `βάθος ±${format.format(item.depth)}` : 'ανενεργό'}`}</p></li>`;
  }).join('');
}

function renderEditor() {
  const item = settings.get(selectedId), exists = Boolean(item && chain.includes(selectedId));
  $('editor-content').hidden = !exists;
  $('no-selection').hidden = exists;
  if (!exists) { $('selected-name').textContent = 'Διάλεξε oscillator';$('selected-role').textContent = 'Κενή αλυσίδα';return; }
  const spec = oscillatorSpec(selectedId), index = chain.indexOf(selectedId), final = index === chain.length - 1;
  $('selected-name').textContent = spec.name;
  $('selected-description').textContent = `${spec.family} · ${spec.description} · ${spec.range}`;
  $('selected-role').textContent = final ? 'Έξοδος προς το ηχείο' : `Ελέγχει τη συχνότητα του Oscillator ${chain[index + 1]}`;
  if ($('wave-options').dataset.oscillator !== String(selectedId)) {
    $('wave-options').dataset.oscillator = selectedId;
    $('wave-options').innerHTML = spec.waveforms.map(wave => `<label><input type="radio" name="bank-waveform" value="${wave}"><span><svg viewBox="0 0 64 28" aria-hidden="true"><path d="${paths[wave]}"/></svg>${names[wave]}</span></label>`).join('');
  }
  document.querySelector(`input[name="bank-waveform"][value="${item.waveform}"]`).checked = true;
  const position = Math.log(item.frequency / spec.min) / Math.log(spec.max / spec.min) * 1000;
  $('frequency').value = Math.round(position);
  $('frequency').style.setProperty('--progress', `${position / 10}%`);
  $('frequency').setAttribute('aria-valuetext', `${format.format(item.frequency)} Hz`);
  Object.assign($('frequency-number'), { min: spec.min, max: spec.max, step: selectedId >= 10 ? 0.001 : 0.01, value: item.frequency });
  $('frequency-min').textContent = `${format.format(spec.min)} Hz`;
  $('frequency-max').textContent = `${format.format(spec.max)} Hz`;
  $('amplitude').value = item.amplitude * 100;
  $('amplitude').style.setProperty('--progress', `${item.amplitude * 100}%`);
  $('amplitude-value').textContent = `${Math.round(item.amplitude * 100)}%`;
  $('amplitude-label').textContent = final ? 'Πλάτος ήχου' : 'Πλάτος σήματος ελέγχου';
  $('amplitude-help').textContent = final ? 'Το μέγεθος του σήματος που οδηγείται στο ηχείο.' : 'Το μέγεθος του CV. Μικρότερο πλάτος δίνει μικρότερη επίδραση στον επόμενο oscillator.';
  $('connection-controls').hidden = final;
  $('link-enabled').checked = item.enabled;
  $('depth').value = item.depth;
  $('depth').style.setProperty('--progress', `${item.depth / 12 * 100}%`);
  $('depth-value').textContent = `±${format.format(item.depth)}`;
  $('depth-help').textContent = `Ημιτόνια για CV ±1. Με το ιδανικό πλάτος ${Math.round(item.amplitude * 100)}%, η μεταβολή είναι περίπου ±${format.format(item.amplitude * item.depth)} ημιτόνια.`;
  $('selected-current').textContent = `${format.format(engine.readOscillator(selectedId)?.frequency ?? item.frequency)} Hz`;
}

function render() {
  renderChain();renderEditor();
  $('start').disabled = starting || engine.playing || chain.length === 0;
  $('stop').disabled = !starting && !engine.playing;
  const outputId = chain.at(-1), sourceId = chain.at(-2), source = controlSource();
  $('output-title').textContent = outputId ? `Ακούμε τον Oscillator ${outputId}` : 'Δεν υπάρχει έξοδος';
  $('scope-mode').textContent = engine.playing ? 'ΖΩΝΤΑΝΟ AUDIO · 10 ms' : 'ΠΡΟΕΠΙΣΚΟΠΗΣΗ · ΧΩΡΙΣ ΗΧΟ';
  $('scope').setAttribute('aria-label', outputId ? `Ακουστική κυματομορφή του Oscillator ${outputId}. ${engine.playing ? 'Πραγματικά δείγματα.' : 'Ιδανική προεπισκόπηση στη συχνότητα βάσης, χωρίς διαμόρφωση.'}` : 'Κενή αλυσίδα.');
  $('control-title').textContent = sourceId ? `CV από Osc ${sourceId} προς Osc ${outputId}` : 'Πρόσθεσε έναν oscillator για έλεγχο';
  const window = source && source.frequency > 10 ? '10 ms' : '4 s';
  $('control-mode').textContent = `${engine.playing ? 'ΔΕΙΓΜΑΤΑ' : 'ΠΡΟΕΠΙΣΚΟΠΗΣΗ'} · ${window}`;
  $('control-scope').setAttribute('aria-label', sourceId ? `Σήμα ελέγχου από Oscillator ${sourceId} προς ${outputId}. Παράθυρο ${window}.` : 'Δεν υπάρχει σήμα ελέγχου.');
  $('scope-caption').textContent = engine.playing ? 'Πραγματικά δείγματα του τελευταίου oscillator. Η ένδειξη συχνότητας υπολογίζεται από το τελευταίο δείγμα CV και έχει καθυστέρηση απεικόνισης.' : 'Ιδανικές προεπισκοπήσεις στις βασικές συχνότητες, χωρίς την επίδραση των προηγούμενων oscillators. Πάτησε Έναρξη για πραγματικά δείγματα.';
  $('low-output-note').hidden = !outputId || last().frequency >= 20;
  scope.update();
}

function announce(message) { $('patch-status').textContent = message; }
function stop(message = 'Ο ήχος είναι κλειστός.') { starting = false;engine.stop();$('audio-status').textContent = message;render(); }
engine.onStateChange = playing => {
  if (!playing) starting = false;
  $('audio-status').textContent = playing ? 'Η αλυσίδα παίζει.' : 'Ο ήχος είναι κλειστός.';
  render();
};

function changeTopology(next, selection, message) {
  stop();chain = next;selectedId = selection;render();announce(`${message} Πάτησε Έναρξη για να ακούσεις τη νέα αλυσίδα.`);
}

function updateSelected(update) {
  if (!selectedId) return;
  const item = normalizeSettings({ ...settings.get(selectedId), ...update });
  settings.set(selectedId, item);engine.update(item);render();
}

$('catalog').addEventListener('click', event => {
  const button = event.target.closest('[data-catalog-id]');
  if (!button) return;
  const id = Number(button.dataset.catalogId);
  if (chain.includes(id)) { selectedId = id;render(); }
  else {
    const next = [...chain];next.splice(Math.max(0, next.length - 1), 0, id);
    changeTopology(next, id, `Προστέθηκε ο Oscillator ${id} πριν από την έξοδο.`);
  }
  $('editor').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
});
$('chain').addEventListener('click', event => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const id = Number(button.dataset.id), index = chain.indexOf(id), action = button.dataset.action;
  if (action === 'select') { selectedId = id;render();document.querySelector(`[data-action="select"][data-id="${id}"]`)?.focus({ preventScroll: true });return; }
  if (action === 'remove') {
    const next = chain.filter(item => item !== id);
    changeTopology(next, selectedId === id ? next.at(-1) ?? null : selectedId, `Αφαιρέθηκε ο Oscillator ${id}.`);
  } else {
    const next = [...chain], other = index + (action === 'before' ? -1 : 1);
    if (other < 0 || other >= chain.length) return;
    [next[index], next[other]] = [next[other], next[index]];
    changeTopology(next, id, `Άλλαξε η θέση του Oscillator ${id}.`);
  }
  document.querySelector(`[data-action="select"][data-id="${selectedId}"]`)?.focus();
});
$('clear-chain').addEventListener('click', () => changeTopology([], null, 'Η αλυσίδα άδειασε.'));
document.querySelectorAll('[data-preset]').forEach(button => button.addEventListener('click', () => {
  settings = new Map(OSCILLATORS.map(spec => [spec.id, defaultSettings(spec.id)]));
  const preset = button.dataset.preset;
  settings.get(10).depth = 7;settings.get(11).depth = 12;
  const ids = preset === 'single' ? [1] : preset === 'pair' ? [10, 1] : [11, 10, 1];
  changeTopology(ids, ids[0], `Φορτώθηκε το παράδειγμα «${button.textContent}».`);
}));
$('frequency').addEventListener('input', event => {
  const spec = oscillatorSpec(selectedId);
  const value = spec.min * (spec.max / spec.min) ** (Number(event.target.value) / 1000);
  updateSelected({ frequency: Number(value.toFixed(selectedId >= 10 ? 3 : 2)) });
});
$('frequency-number').addEventListener('change', event => {
  const value = Number(event.target.value);
  if (event.target.value.trim() && Number.isFinite(value)) updateSelected({ frequency: value });else renderEditor();
});
$('frequency-number').addEventListener('keydown', event => { if (event.key === 'Enter') event.target.blur(); });
$('amplitude').addEventListener('input', event => updateSelected({ amplitude: Number(event.target.value) / 100 }));
$('depth').addEventListener('input', event => updateSelected({ depth: Number(event.target.value) }));
$('link-enabled').addEventListener('change', event => updateSelected({ enabled: event.target.checked }));
$('wave-options').addEventListener('change', event => { if (event.target.matches('input')) updateSelected({ waveform: event.target.value }); });
$('start').addEventListener('click', async () => {
  if (starting || engine.playing || !chain.length) return;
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
