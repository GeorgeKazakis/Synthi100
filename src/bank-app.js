import { OSCILLATORS, FILTERS, VCAS, ENVELOPES, NOISE_SOURCES, RING_MODULATOR, CHAIN_MODULES, MODULES, oscillatorSpec, moduleSpec, isFilter, isVCA, isEnvelope, isOscillator, isNoise, isAudioSource, isRingModulator, noiseInControlPath, ringInControlPath, defaultModuleSettings, normalizeModuleSettings, chainRoutes } from './audio/catalog.js?v=ring-modulator';
import { ChainEngine } from './audio/chain-engine.js?v=ring-modulator';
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
let chain = [1], controlIds = [], selectedId = 1, starting = false;
let envelopeTimers = [];
const routes = () => chainRoutes(chain);
const outputRoute = () => routes().at(-1);
const controlRoute = () => routes().at(-2);
const last = () => {
  const source = outputRoute()?.source;
  return isOscillator(source) ? settings.get(source) : { frequency: 440, amplitude: 0, waveform: 'sine' };
};
const ringSource = () => chain.includes(RING_MODULATOR.id) ? settings.get(RING_MODULATOR.id).sourceB : null;
const inChainOrControls = id => chain.includes(id) || controlIds.includes(id);
const outputHasNoise = route => Boolean(route && (isNoise(route.source) || route.processors.some(isNoise)));
const hasActiveProcessing = route => route?.processors.some(id =>
  isVCA(id) || (isFilter(id) && settings.get(id).enabled) || (isRingModulator(id) && !settings.get(id).dry));
