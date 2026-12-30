import { OSCILLATORS, FILTERS, VCAS, ENVELOPES, NOISE_SOURCES, RING_MODULATOR, OCTAVE_FILTER_BANK, TRACKS, MODULES, oscillatorSpec, moduleSpec, isFilter, isVCA, isEnvelope, isOscillator, isNoise, isOctaveBank, isRingModulator, isTrack, defaultModuleSettings, normalizeModuleSettings } from './audio/catalog.js?v=phone-audio';
import { OUTPUT, patchName, presetPins, signalPath, signalSources, togglePin, trackPath, validatePins } from './audio/patch.js?v=phone-audio';
import { createPatchWorkbench } from './ui/patch-workbench.js?v=phone-audio';
import { ChainEngine } from './audio/chain-engine.js?v=phone-audio';
import { applyKnob, emptySequence, knobsOf, lockedNote, noteFrequency, trackIndex } from './audio/sequence.js?v=phone-audio';
import { playStep, StepSequencer } from './audio/step-sequencer.js?v=phone-audio';
import { songPatch, STARTER } from './audio/starter-melody.js?v=phone-audio';
import { decodePatch, encodePatch, hasPatchLink } from './audio/patch-link.js?v=phone-audio';
import { createSequencerPanel } from './ui/sequencer-panel.js?v=phone-audio';
import { createDemoPlayer } from './ui/demo-player.js?v=phone-audio';
import { createOctaveBandControls } from './ui/octave-band-controls.js';
import { Scope } from './ui/scope.js';
import { ControlMonitor } from './ui/control-monitor.js';
import { EnvelopeMonitor } from './ui/envelope-monitor.js';
import { ENVELOPE_RANGES, envelopeStage, envelopeDuration } from './audio/envelope-example.js';

const $ = id => document.getElementById(id);
const format = new Intl.NumberFormat('el-GR', { maximumFractionDigits: 3 });
const names = { sine: 'Sine', sawtooth: 'Ramp / sawtooth', triangle: 'Triangle', square: 'Square' };
const paths = { sine: 'M2 14C12-2 20-2 32 14S52 30 62 14', sawtooth: 'M2 24 22 4v20L42 4v20L62 4', triangle: 'M2 24 17 4l15 20L47 4l15 20', square: 'M2 24V4h20v20h20V4h20v20' };
const engine = new ChainEngine();
const newSettings = () => new Map(MODULES.map(spec => [spec.id, defaultModuleSettings(spec.id)]));
let settings = newSettings();
let chain = [1], controlIds = [], trackIds = [], selectedId = 1, starting = false;
let pins = presetPins(chain, settings);
let envelopeTimers = [];
// "edited" guards the visitor's own work. "knob" is the last value the sequencer sent to its knob.
let edited = false, sequence = emptySequence(), clock = null, knob = null;
const placed = () => [...trackIds, ...chain, ...controlIds]; // Tracks take the first matrix columns.
const ringSource = () => pins.find(pin => pin.port === 'b')?.from;
const inChainOrControls = id => placed().includes(id);
const speakerPins = () => pins.filter(pin => pin.id === OUTPUT);
const pitchPins = () => pins.filter(pin => pin.port === 'pitch' && !isTrack(pin.from));
const outputSources = () => [...new Set(speakerPins().flatMap(pin => signalSources(pins, pin.from)))];
const controlPin = () => pitchPins().findLast(pin => signalSources(pins, pin.from).length);
const last = () => {
  const sources = outputSources();
  return sources.length === 1 && isOscillator(sources[0]) ? settings.get(sources[0]) : null;
};
const directPreview = () => speakerPins().length === 1 && isOscillator(speakerPins()[0].from) && !pitchPins().some(pin => pin.id === speakerPins()[0].from);
const valid = () => outputSources().length > 0;
const colourName = colour => colour < 0 ? 'Dark' : colour > 0 ? 'Light' : 'White';
const envelopeTargets = id => pins.filter(pin => pin.from === id).map(pin => pin.id);
const targetLabel = id => `${moduleSpec(id).name} · ${isFilter(id) ? 'cutoff' : 'gain'}`;
const usedEnvelopes = () => controlIds.filter(id => envelopeTargets(id).length);
const controlSource = () => {
  const edge = controlPin();
  if (!edge) return null;
  const source = settings.get(signalSources(pins, edge.from)[0]);
  return { ...source, amplitude: !engine.playing && edge.from !== source.id ? 0 : source.amplitude };
};
const monitor = new ControlMonitor($('control-scope'), controlSource, () => engine);
const envelopeMonitor = new EnvelopeMonitor($('bank-env-curve'), () => ({ ...settings.get(selectedId), enabled: true }), () => ({ readControl: () => engine.readEnvelope(selectedId) }));
const scope = new Scope($('scope'), () => {
  return directPreview() ? last() : { frequency: 440, amplitude: 0, waveform: 'sine' };
}, () => engine, () => {
  monitor.draw();
  const reading = engine.readModulation();
  const source = last();
  $('output-current').textContent = source ? `${format.format(reading?.frequency ?? source.frequency)} Hz` : '—';
  const cv = engine.controlSource && engine.readOscillator(engine.controlSource.target)?.cv;
  $('control-value').textContent = cv == null ? '—' : `${cv < 0 ? '−' : '+'}${format.format(Math.abs(cv))}`;
  if (isOscillator(selectedId)) $('selected-current').textContent = `${format.format(engine.readOscillator(selectedId)?.frequency ?? settings.get(selectedId).frequency)} Hz`;
  if (isFilter(selectedId)) {
    const reading = engine.readFilter(selectedId);
    $('filter-current').textContent = `${format.format(reading?.cutoff ?? settings.get(selectedId).cutoff)} Hz`;
    $('filter-cv').textContent = settings.get(selectedId).envelope && reading ? `${Math.round(reading.cv * 100)}% CV` : '—';
  }
  if (isEnvelope(selectedId)) {
    const reading = engine.readEnvelope(selectedId);envelopeMonitor.draw(reading);
    $('bank-env-level').textContent = reading ? `${Math.round(reading.level * 100)}%` : '—';
    $('bank-env-phase').textContent = reading?.elapsed !== null && reading?.elapsed !== undefined ? envelopeStage(reading.elapsed, reading.settings).replace('Ολοκληρώθηκε · VCA κλειστό', 'Ολοκληρώθηκε · CV στο 0').replace('σβήσιμο', 'επιστροφή') : 'Έτοιμο για ενεργοποίηση';
  }
});

