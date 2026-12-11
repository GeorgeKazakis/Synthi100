import { OCTAVE_BAND_CENTERS } from '../audio/octave-filter-bank.js?v=workshop';

const format = new Intl.NumberFormat('el-GR');

export function createOctaveBandControls(container, { changeLevel, toggleSolo }) {
  const bands = OCTAVE_BAND_CENTERS.map((frequency, index) => {
    const band = document.createElement('div');
    const id = `${container.id}-${index}`;
    const label = `${format.format(frequency)} Hz`;
    band.className = 'octave-band';
    band.innerHTML = `
      <div class="octave-band-heading"><label for="${id}">${label}</label><output for="${id}" aria-live="off"></output></div>
      <input id="${id}" type="range" min="0" max="100">
      <button type="button" class="secondary" aria-label="Solo ${label}" aria-pressed="false">Solo</button>`;
    const slider = band.querySelector('input');
    const readout = band.querySelector('output');
    const button = band.querySelector('button');
    slider.addEventListener('input', () => changeLevel(index, slider.valueAsNumber / 100));
    button.addEventListener('click', () => toggleSolo(index));
    container.append(band);
    return { slider, readout, button };
  });

  return ({ levels, solo }) => {
    bands.forEach(({ slider, readout, button }, index) => {
      slider.value = Math.round(levels[index] * 100);
      readout.value = `${slider.value}%`;
      slider.style.setProperty('--progress', readout.value);
      slider.setAttribute('aria-valuetext', readout.value);
      button.setAttribute('aria-pressed', String(solo === index));
    });
  };
}
