# Synthi100

A small browser sound lab: learn synthesis by hearing and seeing one module at a time, with Greek explanations and familiar English synthesis terms. The main page now offers a **12-oscillator catalogue and an ordered frequency-control chain**. The original single-oscillator and LFO → VCO demonstrations remain together on a separate Examples page.

[Open the live sound lab](https://georgekazakis.github.io/Synthi100/)

[Open the two original examples](https://georgekazakis.github.io/Synthi100/examples.html)

[Try the oscillator + low-pass example](https://georgekazakis.github.io/Synthi100/examples.html#filter-example)

An educational prototype for incremental exploration in the context of SYNTHESIS WP3. **It is not yet calibrated to the Athens Synthi 100, is not a validated digital twin, and does not claim to reproduce its circuitry or sound.** This repository contains only the standalone demonstrator and general educational material; no confidential proposal documents, partner discussions, budgets, recordings, or measurement data are included.

## Build a chain with the twelve oscillators

The catalogue follows the nominal manual-frequency ranges and waveform families in the [EMS 1977 specification sheet, page 2](https://whitefiles.org/rwz/zxe/1977_synthi_100_sheet.pdf#page=2):

| Units | Nominal base-frequency range | Available ideal outputs here |
| --- | --- | --- |
| Oscillators 1–6 | 1–10,000 Hz | Sine or ramp/sawtooth |
| Oscillators 7–9 | 1–10,000 Hz | Triangle or square |
| Oscillators 10–12 | 0.025–500 Hz | Triangle or square |

The real instrument has waveform-shaping facilities, including pulse and symmetry variations, and separate outputs. This prototype selects **one ideal waveform output per oscillator**; continuous Shape, sync, simultaneous outputs, and instrument-specific circuitry are not implemented. The original examples retain their intentionally simplified ranges and waveform choices, and are labelled as generic learning examples.

1. Add any unit from the catalogue. It is inserted before the final audible unit; an empty chain's first unit becomes the output. Each of the 12 IDs can appear once.
2. Select a unit's settings in the catalogue or chain. Adjust its base frequency, amplitude, and one of its own waveform choices. The numeric frequency field and logarithmic slider use that unit's nominal range.
3. Use **Πριν / Μετά** (before/after) to reorder, or remove individual units. The last unit is always the only audio output. Earlier units control the pitch of the next one; their audio is not mixed into the speaker path.
4. For each non-final unit, set control **Depth** (±0–12 semitones for normalized CV ±1), or disable that connection. Source amplitude scales the CV before depth. Bypass retains the source in the chain with zero outgoing control gain; it does not skip a unit or change the order.
5. Press Start to listen. Adding, removing, clearing, reordering, or loading a preset stops playback. Parameter changes can be heard while playing. Nothing starts sound automatically.

Presets: one oscillator `[1]`, LFO and sound `[10, 1]`, or a three-unit chain `[11, 10, 1]`. All twelve can also be arranged in a single chain. The permitted topology is a linear chain with no feedback, fan-out, mixers, or arbitrary matrix patching yet.

The final link applies `frequency(t) = targetBaseHz × 2^(sourceCV(t) × depthSemitones / 12)`. Source CV is the actual waveform **after source amplitude**, limited to normalized ±1 to bound digital edge overshoot. Each incoming connection may modulate its receiving oscillator, which in turn generates the next CV waveform. This is audio-rate Web Audio processing, not animation-driven frequency updates. No physical volts-per-octave scaling is claimed. Modulation can extend instantaneous pitch outside the nominal **base** range.

The upper scope reads the actual final audio signal in a 10 ms window. The lower scope reads the final CV link: a four-second history for a source base frequency up to 10 Hz, or a 10 ms trace for faster sources. The current-frequency readouts are inferred from the latest incoming CV sample and have display latency. While stopped, the mathematical previews use base frequencies without upstream modulation. Reduced-motion mode stops moving traces; manual changes still redraw. Very low output frequencies may not be heard as a pitched tone.

## Play the original examples

Open `examples.html` to keep exploring the original two-module lesson:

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

## Oscillator + low-pass example

The Examples page also has a third, independent lesson: a fixed 440 Hz sawtooth at 25% source amplitude routed through a low-pass filter. The original two lessons remain intact. Starting either lesson stops the other, so their sounds do not overlap; presets and bypass never start audio.

Start **Άκουσε το φίλτρο** (listen to the filter), compare **5,000 Hz** and **700 Hz**, and switch **Ενεργό φίλτρο** off for bypass. Cutoff ranges from 50 to 12,000 Hz on a logarithmic slider. Resonance has a bounded educational 0–100% control. The oscillator settings stay fixed while the filter settings change. The filter can also change loudness, especially below the 440 Hz fundamental or when resonance is raised.

The two scopes show actual audio before and after the filter, at the same fixed amplitude scale and 10 ms time window. They are shown only while this example plays. The after scope becomes the dry output in bypass. Each trace uses its own rising-zero-crossing trigger, so this view compares waveform shape and amplitude, not absolute phase delay.

This example uses a standard Web Audio `BiquadFilterNode` low-pass (two poles / 12 dB per octave), **not the original Synthi 100 filter circuit or Response behaviour**. Web Audio low/high-pass `Q` is in dB; the resonance slider maps from approximately −3.01 dB (Q≈0.707) to +11.99 dB (Q≈3.98). Dry/wet gain changes and parameter changes are smoothed. The fixed source attenuation and conservative master gain are retained. Filters have not yet been added as nodes in the main twelve-oscillator chain builder.

Audio path: `fixed IdealVCO → before analyser → (dry gain OR low-pass → wet gain) → after analyser → master gain → speakers`. Both branches remain connected; complementary gains implement smooth bypass. All per-playback nodes disconnect when the source ends.

## Run locally

No package installation or build step. Requires Node.js 20+ for the optional local server and tests.

```sh
node tools/serve.mjs
```

Open the printed `http://127.0.0.1:4173/` URL in a modern browser. Serve over HTTP(S); do not open `index.html` directly as a file, because it uses JavaScript modules.

```sh
node --test
```

Tests cover the original examples plus catalogue families/ranges, duplicate/invalid chain rejection, all-12 routing, bypass, graph cleanup, start/stop races, restart, and master gain limiting using a small Web Audio test double. To check real Web Audio nodes without playing through speakers, open `http://127.0.0.1:4173/test/audio-browser.html` for the offline-render smoke checks. They do not replace listening on a real device.

## Keep it simple

```text
index.html             Twelve-oscillator catalogue, chain builder, and parameter editor
examples.html          The two original single-oscillator and LFO → VCO lessons
styles.css             Responsive instrument panel
src/bank-app.js        Catalogue/chain/editor state and interactions
src/app.js             Original examples' state and interactions
src/filter-app.js      Fixed oscillator + filter lesson and playback coordination
src/audio/vco.js       IdealVCO module and AudioEngine
src/audio/catalog.js   Twelve IDs, waveform families, nominal ranges, validation
src/audio/chain-engine.js  Ordered CV graph and playback lifecycle
src/audio/lfo.js       Sine LFO, normalized CV, and pitch mapping
src/audio/filter-example.js  Low-pass lesson graph and smooth dry/wet bypass
src/ui/scope.js        Canvas scope: preview and live analyser samples
src/ui/control-monitor.js  Last-link CV trace for slow and audio-rate sources
src/ui/bank.css        Catalogue and chain-builder layout
src/ui/lfo-monitor.js  Four-second LFO trace and sampled pitch readout
src/ui/lfo.css         LFO panel layout
src/ui/filter.css      Filter lesson layout
tools/serve.mjs        Dependency-free development server
test/vco.test.js       Audio behavior tests (Node built-in runner)
```

The original examples' signal path: `IdealVCO (OscillatorNode → amplitude GainNode) → AnalyserNode → master GainNode → speakers`.

The bank uses the same `IdealVCO` module with a catalogue-supplied frequency range. Each control edge connects `source output → normalized-CV limiter → analyser → depth gain in cents → target detune`. Only the final oscillator connects to the audio analyser and conservative master gain. All source and edge nodes are disconnected when their oscillators end.

Control path: `LFO OscillatorNode → AnalyserNode → depth GainNode (semitones × 100) → VCO detune AudioParam`. Bypass smoothly brings the depth gain to zero. Rate and depth changes are smoothed. Stop schedules both oscillators to end after the output fade, and disconnects their graphs when they end.

`IdealVCO` exposes `output` and `inputs.frequency` / `inputs.detune` / `inputs.amplitude` AudioParams. The main lab builds linear control chains from the twelve catalogue IDs; the original Examples page keeps its explicit fixed two-module control patch. There is no arbitrary patch matrix, framework, backend, or physical V/oct calibration.

The master gain is capped at **0.18** of digital full-scale gain, with 25 ms start/stop ramps; default amplitude is 25%. Frequency and amplitude changes are smoothed. This is conservative output attenuation, not a guarantee of listening volume: browser, operating system, amplifier, headphones, and waveform all affect perceived loudness. Switching waveform can still produce a transient. Reduced-motion preference disables the moving scope trace; manual changes still redraw it.

## Next modules, as we learn

Extend filter patching beyond the fixed lesson, add an envelope/VCA, then more connections when we can explain what each does. Validate each step by listening and by checking its signal. Any later instrument-specific emulator needs verified schematics, provenance-cleared measurements, parameter identification, and comparisons against the actual Athens instrument. Keep those claims separate from ideal educational modules.

## GitHub Pages

This is a static site with relative paths and `.nojekyll`. In repository **Settings → Pages**, choose **Deploy from a branch**, **main**, **/ (root)**, then Save. A public Pages site makes the website publicly accessible. No secrets or external services are required.

## References

- [MDN: OscillatorNode](https://developer.mozilla.org/en-US/docs/Web/API/OscillatorNode)
- [MDN: Web Audio API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API)
- [MDN: Connecting an AudioNode to an AudioParam](https://developer.mozilla.org/en-US/docs/Web/API/AudioNode/connect)
- [MDN: OscillatorNode detune in cents](https://developer.mozilla.org/en-US/docs/Web/API/OscillatorNode/detune)
- [MDN: BiquadFilterNode](https://developer.mozilla.org/en-US/docs/Web/API/BiquadFilterNode)
- [GitHub: Creating a Pages site](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site)

No third-party images, fonts, libraries, or analytics are loaded. Educational text, diagrams, and waveform icons are part of this source. An open-source license has not yet been selected; public visibility alone does not grant a general reuse license.
