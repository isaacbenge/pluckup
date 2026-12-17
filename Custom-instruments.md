# From a three-second sound to a playable instrument

**Implementation status.** The [Instrument Workshop](README.md#make-a-custom-instrument) ships with six sound families, eight editable pads and up to six optional examples per instrument. See [measurement notes](Technique-comparisons.md#instrument-workshop) and the [implementation checklist](Todo.md#custom-instruments-and-soundboards). The design below also covers planned performance controls, blown instruments and choir.

The current worker analyzes 15 ms to 3 s at 48 kHz. It reads long PCM recordings by range and accepts bounded browser-decoded media. It estimates noise from quiet regions, fits up to 32 modal peaks, ten excitation bands and 48 contact times, and returns preview buffers to the dialog. These temporary buffers never enter a model. Fitting, inference and synthesis all use local deterministic signal processing.

`InstrumentProfile` stores the numerical fit. `SoundBoard` references it and stores the mapping and pad parameters. `ScoreWarehouse` validates and deduplicates immutable fits, resolves the active track and prunes unused profiles. A note retains the entered MIDI pitch and an optional fixed pad slot. Two pads can share a pitch, but simultaneous unison hits on the same staff still follow the existing note collision rules. Portable files use `pluck-board-1`. The optional library holds independent named copies. A project opens without library access.

### Optional performances

The original profile remains the main take. Its optional `references` record has version 1 and a `takes` dictionary. Each role in `src/music/references.js` accepts one bounded numerical fit and a signed semitone interval from the main recording. No nesting, file handles, PCM, derived matches or per-key sounds enter the save. Seven dense three-second fits take roughly 580 KB of JSON. The portable file reader allows 768 KiB. Adding the first take or removing the last one preserves the original measurements. File and trim handles live only in the open dialog.

`src/audio/workshopResponse.js` matches peaks by frequency, testing the recorded interval and an unchanged body frequency. Coincidences can be ambiguous, especially at octaves. It caches matches per profile and family. At note onset it resolves independent pitch, force, damping and variation inputs into a transient, modal frequencies, relative power, phase, decay and weighted Fourier sources. `workshopSpectrum.js` applies the family and layer controls. Source reconstruction and the tone field use the same stationary peaks. The ordinary one-recording path bypasses reference matching.

Low and high takes map to the nearest signed semitone distance between fitted roots. A small interval works. When the roots coincide or contradict the requested direction, a provisional four-semitone interval blends in the color on the chosen side. Such examples do not vote on which resonances stay fixed. The keyboard extends beyond the measured pitches. A user can override the mapping after listening. Replacing the main take recalculates default intervals and carries forward non-default corrections.

### Written note length

New pads and ordinary notes follow the score. Existing **One shot** pads and source comparisons retain the captured timing. The **Short** and **Long** checks use the same root at 125 ms and four seconds with Humanize off. The performance resolver shortens the release on quick stops, and a muted take can contribute to a short attack. Deliberate chokes and damped strokes keep their own limits.

`src/audio/workshopDuration.js` reads the selected takes' duration, attack, pulse spacing, level trace and individual decay rates. For a very short note it skips quiet pre-roll. For an extended note it blends the freely decaying modes into a slower envelope while the strongest mode still rings. A short projection onto the reconstructed waveform estimates carrier phases. Upper partials can recede faster. Scratch and drop sounds retain moving pitched components during a hold. No selection is looped. The number of oscillators stays independent of the written duration and a seek can start directly in the extended portion.

Beyond the recorded decay the sound is an estimate. Pressure, material, renewed bow motion and continuing droplet contacts need separate controls. Hairpins choose the touch at each attack and vary gain over the held sound. A repeat take describes a range between two examples. It cannot describe the full distribution of a player's gestures.

### Source detail

The original modal fit measured a few resonances near the first attack. It could reproduce an impact but discarded the order of a vowel, a gap and a fricative. New fits keep an optional versioned series of Fourier frames. An older file without frames still renders through its original model. The editor can add frames from a matching recording while retaining the old model and board.

The worker keeps up to 52 complex coefficients per 2,048-sample Hann window at 48 kHz. The hop is 512 samples, about 10.7 ms. Frame selection reserves space for treble and stores a short energy envelope every 128 samples to preserve quiet changes. At most 283 frames and about 81 KB of encoded data are needed for a three-second selection. A short word typically needs much less space. The numeric fit can contain intelligible speech even when the slider is turned down.

The audio workers reconstruct the overlapping windows by inverse FFT. Adjacent lines around a local peak move together. For hollow hits and drumheads the lower spectrum follows the changing body or head, and frequencies above 1,450 Hz retain their original timing and pitch. The reconstructed signal drives a bank of tuned resonators alongside the existing impact model. The field samples the evolving Fourier lines. This is a short-sound synthesizer. It cannot separate two simultaneous speakers, infer individual articulatory gestures or sing new words.

## What the player does

1. Choose **Add staff → Make an instrument** or **Instrument Settings → Make an instrument**. Choose a local clip of up to three seconds. Show its waveform and suggest one clear event. Let the player move both edges, adjust cleanup, hear the removed sound and compare the original with the cleaned sound at matched loudness.
2. Suggest a family and explain the evidence in plain language. For example, “Likely a chime. Several pitches ring separately after one hit.” Always offer alternatives and a manual choice. A tub can sound like a drum, a hollow shell or a mix.
3. Audition the detected root and one key above and below. Allow **Octave down**, **Octave up**, **Set root**, **Keep original tuning** and **No definite pitch**. The central key should keep the character of the reference. Show which registers are extrapolations.
4. Choose what the keys change. Try **Same guitar, different strings**, **Same drum, tighter head**, **Different tub sizes**, **Shorter chime tubes**, **Faster scrape** or **Choir sections**. Show a few relevant controls for that family, with deeper settings available on demand.
5. Play the result in **Keys** or **Pads**. Keys map notes across a piano keyboard. A pad can store a specific object, size, register, gesture and trigger mode. Pads share a profile and store just the differences. Allow one-shot, hold, choke group, retrigger, velocity and a tuned key or unpitched trigger. Let a pad event be entered on the staff and exported with the song.
6. Save the instrument in the project, optionally add it to a local library or download a portable instrument or board. Exporting a project includes the profiles it needs once each. The original recording stays out of the default save and the itch build.

**Example board** — A single tub strike becomes eight pads. The first row has four tub sizes with the same soft beater. The second row has the same sizes struck harder near the rim. Changing the parent material updates all eight. The player can unlink a pad to edit it independently. A chime rack could instead use the notes of a chosen scale, with a seeded wind control for staggered strikes.

## Why the sound can stay recognizable

Separate **what starts the vibration**, **what vibrates**, and **what colors the result**. A fingernail, stick or air pulse starts it. A string, skin or metal tube carries it. The body, air cavity or vocal tract emphasizes some frequencies. A fourth layer holds noise such as a brush, breath or scrape. Give each layer its own pitch, time and decay behavior. A pitch control should never silently speed up every layer.

A single note gives observations of the combined result. Several different objects could have produced it. A strong line between harmonics might be an object resonance, a room reflection, or another source. Keep the first fit editable. Offer an optional second or third clip, each still at most three seconds, for notes on the same body, another tub size or a different vocal register. Track which peaks stay near a fixed frequency and which move with pitch. Keep the same-body assumption explicit.

### A small check using the supplied pluck

I examined only 2.20–5.20 seconds of the local recording for this check. It contains 144,000 mono samples at 48 kHz, or 576,000 bytes as 32-bit floats. The first 300 ms averaged about −57.1 dBFS RMS. A 10 ms energy detector found the attack around 0.54 seconds into the excerpt. The strongest 10 ms window measured −16.3 dBFS RMS.

A 16,384-point Hann FFT starting near the attack found lines near 107.6, 215.7, 323.7, 539.7, 648.3 and 756.3 Hz. The strongest was near 216 Hz. The spacing supports a root near **108 Hz**. A loudest-bin detector would be off by an octave. The nearby 234–239 Hz peaks alone cannot identify the body. This check covered pitch and sizing. Instrument fitting and listening tests remain open.

### How each keyboard should work

Let **r = 2^(semitones / 12)**. One octave up gives r = 2. These equations are starting points for idealized objects. Keep material, force and damping editable and check against real recordings.

| Source | What changes with the key | What remains independent |
|---|---|---|
| Guitar, bass, string or piano-like pluck | Move string partials and adjust their stretch, damping, pluck position and attack. At fixed tension and mass per length, halve the sounding length to go up an octave. A thicker string needs a new mass, tension and stiffness model. | Keep the same body's resonant frequencies and widths. Re-evaluate the new harmonics against that fixed response. Keep the pick transient short. Offer a separate body-size control. |
| Skin drum or stretched tub cover | For the same membrane, frequency varies approximately as the square root of tension divided by surface mass density, then divided by radius. One octave up can mean half the radius or four times the tension in the virtual model. | With tension control keep the shell and cavity stable. With size control move them too. Keep the beater and center-to-rim position separate. A smaller contact patch mainly changes which modes are excited. |
| Bare plastic tub, bowl, knock or wood block | Fit independent ringing modes and decay times. A size macro scales several groups together. An empirical material control adjusts stiffness, high-frequency loss and impact hardness. | Do not assume a tuned membrane. Preserve a recognizable knuckle or mallet attack. Offer **Same object** for changing strike location and force without resizing the vessel. |
| Windchime or metal rack | Measure the non-harmonic spacing of each tube's ringing modes. For a uniform thin-walled tube with unchanged material and section, bending frequencies scale roughly as 1 / length². An octave up uses about 70.7% of the length. | Preserve the striker, small split peaks and individual decays. Model suspension and damping separately. A sound containing several chimes needs an isolated hit or a texture preset. |
| Scratch, brush, shaker or rain | Move a virtual contact over a rough surface faster, vary the density of little impacts, and excite the object's fixed resonances. Give speed and stroke length separate controls. | A faster pass over the same path is shorter. Holding the key can repeat or extend the path. Offer texture speed or pitched resonator modes. Avoid inventing a root for plain noise. |
| Held vowel, hum or choir | Generate voiced pulses at the played note, preserve a smoothed vocal-tract envelope, and mix a separate breath component. Change the register envelope, spectral tilt, onset and vibrato independently. | Preserve vowel identity and timing. Crossfade overlapping bass, tenor, alto and soprano zones. Give each virtual singer bounded differences in tuning, vowel color, air and entrance time. Offer a single singer or section. |
| Compound beat, phrase or noisy mix | Let the player mark one hit per pad. Use a texture mode if separation fails. | Preserve timing relationships in a phrase. Avoid claiming that one mixed recording contains recoverable clean stems. |

Physical references include [UNSW on string and body behavior](https://newt.phys.unsw.edu.au/music/guitar/guitarintro.html), [stretched membranes](https://knilt.arcc.albany.edu/5-5_Vibrational_Mode_of_a_Stretched_Membrane), [windchime tube calculations, appendix A](https://coccweb.cocc.edu/bemerson/PhysicsGlobal/Courses/PH213/PH213Materials/PH213Breadcrumbs/PrepDocuments/ChimesHandbook.pdf#page=61), [FoleyAutomatic on impact and scraping forces](https://www.cs.ubc.ca/labs/lci/papers/docs2001/van-foleyautomatic.pdf#page=4) and [Praat on separate pitch, formant and duration controls](https://www.fon.hum.uva.nl/praat/manual/Sound__Change_speaker___.html).

**Voice is the hardest case.** A single sustained “ah” is a reasonable start for a synthetic vowel choir. One voice cannot tell us how four real sections would sing, pronounce new words or change register. The first version should say “imagined sections,” keep the range and crossover editable, and let the user substitute one recording per section on the same vowel. Use overlapping ranges, hysteresis for a moving pitch and continuous crossfades to avoid sudden changes. Cap the singer count during playback. A choir of 16 notes with eight layers each already needs 128 voices before counting partials.

## Analysis and synthesis

1. **Guard the input.** Start with PCM WAV, mono or stereo. Inspect length, sample rate, channel count, container boundaries and decoded sample count, with a separate compressed-byte guard. Reject invalid, silent, oversized and non-finite input before replacing any project state. Preview stereo channels before downmixing to catch phase cancellation. Add compressed formats only with safe allocation limits. Browser [decodeAudioData](https://developer.mozilla.org/en-US/docs/Web/API/BaseAudioContext/decodeAudioData) expects complete files and resamples to the context rate.
2. **Find the useful event.** Look for an increase in energy and new frequency content. Preserve the first contact and a little pre-roll. Estimate steady noise from a verified quiet region. If there is none, default to mild or disabled cleanup. Subtract DC, attenuate persistent hum only where justified, smooth the noise mask across neighboring frames, and protect attacks and faint tails. Provide bypass and a way to listen to the removed material. Nearby speech and music can overlap the wanted sound. Recommend a cleaner take when they do. See [Audacity's noise profiling guidance](https://manual.audacityteam.org/man/noise_reduction.html).
3. **Suggest a family using rules.** Compare attack time, periodicity, pitch stability, harmonic spacing, spectral flatness, changing noise, separate decay rates and repeated contact pulses. Use short FFT windows for attacks, longer ones for low tones. Combine autocorrelation with harmonic spacing and test half and double the proposed root. Show uncertainty and a manual override. No trained model, service call or model weights.
4. **Fit a compact profile.** Separate transient, pitched tracks, fixed resonant peaks, slowly varying spectral envelope and noise bands. Store only significant peaks and a few time points per envelope. Preserve relative phase where it affects the attack or cancellation. Estimate decay only where the tail is visible. Let the player adjust a clipped or uncertain tail. Avoid counting a partial twice as both excitation and body response.
5. **Play on demand.** For each key compute the ratios, modal gains, envelopes and seeded contact sequence from the family rules. Keep absolute resonances in Hz, moving modes as ratios and short noise bursts as parameters. Honor the Nyquist limit and trim inaudible components. Share identical body filters where practical. Cache only active or recently used notes. Never pre-render 88 recordings per instrument.
6. **Validate the result.** Compare input, cleaned event, root reconstruction and two held-out real examples per family at matched loudness. Test ±12 and ±24 semitones, expose uncertain keys and check for unstable resonances, buzz, octave errors, attacks lost to cleanup, unnatural looping and clicks at register changes. Use the existing monitor ceiling and export loudness path.

## Integration with this project

- Keep `BaseModel` and the factory contract. Register proposed JSON records `InstrumentProfile` and `SoundBoard` in `StudioInterface`. Assign stable IDs, a version, family, optional reference pitch, supported gestures, ranges, coefficient data, named controls and a performance seed. Board pads reference a profile ID and overrides. A track can refer to a custom profile or a board. Old built-in track IDs must still load.
- `ScoreWarehouse` owns project records and validates every reference and numeric bound before one undoable commit. Keep shared family rules in `src/music`. Replace direct built-in-only lookups with a common resolver across instrument selection, validation, range, TAB, expression, previews, spectrum, playback and export. A custom chime should not inherit guitar fingering.
- Inject a cancellable analysis service through `StudioInterface`. Use a dedicated worker for the waveform analysis. Views issue commands and render progress and preview snapshots. A failed import, cancellation or stale result leaves the song intact. Share pure routines with `tools/calibrate.mjs` and `src/audio/Fourier.js`. The current offline calibration expects a known instrument and MIDI pitch. It needs a separate root and family detection step for user sounds.
- Reuse `src/audio/performance.js` and `src/audio/synthesis.js`. Today the renderer already preserves some impact frequencies while shifting sustained partials. Add explicit pitch behavior for each mode and a fixed body response across the sustain. Synchronize active profiles to workers by ID and revision. Share the same resolver and take across preview, playback, FFT, WAV, MP3 and MP4. Avoid copying the full library on each edit.
- Use a compact, versioned project profile table. Deduplicate shared entries. Keep the raw clip in temporary memory by default and dispose of it after fitting. Use IndexedDB as an optional cache, with a portable download when storage is blocked or full. The existing localStorage autosave is too fragile for a large library. Projects must reopen with no local cache or network access.

## Storage and performance budget

[itch.io's HTML5 requirements](https://itch.io/docs/creators/html5#zip-file-requirements) give default limits of **500 MB for all extracted content**, **200 MB per extracted file**, **1,000 files** and **240 characters per path**. The general [creator FAQ](https://itch.io/docs/creators/faq) describes account upload limits separately. A 1 GB upload allowance would not establish a 1 GB HTML5 project budget. The current `tools/buildItchZip.ps1` already checks the HTML5 limits. Figures below use decimal units.

| Measured in the current release | Size |
|---|---:|
| Whole ZIP, 63 files | 1.789 MB |
| Whole release after extraction | 3.868 MB |
| 12 instrument profiles, 309 measured notes | 2.810 MB |
| 12 instrument drawings and one logo | 0.024 MB |
| Fonts | 0.405 MB |
| Remaining files | 0.629 MB |

The current profile average is 234,143 bytes per instrument. A single measured note in the existing format has a median size of 8,116 bytes and a 95th percentile of 17,166 bytes. These are reference points for sizing. A future custom profile may include more noise or voice data.

| Scenario for 1,000 built-ins | Approximate extracted total before future code |
|---|---:|
| Current average instrument and drawing size | 237 MB |
| Every profile as large as today's largest, current average drawings | 423 MB |
| Two full sets of coefficients per instrument at today's average | 471 MB |

The projection replaces today's instrument data and drawings with 1,000 entries and retains approximately 1.034 MB of other files. It excludes new features and packaging overhead. Today’s drawings average about 1.96 KB. A thousand 100 KB raster pictures would instead cost 100 MB. With a 1,000-file ceiling, even tiny individual files need grouping.

### Proposed targets to validate with a prototype

- Reserve **up to 1 MB extracted** for the first analyzer, import UI, board editor and family rules. Measure the actual size once the prototype runs. Reuse browser decoding, workers and the current FFT. No neural network or external sample library is necessary.
- Aim for **8–64 KB per simple custom profile**, with a separate review for complex voices or long textures. One thousand 64 KB user profiles occupy about 64 MB in the user's own library. Only the selected project's profiles travel in a save. User uploads and project files add zero bytes to the published itch package.
- Aim for **under 300 MB extracted** for 1,000 built-ins. Reserve 250 MB for sound data, 10 MB for vector artwork, 20 MB for programs, fonts and other assets, and 20 MB for growth. Keep the initial editor and starter sounds under 5 MB if practical. Load the rest as needed.
- Pack about 40 related instruments per bank, around 25 banks at 1,000 instruments. Split any bank that grows beyond a target of 10 MB. Pack drawings in SVG symbol sheets. Use a small searchable index. Keep data as bounded typed arrays or compact JSON, with separate files fetched only when a bank is requested.
- Share base profiles, dynamic response curves and technique rules. A muted guitar and a ringing guitar use the same body. A thousand instruments with ten full copies for dynamics would require about 2.34 GB of sound data alone. Use additional measured anchors only where they improve listening tests.
- Budget live memory and CPU separately. One 3 s mono input as float32 at 48 kHz is 0.576 MB. Pre-rendering 88 stereo keys at that length would consume about 101 MB of working memory for one instrument. Measure the longest analysis, frame stalls and audio deadline misses on a phone and desktop. Cap live voices, prioritize audible partials, and keep the full-quality offline path deterministic.

## Suggested build order

1. **Feasibility pass** — compare isolated plucks, hollow tubs and single chimes. Verify root choice, fixed body response, size controls and memory before designing every family.
2. **First playable release** — local WAV input, cleanup preview, pluck, hollow hit and chime models, one tuned keyboard and eight pads, project portability, existing exports and iframe tests.
3. **Contact and texture** — separate tension from shell size, support scratches, repeated hits, wind and rain, strike positions and multi-clip refinement.
4. **Vowels and choir** — start with a held vowel and manual register anchors. Add section crossfades, breath and ensemble variation after comparing against real singers.
5. **Library scale** — replace eager loading before expanding the catalog. Test a 1,000-entry fixture for packaging, first sound, memory, user storage recovery and exports. Keep the measurements alongside the release.
