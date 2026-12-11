import { RingModExampleEngine } from './audio/ring-mod-example.js';
import { Scope } from './ui/scope.js';

const $ = id => document.getElementById(id);
const engine = new RingModExampleEngine();
let pendingStart = null;

const scopes = [
  ['ring-in-a', 'inputA'],
  ['ring-in-b', 'inputB'],
  ['ring-output', 'output'],
].map(([id, node]) => new Scope($(id), () => ({ amplitude: 0 }), () => ({
  playing: engine.playing,
  context: engine.context,
  analyser: engine.graph?.[node],
})));

function render() {
  $('ring-start').disabled = !!pendingStart || engine.playing;
  $('ring-stop').disabled = !pendingStart && !engine.playing;
  $('ring-live').hidden = !engine.playing;
  $('ring-idle').hidden = engine.playing;
  $('ring-output-label').textContent = engine.settings.dry ? 'ΣΗΜΑ A · 440 Hz' : 'ΕΞΟΔΟΣ RING MOD · A × B';
  $('ring-output').setAttribute('aria-label', engine.settings.dry ? 'Απευθείας σήμα A, 440 Hz' : 'Έξοδος ring modulator, γινόμενο A επί B');
  for (const scope of scopes) scope.update();
}

function stop() {
  pendingStart = null;
  engine.stop();
  $('ring-status').classList.remove('error');
  $('ring-status').textContent = 'Ο ήχος είναι κλειστός.';
  render();
}

engine.onStateChange = playing => {
  if (!playing) pendingStart = null;
  $('ring-status').textContent = playing ? 'Ο ήχος παίζει.' : 'Ο ήχος είναι κλειστός.';
  render();
};

$('ring-start').addEventListener('click', async () => {
  if (pendingStart || engine.playing) return;
  document.dispatchEvent(new CustomEvent('synthi:play', { detail: 'ring-mod' }));
  const request = {};
  pendingStart = request;
  $('ring-status').classList.remove('error');
  render();
  try {
    await engine.start();
  } catch (error) {
    if (pendingStart !== request) return;
    engine.stop();
    $('ring-status').classList.add('error');
    $('ring-status').textContent = error.message;
  } finally {
    if (pendingStart === request) {
      pendingStart = null;
      render();
    }
  }
});

for (const input of ['a', 'b']) {
  const level = $(`ring-level-${input}`);
  const value = $(`ring-level-${input}-value`);
  const updateLevel = () => {
    engine.setLevel(input, Number(level.value) / 100);
    level.style.setProperty('--progress', `${level.value}%`);
    level.setAttribute('aria-valuetext', `${level.value}%`);
    value.textContent = `${level.value}%`;
  };
  level.addEventListener('input', updateLevel);
  updateLevel();
}
const monitor = $('ring-monitor');
engine.setDry(monitor.checked);
monitor.addEventListener('change', () => {
  engine.setDry(monitor.checked);
  render();
});
$('ring-stop').addEventListener('click', stop);
document.addEventListener('synthi:play', event => { if (event.detail !== 'ring-mod') stop(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
addEventListener('pagehide', stop);
addEventListener('keydown', event => { if (event.key === 'Escape') stop(); });
render();
