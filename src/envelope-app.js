import { EnvelopeExampleEngine, ENVELOPE_DEFAULTS, ENVELOPE_SOURCE, ENVELOPE_RANGES, normalizeEnvelope, envelopeDuration, envelopeStage } from './audio/envelope-example.js';
import { Scope } from './ui/scope.js';
import { EnvelopeMonitor } from './ui/envelope-monitor.js';

const $ = id => document.getElementById(id);
const format = new Intl.NumberFormat('el-GR', { maximumFractionDigits: 2 });
const settings = { ...ENVELOPE_DEFAULTS }, engine = new EnvelopeExampleEngine();
let starting = false, endTimer;
const monitor = new EnvelopeMonitor($('env-curve'), () => settings, () => engine);
const beforeScope = new Scope($('env-before'), () => ENVELOPE_SOURCE, () => ({ playing: engine.playing, context: engine.context, analyser: engine.before }));
const afterScope = new Scope($('env-after'), () => ({ ...ENVELOPE_SOURCE, amplitude: 0 }), () => ({ playing: engine.playing, context: engine.context, analyser: engine.after }), refreshLive);

function refreshLive() {
  const reading = engine.readControl();monitor.draw(reading);
  $('env-level').textContent = reading ? `${Math.round(reading.level * 100)}%` : '—';
  const phase = !reading ? 'Χωρίς ήχο' : reading.elapsed === null ? 'Χειροκίνητος έλεγχος' : envelopeStage(reading.elapsed, reading.settings);
  if ($('env-phase').textContent !== phase) $('env-phase').textContent = phase;
  if (reading && reading.elapsed !== null && reading.elapsed >= envelopeDuration(reading.settings)) {
    const message = 'Το envelope ολοκληρώθηκε. Ο oscillator συνεχίζει, αλλά το VCA είναι κλειστό. Πάτησε ξανά «Παίξε νότα».';
    if ($('env-status').textContent !== message) $('env-status').textContent = message;
  }
}
function render() {
  for (const [key, [min, max]] of Object.entries(ENVELOPE_RANGES)) {
    const slider = $(`env-${key}`);slider.value = settings[key];
    slider.style.setProperty('--progress', `${(settings[key] - min) / (max - min) * 100}%`);
    slider.setAttribute('aria-valuetext', `${format.format(settings[key])} s`);
    $(`env-${key}-value`).textContent = `${format.format(settings[key])} s`;
  }
  $('env-enabled').checked = settings.enabled;
  $('env-times').disabled = !settings.enabled;
  $('env-manual').disabled = settings.enabled;
  $('env-manual').value = Math.round(settings.manualGain * 100);
  $('env-manual').style.setProperty('--progress', `${settings.manualGain * 100}%`);
  $('env-manual-value').textContent = `${Math.round(settings.manualGain * 100)}%`;
  $('env-start').disabled = starting;
  $('env-start-label').textContent = settings.enabled ? 'Παίξε νότα' : 'Άκουσε συνεχή τόνο';
  $('env-stop').disabled = !starting && !engine.playing;
  $('env-live').hidden = !engine.playing;
  $('env-idle').hidden = engine.playing;
  $('env-curve-mode').textContent = engine.playing ? 'ΚΑΜΠΥΛΗ + ΔΕΙΓΜΑ CV' : 'ΠΡΟΕΠΙΣΚΟΠΗΣΗ · ΧΩΡΙΣ ΗΧΟ';
  $('env-curve').setAttribute('aria-label', settings.enabled ? `Τραπεζοειδές envelope: delay ${settings.delay}, attack ${settings.attack}, on ${settings.on}, decay ${settings.decay} δευτερόλεπτα. Πορτοκαλί καμπύλη του προγραμματισμένου ελέγχου· η κουκκίδα δείχνει πραγματικό δείγμα όταν παίζει.` : `Χειροκίνητο VCA: σταθερό κέρδος ${Math.round(settings.manualGain * 100)}%.`);
  $('env-control-label').textContent = settings.enabled ? 'ENVELOPE → GAIN ΤΟΥ VCA' : 'ΧΕΙΡΟΚΙΝΗΤΗ ΣΤΑΘΜΗ → GAIN ΤΟΥ VCA';
  $('env-diagram-controller').textContent = settings.enabled ? 'ENVELOPE' : 'ΧΕΙΡΟΚΙΝΗΤΟ';
  document.querySelector('.env-diagram').setAttribute('aria-label', `Ήχος: oscillator προς VCA προς ηχείο. Έλεγχος: ${settings.enabled ? 'envelope' : 'χειροκίνητη στάθμη'} προς το gain του VCA.`);
  beforeScope.update();afterScope.update();
}
function scheduleEndDisplay() {
  clearTimeout(endTimer);
  const note = engine.note;
  if (!note) return;
  const refresh = () => {
    if (!engine.playing || engine.note !== note) return;
    const remaining = note.start + envelopeDuration(note.settings) - engine.context.currentTime;
    if (remaining > 0) endTimer = setTimeout(refresh, remaining * 1000 + 50);
    else render();
  };
  // Only updates the display, including reduced-motion mode. Sound is entirely
  // scheduled on the audio clock and never depends on this timer.
  endTimer = setTimeout(refresh, Math.max(0, note.start + envelopeDuration(note.settings) - engine.context.currentTime) * 1000 + 50);
}
function stop(message = 'Ο ήχος του παραδείγματος είναι κλειστός.') {
  clearTimeout(endTimer);starting = false;engine.stop();$('env-status').textContent = message;render();
}
function update(value, stopFirst = true) {
  if (stopFirst) stop('Οι ρυθμίσεις άλλαξαν. Πάτησε ξανά το κουμπί αναπαραγωγής.');
  Object.assign(settings, normalizeEnvelope({ ...settings, ...value }));engine.update(settings);render();
}
engine.onStateChange = playing => {
  if (!playing) { starting = false;clearTimeout(endTimer); }
  $('env-status').textContent = playing ? settings.enabled ? 'Ο oscillator παραμένει στα 440 Hz. Το envelope ανοίγει και κλείνει το VCA.' : 'Συνεχής τόνος 440 Hz. Άλλαξε τη χειροκίνητη στάθμη του VCA.' : 'Ο ήχος του παραδείγματος είναι κλειστός.';
  render();
};
$('env-start').addEventListener('click', async () => {
  if (starting) return;
  document.dispatchEvent(new CustomEvent('synthi:play', { detail: 'envelope' }));
  $('env-status').classList.remove('error');
  if (engine.playing) {
    engine.trigger();scheduleEndDisplay();$('env-status').textContent = settings.enabled ? 'Νέο envelope από την αρχή.' : 'Συνεχής τόνος με χειροκίνητο VCA.';render();return;
  }
  starting = true;render();
  try { await engine.start(settings);scheduleEndDisplay(); }
  catch (error) { stop();$('env-status').classList.add('error');$('env-status').textContent = error.message; }
  finally { starting = false;render(); }
});
$('env-stop').addEventListener('click', () => stop());
$('env-enabled').addEventListener('change', event => update({ enabled: event.target.checked }));
$('env-manual').addEventListener('input', event => update({ manualGain: Number(event.target.value) / 100 }, false));
for (const key of Object.keys(ENVELOPE_RANGES)) $(`env-${key}`).addEventListener('input', event => update({ [key]: Number(event.target.value) }));
document.querySelectorAll('[data-env-preset]').forEach(button => button.addEventListener('click', () => {
  update(button.dataset.envPreset === 'short' ? { enabled: true, delay: 0, attack: 0.02, on: 0.08, decay: 0.2 }
    : { enabled: true, delay: 0, attack: 1.2, on: 0.5, decay: 2 });
}));
document.addEventListener('synthi:play', event => { if (event.detail !== 'envelope') stop(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) stop('Ο ήχος σταμάτησε επειδή άλλαξες καρτέλα.');else render(); });
addEventListener('pagehide', () => stop());
addEventListener('keydown', event => { if (event.key === 'Escape') stop(); });
render();
