import { AudioEngine, DEFAULTS, clamp, MIN_FREQUENCY, MAX_FREQUENCY } from './audio/vco.js';
import { Scope } from './ui/scope.js';

const $ = id => document.getElementById(id);
const state = { ...DEFAULTS };
const engine = new AudioEngine();
const names = { sine: 'Sine', sawtooth: 'Sawtooth', square: 'Square', triangle: 'Triangle' };
const descriptions = {
  sine: 'Καθαρός τόνος, με μία μόνο συχνότητα.',
  sawtooth: 'Πλούσιος, φωτεινός τόνος με άρτιες και περιττές αρμονικές.',
  square: 'Κούφιος, χαρακτηριστικός τόνος με περιττές αρμονικές.',
  triangle: 'Ήπιος τόνος, με ασθενέστερες περιττές αρμονικές.'
};
const format = new Intl.NumberFormat('el-GR', { maximumFractionDigits: 2 });
const scope = new Scope($('scope'), () => state, () => engine);
let starting = false;
let experiment = null;
let experimentStep = 0;

function render() {
  const position = Math.log(state.frequency / MIN_FREQUENCY) / Math.log(MAX_FREQUENCY / MIN_FREQUENCY) * 1000;
  $('frequency').value = Math.round(position);
  $('frequency').style.setProperty('--progress', `${position / 10}%`);
  $('frequency').setAttribute('aria-valuetext', `${state.frequency} Hz`);
  $('frequency-number').value = state.frequency;
  $('amplitude').value = Math.round(state.amplitude * 100);
  $('amplitude').style.setProperty('--progress', `${state.amplitude * 100}%`);
  $('amplitude').setAttribute('aria-valuetext', `${Math.round(state.amplitude * 100)}%`);
  $('amplitude-value').innerHTML = `${Math.round(state.amplitude * 100)} <small>%</small>`;
  document.querySelector(`input[name="waveform"][value="${state.waveform}"]`).checked = true;
  $('frequency-value').innerHTML = `${format.format(state.frequency)} <small>Hz</small>`;
  $('period-value').innerHTML = `${format.format(1000 / state.frequency)} <small>ms</small>`;
  $('wave-value').textContent = names[state.waveform];
  $('wave-description').textContent = `${names[state.waveform]} · ${descriptions[state.waveform]}`;
  $('start').disabled = starting || engine.playing;
  $('stop').disabled = !starting && !engine.playing;
  $('scope-mode').textContent = engine.playing ? 'ΖΩΝΤΑΝΟ ΣΗΜΑ · 10 ms' : 'ΠΡΟΕΠΙΣΚΟΠΗΣΗ · ΧΩΡΙΣ ΗΧΟ';
  $('scope-caption').textContent = engine.playing
    ? 'Δείγματα από το πραγματικό σήμα μετά τη ρύθμιση πλάτους, πριν από τη μείωση έντασης εξόδου. Παράθυρο 10 ms.'
    : 'Ιδανική προεπισκόπηση 10 ms. Πάτησε «Έναρξη ήχου» για να δεις δείγματα του πραγματικού σήματος.';
  $('scope').setAttribute('aria-label', `Κυματομορφή: ${names[state.waveform]}, ${state.frequency} Hz, πλάτος ${Math.round(state.amplitude * 100)}%. ${engine.playing ? 'Ζωντανό σήμα.' : 'Προεπισκόπηση χωρίς ήχο.'}`);
  scope.update();
}

function setParameters(update, manual = true) {
  Object.assign(state, update);
  if (manual) { experiment = null; experimentStep = 0; }
  engine.setParameters(state);
  render();
}

function stop(message = 'Ο ήχος είναι κλειστός.') {
  starting = false;
  engine.stop();
  $('audio-status').textContent = message;
  render();
}

engine.onStateChange = playing => {
  if (!playing) starting = false;
  $('audio-status').textContent = playing ? 'Ο oscillator παίζει.' : 'Ο ήχος είναι κλειστός.';
  render();
};

$('start').addEventListener('click', async () => {
  if (starting || engine.playing) return;
  starting = true;
  $('audio-status').classList.remove('error');
  $('audio-status').textContent = 'Ενεργοποίηση ήχου…';
  render();
  try {
    await engine.start(state);
    // A user may change controls while the audio context is resuming.
    engine.setParameters(state);
  } catch (error) {
    stop();
    $('audio-status').classList.add('error');
    $('audio-status').textContent = `Δεν ήταν δυνατή η αναπαραγωγή. ${error.message}`;
  } finally {
    starting = false;
    render();
  }
});
$('stop').addEventListener('click', () => stop());
$('reset').addEventListener('click', () => {
  stop();
  setParameters(DEFAULTS);
  $('experiment-status').textContent = 'Επαναφορά: sine · 440 Hz · 25%. Πάτησε Έναρξη για να ακούσεις.';
});
$('frequency').addEventListener('input', event => {
  const frequency = MIN_FREQUENCY * (MAX_FREQUENCY / MIN_FREQUENCY) ** (Number(event.target.value) / 1000);
  setParameters({ frequency: Math.round(frequency) });
});
$('frequency-number').addEventListener('change', event => {
  const value = Number(event.target.value);
  setParameters({ frequency: event.target.value.trim() && Number.isFinite(value) ? clamp(Math.round(value), MIN_FREQUENCY, MAX_FREQUENCY) : state.frequency });
});
$('frequency-number').addEventListener('keydown', event => {
  if (event.key === 'Enter') event.target.blur();
});
$('amplitude').addEventListener('input', event => setParameters({ amplitude: Number(event.target.value) / 100 }));
document.querySelectorAll('input[name="waveform"]').forEach(input => input.addEventListener('change', () => setParameters({ waveform: input.value })));

const experiments = {
  frequency: [{ ...DEFAULTS }, { ...DEFAULTS, frequency: 880 }],
  amplitude: [{ ...DEFAULTS }, { ...DEFAULTS, amplitude: 0.1 }],
  waveform: [{ ...DEFAULTS }, { ...DEFAULTS, waveform: 'sawtooth' }]
};
document.querySelectorAll('[data-experiment]').forEach(button => button.addEventListener('click', () => {
  const name = button.dataset.experiment;
  experimentStep = experiment === name ? 1 - experimentStep : 0;
  experiment = name;
  stop();
  setParameters(experiments[name][experimentStep], false);
  const next = experimentStep === 0 ? 'Πάτησε ξανά το ίδιο πείραμα για τη δεύτερη ρύθμιση.' : 'Πάτησε ξανά για σύγκριση με την αρχική ρύθμιση.';
  $('experiment-status').textContent = `${names[state.waveform]} · ${state.frequency} Hz · ${Math.round(state.amplitude * 100)}%. Πάτησε Έναρξη για να ακούσεις. ${next}`;
  $('module-title').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
}));

document.addEventListener('visibilitychange', () => {
  if (document.hidden) stop('Ο ήχος σταμάτησε επειδή άλλαξες καρτέλα.');
  else render();
});
globalThis.addEventListener('pagehide', () => stop());
globalThis.addEventListener('keydown', event => {
  if (event.key === 'Escape') stop();
});
render();
