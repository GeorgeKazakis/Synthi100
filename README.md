# Synthi100

A small browser sound lab: learn synthesis by hearing and seeing one module at a time. A playable **ideal VCO** and a second oscillator acting as an **LFO** demonstrate frequency control, with Greek explanations and familiar English synthesis terms.

[Open the live sound lab](https://georgekazakis.github.io/Synthi100/)

An educational prototype for incremental exploration in the context of SYNTHESIS WP3. **It is not yet calibrated to the Athens Synthi 100, is not a validated digital twin, and does not claim to reproduce its circuitry or sound.** This repository contains only the standalone demonstrator and general educational material; no confidential proposal documents, partner discussions, budgets, recordings, or measurement data are included.

## Play

1. Open the hosted page, or serve this folder locally as described below.
2. Keep your speaker/headphone volume low to begin.
3. Press **Έναρξη ήχου** (Start). Nothing plays automatically.
4. Change frequency (20–2,000 Hz), amplitude (0–100%), or waveform (sine, sawtooth, square, triangle).
5. Press **Διακοπή** (Stop) or Escape to stop. Reset also stops playback. Leaving the tab stops playback; returning does not restart it.

The three experiments compare frequency, amplitude, and timbre one at a time. Each experiment button alternates between its two settings and stops the sound; press Start to listen to each setting.

## Try voltage control

1. In **Oscillator 2 / LFO**, select **Αργή σειρήνα** (slow siren): a 0.5 Hz sine LFO, with ±7 semitones of pitch depth. It enables the LFO connection and keeps the VCO's current base frequency, waveform, and amplitude.
2. Press **Άκουσε το patch** (listen to the patch). Presets and the connection switch never start sound by themselves.
3. Toggle **Σύνδεση LFO στον VCO** off/on while listening. Bypass returns the VCO to its base frequency; the LFO keeps oscillating while audio runs.
4. Change **Rate** (0.1–10 Hz) and **Depth** (0–12 semitones). Zero depth has the same pitch result as bypass. **Ήπιο vibrato** selects 5 Hz and ±0.3 semitones.
5. Watch the lower scope: real normalized LFO samples over the last four seconds, plus the VCO frequency inferred from the latest CV sample. The LFO is connected only to the VCO's pitch parameter; it is never mixed into the speaker signal.

This is an exponential educational pitch mapping: `f(t) = baseHz × 2^(depthSemitones × LFO(t) / 12)`. At a 440 Hz base and ±12 semitones, the endpoints are 220 and 880 Hz. CV is dimensionless in this demo, not a measured physical voltage. It does **not** assume or claim the Athens Synthi 100's actual volts-per-octave scaling. At the extreme base/depth settings the modulated range is 10–4,000 Hz; 20–2,000 Hz is the **base frequency** control range.

Pitch modulation runs in the Web Audio graph, independently of drawing speed. The lower scope reads the actual LFO analyser; its current-frequency display is an estimate based on that sample and the depth/base parameters, with display latency. While stopped both scopes are labelled previews: the upper preview uses the base frequency without LFO modulation, and the lower preview shows the selected sine LFO over four seconds. The original three single-parameter experiments disable the LFO for isolation. Reset stops both oscillators and restores the original defaults with LFO bypassed.

The scope always shows a **10 ms** time window and a fixed amplitude scale. When stopped it is an explicitly labelled mathematical preview. When playing it reads the actual `AnalyserNode` signal after the amplitude control and before the output attenuation. The preview has ideal edges; the browser's band-limited digital waveforms may have rounded edges and overshoot. The scope is a teaching aid, not calibrated measurement equipment.

## Run locally

No package installation or build step. Requires Node.js 20+ for the optional local server and tests.

```sh
node tools/serve.mjs
```

Open the printed `http://127.0.0.1:4173/` URL in a modern browser. Serve over HTTP(S); do not open `index.html` directly as a file, because it uses JavaScript modules.

```sh
node --test
```

Tests cover parameter bounds, preview periodicity, audio/control routing, LFO bypass and pitch range, start/stop races, restart, and master gain limiting using a small Web Audio test double. They do not replace testing sound on a real device.

## Keep it simple

```text
index.html             Page, controls, and Greek learning notes
styles.css             Responsive instrument panel
src/app.js             UI state, interaction, and playback lifecycle
src/audio/vco.js       IdealVCO module and AudioEngine
src/audio/lfo.js       Sine LFO, normalized CV, and pitch mapping
src/ui/scope.js        Canvas scope: preview and live analyser samples
src/ui/lfo-monitor.js  Four-second LFO trace and sampled pitch readout
src/ui/lfo.css         LFO panel layout
tools/serve.mjs        Dependency-free development server
test/vco.test.js       Audio behavior tests (Node built-in runner)
```

Signal path: `IdealVCO (OscillatorNode → amplitude GainNode) → AnalyserNode → master GainNode → speakers`.

Control path: `LFO OscillatorNode → AnalyserNode → depth GainNode (semitones × 100) → VCO detune AudioParam`. Bypass smoothly brings the depth gain to zero. Rate and depth changes are smoothed. Stop schedules both oscillators to end after the output fade, and disconnects their graphs when they end.

`IdealVCO` exposes `output` and `inputs.frequency` / `inputs.detune` / `inputs.amplitude` AudioParams for later connections. There is deliberately no general patch system, framework, backend, or module registry yet. This is one explicit fixed control patch, without a physical V/oct calibration.

The master gain is capped at **0.18** of digital full-scale gain, with 25 ms start/stop ramps; default amplitude is 25%. Frequency and amplitude changes are smoothed. This is conservative output attenuation, not a guarantee of listening volume: browser, operating system, amplifier, headphones, and waveform all affect perceived loudness. Switching waveform can still produce a transient. Reduced-motion preference disables the moving scope trace; manual changes still redraw it.

## Next modules, as we learn

Add a filter, an envelope/VCA, then more patch connections when we can explain what each connection does. Validate each step by listening and by checking its signal. Any later instrument-specific emulator needs verified schematics, provenance-cleared measurements, parameter identification, and comparisons against the actual Athens instrument. Keep those claims separate from ideal educational modules.

## GitHub Pages

This is a static site with relative paths and `.nojekyll`. In repository **Settings → Pages**, choose **Deploy from a branch**, **main**, **/ (root)**, then Save. A public Pages site makes the website publicly accessible. No secrets or external services are required.

## References

- [MDN: OscillatorNode](https://developer.mozilla.org/en-US/docs/Web/API/OscillatorNode)
- [MDN: Web Audio API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API)
- [MDN: Connecting an AudioNode to an AudioParam](https://developer.mozilla.org/en-US/docs/Web/API/AudioNode/connect)
- [MDN: OscillatorNode detune in cents](https://developer.mozilla.org/en-US/docs/Web/API/OscillatorNode/detune)
- [GitHub: Creating a Pages site](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site)

No third-party images, fonts, libraries, or analytics are loaded. Educational text, diagrams, and waveform icons are part of this source. An open-source license has not yet been selected; public visibility alone does not grant a general reuse license.