const workbench = createPatchWorkbench({
  describe: moduleReadout,
  select: id => { selectedId = id; render(); },
  connect: pin => changePins(togglePin(pins, pin), pin.id === OUTPUT ? pin.from : pin.id),
  deploy: deployModule,
  announce
});
const renderOctaveBands = createOctaveBandControls($('workshop-octave-bands'), {
  changeLevel(index, level) {
    const levels = [...settings.get(OCTAVE_FILTER_BANK.id).levels];
    levels[index] = level;
    updateSelected({ levels });
  },
  toggleSolo(index) {
    const { solo } = settings.get(OCTAVE_FILTER_BANK.id);
    updateSelected({ solo: solo === index ? null : index });
  }
});
function moduleReadout(id) {
  const item = settings.get(id);
  if (isOscillator(id)) return `${format.format(item.frequency)} Hz · ${names[item.waveform]}`;
  if (isFilter(id)) return item.enabled ? `Cutoff ${format.format(item.cutoff)} Hz` : 'Bypass';
  if (isOctaveBank(id)) return '8 ζώνες · 62,5 Hz–8 kHz';
  if (isTrack(id)) return trackRoute(id);
  if (isNoise(id)) return `${colourName(item.colour)} · ${Math.round(item.level * 100)}%`;
  if (isVCA(id)) return `Gain ${Math.round(item.gain * 100)}%`;
  if (isEnvelope(id)) return `Attack ${format.format(item.attack)} s`;
  return item?.dry ? 'Bypass A' : item ? 'A × B' : 'Master output';
}
const readId = value => /^\d+$/.test(value) ? Number(value) : value;
function renderCatalog() {
  const cards = specs => specs.map(spec => `<article class="catalog-item ${isFilter(spec.id) ? 'filter-item' : spec.id >= 10 ? 'low' : ''}" draggable="true" data-module-card="${spec.id}"><div class="catalog-name"><h3>${spec.name}</h3><span>${spec.family}</span></div><p>${spec.description}</p><p class="catalog-range">${spec.range}</p><button type="button" data-catalog-id="${spec.id}" aria-label="Προσθήκη ${spec.name}">Προσθήκη</button></article>`).join('');
  $('catalog').innerHTML = cards(OSCILLATORS);
  $('noise-catalog').innerHTML = cards(NOISE_SOURCES);
  $('filter-catalog').innerHTML = cards(FILTERS);
  $('octave-catalog').innerHTML = cards([OCTAVE_FILTER_BANK]);
  $('vca-catalog').innerHTML = cards(VCAS);
  $('ring-catalog').innerHTML = cards([RING_MODULATOR]);
  $('ring-source-b').innerHTML = '<option value="">Χωρίς σύνδεση</option>' + OSCILLATORS.map(spec => `<option value="${spec.id}">${spec.name}</option>`).join('');
  $('envelope-catalog').innerHTML = cards(ENVELOPES);
  $('track-catalog').innerHTML = cards(TRACKS);
}
function pitchRouteFor(id) {
  return pitchPins().find(pin => signalSources(pins, pin.from).includes(id) ||
    signalPath(pins, pin).some(edge => edge.from === id && edge.port === 'in'));
}
function trackRoute(id) {
  return pins.filter(pin => pin.from === id).map(pin => patchName(pin.id).replace('Oscillator', 'Osc').replace('Envelope', 'Env')).join(' + ') || 'Χωρίς σύνδεση';
}
function roleFor(id) {
  if (isTrack(id)) return `Νότες → ${trackRoute(id)}`;
  if (isEnvelope(id)) return envelopeTargets(id).length ? `CV → ${envelopeTargets(id).map(targetLabel).join(', ')}` : 'Ασύνδετη πηγή CV';
  if (isRingModulator(id)) return ringSource() ? `B: Oscillator ${ringSource()}` : 'Είσοδοι A και B';
  if (!pins.some(pin => pin.id === id || pin.from === id)) return 'Χωρίς σύνδεση';
  if (isNoise(id)) return 'Πηγή θορύβου';
  const pitch = pitchRouteFor(id);
  if (pitch) return `CV προς Oscillator ${pitch.id}`;
  if (isFilter(id) || isOctaveBank(id)) return 'Επεξεργασία σήματος';
  if (isVCA(id)) return 'Ρύθμιση στάθμης';
  return id === ringSource() ? 'Είσοδος B του Ring Modulator' : 'Πηγή ήχου';
}
function renderModules() {
  for (const button of document.querySelectorAll('[data-catalog-id]')) {
    const id = readId(button.dataset.catalogId), used = inChainOrControls(id);
    button.textContent = used ? 'Ρυθμίσεις' : 'Προσθήκη';
    button.setAttribute('aria-label', `${used ? 'Ρυθμίσεις' : 'Προσθήκη'} ${moduleSpec(id).name}`);
    button.closest('article').classList.toggle('used', used);
  }
  $('chain-count').textContent = `${placed().length} μονάδες · ${pins.length} pins`;
  $('trigger-envelopes').hidden = !usedEnvelopes().length;
  $('trigger-envelopes').disabled = !engine.playing;
  $('remove-module').hidden = !inChainOrControls(selectedId);
  workbench.render({ ids: placed(), selected: selectedId, pins, playing: engine.playing });
}
function setRange(id, value, max = 100, min = 0) {
  $(id).value = value;$(id).style.setProperty('--progress', `${(value - min) / (max - min) * 100}%`);
}
function renderEditor() {
  const item = settings.get(selectedId), exists = Boolean(item && (inChainOrControls(selectedId) || selectedId === ringSource()));
  $('editor-content').hidden = !exists || !isOscillator(selectedId);
  $('filter-content').hidden = !exists || !isFilter(selectedId);
  $('octave-content').hidden = !exists || !isOctaveBank(selectedId);
  $('ring-content').hidden = !exists || !isRingModulator(selectedId);
  $('vca-content').hidden = !exists || !isVCA(selectedId);
  $('noise-content').hidden = !exists || !isNoise(selectedId);
  $('envelope-content').hidden = !exists || !isEnvelope(selectedId);
  $('track-content').hidden = !exists || !isTrack(selectedId);
  $('no-selection').hidden = exists;
  if (!exists) { $('selected-name').textContent = 'Διάλεξε μονάδα';$('selected-role').textContent = '—';return; }
  const spec = moduleSpec(selectedId), route = pitchRouteFor(selectedId), final = !route;
  $('selected-name').textContent = spec.name;
  $('selected-role').textContent = roleFor(selectedId);
  if (isTrack(selectedId)) {
    $('track-route').textContent = roleFor(selectedId);
    $('track-drop').checked = item.drop;
    return;
  }
  if (isOctaveBank(selectedId)) {
    renderOctaveBands(item);
    return;
  }
  if (isRingModulator(selectedId)) {
    const source = settings.get(ringSource());
    $('ring-source-b').value = source?.id ?? '';
    $('ring-edit-b').hidden = !source;
    $('ring-edit-b').textContent = source ? `Ρύθμιση Oscillator ${source.id}` : '';
    $('ring-source-detail').textContent = source ? `${format.format(source.frequency)} Hz · ${names[source.waveform]} · ${Math.round(source.amplitude * 100)}%` : 'Η είσοδος B είναι ασύνδετη.';
    $('ring-bypass').checked = item.dry;
    return;
  }
  if (isNoise(selectedId)) {
    const colour = Math.round(item.colour * 100);
    const colourText = colour === 0 ? 'White' : `${colourName(colour)} ${Math.abs(colour)}%`;
    setRange('bank-noise-colour', colour, 100, -100);
    $('bank-noise-colour').setAttribute('aria-valuetext', colourText);
    $('bank-noise-colour-value').textContent = colourText;
    const level = Math.round(item.level * 100);
    setRange('bank-noise-level', level);
    $('bank-noise-level-value').textContent = `${level}%`;
    return;
  }
  if (isVCA(selectedId)) {
    setRange('vca-gain', item.gain * 100);$('vca-gain-value').textContent = `${Math.round(item.gain * 100)}%`;
    $('vca-envelope').value = item.envelope ?? '';
    $('vca-control-help').textContent = item.envelope ? `${moduleSpec(item.envelope).name} → Gain του ${spec.name}. Η στάθμη είναι το μέγιστο άνοιγμα. Έναρξη ήχου για τον πρώτο κύκλο· «Παίξε envelopes» για επανάληψη.` : 'Χειροκίνητο VCA: 0% κλείνει το σήμα, 100% το αφήνει να περάσει. Διάλεξε envelope για αυτόματο άνοιγμα και σβήσιμο.';
    return;
  }
  if (isEnvelope(selectedId)) {
    for (const [key, [min, max]] of Object.entries(ENVELOPE_RANGES)) {
      setRange(`bank-env-${key}`, item[key], max, min);$(`bank-env-${key}-value`).textContent = `${format.format(item[key])} s`;
    }
    $('bank-env-targets').textContent = roleFor(selectedId);
    $('bank-env-trigger').disabled = !engine.playing || !envelopeTargets(selectedId).length;
    return;
  }
  if (isFilter(selectedId)) {
    $('filter-description').textContent = `${spec.family} · ${spec.description} Ο τύπος είναι σταθερός.`;
    const position = Math.log(item.cutoff / spec.min) / Math.log(spec.max / spec.min) * 1000;
    setRange('cutoff', position, 1000);
    $('cutoff').setAttribute('aria-valuetext', `${format.format(item.cutoff)} Hz`);
    $('cutoff-number').value = item.cutoff;
    setRange('resonance', item.resonance);
    $('resonance-value').textContent = `${Math.round(item.resonance)}%`;
    $('filter-enabled').checked = item.enabled;
    $('filter-envelope').value = item.envelope ?? '';
    $('filter-peak-controls').hidden = !item.envelope;
    setRange('filter-peak', Math.log(item.envelopePeak / spec.min) / Math.log(spec.max / spec.min) * 1000, 1000);
    $('filter-peak').setAttribute('aria-valuetext', `${format.format(item.envelopePeak)} Hz`);
    $('filter-peak-number').value = item.envelopePeak;$('filter-peak-number').min = item.cutoff;
    $('filter-control-help').textContent = item.envelope ? `${moduleSpec(item.envelope).name} → cutoff του ${spec.name}: ${format.format(item.cutoff)} → ${format.format(item.envelopePeak)} → ${format.format(item.cutoff)} Hz. Έναρξη ήχου για τον πρώτο κύκλο· «Παίξε envelopes» για επανάληψη. ${spec.type === 'lowpass' ? 'Όσο ανεβαίνει το cutoff περνούν περισσότερες υψηλές συχνότητες.' : 'Όσο ανεβαίνει το cutoff εξασθενούν περισσότερες χαμηλές συχνότητες.'}${item.enabled ? '' : ' Bypass: κινείται ο έλεγχος, αλλά ακούς το αφιλτράριστο σήμα.'}` : 'Σταθερό cutoff με χειροκίνητη ρύθμιση. Διάλεξε envelope για να κινηθεί στον χρόνο και να επιστρέψει στην αφετηρία.';
    $('filter-current').textContent = `${format.format(engine.readFilter(selectedId)?.cutoff ?? item.cutoff)} Hz`;
    $('filter-cv').textContent = '—';
    $('filter-route').textContent = roleFor(selectedId) + '. ' + (route ? 'Το cutoff είναι σε Hz του σήματος ελέγχου. Ένα HP στα 5 Hz μπορεί να αφαιρέσει σχεδόν όλο ένα αργό LFO 0,5 Hz.' : 'Αλλάζει το φάσμα του ήχου που φτάνει στην είσοδό του.');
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
  $('amplitude-label').textContent = selectedId === ringSource() ? 'Πλάτος εισόδου B' : final ? 'Πλάτος ήχου' : 'Πλάτος σήματος ελέγχου';
  $('amplitude-help').textContent = selectedId === ringSource() ? 'Το πλάτος της κυματομορφής που οδηγεί την είσοδο B.' : final ? 'Το μέγεθος του σήματος πριν από τυχόν φίλτρα της εξόδου.' : 'Το μέγεθος του CV πριν από τυχόν φίλτρα και το βάθος ελέγχου.';
  $('connection-controls').hidden = final;
  $('ring-back').hidden = selectedId !== ringSource();
  $('link-enabled').checked = item.enabled;
  setRange('depth', item.depth, 12);
  $('depth-value').textContent = `±${format.format(item.depth)}`;
  $('depth-help').textContent = `Ημιτόνια για CV ±1, μετά από τυχόν φίλτρα. Χωρίς φίλτρο και με πλάτος ${Math.round(item.amplitude * 100)}%, η μεταβολή είναι περίπου ±${format.format(item.amplitude * item.depth)} ημιτόνια.`;
  $('selected-current').textContent = `${format.format(engine.readOscillator(selectedId)?.frequency ?? item.frequency)} Hz`;
}
function render() {
  renderModules();
  renderEditor();
  $('start').disabled = starting || engine.playing || !valid();
  $('stop').disabled = !starting && !engine.playing;
  const outputs = speakerPins(), control = controlPin(), source = controlSource(), preview = directPreview();
  $('output-title').textContent = valid() ? `Έξοδος · ${outputs.map(pin => patchName(pin.from)).join(' + ')}` : 'Ηχείο · χωρίς σήμα';
  $('scope-mode').textContent = engine.playing ? 'ΖΩΝΤΑΝΟ AUDIO · 10 ms' : valid() && !preview ? 'ΕΝΑΡΞΗ ΓΙΑ ΔΕΙΓΜΑΤΑ ΗΧΟΥ' : 'ΠΡΟΕΠΙΣΚΟΠΗΣΗ · ΧΩΡΙΣ ΗΧΟ';
  $('scope').setAttribute('aria-label', engine.playing ? 'Πραγματικά δείγματα από την έξοδο.' : 'Προεπισκόπηση της ακουστικής εξόδου.');
  $('control-title').textContent = control ? `CV: ${patchName(control.from)} → Oscillator ${control.id}` : 'Δεν υπάρχει σύνδεση Pitch';
  const window = source && source.frequency > 10 ? '10 ms' : '4 s';
  $('control-mode').textContent = `${engine.playing ? 'ΔΕΙΓΜΑΤΑ' : 'ΠΡΟΕΠΙΣΚΟΠΗΣΗ'} · ${window}`;
  $('control-scope').setAttribute('aria-label', control ? `Τελευταίο CV προς Oscillator ${control.id}. Παράθυρο ${window}.` : 'Δεν υπάρχει σήμα ελέγχου Pitch.');
  $('scope-caption').textContent = 'Ο παλμογράφος CV δείχνει την τελευταία ενεργή σύνδεση Pitch.';
  $('low-output-note').hidden = !preview || last().frequency >= 20;
  panel.render();
  scope.update();
}

function announce(message) { $('patch-status').textContent = message; }
function stop(message = 'Ο ήχος είναι κλειστός.') {
  stopClock();
  starting = false;
  engine.stop();
  $('audio-status').textContent = message;
}
engine.onStateChange = playing => {
  if (!playing) { stopClock(); starting = false; envelopeTimers.forEach(clearTimeout); envelopeTimers = []; }
  $('audio-status').textContent = playing ? 'Το patch παίζει.' : 'Ο ήχος είναι κλειστός.';
  render();
};

function changePins(next, selection, message = '') {
  try {
    validatePins(placed(), next);
  } catch (error) {
    announce(error.message);
    return false;
  }
  pins = next;
  edited = true;
  selectedId = selection;
  for (const id of chain) {
    const item = settings.get(id);
    if (isFilter(id) || isVCA(id)) item.envelope = pins.find(pin => pin.id === id && ['gain', 'cutoff'].includes(pin.port))?.from ?? null;
    if (isRingModulator(id) && ringSource()) item.sourceB = ringSource();
  }
  stop();
  announce(message || (valid() ? 'Η συνδεσμολογία ενημερώθηκε. Πάτησε Έναρξη ήχου.' : 'Σύνδεσε μια διαδρομή με πηγή στην έξοδο του ηχείου.'));
  return true;
}

const listFor = id => isEnvelope(id) ? controlIds : isTrack(id) ? trackIds : chain;
function deployModule(id) {
  if (!MODULES.some(item => item.id === id)) return;
  if (inChainOrControls(id)) { selectedId = id; render(); return; }
  listFor(id).push(id);
  selectedId = id;
  edited = true;
  render();
  announce(`Προστέθηκε: ${patchName(id)}. Σύνδεσε τις θύρες του.`);
}

function setControl(id, port, from) {
  const next = pins.filter(pin => pin.id !== id || pin.port !== port);
  const added = from != null && !inChainOrControls(from);
  const list = listFor(from);
  if (added) list.push(from);
  if (from != null) next.push({ from, id, port });
  if (!changePins(next, id)) {
    if (added) list.pop();
    render();
  }
}

function updateSelected(update) {
  if (!selectedId) return;
  const item = settings.get(selectedId);
  if (Object.hasOwn(update, 'sourceB')) {
    setControl(selectedId, 'b', update.sourceB);
    return;
  }
  if (Object.hasOwn(update, 'envelope')) {
    setControl(selectedId, isFilter(selectedId) ? 'cutoff' : 'gain', update.envelope);
    return;
  }
  const normalized = normalizeModuleSettings({ ...item, ...update });
  settings.set(selectedId, normalized);
  edited = true;
  engine.update(withKnob(normalized));
  workbench.updateReadout(selectedId);
  renderEditor();
  scope.update();
}

$('patch-control-details').addEventListener('toggle', () => monitor.draw());
const catalog = document.querySelector('.patch-library');
catalog.addEventListener('click', event => {
  const button = event.target.closest('[data-catalog-id]');
  if (button) deployModule(readId(button.dataset.catalogId));
});
catalog.addEventListener('dragstart', event => {
  const card = event.target.closest('[data-module-card]');
  if (card) event.dataTransfer.setData('application/x-synthi-module', card.dataset.moduleCard);
});
$('remove-module').addEventListener('click', () => {
  const id = selectedId;
  if (isEnvelope(id)) {
    controlIds = controlIds.filter(key => key !== id);
    for (const target of envelopeTargets(id).filter(isVCA)) settings.get(target).gain = 0;
  } else if (isTrack(id)) {
    trackIds = trackIds.filter(key => key !== id);
    for (const pattern of sequence.patterns) pattern.notes[trackIndex(id)].fill(null);
  } else chain = chain.filter(key => key !== id);
  if (sequence.knobTarget?.id === id) sequence.knobTarget = null;
  changePins(pins.filter(pin => pin.id !== id && pin.from !== id), chain.at(-1) ?? controlIds.at(-1) ?? trackIds.at(-1) ?? null, `Αφαιρέθηκε: ${patchName(id)}.`);
});
$('clear-chain').addEventListener('click', () => {
  if (!keepsMelody()) return;
  clearMelody();
  settings = newSettings();
  chain = [];
  controlIds = [];
  workbench.reset();
  changePins([], null, 'Το patch άδειασε.');
});
document.querySelectorAll('[data-preset]').forEach(button => button.addEventListener('click', () => {
  if (!keepsMelody()) return;
  clearMelody();
  settings = newSettings();
  controlIds = [];
  const preset = button.dataset.preset;
  settings.get(10).depth = 7;settings.get(11).depth = 12;
  let ids = preset === 'single' ? [1] : preset === 'pair' ? [10, 1] : [11, 10, 1];
  if (preset === 'lowpass' || preset === 'highpass') {
    const filter = preset === 'lowpass' ? 'lp1' : 'hp1';
    ids = [1, filter];settings.get(1).waveform = 'sawtooth';settings.get(filter).cutoff = 700;
  }
  if (preset === 'noise-lowpass') {
    ids = ['noise1', 'lp1'];
    settings.get('lp1').cutoff = 1200;
  }
  if (preset === 'noise-octave-bank') ids = ['noise1', OCTAVE_FILTER_BANK.id];
  if (preset === 'ring-modulator') {
    ids = [1, RING_MODULATOR.id];
    settings.get(1).amplitude = 0.5;
    Object.assign(settings.get(2), { frequency: 110, amplitude: 1 });
  }
  if (preset === 'envelope') { ids = [1, 'vca1'];controlIds = ['env1'];settings.get('vca1').envelope = 'env1'; }
  if (preset === 'cutoff-envelope') {
    ids = [1, 'lp1'];controlIds = ['env1'];settings.get(1).waveform = 'sawtooth';
    Object.assign(settings.get('lp1'), { cutoff: 500, envelopePeak: 5000, resonance: 20, envelope: 'env1' });
    Object.assign(settings.get('env1'), { delay: 0, attack: 1.2, on: 0.4, decay: 2 });
  }
  chain = [...ids];
  pins = presetPins(chain, settings);
  for (const pin of pins) if (pin.port === 'b' && !chain.includes(pin.from)) chain.push(pin.from);
  workbench.reset();
  changePins(pins, ids.at(-1), `Φορτώθηκε το παράδειγμα «${button.textContent}».`);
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
$('ring-source-b').addEventListener('change', event => updateSelected({ sourceB: event.target.value ? Number(event.target.value) : null }));
$('ring-bypass').addEventListener('change', event => updateSelected({ dry: event.target.checked }));
$('ring-edit-b').addEventListener('click', () => {
  selectedId = ringSource();
  render();
  $('ring-back').focus();
});
$('ring-back').addEventListener('click', () => {
  selectedId = RING_MODULATOR.id;
  render();
  $('ring-edit-b').focus();
});
$('vca-gain').addEventListener('input', event => updateSelected({ gain: Number(event.target.value) / 100 }));
$('bank-noise-colour').addEventListener('input', event => updateSelected({ colour: Number(event.target.value) / 100 }));
$('bank-noise-level').addEventListener('input', event => updateSelected({ level: Number(event.target.value) / 100 }));
$('vca-envelope').addEventListener('change', event => updateSelected({ envelope: event.target.value || null }));
$('filter-envelope').addEventListener('change', event => updateSelected({ envelope: event.target.value || null }));
$('filter-peak').addEventListener('input', event => {
  const spec = moduleSpec(selectedId);
  updateSelected({ envelopePeak: Number((spec.min * (spec.max / spec.min) ** (Number(event.target.value) / 1000)).toFixed(2)) });
});
$('filter-peak-number').addEventListener('change', event => {
  const value = Number(event.target.value);
  if (event.target.value.trim() && Number.isFinite(value)) updateSelected({ envelopePeak: value });else renderEditor();
});
$('filter-peak-number').addEventListener('keydown', event => { if (event.key === 'Enter') event.target.blur(); });
for (const key of Object.keys(ENVELOPE_RANGES)) $(`bank-env-${key}`).addEventListener('input', event => updateSelected({ [key]: Number(event.target.value) }));
function scheduleEnvelopeDisplays() {
  envelopeTimers.forEach(clearTimeout);envelopeTimers = [];
  for (const id of usedEnvelopes()) {
    const source = engine.envelopes.get(id), note = source?.note;
    if (note) envelopeTimers.push(setTimeout(() => { if (engine.playing && engine.envelopes.get(id)?.note === note) scope.update(); }, (envelopeDuration(note.settings) + 0.15) * 1000));
  }
}
function trigger(id = null) {
  if (!engine.playing) return;
  if (id) engine.triggerEnvelope(id);else engine.triggerEnvelopes();
  scheduleEnvelopeDisplays();scope.update();
}
$('trigger-envelopes').addEventListener('click', () => trigger());
$('bank-env-trigger').addEventListener('click', () => trigger(selectedId));
$('amplitude').addEventListener('input', event => updateSelected({ amplitude: Number(event.target.value) / 100 }));
$('depth').addEventListener('input', event => updateSelected({ depth: Number(event.target.value) }));
$('link-enabled').addEventListener('change', event => updateSelected({ enabled: event.target.checked }));
$('wave-options').addEventListener('change', event => { if (event.target.matches('input')) updateSelected({ waveform: event.target.value }); });
async function startAudio() {
  if (starting || engine.playing || !valid()) return;
  demo.pause();
  starting = true;$('audio-status').classList.remove('error');render();
  try {
    // The engine plays the signal and CV pins. The sequencer sends its own notes along the track pins.
    await engine.start(chain.map(id => settings.get(id)), controlIds.map(id => settings.get(id)), null, pins.filter(pin => !isTrack(pin.from)), { autoTrigger: false });
    if (engine.playing) {
      for (const id of [...chain, ...controlIds]) engine.update(settings.get(id));
      for (const id of usedEnvelopes()) if (!pins.some(pin => pin.id === id && pin.port === 'trigger')) engine.triggerEnvelope(id);
      if (trackIds.length) {
        clock = new StepSequencer(engine.context, { sequence: () => sequence, only: panel.onlyPattern, play: playSequenceStep });
        panel.follow();
        clock.start();
      }
    }
    scheduleEnvelopeDisplays();
  } catch (error) { stop();$('audio-status').classList.add('error');$('audio-status').textContent = error.message; }
  finally { starting = false;render(); }
}
$('start').addEventListener('click', startAudio);
$('stop').addEventListener('click', () => stop());

function playSequenceStep(patternIndex, step, when) {
  const pattern = sequence.patterns[patternIndex];
  const notes = new Map(trackIds.flatMap(id => {
    const note = pattern.notes[trackIndex(id)][step];
    return note === null ? [] : [[id, noteFrequency(lockedNote(note, sequence))]];
  }));
  if (pattern.knob[step] !== null) turnKnob(pattern.knob[step], when);
  playStep(engine, { notes, pins: pins.filter(pin => isTrack(pin.from)), drops: new Set(trackIds.filter(id => settings.get(id).drop)) }, when);
}
// The knob row works from the visitor's own setting, so both can move at once.
const withKnob = item => knob !== null && sequence.knobTarget?.id === item.id ? normalizeModuleSettings(applyKnob(item, sequence.knobTarget.name, knob)) : item;
function turnKnob(value, when) {
  const target = sequence.knobTarget;
  if (!target) return;
  knob = value;
  const item = withKnob(settings.get(target.id)), module = engine.filters.get(target.id) ?? engine.vcas.get(target.id);
  if (module) module.setParameters(item, false, when);
  else engine.voices.get(target.id)?.inputs.amplitude.setTargetAtTime(item.amplitude, when, 0.01);
}
function stopClock() { clock?.stop();clock = null;knob = null; }

const panel = createSequencerPanel({
  getState: () => ({ sequence, tracks: trackIds, targets: chain.flatMap(id => id >= 10 ? [] : knobsOf(id).map(name => ({ id, name }))),
    playing: engine.playing, paused: engine.paused, canPlay: !starting && valid(), current: clock?.current ?? null, pathOf: id => trackPath(pins, id),
    isPitched: id => pins.some(pin => pin.from === id && pin.port === 'pitch') || !pins.some(pin => pin.from === id) }),
  onEdit() { edited = true; },
  onKnobTarget(target) {
    const previous = sequence.knobTarget;
    sequence.knobTarget = target;
    knob = null;
    edited = true;
    if (previous) engine.update(settings.get(previous.id));
    panel.render();
  },
  async onPlay() {
    if (!engine.playing) { startAudio();return; }
    if (engine.paused) { demo.pause();await engine.resume(); }
    else engine.pause();
    if (!engine.playing) return;
    $('audio-status').textContent = engine.paused ? 'Σε παύση.' : 'Το patch παίζει.';
    panel.render();
  },
  onStarter: () => openPatch(STARTER),
  onAddTrack: addTrack,
  onSelectModule(id) {
    selectedId = id;
    render();
    const { top } = $('editor').getBoundingClientRect();
    if (top < 0 || top > innerHeight * 0.6) $('editor').scrollIntoView({ block: 'start' });
    $('selected-name').focus({ preventScroll: true });
  },
  onStep(tracks) {
    for (const id of tracks) {
      const { pins: path, levels, envelopes } = trackPath(pins, id);
      workbench.flash({ pins: path, ids: [id, ...levels.flat(), ...envelopes] }, getComputedStyle(document.body).getPropertyValue(`--track-${trackIndex(id) + 1}`));
    }
  },
  onShare: share
});
// Connects a new track to the first audible oscillator that has no melody yet, and to the envelopes on its path.
function addTrack() {
  const id = TRACKS.find(track => !trackIds.includes(track.id))?.id;
  if (!id) return;
  const free = outputSources().find(source => isOscillator(source) && !pins.some(pin => pin.id === source && pin.port === 'pitch' && isTrack(pin.from)));
  const next = [...pins];
  if (free) {
    const path = new Set([free]);
    for (const node of path) for (const pin of pins) if (pin.from === node && pin.port === 'in') path.add(pin.id);
    next.push({ from: id, id: free, port: 'pitch' });
    for (const envelope of new Set(pins.filter(pin => path.has(pin.id) && isEnvelope(pin.from)).map(pin => pin.from))) next.push({ from: id, id: envelope, port: 'trigger' });
  }
  trackIds.push(id);
  const gated = next.some(pin => pin.from === id && pin.port === 'trigger');
  changePins(next, id);
  $('seq-status').textContent = !free ? `Προστέθηκε: ${patchName(id)}. Σύνδεσέ τη στη μήτρα με το Pitch ενός oscillator ή το Trigger ενός envelope.`
    : gated ? `Η ${patchName(id)} συνδέθηκε με τον Oscillator ${free} και το envelope του.`
    : `Η ${patchName(id)} συνδέθηκε με τον Oscillator ${free}. Ο ήχος δεν σταματά ανάμεσα στις νότες: πρόσθεσε VCA και envelope για να έχει κάθε νότα αρχή και τέλος.`;
}

function clearMelody() { trackIds = [];sequence = emptySequence();panel.reset();$('seq-status').textContent = ''; }
const keepsMelody = () => !edited || !trackIds.length || confirm('Θα χαθεί η μελωδία που έγραψες. Να συνεχίσω;');

function openPatch({ title, modules, pins: nextPins, sequence: melody }, { ask = true } = {}) {
  if (ask && edited && !confirm('Θα αντικατασταθεί το δικό σου patch και η μελωδία του. Να συνεχίσω;')) return false;
  clearMelody();
  settings = newSettings();
  chain = [];controlIds = [];
  for (const item of modules) {
    settings.set(item.id, normalizeModuleSettings({ ...defaultModuleSettings(item.id), ...item }));
    listFor(item.id).push(item.id);
  }
  sequence = structuredClone(melody);
  workbench.reset();
  changePins(nextPins.map(pin => ({ ...pin })), chain.includes('lp1') ? 'lp1' : chain[0] ?? null, `Φορτώθηκε: ${title}.`);
  edited = false;
  $('seq-status').textContent = trackIds.length ? `${title}: πάτησε «Παίξε» και άλλαξε νότες ή ρυθμίσεις όσο ακούς.` : '';
  return true;
}
function showSequencer() {
  $('sequencer').scrollIntoView({ block: 'start' });
  $('seq-play').focus({ preventScroll: true });
}
const loadDemoPatch = song => {
  if (!openPatch(songPatch(song))) return false;
  showSequencer();
  return true;
};

async function share() {
  const status = $('seq-status');
  try {
    const hash = await encodePatch({ modules: placed().map(id => settings.get(id)), pins, sequence });
    history.replaceState(null, '', hash);
    edited = false;
    try {
      await navigator.clipboard.writeText(location.href);
      status.textContent = 'Ο σύνδεσμος αντιγράφηκε. Περιέχει το patch και τη μελωδία. Όποιος τον ανοίξει τα βλέπει και τα παίζει.';
    } catch { status.textContent = 'Το patch και η μελωδία είναι τώρα στη διεύθυνση της σελίδας. Αντίγραψέ την από τον browser.'; }
  } catch { status.textContent = 'Αυτός ο browser δεν μπορεί να φτιάξει σύνδεσμο. Δοκίμασε μια νεότερη έκδοση.'; }
}
async function openLink() {
  if (!hasPatchLink(location.hash)) return;
  try {
    if (openPatch({ title: 'Μελωδία από σύνδεσμο', ...await decodePatch(location.hash) }) && trackIds.length) showSequencer();
  } catch (error) { $('seq-status').textContent = error.message;$('sequencer').scrollIntoView({ block: 'start' }); }
}
addEventListener('hashchange', openLink);
$('track-drop').addEventListener('change', event => updateSelected({ drop: event.target.checked }));
$('track-open').addEventListener('click', () => $('sequencer').scrollIntoView({ block: 'start' }));
const demo = createDemoPlayer({ beforePlay: () => stop(), load: loadDemoPatch });
document.addEventListener('visibilitychange', () => { if (document.hidden) { demo.pause(); stop('Ο ήχος σταμάτησε επειδή άλλαξες καρτέλα.'); } else render(); });
addEventListener('pagehide', () => { demo.stop(); stop(); });
addEventListener('keydown', event => { if (event.key === 'Escape') { demo.pause(); stop(); } });
renderCatalog();render();openLink();
