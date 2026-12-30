import { setOutputVolume } from '../audio/master-output.js';

// The demo panel has its own slider. Both show and set the same output volume.
const controls = ['output-volume', 'demo-volume'].map(id => document.getElementById(id)).filter(Boolean)
  .map(slider => ({ slider, readout: document.getElementById(`${slider.id}-value`) }));
const storageKey = 'synthi100.output-volume';

let saved = null;
try {
  saved = sessionStorage.getItem(storageKey);
} catch {
  // The sliders work in browsers that block storage.
}

function updateVolume(value) {
  for (const { slider, readout } of controls) {
    slider.value = value;
    readout.value = `${slider.value}%`;
    slider.setAttribute('aria-valuetext', readout.value);
    slider.style.setProperty('--progress', `${slider.valueAsNumber / Number(slider.max) * 100}%`);
  }
  setOutputVolume(controls[0].slider.valueAsNumber);
}

for (const { slider } of controls) slider.addEventListener('input', () => {
  updateVolume(slider.value);
  try {
    sessionStorage.setItem(storageKey, slider.value);
  } catch {
    // Keep using the selected level on this page.
  }
});

updateVolume(saved ?? controls[0].slider.value);
