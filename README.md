# Synthi100

A small browser sound lab: learn synthesis by hearing and seeing one module at a time, with Greek explanations and familiar English synthesis terms. The main page offers **12 oscillators, 2 noise generators, 8 VCFs, 1 octave filter bank, 8 VCA, 1 ring modulator, and 3 envelopes**, with a patch matrix and cable board that edit the same connections. The separate Examples page has eight lessons: single oscillator, LFO → VCO, oscillator → low-pass, oscillator → VCA controlled by an envelope, envelope → filter cutoff, noise → filter → VCA controlled by an envelope, ring modulation, and white noise through an octave filter bank.

[Open the live sound lab](https://georgekazakis.github.io/Synthi100/)

[Open the two original examples](https://georgekazakis.github.io/Synthi100/examples.html)

[Try the oscillator + low-pass example](https://georgekazakis.github.io/Synthi100/examples.html#filter-example)

[Try the oscillator + VCA + envelope example](https://georgekazakis.github.io/Synthi100/examples.html#envelope-example)

[Try the envelope → filter cutoff example](https://georgekazakis.github.io/Synthi100/examples.html#cutoff-envelope-example)

[Try the noise + filter + VCA + envelope example](https://georgekazakis.github.io/Synthi100/examples.html#noise-example)

[Try the ring modulator example](https://georgekazakis.github.io/Synthi100/examples.html#ring-mod-example)

An educational prototype for incremental exploration in the context of SYNTHESIS WP3. **It is not yet calibrated to the Athens Synthi 100, is not a validated digital twin, and does not claim to reproduce its circuitry or sound.** This repository contains only the standalone demonstrator and general educational material; no confidential proposal documents, partner discussions, budgets, recordings, or measurement data are included.

## Guided demo: six pieces, built module by module

The panel at the top of the main page offers six pieces:

| Piece | Style | Patch |
| --- | --- | --- |
| **Νυχτερινή πτήση** | 1980s-style synth, 108 BPM, original | Arpeggio, bass, two-oscillator pad, noise snare |
| **Μηχανοστάσιο** | Techno, 126 BPM, original | Sine kick with a pitch drop, resonant bass, noise hi-hat |
| **Albéniz, Asturias** | Opening section of the 1892 piano Preludio, public domain, 138 BPM | Plucked melody, pedal note, octave doubling, three-oscillator chords |
| **Grieg, Στο παλάτι του βασιλιά του βουνού** | Op. 46 No. 4, public domain, accelerates throughout | Saw theme, bass and kick sharing one envelope, hi-hat, octave doubling |
| **Beethoven, Für Elise** | WoO 59, public domain, 72 BPM | Square melody with LFO vibrato, saw accompaniment |
| **Bach, Invention αρ. 8** | BWV 779, public domain, 112 BPM | Two saw voices |

Each piece starts with one sound and adds modules step by step, ending with filter movements over a fixed patch. Select a step to jump to it. The **Ένταση** slider mirrors the workshop's output volume, and song levels are matched using frequency-weighted loudness measurements. **Παύση** suspends the audio clock and **Συνέχεια** resumes from the same point. Escape, leaving the tab, or starting the workshop also pauses the demo. The panel shows the notes, live module values and active pins, all read-only. The demo has its own `ChainEngine` and settings and does not touch the visitor's patch.

**Δοκίμασέ το μόνος σου** opens the selected patch and an editable loop from the piece in the sequencer, asking first if the visitor has edited their own.

Songs are data in `src/audio/demo-performance.js`: a patch, voices, steps and a note source. The two original pieces were written for this site. Asturias was read from an [early piano print](https://archive.org/details/31761034227918) of the Preludio from *Cantos de España*, Op. 232; the full chords are reduced to three notes and the closing bar is added. Grieg and Beethoven follow Mutopia Project editions that their typesetters marked public domain ([Grieg](https://www.mutopiaproject.org/ftp/GriegE/O46/Dans_l_antre_du_roi_de_la_montagne/), [Beethoven](https://www.mutopiaproject.org/ftp/BeethovenLv/WoO59/fur_Elise_WoO59/)); Grieg's notes are arranged one octave higher with added drums. Bach's notes come from the [Mutopia Project edition](https://www.mutopiaproject.org/ftp/BachJS/BWV779/bach-invention-08/) (CC0), with the final chord reduced to its top note because each voice is one oscillator. `EventScheduler` queues notes up to 150 ms ahead on the audio clock. This is a playback helper for fixed pieces, not a model of the Synthi 100 sequencer.

## Sequencer

The sequencer turns a patch into a melody. It has up to six tracks (**Φωνή A–F**), after the six control streams of the original, and up to eight patterns of 8, 12 or 16 sixteenth notes.

- **Patching:** a track is one matrix column. Its pin to an oscillator's **Pitch** chooses the note, and its pin to an envelope's **Trigger** starts it. Pitch accepts one track plus one oscillator, so a melody can have vibrato. Notes are absolute, so the oscillator's Frequency control does not transpose them.
- **Following the signal:** the line above each track names the components it drives, and each name opens that component's settings. While playing, every note lights its pins and modules in the matrix, in the track's colour. This is off when the system asks for reduced motion.
- **Editing:** click an empty step for a note, drag it up or down to change it, and click it again to erase. Arrow keys and the buttons below the grid do the same. Edits and tempo changes are heard while it plays. The scale lock changes what is played, not the stored notes.
- **Κουμπί:** one row turns a cutoff, resonance, VCA gain or oscillator amplitude per step. It starts from the module's own setting, so both can move at once. Empty steps keep the previous value.
- **Sharing:** **Αποθήκευση σε σύνδεσμο** puts the compressed patch and melody after `#` in the address and copies it. Browsers do not send that part to the server. Links are validated when opened. Later edits need a new link.

Differences from the hardware: one trigger mode, no note length (the envelope sets it), no recording or reverse playback, and changing a connection still stops the sound.

## Patch the workshop

The catalogue follows the nominal manual-frequency ranges and waveform families in the [EMS 1977 specification sheet, page 2](https://whitefiles.org/rwz/zxe/1977_synthi_100_sheet.pdf#page=2):

| Units | Nominal base-frequency range | Available ideal outputs here |
| --- | --- | --- |
| Oscillators 1–6 | 1–10,000 Hz | Sine or ramp/sawtooth |
| Oscillators 7–9 | 1–10,000 Hz | Triangle or square |
| Oscillators 10–12 | 0.025–500 Hz | Triangle or square |

The real instrument has waveform-shaping facilities, including pulse and symmetry variations, and separate outputs. This prototype selects **one ideal waveform output per oscillator**; continuous Shape, sync, simultaneous outputs, and instrument-specific circuitry are not implemented. The original examples retain their intentionally simplified ranges and waveform choices, and are labelled as generic learning examples.

The eight main VCFs follow the same EMS specification: **four low-pass and four high-pass**, with nominal cutoff 5 Hz–20 kHz. The catalogue labels LP 1–4 and HP 1–4 identify teaching modules, not physical rack/socket numbering. These are separate from the instrument's octave filter bank, which is not included here.

1. Add modules from the catalogue. In **Patch matrix**, outputs are columns and inputs are rows. Click a compatible cell to add or remove a pin.
2. Select a module name to edit its parameters. **Δες τη διαδρομή** opens a compact diagram. While it is open, select an active pin to trace its route.
3. Use the board opened by **Δες τη διαδρομή** to move modules or drag them in from the catalogue. Drag a cable from an output to an input, or select the two ports in sequence.
4. Connect an oscillator directly or through processors to **Pitch** to modulate another oscillator. Envelope outputs connect to VCA **Gain** or filter **Cutoff**. Route audio to the speaker row to hear it.
5. Press Start to listen. Changing connections stops playback. Parameter updates take effect while playing. The scope above the patch monitors the audio output. Open the CV scope to inspect the last pitch connection. During playback, the highlighted cable path shows the direction of routing with a moving marker. Reduced-motion mode keeps the cable diagram still.

The matrix exposes the educational modules and ports implemented here. It supports parallel audio routes and fan-out. Each Pitch input accepts one oscillator source, and feedback loops are unavailable.

Presets: one oscillator `[1]`, LFO and sound `[10, 1]`, a three-oscillator chain `[11, 10, 1]`, saw → LP `[1, lp1]`, saw → HP `[1, hp1]`, oscillator → VCA with Envelope 1 `[1, vca1]`, and **Osc → LP + envelope** `[1, lp1]`. The static LP/HP presets use the same 440 Hz saw and 700 Hz cutoff. The **Noise → LP** preset routes Noise 1 through LP 1 at 1,200 Hz. Bypass the filter to compare it with the unfiltered noise. The cutoff-envelope preset uses a 440 Hz saw, cutoff 500–5,000 Hz, resonance 20%, and Envelope 1 with Delay 0 / Attack 1.2 / On 0.4 / Decay 2 s. Envelope CV may fan out to several VCA and filters through explicit assignments.

For example, `Osc 10 → LP 1 → Osc 1 → HP 1` means LP 1 processes the control signal from Osc 10, which controls Osc 1's pitch; HP 1 processes Osc 1's audible output. Cutoff on a CV-path filter is in **Hz of the control signal**, not the carrier note: a high-pass at its minimum 5 Hz substantially removes a slow 0.5 Hz LFO.

Each main-chain filter is a Web Audio `BiquadFilterNode` (two poles / 12 dB per octave), not a reproduction of the Synthi 100 circuit, Response control, self-oscillation, or measured voltage scaling. Resonance maps to Web Audio's low/high-pass `Q` in dB, approximately −3.01 to +11.99 dB (Q≈0.707–3.98). A per-filter wet gain compensates the resonant response peak: for linear Q above 1/√2, gain is `sqrt(1 − 1/(4Q²)) / Q`, otherwise 1. This keeps cascaded resonant filters conservative; the resonance peak is heard relative to the reduced passband level. It is an educational design choice, not authentic analogue behaviour. Cutoff, Q, modulation depth, and bypass gains are smoothed over 15 ms. Cutoff CV uses the normalized educational mapping described below, without physical voltage calibration.

The final control link applies `frequency(t) = targetBaseHz × 2^(sourceCV(t) × depthSemitones / 12)`. Source CV is the actual waveform **after source amplitude and intervening filters**, limited to normalized ±1 to bound digital edge overshoot. Each incoming connection may modulate its receiving oscillator, which in turn generates the next CV waveform. This is audio-rate Web Audio processing, not animation-driven frequency updates. No physical volts-per-octave scaling is claimed. Modulation can extend instantaneous pitch outside the nominal **base** range.

The upper scope reads the actual audio after the final filters, in a 10 ms window. The lower scope reads the final CV link after its filters: a four-second history for a source base frequency up to 10 Hz, or a 10 ms trace for faster sources. Frequency readouts describe the sound-generating oscillator, inferred from its latest incoming CV sample with display latency; a filter may attenuate its fundamental. While stopped, unfiltered mathematical previews use base frequencies without upstream modulation. Paths with active filters show a flat trace and an explicit instruction to Start for real filtered samples. Reduced-motion mode stops moving traces; manual changes still redraw. Very low output frequencies may not be heard as a pitched tone.

## Noise 1 and Noise 2 in the main workshop

The [EMS spec sheet](https://whitefiles.org/rwz/zxe/1977_synthi_100_sheet.pdf#page=2) lists two noise generators with variable colour. In the workshop, each has its own noise buffer, **Colour** (Dark → White → Light), and **Level** (0–100%). Both controls update during playback. To compare the sources, clear the chain, add both, set their Colour differently, and set either Level to zero to hear the other by itself.

Connect noise to the speaker directly or through filters and VCA. Two sources routed to the same signal input sum before processing. The output accounts for parallel signal paths when setting mix headroom. The lower scope still shows oscillator CV, and the upper scope shows real noise samples during playback.

## VCA and envelopes in the main workshop

The catalogue includes eight educational VCA corresponding to the Synthi 100's voltage-controlled output amplifiers, and three control sources inspired by its trapezoid envelope shapers. A VCA can scale an oscillator signal before it reaches a Pitch input. In the audible path it scales the signal at its input. Manual **Gain** ranges from 0 to 100%, with smoothed changes.

In a VCA's editor, choose manual control or **Envelope 1/2/3**. Choosing an envelope adds it automatically to the separate **Πηγές ελέγχου** rack, where it can be selected, edited, triggered, or removed. Each envelope has independent Delay, Attack, On and Decay settings using the same simplified ranges as the fixed lesson. Timing edits affect the next trigger, leaving an active cycle intact. One envelope may control several VCA and filters simultaneously, with each destination listed as gain or cutoff. With a VCA envelope, `output = input × VCA gain × envelope(t)`; serial VCA multiply their gain curves. Envelope CV is connected only to control AudioParams and never mixed into speaker audio.

Start audio to trigger all connected envelopes once, including envelopes assigned only to filters. Press **Παίξε envelopes** to retrigger them together, or a particular envelope's Play button to trigger only that source. The VCA closes after Decay while its oscillator continues; a filter returns to its initial cutoff. Unassigned envelopes do not trigger automatically. A selected envelope shows its scheduled curve and real sampled CV. Changing assignment or topology stops audio. Removing an envelope returns its assigned filters to manual cutoff and resets assigned VCA to manual gain zero, avoiding an unexpected sustained tone. Clear and presets reset the control rack as well as the signal path. Stop, Escape and tab changes end both audio and CV sources.

These are ideal linear gain stages and single-output, single-trigger DAOD controls, not measured Synthi 100 circuitry. The real output channels' panning, tone controls, and muting facilities, and the shapers' dual outputs, integrated audio-shaping facilities, triggering modes and voltage/time calibration are not reproduced. Envelope-to-pitch connections are not yet available. The fixed lessons remain available in Examples.

## Envelope → cutoff in the main workshop

Select any LP or HP filter in the chain. Under **Ποιος ελέγχει το cutoff;**, choose manual control or Envelope 1/2/3. Choosing an envelope adds it to the control rack automatically. **Cutoff** is the initial and return frequency; **Κορυφή cutoff** is the frequency at CV=1. The peak cannot be below the base, and is raised if needed when the base is increased. Both endpoints use the filter's nominal 5–20,000 Hz range. Equal endpoints give zero modulation depth. Each filter keeps its own assignment and endpoints.

Press Start for one cycle, then **Παίξε envelopes** to repeat. To edit timing, select the envelope in the control rack. The filter editor shows a sampled CV percentage and an estimated current cutoff with display latency. Cutoff and peak can change while audio runs; changes are smoothed. Switching control source stops playback. Choosing manual control keeps the base cutoff. Bypass restores dry audio while the envelope and cutoff control continue; re-enabling the filter uses the envelope's current position.

The control path is `TrapezoidEnvelope → per-filter depth GainNode → BiquadFilterNode.detune`. Intrinsic detune is zero; depth is `1200 × log2(peak / base)` cents, giving **`cutoff(t) = base × (peak / base)^CV(t)`**. Control runs in Web Audio, independently of frames. Effective base and peak are capped at 0.49 × sample rate (and 20 kHz), below Nyquist. The UI displays nominal settings; the live estimate uses effective audio parameters. A low-pass passes more highs as cutoff rises; a high-pass removes more lows. On a filter between oscillators, this shapes the incoming CV spectrum instead of directly filtering speaker audio. This is a simplified positive sweep with normalized CV 0–1, not physical Synthi 100 voltage scaling or bipolar/inverted modulation.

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

This example uses a standard Web Audio `BiquadFilterNode` low-pass (two poles / 12 dB per octave), **not the original Synthi 100 filter circuit or Response behaviour**. Web Audio low/high-pass `Q` is in dB; the resonance slider maps from approximately −3.01 dB (Q≈0.707) to +11.99 dB (Q≈3.98). Dry/wet gain changes and parameter changes are smoothed. The fixed source feeds the shared master output. Unlike the new mixed-module workshop, this fixed lesson retains unity wet gain to show the resonance boost directly.

Audio path: `fixed IdealVCO → before analyser → (dry gain OR low-pass → wet gain) → after analyser → master gain → speakers`. Both branches remain connected; complementary gains implement smooth bypass. All per-playback nodes disconnect when the source ends.

## Oscillator + VCA + envelope example

The fourth lesson holds a sine oscillator at 440 Hz and 25% source amplitude. Audio follows `IdealVCO → before analyser → VCA GainNode → after analyser → master output → speakers`. A separate `ConstantSourceNode → CV analyser → VCA.gain AudioParam` supplies normalized control from 0 to 1. The VCA's intrinsic gain is zero: its gain comes entirely from the control signal. The control is not mixed into the speaker path.

With **Envelope στο VCA** enabled, press **Παίξε νότα** (play a note) for one cycle of **Delay → Attack → On → Decay**. Delay waits at zero, Attack rises linearly to 1, On holds at 1, and Decay falls linearly to zero. At the end the oscillator still runs; the closed VCA makes the output silent. Press again to trigger another cycle. Retriggering mid-cycle fades control to zero over 5 ms before starting the new cycle, avoiding a discontinuous reset. **Διακοπή** (Stop), Escape, leaving the tab, or starting another lesson ends both audio and CV sources after a short master fade. Returning to the tab never restarts sound.

Try **Σύντομο χτύπημα** (short hit: 0 / 0.02 / 0.08 / 0.2 s) and **Αργή εμφάνιση** (slow entrance: 0 / 1.2 / 0.5 / 2 s). Timing changes and presets stop playback; press Play again. The simplified controls span Delay 0–2 s, Attack 0.01–2 s, On 0.05–2 s, and Decay 0.02–3 s. Turn off the envelope connection to choose **manual VCA control**, then press **Άκουσε συνεχή τόνο**. Its 0–100% slider changes gain live with a 15 ms ramp, without changing oscillator frequency or source amplitude. A 50% VCA halves waveform amplitude; it does not imply half the perceived loudness.

The orange plot is the scheduled control curve, with the cursor positioned by the audio clock; its dot and numeric CV readout are actual analyser samples with display latency. While stopped it is explicitly a silent preview. The two 10 ms audio scopes display actual signals before and after the VCA at the same fixed scale, only while the lesson is active. The before signal remains continuous as the after signal fades. Reduced-motion mode suppresses moving traces; a display-only completion timer still updates the final state. Envelope timing runs in Web Audio automation, independently of frames or UI timers.

This is a simple, single-trigger, linear teaching model inspired by the four-section trapezoid cycle listed in the [EMS 1977 specification](https://whitefiles.org/rwz/zxe/1977_synthi_100_sheet.pdf#page=2). It does not reproduce the analogue envelope/VCA circuitry, all triggering modes, measured response, or physical voltage scaling. It is not calibrated to the Athens instrument. The main workshop also offers selectable VCA and envelope modules; this fixed lesson remains available independently.

## Envelope → filter cutoff example

The fifth lesson keeps a sawtooth source at **440 Hz and 25% amplitude** and changes a low-pass filter's cutoff over time. Choose **Αργό άνοιγμα** (slow opening), then **Παίξε το φίλτρο** (play the filter): cutoff moves from **500 → 5,000 → 500 Hz**, letting more high harmonics through as it rises. The source pitch and amplitude remain fixed. Unlike the VCA lesson, the sound continues after the envelope ends: the filter returns to its initial cutoff. Filtering may also change loudness.

Set **Αρχικό cutoff** (initial/return cutoff) and **Κορυφή cutoff** (peak), each within 50–12,000 Hz, with peak at least as high as the initial value. Equal values produce a static filter. The Delay / Attack / On / Decay controls use the same simplified time ranges as the VCA lesson. **Γρήγορο wah** uses 0 / 0.02 / 0.1 / 0.35 s; **Αργό άνοιγμα** uses 0 / 1.2 / 0.4 / 2 s. Presets restore the 500–5,000 Hz endpoints. Settings, presets, and connection changes stop playback; press Play again. Pressing Play while running retriggers the envelope. Stop, Escape, leaving the tab, or starting another example ends the sound.

Turn off **Envelope στο cutoff**, then play again to compare against a fixed filter at the initial cutoff. This disables modulation, not the filter. Resonance stays at 20%, with the reusable filter's resonance compensation, so the experiment focuses on cutoff movement. The orange curve previews the scheduled normalized CV; its moving dot and percentage read actual CV samples. The current cutoff display is inferred from that sample with display latency. Two audio scopes show the actual source and filtered output at the same scale while playing. Reduced-motion mode suppresses animation while audio automation continues.

Audio follows `IdealVCO → before analyser → IdealFilter → after analyser → master output → speakers`. Control follows `TrapezoidEnvelope → depth GainNode → filter.detune AudioParam`. The filter's base frequency is the initial cutoff, and its intrinsic detune is zero. Depth is `1200 × log2(peak / initial)` cents, giving **`cutoff(t) = initial × (peak / initial)^CV(t)`**, where CV rises linearly from 0 to 1 and returns to 0 on the audio clock. Cutoff therefore moves logarithmically between the chosen endpoints. No animation frame sets filter frequency. Endpoints are bounded below Nyquist for the actual context.

This is an ideal, two-pole digital low-pass and a simplified single-trigger envelope. It is not a calibrated model of the Athens Synthi 100's filter, control voltages, or timing. The main workshop also supports selectable envelope connections to filter cutoff and VCA gain; this lesson keeps a fixed patch for comparison.

## Noise + filter + VCA + envelope example

The sixth lesson uses a noise source with **Colour and Level**, initially neutral white noise at Level 25%. Audio follows `IdealNoise (Colour → Level) → source analyser → IdealFilter → filtered analyser → IdealVCA → after analyser → master output → speakers`. A separate `TrapezoidEnvelope → VCA control gain → VCA.gain AudioParam` opens and closes the VCA. The noise source and filtered signal continue after Decay, while the closed VCA makes the output silent. Envelope CV controls gain only; the external filter's cutoff stays fixed.

For a direct source comparison, choose **Μόνο η πηγή** (source only), then Play. This preset bypasses the external filter, disables the envelope and keeps the VCA at 100%; it restores neutral Colour and source Level 25%. Move **Colour** continuously from −100 (dark: reduced highs), through 0 (white), to +100 (bright: reduced lows). **Level** controls source gain from 0 to 100%, before the external filter and VCA. At 0% the source is silent even with an open VCA. Both source controls update live with 15 ms smoothing, preserving the same buffer and active envelope cycle. Moving them while stopped never starts sound. Colour may affect perceived level as well as timbre; no automatic loudness matching is applied.

Choose **Φύσημα** (breath) and then **Παίξε τον θόρυβο** (play the noise): low-pass at 1,200 Hz, resonance 0%, Delay 0 / Attack 1.2 / On 0.8 / Decay 2 s. Compare **Σύντομο κρουστό** (short percussion): high-pass at 1,500 Hz, resonance 0%, and 0 / 0.01 / 0.05 / 0.2 s. These are illustrative noise textures, not models of particular acoustic instruments. Both presets restore neutral Colour and Level 25%, enable the filter and envelope, and remain silent until Play.

Select LP or HP, cutoff 50–12,000 Hz, resonance 0–100%, and the same simplified DAOD timing ranges as the earlier lessons. Disable **Ενεργό φίλτρο** to bypass the external filter (the source's Colour still applies), or disable **Envelope στο VCA** for continuous noise with manual VCA gain 100%. The switches are independent. Colour and Level update live; other settings, presets, and connection changes stop playback, requiring Play again. Pressing Play while active retriggers the envelope on the same running noise source. Stop, Escape, tab changes, or starting another lesson ends audio and CV sources after a short fade. Nothing plays automatically.

Three 10 ms scopes show actual source noise **after Colour and Level**, noise after the external filter but before the VCA, and VCA output at the same fixed scale before master attenuation. They appear only while playing; there is no invented periodic preview of the noise. Each scope triggers independently and has display latency, so it is not a phase-aligned measurement. The orange graph previews the scheduled envelope; its dot and CV percentage read real samples. In manual mode it displays a flat 100% VCA level. Reduced-motion mode suppresses animation while audio-clock automation continues, with manual source edits redrawing the views and a display-only completion timer for the final state.

`IdealNoise` creates a mono four-second `AudioBuffer` at the context sample rate using independent `Math.random()` samples uniformly distributed from −1 to +1, played by a looping `AudioBufferSourceNode`. Inside the source, three parallel paths carry white noise, a two-pole 1 kHz low-pass version, and a two-pole 1 kHz high-pass version. For normalized Colour `c` in −1…+1 their gains are `1 − abs(c)`, `max(0, −c)` and `max(0, c)`. LP/HP use Butterworth Q (Web Audio Q approximately −3.01 dB); the colour cutoff is capped below Nyquist. A final source gain applies Level, default 0.25. At the centre, only the white path is audible. This is a continuous educational blend, not a selection of recordings, calibrated pink noise, or the real instrument's Colour response.

The underlying buffer approximates broadband white noise within the digital audio bandwidth and repeats every four seconds. Every new Start after stopping generates a new buffer; source edits and envelope retriggers keep the same one. Test renders inject a repeatable random generator for precise comparisons. All buffer-source, source-colour filters and gains, external filter, VCA, analyser and CV nodes disconnect after stopping.

Colour and Level are inspired by the real Synthi 100's noise-source controls. The lesson and the two selectable workshop generators share the same ideal digital noise model.

## Ring modulator in the main workshop

Choose the **Ring Modulator** preset and start audio. The preset sends Oscillator 1 at 440 Hz to A and Oscillator 2 at 110 Hz to B. Use **Μόνο είσοδος A (bypass)** to compare the dry signal during playback.

For a custom patch, add the ring modulator from the catalogue. Connect the A input to a source or processor and the B input to an oscillator. B taps that oscillator's waveform after its amplitude control. Use **Ρύθμιση Oscillator** to adjust B's frequency, waveform and amplitude. Changing the B connection stops playback. The workshop uses the same ideal multiplier as the fixed lesson.

## Ring modulator example

Two sine oscillators feed a bipolar multiplier: A at 440 Hz and B at 110 Hz. The product of two sines contains a cosine at the difference frequency (330 Hz) and one at the sum (550 Hz), with equal amplitudes. The individual input levels are adjustable during playback. Set either level to zero to hear the product fall silent. Turn on **Μόνο είσοδος A (dry)** to hear the original 440 Hz sine at its current level, then switch back to compare the sound. The three scopes show both inputs and the monitored output at the same scale before speaker attenuation.

The Web Audio graph connects A to a GainNode and B to its gain AudioParam with an intrinsic value of zero. This applies B, including its negative half-cycle, as the multiplier at audio rate. The lesson uses normalized levels and an ideal transfer function. Athens measurements are still needed for physical voltage scale, carrier leakage, balance and frequency response. The three patchable ring modulators are scheduled for M5.

## Run locally

No package installation or build step. Requires Node.js 20+ for the optional local server and tests.

```sh
node tools/serve.mjs
```

Open the printed `http://127.0.0.1:4173/` URL in a modern browser. Serve over HTTP(S); do not open `index.html` directly as a file, because it uses JavaScript modules.

```sh
node --test
```

Tests cover the examples plus catalogue families/ranges, duplicate/invalid chain rejection, all-31 routing, CV/audio processor placement, independent envelopes, shared envelope connections, cutoff mapping and endpoint bounds, noise sample statistics, live source edits without retrigger, bypass, graph cleanup, start/stop races, restart, and master gain limiting using a small Web Audio test double. To check real Web Audio nodes without playing through speakers, open `http://127.0.0.1:4173/test/audio-browser.html` for offline renders, including LP/HP spectral effects, CV filtering, exact bypass, all eight filters in series at maximum resonance, sample-level VCA/envelope multiplication, cutoff-envelope brightening and return to base cutoff, shared cutoff/VCA control, HP sweeps, all eight filters sharing CV, noise filtering, noise VCA silence, source Colour before the external filter, live Level changes, zero-Level silence, full-Level Colour extremes with resonance, and ring modulation sidebands, zero-input silence, and the dry signal. They do not replace listening on a real device.

## Keep it simple

```text
index.html             34-module catalogue, matrix, board, parameter editor, scopes
examples.html          Eight lessons, including the octave filter bank
styles.css             Responsive instrument panel
src/bank-app.js        Shared patch state, parameters, presets and playback
src/app.js             Original examples' state and interactions
src/filter-app.js      Fixed oscillator + filter lesson and playback coordination
src/envelope-app.js    VCA/envelope controls, single triggers, lesson coordination
src/cutoff-envelope-app.js  Cutoff endpoints, envelope controls, and comparison
src/noise-app.js       Noise lesson controls, comparisons, and three audio traces
src/audio/vco.js       IdealVCO module and AudioEngine
src/audio/catalog.js   34 IDs, nominal ranges, types, signal route plan, validation
src/audio/invention.js        Note data for BWV 779
src/audio/electronic-songs.js Notes for the two original pieces
src/audio/classic-songs.js    Notes for Albéniz, Grieg and Beethoven
src/audio/demo-performance.js Song patches, steps and note routing
src/audio/event-scheduler.js  Audio-clock event queue
src/audio/sequence.js         Melody data, scales and knob row
src/audio/step-sequencer.js   Live step clock and note dispatch
src/audio/starter-melody.js   Starter loop and demo songs as loops
src/audio/patch-link.js       Shareable link encoding and checks
src/ui/sequencer-panel.js     Sequencer grid and controls
src/ui/demo-player.js         Read-only demo panel
src/audio/patch.js     Pin compatibility, validation, preset conversion and path tracing
src/audio/chain-engine.js  Audio/CV graph and playback lifecycle
src/audio/filter.js    LP/HP, optional cutoff envelope, compensated resonance, bypass
src/audio/lfo.js       Sine LFO, normalized CV, and pitch mapping
src/audio/filter-example.js  Low-pass lesson graph and smooth dry/wet bypass
src/audio/envelope-example.js  Fixed source, CV-driven VCA, audio-clock envelope
src/audio/cutoff-envelope-example.js  Fixed saw, CV-driven cutoff, playback lifecycle
src/audio/noise.js     Mono noise source, internal Colour blend, live Level gain
src/audio/noise-example.js  Noise/filter/VCA/envelope graph and playback lifecycle
src/audio/dynamics.js  Reusable VCA and independently triggerable envelope sources
src/ui/scope.js        Canvas scope: preview and live analyser samples
src/ui/control-monitor.js  Last-link CV trace for slow and audio-rate sources
src/ui/patch-workbench.js  Matrix and board interactions
src/ui/patch.css       Workshop layout and patch controls
src/ui/lfo-monitor.js  Four-second LFO trace and sampled pitch readout
src/ui/lfo.css         LFO panel layout
src/ui/filter.css      Filter lesson layout
src/ui/envelope-monitor.js  Scheduled envelope curve with real CV sample marker
src/ui/envelope.css    Envelope lesson layout and audio/control diagram
tools/serve.mjs        Dependency-free development server
test/vco.test.js       Audio behavior tests (Node built-in runner)
```

The original examples' signal path: `IdealVCO (OscillatorNode → amplitude GainNode) → AnalyserNode → master GainNode → soft limiter → speakers`.

The bank uses the same `IdealVCO` module with a catalogue-supplied frequency range. Each control edge connects `source output → optional filters/VCA → normalized-CV limiter → analyser → depth gain in cents → target detune`. The final oscillator connects through trailing processors to the audio analyser and shared master output. Each `IdealFilter` exposes an `input`, `output`, and cutoff/detune/resonance AudioParams; parallel dry/wet paths implement bypass. Source and edge nodes disconnect when their oscillators end; processors disconnect after the final source ends, allowing the stop fade to finish. Envelope control sources stop on the same audio-clock deadline and their nodes are then disconnected.

Control path: `LFO OscillatorNode → AnalyserNode → depth GainNode (semitones × 100) → VCO detune AudioParam`. Bypass smoothly brings the depth gain to zero. Rate and depth changes are smoothed. Stop schedules both oscillators to end after the output fade, and disconnects their graphs when they end.

`IdealVCO` exposes `output` and `inputs.frequency` / `inputs.detune` / `inputs.amplitude` AudioParams. `IdealVCA` exposes `input`, `output`, and `inputs.gain`; its envelope control branch scales normalized CV by the VCA's gain setting. `TrapezoidEnvelope` exposes a sampled CV output and single trigger. The workshop builds its audio and CV graph from explicit pins. The Examples page uses its fixed teaching patches.

The workshop and all examples have an **Ένταση εξόδου** (output volume) control from 0% to 400%. It starts at 100%, which applies a gain of 1.8 and gives an unfiltered sine with 25% oscillator amplitude a peak of 0.45. Volume changes apply during playback and carry between pages in the same tab. Output volume is downstream of the scopes and patch modules. A soft limiter bounds audio samples at ±0.96875 of digital full scale. Playback fades in and out over 25 ms. Frequency and amplitude changes are smoothed. Reduced-motion preference disables the moving scope trace; manual changes still redraw it.

## Development roadmap

See the [Synthi 100 component roadmap](ROADMAP.md) for the hardware inventory, implementation status and next task for a new session.


## GitHub Pages

This is a static site with relative paths and `.nojekyll`. In repository **Settings → Pages**, choose **Deploy from a branch**, **main**, **/ (root)**, then Save. A public Pages site makes the website publicly accessible. No secrets or external services are required.

## References

- [MDN: OscillatorNode](https://developer.mozilla.org/en-US/docs/Web/API/OscillatorNode)
- [MDN: Web Audio API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API)
- [MDN: Connecting an AudioNode to an AudioParam](https://developer.mozilla.org/en-US/docs/Web/API/AudioNode/connect)
- [MDN: OscillatorNode detune in cents](https://developer.mozilla.org/en-US/docs/Web/API/OscillatorNode/detune)
- [MDN: BiquadFilterNode](https://developer.mozilla.org/en-US/docs/Web/API/BiquadFilterNode)
- [MDN: BiquadFilterNode detune in cents](https://developer.mozilla.org/en-US/docs/Web/API/BiquadFilterNode/detune)
- [MDN: Creating an AudioBuffer](https://developer.mozilla.org/en-US/docs/Web/API/BaseAudioContext/createBuffer)
- [MDN: Looping an AudioBufferSourceNode](https://developer.mozilla.org/en-US/docs/Web/API/AudioBufferSourceNode/loop)
- [GitHub: Creating a Pages site](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site)

No third-party images, fonts, libraries, or analytics are loaded. Educational text, diagrams, and waveform icons are part of this source. An open-source license has not yet been selected; public visibility alone does not grant a general reuse license.
