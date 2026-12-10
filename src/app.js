import { AudioEngine, DEFAULTS, clamp, MIN_FREQUENCY, MAX_FREQUENCY } from './audio/vco.js';
import { Scope } from './ui/scope.js';
import { LFO_DEFAULTS, frequencyAtCV, MIN_LFO_RATE, MAX_LFO_RATE, MAX_LFO_DEPTH } from './audio/lfo.js';
import { LFOMonitor } from './ui/lfo-monitor.js';

const $ = id => document.getElementById(id);
const initialState = { ...DEFAULTS, ...LFO_DEFAULTS };
const state = { ...initialState };
const engine = new AudioEngine();
const names = { sine: 'Sine', sawtooth: 'Sawtooth', square: 'Square', triangle: 'Triangle' };
const descriptions = {
  sine: 'Καθαρός τόνος, με μία μόνο συχνότητα.',
  sawtooth: 'Πλούσιος, φωτεινός τόνος με άρτιες και περιττές αρμονικές.',
  square: 'Κούφιος, χαρακτηριστικός τόνος με περιττές αρμονικές.',
  triangle: 'Ήπιος τόνος, με ασθενέστερες περιττές αρμονικές.'
};
const format = new Intl.NumberFormat('el-GR', { maximumFractionDigits: 2 });
const monitor = new LFOMonitor($('lfo-scope'), () => state, () => engine, reading => {
  $('lfo-current-frequency').textContent = `${format.format(reading?.frequency ?? state.frequency)} Hz`;
  $('lfo-cv-value').textContent = reading ? `${reading.cv >= 0 ? '+' : '−'}${format.format(Math.abs(reading.cv))}` : '—';
});
const scope = new Scope($('scope'), () => state, () => engine, () => monitor.draw());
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
  for (const id of ['start', 'lfo-start']) $(id).disabled = starting || engine.playing;
  for (const id of ['stop', 'lfo-stop']) $(id).disabled = !starting && !engine.playing;
  $('scope-mode').textContent = engine.playing ? 'ΖΩΝΤΑΝΟ ΣΗΜΑ · 10 ms' : 'ΠΡΟΕΠΙΣΚΟΠΗΣΗ · ΧΩΡΙΣ ΗΧΟ';
  $('scope-caption').textContent = engine.playing
    ? 'Δείγματα από το πραγματικό σήμα μετά τη ρύθμιση πλάτους, πριν από τη μείωση έντασης εξόδου. Παράθυρο 10 ms.'
    : 'Ιδανική προεπισκόπηση στη βασική συχνότητα, χωρίς την επίδραση LFO. Πάτησε «Έναρξη ήχου» για πραγματικά δείγματα.';
  $('scope').setAttribute('aria-label', `Κυματομορφή: ${names[state.waveform]}, συχνότητα βάσης ${state.frequency} Hz, πλάτος ${Math.round(state.amplitude * 100)}%. ${engine.playing ? 'Ζωντανό σήμα.' : 'Προεπισκόπηση χωρίς ήχο.'}`);
  const ratePosition = Math.log(state.lfoRate / MIN_LFO_RATE) / Math.log(MAX_LFO_RATE / MIN_LFO_RATE) * 1000;
  $('lfo-enabled').checked = state.lfoEnabled;
  $('lfo-rate').value = Math.round(ratePosition);
  $('lfo-rate').style.setProperty('--progress', `${ratePosition / 10}%`);
  $('lfo-rate').setAttribute('aria-valuetext', `${format.format(state.lfoRate)} Hz`);
  $('lfo-rate-value').textContent = `${format.format(state.lfoRate)} Hz`;
  $('lfo-period').textContent = `${format.format(1 / state.lfoRate)} s ανά κύκλο`;
  $('lfo-depth').value = state.lfoDepth;
  $('lfo-depth').style.setProperty('--progress', `${state.lfoDepth / MAX_LFO_DEPTH * 100}%`);
  $('lfo-depth').setAttribute('aria-valuetext', `συν πλην ${format.format(state.lfoDepth)} ημιτόνια`);
  $('lfo-depth-value').textContent = `±${format.format(state.lfoDepth)}`;
  const depth = state.lfoEnabled ? state.lfoDepth : 0;
  $('lfo-frequency-range').textContent = `${format.format(frequencyAtCV(state.frequency, depth, -1))} – ${format.format(frequencyAtCV(state.frequency, depth, 1))} Hz`;
  $('lfo-connection').textContent = state.lfoEnabled ? 'LFO ΣΥΝΔΕΔΕΜΕΝΟ' : 'LFO ΑΝΕΝΕΡΓΟ';
  $('lfo-route').classList.toggle('connected', state.lfoEnabled);
  $('lfo-scope-mode').textContent = engine.playing ? 'ΔΕΙΓΜΑΤΑ LFO · 4 s' : 'ΠΡΟΕΠΙΣΚΟΠΗΣΗ · 4 s';
  $('lfo-playback-status').textContent = engine.playing ? 'Ο ήχος παίζει. Άλλαξε τη σύνδεση για σύγκριση.' : 'Ο ήχος είναι κλειστός. Πάτησε «Άκουσε το patch».';
  $('lfo-scope').setAttribute('aria-label', `Ημιτονοειδές LFO ${format.format(state.lfoRate)} Hz. ${state.lfoEnabled ? `Ελέγχει τον VCO με βάθος ${format.format(state.lfoDepth)} ημιτονίων.` : 'Ο έλεγχος του VCO είναι ανενεργός.'} ${engine.playing ? 'Ζωντανά δείγματα των τελευταίων 4 δευτερολέπτων.' : 'Μαθηματική προεπισκόπηση 4 δευτερολέπτων.'}`);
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

async function startAudio() {
  if (starting || engine.playing) return;
  document.dispatchEvent(new CustomEvent('synthi:play', { detail: 'oscillator' }));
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
}
$('start').addEventListener('click', startAudio);
$('lfo-start').addEventListener('click', startAudio);
$('stop').addEventListener('click', () => stop());
$('lfo-stop').addEventListener('click', () => stop());
$('reset').addEventListener('click', () => {
  stop();
  setParameters(initialState);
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
$('lfo-enabled').addEventListener('change', event => setParameters({ lfoEnabled: event.target.checked }));
$('lfo-rate').addEventListener('input', event => {
  const rate = MIN_LFO_RATE * (MAX_LFO_RATE / MIN_LFO_RATE) ** (Number(event.target.value) / 1000);
  setParameters({ lfoRate: Math.round(rate * 100) / 100 });
});
$('lfo-depth').addEventListener('input', event => setParameters({ lfoDepth: Number(event.target.value) }));
document.querySelectorAll('[data-lfo-preset]').forEach(button => button.addEventListener('click', () => {
  const vibrato = button.dataset.lfoPreset === 'vibrato';
  setParameters({ lfoEnabled: true, lfoRate: vibrato ? 5 : 0.5, lfoDepth: vibrato ? 0.3 : 7 });
}));

const experiments = {
  frequency: [{ ...initialState }, { ...initialState, frequency: 880 }],
  amplitude: [{ ...initialState }, { ...initialState, amplitude: 0.1 }],
  waveform: [{ ...initialState }, { ...initialState, waveform: 'sawtooth' }]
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
document.addEventListener('synthi:play', event => { if (event.detail !== 'oscillator') stop(); });
globalThis.addEventListener('pagehide', () => stop());
globalThis.addEventListener('keydown', event => {
  if (event.key === 'Escape') stop();
});
render();
