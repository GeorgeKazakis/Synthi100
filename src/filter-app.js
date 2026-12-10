import { FILTER_DEFAULTS, FILTER_SOURCE, FilterExampleEngine, MIN_CUTOFF, MAX_CUTOFF } from './audio/filter-example.js';
import { Scope } from './ui/scope.js';

const $ = id => document.getElementById(id);
const format = new Intl.NumberFormat('el-GR', { maximumFractionDigits: 0 });
const settings = { ...FILTER_DEFAULTS }, engine = new FilterExampleEngine();
let starting = false;
const beforeScope = new Scope($('filter-before'), () => FILTER_SOURCE, () => ({ playing: engine.playing, context: engine.context, analyser: engine.before }));
const afterScope = new Scope($('filter-after'), () => FILTER_SOURCE, () => ({ playing: engine.playing, context: engine.context, analyser: engine.after }));

function render() {
  const position = Math.log(settings.cutoff / MIN_CUTOFF) / Math.log(MAX_CUTOFF / MIN_CUTOFF) * 1000;
  $('filter-cutoff').value = Math.round(position);
  $('filter-cutoff').style.setProperty('--progress', `${position / 10}%`);
  $('filter-cutoff').setAttribute('aria-valuetext', `${settings.cutoff} Hz`);
  $('filter-cutoff-value').textContent = `${format.format(settings.cutoff)} Hz`;
  $('filter-resonance').value = settings.resonance;
  $('filter-resonance').style.setProperty('--progress', `${settings.resonance}%`);
  $('filter-resonance-value').textContent = `${settings.resonance}%`;
  $('filter-enabled').checked = settings.enabled;
  $('filter-route').classList.toggle('bypassed', !settings.enabled);
  $('filter-state').textContent = settings.enabled ? 'LOW-PASS ΕΝΕΡΓΟ' : 'BYPASS · ΧΩΡΙΣ ΦΙΛΤΡΟ';
  $('filter-start').disabled = starting || engine.playing;
  $('filter-stop').disabled = !starting && !engine.playing;
  $('filter-live').hidden = !engine.playing;
  $('filter-idle').hidden = engine.playing;
  $('filter-after-label').textContent = settings.enabled ? 'ΜΕΤΑ ΤΟ LOW-PASS' : 'ΕΞΟΔΟΣ BYPASS';
  $('filter-after').setAttribute('aria-label', settings.enabled ? `Σήμα μετά το low-pass, cutoff ${settings.cutoff} Hz και resonance ${settings.resonance}%.` : 'Σήμα εξόδου χωρίς φίλτρο, ίδιο με το αρχικό σήμα.');
  beforeScope.update();afterScope.update();
}
function update(value) { Object.assign(settings, value);engine.update(settings);render(); }
function stop(message = 'Ο ήχος του φίλτρου είναι κλειστός.') { starting = false;engine.stop();$('filter-status').textContent = message;render(); }
engine.onStateChange = playing => {
  if (!playing) starting = false;
  $('filter-status').textContent = playing ? 'Παίζει sawtooth 440 Hz. Άλλαξε το cutoff ή κάνε bypass για σύγκριση.' : 'Ο ήχος του φίλτρου είναι κλειστός.';
  render();
};
$('filter-start').addEventListener('click', async () => {
  if (starting || engine.playing) return;
  document.dispatchEvent(new CustomEvent('synthi:play', { detail: 'filter' }));
  starting = true;$('filter-status').classList.remove('error');render();
  try { await engine.start(settings);if (engine.playing) engine.update(settings); }
  catch (error) { stop();$('filter-status').classList.add('error');$('filter-status').textContent = error.message; }
  finally { starting = false;render(); }
});
$('filter-stop').addEventListener('click', () => stop());
$('filter-enabled').addEventListener('change', event => update({ enabled: event.target.checked }));
$('filter-cutoff').addEventListener('input', event => {
  const cutoff = MIN_CUTOFF * (MAX_CUTOFF / MIN_CUTOFF) ** (Number(event.target.value) / 1000);
  update({ cutoff: Math.round(cutoff) });
});
$('filter-resonance').addEventListener('input', event => update({ resonance: Number(event.target.value) }));
document.querySelectorAll('[data-filter-preset]').forEach(button => button.addEventListener('click', () => {
  update({ cutoff: button.dataset.filterPreset === 'bright' ? 5000 : 700, resonance: 0, enabled: true });
}));
document.addEventListener('synthi:play', event => { if (event.detail !== 'filter') stop(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) stop('Ο ήχος σταμάτησε επειδή άλλαξες καρτέλα.');else render(); });
addEventListener('pagehide', () => stop());
addEventListener('keydown', event => { if (event.key === 'Escape') stop(); });
render();