function chainIssue(ids = chain) {
  if (!isAudioSource(ids[0])) return 'Βάλε έναν oscillator ή μια πηγή θορύβου στην αρχή.';
  if (ringInControlPath(ids)) return 'Τοποθέτησε τον ring modulator μετά τον τελευταίο oscillator.';
  if (noiseInControlPath(ids)) return 'Τοποθέτησε τις πηγές θορύβου μετά τον τελευταίο oscillator.';
  return '';
}
const valid = () => !chainIssue();
const colourName = colour => colour < 0 ? 'Dark' : colour > 0 ? 'Light' : 'White';
const envelopeTargets = id => chain.filter(key => (isVCA(key) || isFilter(key)) && settings.get(key).envelope === id);
const targetLabel = id => `${moduleSpec(id).name} · ${isFilter(id) ? 'cutoff' : 'gain'}`;
const usedEnvelopes = () => controlIds.filter(id => envelopeTargets(id).length);
const controlSource = () => {
  const source = settings.get(controlRoute()?.source);
  return source ? { ...source, amplitude: !engine.playing && hasActiveProcessing(controlRoute()) ? 0 : source.amplitude } : null;
};
const monitor = new ControlMonitor($('control-scope'), controlSource, () => engine);
const envelopeMonitor = new EnvelopeMonitor($('bank-env-curve'), () => ({ ...settings.get(selectedId), enabled: true }), () => ({ readControl: () => engine.readEnvelope(selectedId) }));
const scope = new Scope($('scope'), () => {
  const route = outputRoute();
  return { ...last(), amplitude: outputHasNoise(route) || hasActiveProcessing(route) ? 0 : last().amplitude };
}, () => engine, () => {
  monitor.draw();
  const reading = engine.readModulation();
  const output = outputRoute();
  $('output-current').textContent = output && isOscillator(output.source) ? `${format.format(reading?.frequency ?? last().frequency)} Hz` : '—';
  $('control-value').textContent = reading && controlRoute() ? `${reading.cv < 0 ? '−' : '+'}${format.format(Math.abs(reading.cv))}` : '—';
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

const readId = value => /^\d+$/.test(value) ? Number(value) : value;
function renderCatalog() {
  const cards = specs => specs.map(spec => `<article class="catalog-item ${isFilter(spec.id) ? 'filter-item' : spec.id >= 10 ? 'low' : ''}"><div class="catalog-name"><h3>${spec.name}</h3><span>${spec.family}</span></div><p>${spec.description}</p><p class="catalog-range">${spec.range}</p><button type="button" data-catalog-id="${spec.id}" aria-label="Προσθήκη ${spec.name}">Προσθήκη</button></article>`).join('');
  $('catalog').innerHTML = cards(OSCILLATORS);
  $('noise-catalog').innerHTML = cards(NOISE_SOURCES);
  $('filter-catalog').innerHTML = cards(FILTERS);
  $('vca-catalog').innerHTML = cards(VCAS);
  $('ring-catalog').innerHTML = cards([RING_MODULATOR]);
  $('ring-source-b').innerHTML = OSCILLATORS.map(spec => `<option value="${spec.id}">${spec.name}</option>`).join('');
  $('envelope-catalog').innerHTML = cards(ENVELOPES);
}
function routeFor(id) { return routes().find(route => route.source === id || route.processors.includes(id)); }
function roleFor(id) {
  if (isEnvelope(id)) return envelopeTargets(id).length ? `CV → ${envelopeTargets(id).map(targetLabel).join(', ')}` : 'Πηγή CV · διάλεξέ την σε VCA ή φίλτρο';
  const route = routeFor(id);
  if (isRingModulator(id)) return `A: αλυσίδα · B: Oscillator ${ringSource()}`;
  if (!route && id === ringSource()) return 'Είσοδος B του Ring Modulator';
  if (!route) return 'Χρειάζεται πηγή ήχου στην αρχή';
  if (isNoise(id)) return route.source === id ? 'Πηγή θορύβου' : 'Προσθέτει θόρυβο στο σήμα';
  if (isFilter(id)) return route.target ? `Φιλτράρει το CV προς Osc ${route.target}` : 'Φιλτράρει τον ήχο προς το ηχείο';
  if (isVCA(id)) return route.target ? `Ρυθμίζει το πλάτος του CV προς Osc ${route.target}` : 'Ρυθμίζει τη στάθμη του ήχου';
  return route.target ? `Ελέγχει τον Osc ${route.target}${route.processors.length ? ' μέσω επεξεργασίας' : ''}` : 'Πηγή του ήχου που ακούμε';
}
function movedChain(index, other) {
  if (other < 0 || other >= chain.length) return null;
  const next = [...chain];
  [next[index], next[other]] = [next[other], next[index]];
  return noiseInControlPath(next) || ringInControlPath(next) || isRingModulator(next[0]) ? null : next;
}
function renderChain() {
  for (const button of document.querySelectorAll('[data-catalog-id]')) {
    const id = readId(button.dataset.catalogId), used = inChainOrControls(id);
    button.textContent = used ? 'Ρυθμίσεις' : 'Προσθήκη';
    button.setAttribute('aria-label', `${used ? 'Ρυθμίσεις' : 'Προσθήκη'} ${moduleSpec(id).name}`);
    button.closest('article').classList.toggle('used', used);
  }
  $('chain-count').textContent = `${chain.length} / ${CHAIN_MODULES.length} · CV ${controlIds.length} / ${ENVELOPES.length}`;
  $('envelope-rack').hidden = !controlIds.length;
  $('trigger-envelopes').hidden = !usedEnvelopes().length;
  $('trigger-envelopes').disabled = !engine.playing;
  $('envelope-list').innerHTML = controlIds.map(id => `<li class="chain-item ${id === selectedId ? 'selected' : ''}"><button class="chain-select" data-action="select" data-id="${id}" type="button" aria-pressed="${id === selectedId}" aria-label="Ρύθμιση ${moduleSpec(id).name}"><span class="chain-role">${roleFor(id)}</span><strong>${moduleSpec(id).name}</strong><span>Delay ${format.format(settings.get(id).delay)} · Attack ${format.format(settings.get(id).attack)} · On ${format.format(settings.get(id).on)} · Decay ${format.format(settings.get(id).decay)} s</span></button><div class="chain-actions"><button type="button" data-action="trigger" data-id="${id}" ${!engine.playing || !envelopeTargets(id).length ? 'disabled' : ''}>Παίξε ${moduleSpec(id).name}</button><button type="button" data-action="remove" data-id="${id}" aria-label="Αφαίρεση ${moduleSpec(id).name}">Αφαίρεση</button></div></li>`).join('');
  $('empty-chain').hidden = chain.length !== 0;
  $('chain-warning').hidden = !chain.length || valid();
  $('chain-warning').textContent = chainIssue();
  $('chain').innerHTML = chain.map((id, i) => {
    const final = i === chain.length - 1, item = settings.get(id), spec = moduleSpec(id), route = routeFor(id);
    let detail;
    if (isNoise(id)) {
      detail = `${colourName(item.colour)} · Level ${Math.round(item.level * 100)}%`;
    } else if (isRingModulator(id)) {
      const source = settings.get(item.sourceB);
      detail = `B: Oscillator ${source.id} · ${format.format(source.frequency)} Hz`;
    } else if (isVCA(id)) {
      detail = `${Math.round(item.gain * 100)}% · ${item.envelope ? moduleSpec(item.envelope).name : 'Χειροκίνητο'}`;
    } else if (isFilter(id)) {
      const cutoff = format.format(item.cutoff);
      detail = item.envelope ? `${cutoff} → ${format.format(item.envelopePeak)} → ${cutoff}` : cutoff;
      detail += ` Hz · resonance ${Math.round(item.resonance)}%`;
      if (item.envelope) detail += ` · ${moduleSpec(item.envelope).name} → cutoff`;
      if (!item.enabled) detail += ' · bypass';
    } else {
      detail = `${format.format(item.frequency)} Hz · ${names[item.waveform]}`;
    }
    const link = isRingModulator(id) && route ? (item.dry ? 'AUDIO · BYPASS' : 'AUDIO · A × B') : !route ? 'ΧΩΡΙΣ ΠΗΓΗ ΣΗΜΑΤΟΣ' : isVCA(id) ? `${route.target ? 'CV' : 'AUDIO'} × ${item.envelope ? moduleSpec(item.envelope).name : 'GAIN'}` : isFilter(id) ? `${route.target ? 'CV' : 'AUDIO'} · ${item.enabled ? spec.type === 'lowpass' ? 'LOW-PASS' : 'HIGH-PASS' : 'BYPASS'}` : route.target ? `CV · ${item.enabled ? `βάθος ±${format.format(item.depth)}` : 'ανενεργό'}` : 'AUDIO · ΠΡΟΣ ΤΗΝ ΕΞΟΔΟ';
    return `<li class="chain-item ${id === selectedId ? 'selected' : ''} ${isFilter(id) ? 'filter-item' : ''}"><button class="chain-select" data-action="select" data-id="${id}" type="button" aria-pressed="${id === selectedId}" aria-label="Ρύθμιση ${spec.name}"><span class="chain-role">${roleFor(id)}</span><strong>${spec.name}</strong><span>${detail}</span></button><div class="chain-actions"><button type="button" data-action="before" data-id="${id}" aria-label="Μετακίνηση ${spec.name} πριν" ${movedChain(i, i - 1) ? '' : 'disabled'}>Πριν</button><button type="button" data-action="after" data-id="${id}" aria-label="Μετακίνηση ${spec.name} μετά" ${movedChain(i, i + 1) ? '' : 'disabled'}>Μετά</button><button type="button" data-action="remove" data-id="${id}" aria-label="Αφαίρεση ${spec.name}">Αφαίρεση</button></div><p class="chain-link">${link}${final ? ' · ΗΧΕΙΟ' : ' →'}</p></li>`;
  }).join('');
}
function setRange(id, value, max = 100, min = 0) {
  $(id).value = value;$(id).style.setProperty('--progress', `${(value - min) / (max - min) * 100}%`);
}
function renderEditor() {
  const item = settings.get(selectedId), exists = Boolean(item && (inChainOrControls(selectedId) || selectedId === ringSource()));
  $('editor-content').hidden = !exists || !isOscillator(selectedId);
  $('filter-content').hidden = !exists || !isFilter(selectedId);
  $('ring-content').hidden = !exists || !isRingModulator(selectedId);
  $('vca-content').hidden = !exists || !isVCA(selectedId);
  $('noise-content').hidden = !exists || !isNoise(selectedId);
  $('envelope-content').hidden = !exists || !isEnvelope(selectedId);
  $('no-selection').hidden = exists;
  if (!exists) { $('selected-name').textContent = 'Διάλεξε μονάδα';$('selected-role').textContent = 'Κενή αλυσίδα';return; }
  const spec = moduleSpec(selectedId), route = routeFor(selectedId), final = !route?.target;
  $('selected-name').textContent = spec.name;
  $('selected-role').textContent = roleFor(selectedId);
  if (isRingModulator(selectedId)) {
    const source = settings.get(item.sourceB);
    $('ring-source-b').value = item.sourceB;
    $('ring-edit-b').textContent = `Ρύθμιση Oscillator ${source.id}`;
    $('ring-source-detail').textContent = `${format.format(source.frequency)} Hz · ${names[source.waveform]} · ${Math.round(source.amplitude * 100)}%`;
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
    $('filter-route').textContent = roleFor(selectedId) + '. ' + (route?.target ? 'Το cutoff είναι σε Hz του σήματος ελέγχου. Ένα HP στα 5 Hz μπορεί να αφαιρέσει σχεδόν όλο ένα αργό LFO 0,5 Hz.' : 'Αλλάζει το φάσμα του ήχου που φτάνει στην είσοδό του.');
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
  renderChain();renderEditor();
  $('start').disabled = starting || engine.playing || !valid();
  $('stop').disabled = !starting && !engine.playing;
  const output = outputRoute(), control = controlRoute(), source = controlSource();
  $('output-title').textContent = output ? `Ήχος: ${moduleSpec(output.source).name}${output.processors.map(id => ` ${isNoise(id) ? '+' : '→'} ${moduleSpec(id).name}`).join('')}` : 'Δεν υπάρχει πηγή ήχου';
  const noisyPreview = outputHasNoise(output);
  const processedPreview = hasActiveProcessing(output);
  $('scope-mode').textContent = engine.playing ? 'ΖΩΝΤΑΝΟ AUDIO · 10 ms' : noisyPreview || processedPreview ? 'ΕΝΑΡΞΗ ΓΙΑ ΔΕΙΓΜΑΤΑ ΗΧΟΥ' : 'ΠΡΟΕΠΙΣΚΟΠΗΣΗ · ΧΩΡΙΣ ΗΧΟ';
  $('scope').setAttribute('aria-label', engine.playing ? 'Πραγματικά δείγματα από την έξοδο της αλυσίδας.' : noisyPreview || processedPreview ? 'Η κυματομορφή εξόδου εμφανίζεται με την Έναρξη.' : 'Ιδανική προεπισκόπηση στη συχνότητα βάσης, χωρίς διαμόρφωση.');
  $('control-title').textContent = control ? `CV: Osc ${control.source}${control.processors.map(id => ' → ' + moduleSpec(id).name).join('')} → Osc ${control.target}` : 'Πρόσθεσε έναν oscillator για έλεγχο';
  const window = source && source.frequency > 10 ? '10 ms' : '4 s';
  $('control-mode').textContent = `${engine.playing ? 'ΔΕΙΓΜΑΤΑ' : hasActiveProcessing(control) ? 'ΕΝΑΡΞΗ ΓΙΑ ΔΕΙΓΜΑΤΑ' : 'ΠΡΟΕΠΙΣΚΟΠΗΣΗ'} · ${window}`;
  $('control-scope').setAttribute('aria-label', control ? `Τελευταίο CV μετά από τυχόν φίλτρα, προς Oscillator ${control.target}. Παράθυρο ${window}.` : 'Δεν υπάρχει σήμα ελέγχου.');
  $('scope-caption').textContent = engine.playing ? 'Πάνω: πραγματική έξοδος της αλυσίδας. Κάτω: το τελευταίο CV. Η ένδειξη Hz αφορά τον τελευταίο oscillator. «Παίξε envelopes» για νέο κύκλο.' : 'Χωρίς ήχο εμφανίζεται προεπισκόπηση μόνο για ταλαντωτές χωρίς επεξεργασία. Πάτησε Έναρξη για πραγματικά δείγματα της εξόδου.';
  const ringIsWet = output?.processors.some(id => isRingModulator(id) && !settings.get(id).dry);
  $('low-output-note').hidden = !output || !isOscillator(output.source) || last().frequency >= 20 || ringIsWet;
  scope.update();
}

function announce(message) { $('patch-status').textContent = message; }
function stop(message = 'Ο ήχος είναι κλειστός.') { envelopeTimers.forEach(clearTimeout);envelopeTimers = [];starting = false;engine.stop();$('audio-status').textContent = message;render(); }
engine.onStateChange = playing => {
  if (!playing) { starting = false;envelopeTimers.forEach(clearTimeout);envelopeTimers = []; }
  $('audio-status').textContent = playing ? 'Η αλυσίδα παίζει.' : 'Ο ήχος είναι κλειστός.';render();
};
function changeTopology(next, selection, message) {
  stop();chain = next;selectedId = selection;render();announce(`${message} ${valid() ? 'Πάτησε Έναρξη για να ακούσεις τη νέα αλυσίδα.' : chainIssue()}`);
}
function updateSelected(update) {
  if (!selectedId) return;
  const item = normalizeModuleSettings({ ...settings.get(selectedId), ...update });
  if (isRingModulator(selectedId) && Object.hasOwn(update, 'sourceB')) {
    stop();
    announce('Η είσοδος B άλλαξε. Πάτησε Έναρξη ήχου.');
  }
  if ((isVCA(selectedId) || isFilter(selectedId)) && Object.hasOwn(update, 'envelope')) {
    stop();if (item.envelope && !controlIds.includes(item.envelope)) controlIds.push(item.envelope);
    announce('Η σύνδεση ελέγχου άλλαξε. Πάτησε Έναρξη ήχου.');
  }
  settings.set(selectedId, item);engine.update(item);render();
}
function addFromCatalog(event) {
  const button = event.target.closest('[data-catalog-id]');
  if (!button) return;
  const id = readId(button.dataset.catalogId);
  if (inChainOrControls(id)) { selectedId = id;render(); }
  else if (isEnvelope(id)) { stop();controlIds.push(id);selectedId = id;render();announce('Προστέθηκε πηγή ελέγχου. Διάλεξέ την στη ρύθμιση ενός VCA ή φίλτρου.'); }
  else {
    const next = [...chain];
    let insert = next.length;
    if (isOscillator(id)) {
      insert = valid() ? next.indexOf(outputRoute().source) : 0;
    } else if (isNoise(id)) {
      const start = next.findLastIndex(isOscillator) + 1;
      const firstProcessor = next.findIndex((key, index) => index >= start && !isNoise(key));
      insert = firstProcessor < 0 ? next.length : firstProcessor;
    }
    next.splice(insert, 0, id);
    changeTopology(next, id, `Προστέθηκε: ${moduleSpec(id).name}.`);
  }
  $('editor').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
}
$('catalog').addEventListener('click', addFromCatalog);
$('ring-catalog').addEventListener('click', addFromCatalog);
$('noise-catalog').addEventListener('click', addFromCatalog);
$('filter-catalog').addEventListener('click', addFromCatalog);
$('vca-catalog').addEventListener('click', addFromCatalog);
$('envelope-catalog').addEventListener('click', addFromCatalog);
function chainAction(event) {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const id = readId(button.dataset.id), index = chain.indexOf(id), action = button.dataset.action;
  if (action === 'trigger') { trigger(id);return; }
  if (action === 'select') { selectedId = id;render();document.querySelector(`[data-action="select"][data-id="${id}"]`)?.focus({ preventScroll: true });return; }
  if (action === 'remove') {
    if (isEnvelope(id)) {
      stop();controlIds = controlIds.filter(key => key !== id);
      for (const [key, item] of settings) if ((isVCA(key) || isFilter(key)) && item.envelope === id) settings.set(key, { ...item, envelope: null, ...(isVCA(key) ? { gain: 0 } : {}) });
      selectedId = controlIds.at(-1) ?? chain.at(-1) ?? null;render();announce('Το envelope αφαιρέθηκε. Τα συνδεδεμένα VCA έκλεισαν στο 0% και τα φίλτρα επέστρεψαν σε χειροκίνητο cutoff.');return;
    }
    const next = chain.filter(item => item !== id);
    changeTopology(next, selectedId === id ? next.at(-1) ?? null : selectedId, `Αφαιρέθηκε: ${moduleSpec(id).name}.`);
  } else {
    const next = movedChain(index, index + (action === 'before' ? -1 : 1));
    if (!next) return;
    changeTopology(next, id, `Άλλαξε η θέση: ${moduleSpec(id).name}.`);
  }
  document.querySelector(`[data-action="select"][data-id="${selectedId}"]`)?.focus();
}
$('chain').addEventListener('click', chainAction);$('envelope-list').addEventListener('click', chainAction);
$('clear-chain').addEventListener('click', () => { settings = newSettings();controlIds = [];changeTopology([], null, 'Η αλυσίδα άδειασε και οι ρυθμίσεις επανήλθαν.'); });
document.querySelectorAll('[data-preset]').forEach(button => button.addEventListener('click', () => {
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
$('ring-source-b').addEventListener('change', event => updateSelected({ sourceB: Number(event.target.value) }));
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
$('start').addEventListener('click', async () => {
  if (starting || engine.playing || !valid()) return;
  starting = true;$('audio-status').classList.remove('error');render();
  try {
    await engine.start(chain.map(id => settings.get(id)), controlIds.map(id => settings.get(id)), settings.get(ringSource()));
    if (engine.playing) {
      for (const id of chain) engine.update(settings.get(id));
      const sourceB = ringSource();
      if (sourceB && !chain.includes(sourceB)) engine.update(settings.get(sourceB));
    }
    scheduleEnvelopeDisplays();
  } catch (error) { stop();$('audio-status').classList.add('error');$('audio-status').textContent = error.message; }
  finally { starting = false;render(); }
});
$('stop').addEventListener('click', () => stop());
document.addEventListener('visibilitychange', () => { if (document.hidden) stop('Ο ήχος σταμάτησε επειδή άλλαξες καρτέλα.');else render(); });
addEventListener('pagehide', () => stop());
addEventListener('keydown', event => { if (event.key === 'Escape') stop(); });
renderCatalog();render();
