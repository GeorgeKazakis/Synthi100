# Synthi100

A small browser sound lab: learn synthesis by hearing and seeing one module at a time. The first module is a playable **ideal oscillator**, with Greek explanations and familiar English synthesis terms.

An educational prototype for incremental exploration in the context of SYNTHESIS WP3. **It is not yet calibrated to the Athens Synthi 100, is not a validated digital twin, and does not claim to reproduce its circuitry or sound.** This repository contains only the standalone demonstrator and general educational material; no confidential proposal documents, partner discussions, budgets, recordings, or measurement data are included.

## Play

1. Open the hosted page, or serve this folder locally as described below.
2. Keep your speaker/headphone volume low to begin.
3. Press **Έναρξη ήχου** (Start). Nothing plays automatically.
4. Change frequency (20–2,000 Hz), amplitude (0–100%), or waveform (sine, sawtooth, square, triangle).
5. Press **Διακοπή** (Stop) or Escape to stop. Reset also stops playback. Leaving the tab stops playback; returning does not restart it.

The three experiments compare frequency, amplitude, and timbre one at a time. Each experiment button alternates between its two settings and stops the sound; press Start to listen to each setting.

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

Tests cover parameter bounds, preview periodicity, audio routing, start/stop races, restart, and master gain limiting using a small Web Audio test double. They do not replace testing sound on a real device.

## Keep it simple

```text
index.html             Page, controls, and Greek learning notes
styles.css             Responsive instrument panel
src/app.js             UI state, interaction, and playback lifecycle
src/audio/vco.js       IdealVCO module and AudioEngine
src/ui/scope.js        Canvas scope: preview and live analyser samples
tools/serve.mjs        Dependency-free development server
test/vco.test.js       Audio behavior tests (Node built-in runner)
```

Signal path: `IdealVCO (OscillatorNode → amplitude GainNode) → AnalyserNode → master GainNode → speakers`.

`IdealVCO` exposes `output` and `inputs.frequency` / `inputs.amplitude` AudioParams for later connections. There is deliberately no general patch system, framework, backend, or module registry yet. The page currently sets frequency directly; no control-voltage input or physical V/oct law is simulated.

The master gain is capped at **0.18** of digital full-scale gain, with 25 ms start/stop ramps; default amplitude is 25%. Frequency and amplitude changes are smoothed. This is conservative output attenuation, not a guarantee of listening volume: browser, operating system, amplifier, headphones, and waveform all affect perceived loudness. Switching waveform can still produce a transient. Reduced-motion preference disables the moving scope trace; manual changes still redraw it.

## Next modules, as we learn

Add a filter, an envelope/VCA, a second oscillator, then explicit patch connections when we can explain what each connection does. Validate each step by listening and by checking its signal. Any later instrument-specific emulator needs verified schematics, provenance-cleared measurements, parameter identification, and comparisons against the actual Athens instrument. Keep those claims separate from ideal educational modules.

## GitHub Pages

This is a static site with relative paths and `.nojekyll`. In repository **Settings → Pages**, choose **Deploy from a branch**, **main**, **/ (root)**, then Save. A public Pages site makes the website publicly accessible. No secrets or external services are required.

## References

- [MDN: OscillatorNode](https://developer.mozilla.org/en-US/docs/Web/API/OscillatorNode)
- [MDN: Web Audio API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API)
- [GitHub: Creating a Pages site](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site)

No third-party images, fonts, libraries, or analytics are loaded. Educational text, diagrams, and waveform icons are part of this source. An open-source license has not yet been selected; public visibility alone does not grant a general reuse license.
