import { NoiseExampleEngine, NOISE_DEFAULTS, NOISE_PRESETS, normalizeNoise } from './audio/noise-example.js';
import { ENVELOPE_RANGES, envelopeDuration, envelopeStage } from './audio/envelope-example.js';
import { Scope } from './ui/scope.js';
import { EnvelopeMonitor } from './ui/envelope-monitor.js';

const $ = id => document.getElementById(id);
const format = new Intl.NumberFormat('el-GR', { maximumFractionDigits: 2 });
const settings = { ...NOISE_DEFAULTS }, engine = new NoiseExampleEngine();
let starting = false, endTimer;
const monitor = new EnvelopeMonitor($('noise-curve'), () => ({ ...settings, enabled: settings.envelopeEnabled, manualGain: 1 }), () => engine);
// Audio traces are hidden while stopped; there is no invented periodic preview of noise.
const silent = () => ({ frequency: 1, amplitude: 0, waveform: 'sine' });
const scopes = ['raw', 'filtered', 'after'].map(key => new Scope($(`noise-${key}`), silent,
  () => ({ playing: engine.playing, context: engine.context, analyser: engine[key] }), key === 'after' ? refreshLive : undefined));

function refreshLive() {
  const reading = engine.readControl();monitor.draw(reading);
  $('noise-level').textContent = reading ? `${Math.round(reading.level * 100)}%` : '—';
  $('noise-phase').textContent = !reading ? 'Χωρίς ήχο' : reading.elapsed === null ? 'Συνεχές · VCA ανοιχτό' : envelopeStage(reading.elapsed, reading.settings);
  if (reading?.elapsed !== null && reading?.elapsed !== undefined && reading.elapsed >= envelopeDuration(reading.settings)) {
    $('noise-status').textContent = 'Ο κύκλος τελείωσε. Η γεννήτρια συνεχίζει, αλλά το VCA είναι κλειστό. Πάτησε ξανά για νέο χτύπημα.';
  }
}
function renderSource() {
  const amount = Math.round(Math.abs(settings.colour) * 100);
  const colourName = settings.colour < 0 ? `Σκοτεινό ${amount}%` : settings.colour > 0 ? `Φωτεινό ${amount}%` : 'Λευκό · κέντρο';
  $('noise-colour').value = Math.round(settings.colour * 100);$('noise-colour').style.setProperty('--progress', `${(settings.colour + 1) * 50}%`);
  $('noise-colour').setAttribute('aria-valuetext', colourName);$('noise-colour-value').textContent = colourName;
  $('noise-source-level').value = Math.round(settings.level * 100);$('noise-source-level').style.setProperty('--progress', `${settings.level * 100}%`);
  $('noise-source-level-value').textContent = `${Math.round(settings.level * 100)}%`;
  $('noise-source-state').textContent = `${colourName} · Level ${Math.round(settings.level * 100)}%`;
}
function render() {
  renderSource();
  $('noise-type').value = settings.type;
  const position = Math.log(settings.cutoff / 50) / Math.log(12000 / 50) * 1000;
  $('noise-cutoff').value = Math.round(position);$('noise-cutoff').style.setProperty('--progress', `${position / 10}%`);
  $('noise-cutoff').setAttribute('aria-valuetext', `${settings.cutoff} Hz`);$('noise-cutoff-value').textContent = `${format.format(settings.cutoff)} Hz`;
  $('noise-resonance').value = settings.resonance;$('noise-resonance').style.setProperty('--progress', `${settings.resonance}%`);
  $('noise-resonance-value').textContent = `${Math.round(settings.resonance)}%`;
  for (const [key, [min, max]] of Object.entries(ENVELOPE_RANGES)) {
    $(`noise-${key}`).value = settings[key];$(`noise-${key}`).style.setProperty('--progress', `${(settings[key] - min) / (max - min) * 100}%`);
    $(`noise-${key}-value`).textContent = `${format.format(settings[key])} s`;
  }
  $('noise-filter-enabled').checked = settings.filterEnabled;$('noise-envelope-enabled').checked = settings.envelopeEnabled;
  $('noise-times').disabled = !settings.envelopeEnabled;
  $('noise-filter-controls').disabled = !settings.filterEnabled;
  $('noise-start').disabled = starting;$('noise-stop').disabled = !starting && !engine.playing;
  $('noise-start-label').textContent = settings.envelopeEnabled ? 'Παίξε τον θόρυβο' : 'Άκουσε συνεχή θόρυβο';
  $('noise-control-label').textContent = settings.envelopeEnabled ? 'ENVELOPE → GAIN ΤΟΥ VCA' : 'ΣΤΑΘΕΡΟ GAIN · VCA 100%';
  $('noise-diagram-control').textContent = settings.envelopeEnabled ? 'ENVELOPE' : 'ΣΤΑΘΕΡΟ';
  $('noise-control-help').textContent = settings.envelopeEnabled ? 'Η καμπύλη είναι ο προγραμματισμένος έλεγχος. Η κουκκίδα και το CV διαβάζουν πραγματικά δείγματα, με καθυστέρηση απεικόνισης. Το envelope ελέγχει μόνο το gain του VCA· το cutoff μένει σταθερό.' : 'Το VCA μένει ανοιχτό στο 100%, χωρίς έλεγχο από envelope. Η επίπεδη γραμμή δείχνει τη χειροκίνητη στάθμη. Το cutoff παραμένει σταθερό.';
  $('noise-level-label').textContent = settings.envelopeEnabled ? 'ΠΡΑΓΜΑΤΙΚΟ CV' : 'ΧΕΙΡΟΚΙΝΗΤΗ ΣΤΑΘΜΗ VCA';
  $('noise-curve-mode').textContent = engine.playing ? 'ΚΑΜΠΥΛΗ + ΔΕΙΓΜΑ' : 'ΠΡΟΕΠΙΣΚΟΠΗΣΗ · ΧΩΡΙΣ ΗΧΟ';
  $('noise-curve').setAttribute('aria-label', settings.envelopeEnabled ? `Envelope με delay ${settings.delay}, attack ${settings.attack}, on ${settings.on}, decay ${settings.decay} δευτερόλεπτα.` : 'Χειροκίνητη σταθερή στάθμη VCA 100%.');
  $('noise-filter-state').textContent = settings.filterEnabled ? `${settings.type === 'lowpass' ? 'LOW-PASS' : 'HIGH-PASS'} · ${format.format(settings.cutoff)} Hz` : 'ΦΙΛΤΡΟ ΣΕ BYPASS';
  $('noise-filter-box').textContent = settings.filterEnabled ? settings.type === 'lowpass' ? 'LOW-PASS' : 'HIGH-PASS' : 'BYPASS';
  $('noise-diagram').classList.toggle('inactive', !settings.envelopeEnabled);
  $('noise-diagram').setAttribute('aria-label', `Ήχος: θόρυβος προς ${settings.filterEnabled ? settings.type : 'bypass φίλτρου'} προς VCA προς ηχείο. ${settings.envelopeEnabled ? 'Έλεγχος: envelope προς το gain του VCA.' : 'Το VCA μένει ανοιχτό στο 100%.'}`);
  $('noise-live').hidden = !engine.playing;$('noise-idle').hidden = engine.playing;
  for (const scope of scopes) scope.update();
}
function scheduleEndDisplay() {
  clearTimeout(endTimer);const note = engine.note;if (!note) return;
  const refresh = () => {
    if (!engine.playing || engine.note !== note) return;
    const remaining = note.start + envelopeDuration(note.settings) - engine.context.currentTime;
    if (remaining > 0) endTimer = setTimeout(refresh, remaining * 1000 + 100);else render();
  };
  endTimer = setTimeout(refresh, Math.max(0, note.start + envelopeDuration(note.settings) - engine.context.currentTime) * 1000 + 100);
}
function stop(message = 'Ο ήχος του παραδείγματος είναι κλειστός.') {
  clearTimeout(endTimer);starting = false;engine.stop();$('noise-status').textContent = message;render();
}
function update(value) {
  stop('Οι ρυθμίσεις άλλαξαν. Πάτησε ξανά για να ακούσεις.');
  Object.assign(settings, normalizeNoise({ ...settings, ...value }));render();
}
function updateSource(value) {
  Object.assign(settings, normalizeNoise({ ...settings, ...value }));engine.updateSource(value);renderSource();
  // Manual changes also redraw when reduced motion disables ongoing animation.
  for (const scope of scopes) scope.update();
}
engine.onStateChange = playing => {
  if (!playing) { starting = false;clearTimeout(endTimer); }
  $('noise-status').textContent = playing ? settings.envelopeEnabled ? 'Συνεχής θόρυβος στην πηγή· το envelope ανοίγει και κλείνει το VCA.' : 'Συνεχής θόρυβος με το VCA ανοιχτό. Διακοπή ή Escape για σιωπή.' : 'Ο ήχος του παραδείγματος είναι κλειστός.';
  render();
};
$('noise-start').addEventListener('click', async () => {
  if (starting) return;
  document.dispatchEvent(new CustomEvent('synthi:play', { detail: 'noise' }));$('noise-status').classList.remove('error');
  if (engine.playing) { engine.trigger();scheduleEndDisplay();$('noise-status').textContent = settings.envelopeEnabled ? 'Νέος κύκλος envelope στον ίδιο θόρυβο.' : 'Παίζει συνεχής θόρυβος.';render();return; }
  starting = true;render();
  try { await engine.start(settings);if (engine.playing) Object.assign(settings, engine.settings);scheduleEndDisplay(); }
  catch (error) { stop();$('noise-status').classList.add('error');$('noise-status').textContent = error.message; }
  finally { starting = false;render(); }
});
$('noise-stop').addEventListener('click', () => stop());
$('noise-colour').addEventListener('input', event => updateSource({ colour: Number(event.target.value) / 100 }));
$('noise-source-level').addEventListener('input', event => updateSource({ level: Number(event.target.value) / 100 }));
$('noise-type').addEventListener('change', event => update({ type: event.target.value }));
$('noise-filter-enabled').addEventListener('change', event => update({ filterEnabled: event.target.checked }));
$('noise-envelope-enabled').addEventListener('change', event => update({ envelopeEnabled: event.target.checked }));
$('noise-cutoff').addEventListener('input', event => update({ cutoff: Math.round(50 * (12000 / 50) ** (Number(event.target.value) / 1000)) }));
$('noise-resonance').addEventListener('input', event => update({ resonance: Number(event.target.value) }));
for (const key of Object.keys(ENVELOPE_RANGES)) $(`noise-${key}`).addEventListener('input', event => update({ [key]: Number(event.target.value) }));
document.querySelectorAll('[data-noise-preset]').forEach(button => button.addEventListener('click', () => update(NOISE_PRESETS[button.dataset.noisePreset])));
document.addEventListener('synthi:play', event => { if (event.detail !== 'noise') stop(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) stop('Ο ήχος σταμάτησε επειδή άλλαξες καρτέλα.');else render(); });
addEventListener('pagehide', () => stop());addEventListener('keydown', event => { if (event.key === 'Escape') stop(); });
render();
