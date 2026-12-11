import { setOutputVolume } from '../audio/master-output.js';

const slider = document.querySelector('#output-volume');
const readout = document.querySelector('#output-volume-value');
const storageKey = 'synthi100.output-volume';

try {
  slider.value = sessionStorage.getItem(storageKey) ?? slider.value;
} catch {
  // The slider works in browsers that block storage.
}

function updateVolume() {
  setOutputVolume(slider.valueAsNumber);
  readout.value = `${slider.value}%`;
  slider.setAttribute('aria-valuetext', readout.value);
  slider.style.setProperty('--progress', `${slider.valueAsNumber / Number(slider.max) * 100}%`);
}

slider.addEventListener('input', () => {
  updateVolume();
  try {
    sessionStorage.setItem(storageKey, slider.value);
  } catch {
    // Keep using the selected level on this page.
  }
});

updateVolume();
