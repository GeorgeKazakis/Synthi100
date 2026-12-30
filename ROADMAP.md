# Synthi 100 component roadmap

The goal is a playable browser implementation of the standard EMS Synthi 100 facilities, using the 1977 EMS brochure as the inventory. The workshop uses a patch matrix with an optional cable diagram. Eight fixed lessons are available in Examples. The KSYME-CMRC instrument in Athens is the reference for later instrument-specific validation. Its panel labels, wiring, service revisions and calibration should be verified before we make claims about that unit.

## Start here in the next session

**Next task: M4.** Start with the dual-output random voltage generator and its stepped CV.

**Sequencer handoff (early M7 slice).** Choose **Ξεκίνα με έτοιμη μελωδία** in the [workshop](index.html#sequencer), press **Παίξε** and edit notes while it plays. The [sequencer tests](test/sequencer.test.js) cover timing, live edits, routing, scale lock and link validation. Next for M7: recording and note length.

**M3 handoff.** Load **White noise → Octave Filter Bank** in the [workshop](index.html#patch) or open the [standalone lesson](examples.html#octave-filter-bank-example). Both use eight parallel Web Audio band-pass biquads with independent levels and Solo controls. The [offline checks](test/audio-browser.html) verify each band around its nominal center. The model uses a fixed Q and leaves the Athens hardware response for M8.

**M2 handoff.** The [workshop](index.html#patch) now opens on the green matrix. **Δες τη διαδρομή** opens the synchronized cable diagram with drag-to-patch and playback animation. **Παραδείγματα** uses the same header and page width. To verify the integrated controls, load **Osc → LP + envelope**, trace the cutoff CV pin, start playback and adjust the cutoff. The [graph tests](test/chain.test.js) cover audio summing, processed pitch, envelope CV and feedback rejection. The first graph uses normalized controls and a combined audio/CV matrix. Hardware socket mapping, general trigger routing and feedback are future work.

**M1 handoff.** The [ring modulator lesson](examples.html#ring-mod-example) and the workshop preset use one bipolar multiplier. The [offline checks](test/audio-browser.html) verify both sidebands, zero B amplitude and dry bypass. Athens voltage scales, carrier leakage, balance and frequency response still need measurement in M8.

## Component inventory

| EMS facility | Coverage in the repo | Remaining work |
| --- | --- | --- |
| 12 oscillators: 6 sine/ramp, 3 audio square/triangle, 3 low-frequency square/triangle | All 12 selectable; one ideal waveform output per unit | Simultaneous outputs, continuous shaping, sync and documented CV ports (M5) |
| 2 variable-colour noise generators | Both playable with independent Colour and Level; Noise → LP preset | Both sources are matrix-patchable. Characterise the Athens colour response in M8 |
| 4 low-pass and 4 high-pass VCFs | All eight modelled as ideal biquads, with resonance, bypass and cutoff CV | Signal input and cutoff CV are matrix-patchable. Check response, resonance and voltage scaling in M8 |
| 3 envelope shapers | Three ideal Delay–Attack–On–Decay CV sources with a single trigger mode | Add dual CV outputs, integrated audio shaping, CV over timing, and the five documented modes (M4) |
| 8 voltage-controlled output amplifiers | Eight ideal gain stages with envelope control | Provide individual outputs, fader, tone filter, mute, pan and AC/DC metering (M6) |
| 1 dual-output random voltage generator | Planned | Stepped CV with adjustable range, mean interval and timing variation (M4) |
| 3 ring modulators | One ideal bipolar unit in the fixed lesson and the workshop | Three units with independent audio ports (M5) |
| 1 octave filter bank, 8 fixed bands | Patchable in the matrix and cable board, with independent levels, Solo, and a white-noise preset and lesson | Measure the Athens hardware response in M8 |
| 2 spring reverbs | Planned | Independent spring-like responses with CV over the wet/dry ratio (M5) |
| 3 voltage-controlled slew limiters | Planned | Smooth stepped CV with an adjustable, CV-controlled slew rate (M4) |
| 2 envelope followers and 1 frequency-to-voltage converter | Planned | Amplitude-to-CV and frequency-to-CV paths, with explicit silence and out-of-range behaviour (M5) |
| 2 pin matrices, 60 × 60 each | Combined educational matrix with audio fan-in, fan-out, pitch CV, envelope CV and a synchronized cable diagram | Map the two physical matrices and their interconnections as hardware evidence becomes available. Define bounded feedback separately |
| 8 AC/DC inputs and 4 treatment send/return paths | Planned | Virtual inputs and external audio where available, with AC/DC behaviour and return levels (M6) |
| 2 five-octave dynamic keyboards and 2 X/Y joysticks | Planned | Keyboard pitch, dynamics and trigger outputs; two independent axes on each joystick (M7) |
| 1 digital sequencer, 256 events and six CV streams | Educational version: six patchable note/trigger tracks, eight patterns of up to 16 steps, live tempo, one parameter row and shareable links | Free-timed events, recording, reverse playback, general CV streams and the documented panel layout (M7) |
| Oscilloscope, 8 monitoring meters, digital frequency meter/timer/counter | Scopes show the workshop output and selected CV path | Add selectable scope channels and sources, AC/DC meter readings and frequency, period and event measurements (M6) |
| External control connector | Planned | Document the connector and map its exposed control points to explicit virtual ports (M7). Verify any physical interface separately |

The brochure also describes Computer Synthi integration, vocoder expansion, and optional displays for voltage and sequencer capacity. Track these as options and confirm what is fitted on the Athens unit during M8.

## Milestones

| ID | Status | Deliverable and completion check |
| --- | --- | --- |
| M0 | Done | Existing workshop and six fixed lessons run, including two independent noise sources and the Noise → LP preset. |
| M1 | Done | Standalone ring modulation lesson with dry comparison. Offline checks cover the sum and difference frequencies and silence with either input at zero. |
| M2 | Initial graph shipped | Named audio and CV ports, parallel routing, summed audio inputs, and a shared matrix and cable editor. General trigger routing, physical socket mapping, and bounded feedback are outside the first graph. |
| M3 | Done | The workshop and standalone lesson use the same eight-band filter bank. The workshop preset wires white noise through the bank to the speaker. |
| M4 | Next | Add the random voltage generator and the three slew limiters. Expand the envelope shapers to threshold triggering, sustained hold, single shot, free-run and gate-enabled looping. Verify timing, both output shapes and independent trigger paths using the audio clock. |
| M5 | Planned | Integrate the ring modulators, spring reverbs, envelope followers, frequency-to-voltage converter, and richer oscillator ports. Verify independent instances, wet/dry control and the CV produced from known input tones and levels. |
| M6 | Planned | Add the input and output stages, treatment paths and monitoring. Verify stereo pan, mute and individual output routing, plus meter readings against known signal levels. Model DC internally where the physical input path is available only as audio in the browser. |
| M7 | Planned | Add keyboard and joystick controllers, the sequencer and virtual external control ports. Verify pitch, velocity and trigger routing, six-stream timing, event editing and forward/reverse playback on the audio clock. Confirm the sequencer's exact event and trigger layout against its operating documentation and the Athens unit. |
| M8 | Planned | Record the Athens panel and fitted options. With authorised documentation and measurements, compare routing, voltage scales, oscillator and noise responses, filters, shapers, spring decay and sequencer timing. Publish the evidence and limitations where cleared. |

## Handoff between sessions

For each milestone, update the inventory and the **Start here** section in the same commit as the work. Record the status, commit or PR, test or demo patch, and one concrete next step. For partial work, list the remaining acceptance check and any hardware evidence still needed.

Run `npm test` and exercise the new preset or lesson in a browser. Where possible, check output using known signals in the test suite. For audio features, check explicit Start, Stop and repeated starts, and document the educational model and any difference from the EMS specification. Where Athens calibration is unavailable, keep normalized browser control values and identify the physical quantities still to be measured.

## References

- [EMS Synthi 100 brochure, 1977, pp. 1–2](https://whitefiles.org/rwz/zxe/1977_synthi_100_sheet.pdf). Panel inventory and nominal specifications.
- [documenta 14, KSYME-CMRC, EMS and Fylkingen](https://www.documenta14.de/en/calendar/16442/ksyme-cmrc-ems-and-fylkingen-electronic-music-from-greece-and-sweden). Athens restoration and performance context.
- [Science Museum Group Journal, From obsolete technology to performance instrument](https://journal.sciencemuseum.ac.uk/article/from-obsolete-technology-to-performance-instrument-new-live-presentations-of-the-ems-synthi-100/). Athens and Belgrade restorations and documented use of the Athens sequencer.
