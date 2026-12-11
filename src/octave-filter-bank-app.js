import { createWhiteNoiseBuffer, NOISE_SOURCE_DEFAULTS } from './audio/noise.js';
import { createOutputLimiter } from './audio/master-output.js';
import { DEFAULT_OCTAVE_LEVELS, OctaveFilterBank } from './audio/octave-filter-bank.js?v=workshop';
import { createOctaveBandControls } from './ui/octave-band-controls.js';

const section = document.querySelector('#octave-filter-bank-example');
const startButton = section.querySelector('#octave-start');
const stopButton = section.querySelector('#octave-stop');
const status = section.querySelector('#octave-status');
const levels = [...DEFAULT_OCTAVE_LEVELS];
let solo = null;
let context;
let bank;
let noiseBuffer;
let source;
let pending;

const renderControls = createOctaveBandControls(section.querySelector('#octave-bands'), {
  changeLevel(index, level) {
    levels[index] = level;
    renderBands();
  },
  toggleSolo(index) {
    solo = solo === index ? null : index;
    renderBands();
  }
});

function renderBands() {
  renderControls({ levels, solo });
  bank?.setLevels(levels, !source, solo);
}

function setTransport(message) {
  startButton.disabled = Boolean(pending || source);
  stopButton.disabled = !pending && !source;
  status.textContent = message;
}

function stop() {
  pending = null;
  if (source) {
    source.stop();
    source.disconnect();
    source = null;
  }
  setTransport('Ο ήχος είναι κλειστός.');
}

startButton.addEventListener('click', async () => {
  const request = {};
  pending = request;
  setTransport('Εκκίνηση ήχου…');
  document.dispatchEvent(new CustomEvent('synthi:play', { detail: 'octave-filter-bank' }));
  try {
    if (!context) {
      const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!Context) throw new Error('Ο browser δεν υποστηρίζει Web Audio.');
      context = new Context();
      bank = new OctaveFilterBank(context);
      bank.input.gain.value = NOISE_SOURCE_DEFAULTS.level;
      bank.output.connect(createOutputLimiter(context));
      noiseBuffer = createWhiteNoiseBuffer(context);
    }
    await context.resume();
    if (pending !== request) return;
    renderBands();
    const noise = context.createBufferSource();
    noise.buffer = noiseBuffer;
    noise.loop = true;
    noise.connect(bank.input);
    noise.start();
    source = noise;
    pending = null;
    setTransport('Αναπαραγωγή λευκού θορύβου.');
  } catch (error) {
    if (pending !== request) return;
    pending = null;
    setTransport(error.message);
  }
});

stopButton.addEventListener('click', stop);
document.addEventListener('synthi:play', event => {
  if (event.detail !== 'octave-filter-bank') stop();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stop();
});
addEventListener('pagehide', stop);
addEventListener('keydown', event => {
  if (event.key === 'Escape') stop();
});
renderBands();
