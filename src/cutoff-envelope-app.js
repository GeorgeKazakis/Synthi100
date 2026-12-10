import { CutoffEnvelopeEngine, CUTOFF_ENV_SOURCE, CUTOFF_ENV_DEFAULTS, CUTOFF_ENV_MIN, CUTOFF_ENV_MAX, normalizeCutoffEnvelope } from './audio/cutoff-envelope-example.js';
import { ENVELOPE_RANGES, envelopeDuration, envelopeStage } from './audio/envelope-example.js';
import { Scope } from './ui/scope.js';
import { EnvelopeMonitor } from './ui/envelope-monitor.js';

const $ = id => document.getElementById(id);
const format = new Intl.NumberFormat('el-GR', { maximumFractionDigits: 2 });
const settings = { ...CUTOFF_ENV_DEFAULTS }, engine = new CutoffEnvelopeEngine();
let starting = false, endTimer;
const monitor = new EnvelopeMonitor($('ce-curve'), () => ({ ...settings, manualGain: 0 }), () => engine);
const beforeScope = new Scope($('ce-before'), () => CUTOFF_ENV_SOURCE, () => ({ playing: engine.playing, context: engine.context, analyser: engine.before }));
const afterScope = new Scope($('ce-after'), () => ({ ...CUTOFF_ENV_SOURCE, amplitude: 0 }), () => ({ playing: engine.playing, context: engine.context, analyser: engine.after }), refreshLive);

function refreshLive() {
  const reading = engine.readControl();monitor.draw(reading);
  $('ce-current-cutoff').textContent = `${format.format(reading?.cutoff ?? settings.base)} Hz`;
  $('ce-level').textContent = reading ? `${Math.round(reading.level * 100)}%` : '—';
  let phase = 'Χωρίς ήχο';
  if (reading) phase = reading.elapsed === null ? 'Σταθερό cutoff' : reading.elapsed >= envelopeDuration(reading.settings)
    ? 'Επιστροφή στο αρχικό cutoff' : envelopeStage(reading.elapsed, reading.settings).replace('σβήσιμο', 'κλείσιμο φίλτρου');
  if ($('ce-phase').textContent !== phase) $('ce-phase').textContent = phase;
  if (reading?.elapsed !== null && reading?.elapsed !== undefined && reading.elapsed >= envelopeDuration(reading.settings)) {
    const message = 'Ο κύκλος τελείωσε. Το cutoff επέστρεψε στην αρχική τιμή και ο ήχος συνεχίζεται. Πάτησε ξανά για νέο κύκλο.';
    if ($('ce-status').textContent !== message) $('ce-status').textContent = message;
  }
}
function render() {
  for (const key of ['base', 'peak']) {
    const position = Math.log(settings[key] / CUTOFF_ENV_MIN) / Math.log(CUTOFF_ENV_MAX / CUTOFF_ENV_MIN) * 1000;
    $(`ce-${key}`).value = Math.round(position);$(`ce-${key}`).style.setProperty('--progress', `${position / 10}%`);
    $(`ce-${key}`).setAttribute('aria-valuetext', `${settings[key]} Hz`);
    $(`ce-${key}-value`).textContent = `${format.format(settings[key])} Hz`;
  }
  for (const [key, [min, max]] of Object.entries(ENVELOPE_RANGES)) {
    $(`ce-${key}`).value = settings[key];$(`ce-${key}`).style.setProperty('--progress', `${(settings[key] - min) / (max - min) * 100}%`);
    $(`ce-${key}`).setAttribute('aria-valuetext', `${settings[key]} s`);$(`ce-${key}-value`).textContent = `${format.format(settings[key])} s`;
  }
  $('ce-enabled').checked = settings.enabled;$('ce-times').disabled = !settings.enabled;$('ce-peak').disabled = !settings.enabled;
  $('ce-start').disabled = starting;$('ce-stop').disabled = !starting && !engine.playing;
  $('ce-start-label').textContent = settings.enabled ? 'Παίξε το φίλτρο' : 'Άκουσε σταθερό cutoff';
  $('ce-live').hidden = !engine.playing;$('ce-idle').hidden = engine.playing;
  $('ce-curve-mode').textContent = engine.playing ? 'ΚΑΜΠΥΛΗ + ΔΕΙΓΜΑ CV' : 'ΠΡΟΕΠΙΣΚΟΠΗΣΗ · ΧΩΡΙΣ ΗΧΟ';
  $('ce-control-label').textContent = settings.enabled ? 'ENVELOPE → CUTOFF' : 'ΣΤΑΘΕΡΟ CUTOFF';
  $('ce-diagram-control').textContent = settings.enabled ? 'ENVELOPE' : 'ΣΤΑΘΕΡΟ';
  $('ce-diagram').classList.toggle('inactive', !settings.enabled);
  $('ce-diagram').setAttribute('aria-label', settings.enabled ? 'Ήχος: oscillator προς low-pass προς ηχείο. Έλεγχος: envelope προς το cutoff του φίλτρου.' : 'Ήχος: oscillator προς low-pass προς ηχείο. Σταθερό cutoff χωρίς envelope.');
  $('ce-curve').setAttribute('aria-label', settings.enabled ? `Envelope που κινεί το cutoff από ${settings.base} σε ${settings.peak} Hz και πίσω. Η καμπύλη είναι το προγραμματισμένο CV· η κουκκίδα διαβάζει πραγματικό δείγμα.` : `Σταθερό cutoff ${settings.base} Hz, χωρίς διαμόρφωση.`);
  beforeScope.update();afterScope.update();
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
  clearTimeout(endTimer);starting = false;engine.stop();$('ce-status').textContent = message;render();
}
function update(value) {
  stop('Οι ρυθμίσεις άλλαξαν. Πάτησε ξανά το κουμπί αναπαραγωγής.');
  Object.assign(settings, normalizeCutoffEnvelope({ ...settings, ...value }));render();
}
engine.onStateChange = playing => {
  if (!playing) { starting = false;clearTimeout(endTimer); }
  $('ce-status').textContent = playing ? settings.enabled ? 'Το envelope κινεί το cutoff. Η πηγή παραμένει sawtooth 440 Hz.' : 'Συνεχής τόνος με σταθερό cutoff στην αρχική τιμή.' : 'Ο ήχος του παραδείγματος είναι κλειστός.';
  render();
};
$('ce-start').addEventListener('click', async () => {
  if (starting) return;
  document.dispatchEvent(new CustomEvent('synthi:play', { detail: 'cutoff-envelope' }));$('ce-status').classList.remove('error');
  if (engine.playing) { engine.trigger();scheduleEndDisplay();$('ce-status').textContent = settings.enabled ? 'Νέος κύκλος cutoff.' : 'Παίζει σταθερό cutoff.';render();return; }
  starting = true;render();
  try { await engine.start(settings);if (engine.playing) Object.assign(settings, engine.settings);scheduleEndDisplay(); }
  catch (error) { stop();$('ce-status').classList.add('error');$('ce-status').textContent = error.message; }
  finally { starting = false;render(); }
});
$('ce-stop').addEventListener('click', () => stop());
$('ce-enabled').addEventListener('change', event => update({ enabled: event.target.checked }));
for (const key of ['base', 'peak']) $(`ce-${key}`).addEventListener('input', event => {
  update({ [key]: Math.round(CUTOFF_ENV_MIN * (CUTOFF_ENV_MAX / CUTOFF_ENV_MIN) ** (Number(event.target.value) / 1000)) });
});
for (const key of Object.keys(ENVELOPE_RANGES)) $(`ce-${key}`).addEventListener('input', event => update({ [key]: Number(event.target.value) }));
document.querySelectorAll('[data-ce-preset]').forEach(button => button.addEventListener('click', () => update({ ...CUTOFF_ENV_DEFAULTS,
  ...(button.dataset.cePreset === 'quick' ? { attack: 0.02, on: 0.1, decay: 0.35 } : { attack: 1.2, on: 0.4, decay: 2 }) })));
document.addEventListener('synthi:play', event => { if (event.detail !== 'cutoff-envelope') stop(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) stop('Ο ήχος σταμάτησε επειδή άλλαξες καρτέλα.');else render(); });
addEventListener('pagehide', () => stop());addEventListener('keydown', event => { if (event.key === 'Escape') stop(); });
render();
