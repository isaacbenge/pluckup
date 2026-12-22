# Performance comparisons

## Recording guide

**Sound check** reports evidence in the selected audio. Pitch needs at least three measured windows, 75% support for the fitted pitch and less than 35 cents of rounded deviation from the nearest key. The sustained scanner checks agreement of fundamental estimates. Other takes use the power in harmonic peaks. A clear attack has at least one quiet 5 ms block at the start and no clipping warning or known overlap. A captured ending has at least 15 ms between the last 30% and 5% peak RMS crossings, then at least 20 ms below 5%. These heuristics can confuse damping, background noise, edited fades and a player's natural release. They do not establish musical intent.

Register coverage counts distinct mapped keys by articulation. A gap of seven semitones or more is sparse. Less than an octave with smaller gaps is narrow. Fixed sounds need no pitch range. The recommendation gives priority to recording problems and missing held notes. A scanned pitch with an estimated tail cannot supply an automatic test. Keep recording a separate performance for an independent check.

The [comparison tool](tools/checkRecordingGuide.mjs) uses the first eligible interior pitch in the Workshop. Preference goes to complete endings, then wider gaps between the neighbours. The temporary build excludes that pitch and its other articulations. The renderer receives the test pitch, articulation and duration. The simple speed-change control uses a single remaining main take. Both predictions share the test recording's loudness target and a conservative peak ceiling. The three WAV excerpts play in table order. The listening file uses one additional shared gain.

| Recording and test | Rise in ms, recording / prediction / shift | End in ms, same order | Spectrum gap, prediction / shift |
|---|---|---|---|
| Trombone, staccato C3 | 40 / 70 / 480 | 580 / 605 / — | 0.386 / 0.779 |
| Kayagum, B2 | 10 / 20 / 35 | 1130 / 1655 / 1750 | 0.318 / 0.398 |
| Oud, D3 | 5 / 10 / 5 | 965 / 1055 / 1335 | 0.216 / 0.191 |

Smaller spectrum gaps are closer. The trombone kept a short articulation, though its predicted attack sounded brighter. The speed change slowed a sustained C5 to C3 and never reached the end in the preview. The kayagum lost some of the crisp opening pluck and rang longer. The oud's speed change was closer in spectrum while the predicted ending was closer in time. These are single examples from the supplied performances. The overlapping notes in the koto and Irish harp scans had estimated tails throughout. Those scans suggest isolated A3 and B3 respectively and keep the separate recording option available.

## Automatic sustained instruments

The Workshop and the trombone preset builder now use the same harmonic and attack analysis. The Workshop finds the notes from the waveform and keeps a separate held and detached take at the same pitch. In the supplied 13.47 s exercise it found six regions. The longer sustained C5 replaced a clipped C5 at the beginning. Review showed a held C5 at 1.71 s and four short attacks at 8.43, 9.60, 10.80 and 11.99 s.

Using the RMS thresholds under **Trombone exercise** below, with 200 ms gates for the four detached notes, the rise times in milliseconds were as follows.

| Note | Recording | Preset | Automatic build | Recording end | Automatic end |
|---|---:|---:|---:|---:|---:|
| Held C5 | 120 | 120 | 140 | — | — |
| Detached C2 | 90 | 90 | 80 | 550 | 460 |
| Detached C3 | 50 | 50 | 40 | 600 | 420 |
| Detached C4 | 40 | 40 | 40 | 590 | 450 |
| Detached C5 | 50 | 60 | 50 | 530 | 460 |

The short attacks are within one 10 ms measurement window. The automatic releases end 70–180 ms earlier than the recording. The preset has eight additional sustained examples in lower registers. To improve a home build, leave space around each attack and record a few steady long tones at different pitches.

[Range check](tools/checkSustains.mjs) assembled five single-instrument exercises from 37 flute, clarinet, horn, oboe and tuba notes. All five family suggestions matched. 36 pitches agreed with the source labels. A high flute labeled C6 measured near 1084 Hz and the nearest key was C♯6. Check flagged pitches in review. The test rendered every semitone between the anchors in two articulations for these five instruments, the supplied trombone, violin and cello. All 486 renders were finite and audible by RMS. These are calibration checks. Realism on unfamiliar performances still needs listening tests.

### Bow and pluck

The [bow fitting tool](tools/fitBows.mjs) used [VSCO 2 CE solo violin](https://github.com/sgossner/VSCO-2-CE) and [Philharmonia cello](https://philharmonia.co.uk/resources/sound-samples/) performances. The presets include eight bowed and seven plucked violin notes, ten bowed and eight plucked cello notes. Pizzicato labels came from the source libraries. For mixed home recordings, mark the plucks during review.

On the calibration recordings, the suggested family was bowed for 10 of 10 violin, 10 of 13 cello and two of three electric guitar examples. The cello misses were E4, G2 and G3. Guitar listening references were johnnypanic’s [D](https://freesound.org/people/johnnypanic/sounds/30141/), [E](https://freesound.org/people/johnnypanic/sounds/30145/) and [high strings](https://freesound.org/people/johnnypanic/sounds/30146/). They are local tests only. Multiple simultaneous strings are difficult to identify. Compare the estimated guitar bow with the two measured string instruments in [Horsehair and Steel](examples/Horsehair-and-Steel.pluck.json). Missing playing styles are estimated from the available string response.

## Brass and reed motion

The [Bell and Reed score](examples/Bell-and-Reed.pluck.json) introduces French horn, trombone, tuba and oboe in that order. The four instruments then play together. Use the same volume for comparisons.

The old bank held the last of five spectral shapes after 720 ms. The new [calibration](tools/fitBoreMotion.mjs) measures the amplitude and phase of up to 36 harmonics every 10 ms. It uses eleven French horn and eight trombone forte notes from the Philharmonia bank, a high sustained C and four detached Cs from the supplied exercise. Removing the fitted harmonics leaves a short tongue and lip transient. We keep spectral peaks from its first 160 ms. Resonance, pressure, tonguing, articulation, pitch gestures, harmonic edits and room decay are still synthesized. Long tones traverse the settled part of the measured motion. This can sound repetitive on a very long tie.

For Workshop reeds and brass, the renderer derives harmonic motion from the dominant fitted take above 40% source detail. On the VSCO tuba, the strong B-flat take has much more energy in harmonics four through seven than the original main take. The oboe already had a stronger take. Dynamics now reach those takes before the extreme end of the range. Unmarked notes preserve the main reference.

### Trombone exercise

10 ms RMS windows on the mono fold, measured from the first window above 7.5% of that note’s maximum. Rise is time to the first window above 78%. End is the last window above 7.5%. These are calibration examples, including the actual notes used to build the model. They measure timing on those notes. They do not measure realism on unfamiliar material.

| Note | Recording rise | Previous rise | New rise | Recording end | New end |
| --- | ---: | ---: | ---: | ---: | ---: |
| C2 | 90 ms | 50 ms | 90 ms | 550 ms | 460 ms |
| C3 | 50 ms | 40 ms | 50 ms | 600 ms | 450 ms |
| C4 | 40 ms | 20 ms | 40 ms | 590 ms | 480 ms |
| C5 | 50 ms | 20 ms | 60 ms | 530 ms | 480 ms |

The isolated tests used a 200 ms written note with Staccato. The old tails ended after 110–120 ms. The held C5 reached 78% in 120 ms on the recording and the new model, compared with 20 ms previously. Peak windows occurred at 2.17 s, 2.16 s and 0.05 s respectively. The long reference and test notes have different durations. The remaining difference in short releases could include the recording room.

On the 22 held-out notes in [Sound check](#sound-check), the current version measured mean errors of 2.30 cents, 79 ms rise, 1.61 dB at 200 ms and .167 spectral distance. Speed change measured 2.57 cents, 134 ms, 1.82 dB and .181 respectively. The model had lower spectral distance on 12 of 22 notes. The higher oboe note worsened from .246 in the early study to .357, with a 745 ms rise error. More varied examples and blind listening are still needed. The earlier tables below describe the versions they originally tested.

## Plucked string scan

The four supplied performances are also the calibration set. Their WAVs stay outside the repository. The released presets include compact Fourier measurements that can reproduce their individual notes. No model training or online analysis is involved.

| Input | Pitches retained | What to listen for |
| --- | ---: | --- |
| `kayagum_actual.wav` | 13, F2–A4 | The strong fifth partial of F2 and the change from the lower strings to a round E3. |
| `actual_koto.wav` | 7, E3–E4 | Chords can suggest a common low subharmonic. The fitted performance contains overlapping strings. |
| `real_oud.wav` | 10, D2–D5 | The low D rings for several seconds. The upper two pitches are short and less certain. |
| `irish_harp.wav` | 21, D♯2–G5 | Four quick attacks per opening figure. Listen for the difference between the soft upper plucks and their estimated releases. |

**Kayagum diagnosis.** In the saved instrument, the low take was labeled 147.41 Hz and assigned to −4 semitones relative to C3. Measuring its decay gives 73.36 Hz and −10 semitones. On E3, the original itch scale emphasized about 497 Hz while the recording emphasized about 165 and 329 Hz. The older squared blend kept too much of the main string's third partial across a 23-semitone gap. The Workshop now follows the post-attack harmonic series, interpolates within the nearest recorded interval and changes the distribution of energy as transposed harmonics pass through the body’s strongest frequency bands.

**Two-note experiment.** Using only F2 and A4, compare the nine other notes shared by the recording and the exported scale. Normalize the magnitudes of the first twelve harmonics at 105, 220 and 360 ms. Average the cosine similarities across times and notes. Transferring the body envelope increased the mean from 0.655 to 0.840. This test measures harmonic balance, excluding phase, expressive timing, stereo position, background and listening preference. The automatic full map directly uses all 13 takes.

**Interpolation test.** Run `node tools/checkPluckedStrings.mjs`. Withhold each interior pitch. Use its reconstructed Fourier sound as a target. Compare shifting the lowest take by playback speed, the Workshop with just the two outer takes, and the Workshop with all the other takes. Sound check measures the mean cosine distance between spectral magnitudes at four times. Smaller values indicate closer matches. The measured targets share the same recording and separation method as the inputs, so this test cannot establish fidelity to an independent performance.

| Instrument | Held-out keys | Shift lowest | Two takes | All other takes |
| --- | ---: | ---: | ---: | ---: |
| Kayagum Zither | 11 | 0.602 | 0.252 | 0.171 |
| Koto | 5 | 0.309 | 0.215 | 0.312 |
| Oud | 8 | 0.599 | 0.527 | 0.382 |
| Irish Harp | 19 | 0.624 | 0.198 | 0.112 |

The koto result calls for isolated sustain recordings and a listening test. The model cannot uniquely separate two simultaneous strings sharing a partial. In the oud recording the low D lost 22.6 dB after 5.5 seconds relative to the initial attack window. With Humanize off, the measured tail lost 22.5 dB. This is a reconstruction of that specific decay. The long-note continuation beyond the last measurement is estimated.

**Regression checks.** Across 22 prior held-out wind and guitar notes, `node tools/checkWorkshop.mjs` with the new pluck detail setting measured mean absolute pitch error of 2.30 cents, rise error of 56 ms, tail error of 1.53 dB and spectral distance of 0.162. The playback-speed control measured 2.57 cents, 134 ms, 1.82 dB and 0.181 respectively. The legacy mix measured 0.143 spectral distance and 2.11 dB tail error. A high detail setting keeps more of the recorded texture and can also carry some of its peculiarities into other registers.

**Mallets and scrapes.** Both the Unruly and Virtuosity Percussion woodblocks were tested across keys. All 12 woodblocks and three claves suggested Mallets & hollow hits. On the Unruly high woodblock, medium strike, the early dominant peak moved from about 908 through 1,816 to 3,627 Hz across octave steps. On the isolated wooden frog scrape it moved from 703 through 1,406 to 2,818 Hz. The untransposed contact remains available via Fixed pitch.

**Playback and export.** Open [Four Strings at Dawn](examples/Four-Strings-at-Dawn.pluck.json) for a four-staff listening check. The rendered example measured about −23 LUFS and −7.7 dBTP before the final level adjustment. The browser export and local WAV matched byte for byte.

## Listening targets

The score uses additive synthesis. Only numerical observations and playing rules inform these changes. The downloaded performances stay under `output` and are excluded from the itch package.

## Electric amplification and grand piano

The short clipped chords and the more sustained electric line in a supplied stereo arrangement suggested two different playing tests. The mix also contains bright piano, a wind line and percussive attacks. The guitar gain, compressor settings and speaker response cannot be recovered uniquely from it. The two Villa presets are interpretations. The source music stays local.

Three [Matchless DC-30 reference takes](https://neural-dsp-publications.github.io/demo-page-2022/) provided isolated comparisons with a cabinet response. The **Reference** recordings were used. [Effectrode Tube Drive](https://www.effectrode.com/knowledge-base/tube-drive-sounds/) supplied examples of light breakup and a driven bridge pickup. The [PC-2A examples](https://www.effectrode.com/knowledge-base/pc-2a-sounds/) and [bass compression comparison](https://www.soundonsound.com/techniques/compression-made-easy-audio-files) helped check the contrast between pick attack and sustained level. Examples with a backing track were excluded from the spectral targets.

| Listening check | Energy-weighted center | Energy between 2.6 and 5.2 kHz relative to total |
| --- | --- | --- |
| Three amp reference excerpts | 595–791 Hz | −16 to −14 dB |
| Chord test, dry → Villa crunch | 351 → 724 Hz | −30 → −15 dB |
| Single-note test, dry → Villa lead | 488 → 755 Hz | −26 → −15 dB |

These are broad checks across different performances and registers. They use a mono sum at 48 kHz and a 4,096-point Hann window every 50 ms. The guitar tests use six-second phrases at 120 BPM, with humanization off. The chord phrase starts with B2, F♯3 and B3, followed by two short palm mutes. The lead starts on F♯3 and includes a bend and vibrato. A similar spectral center alone cannot establish that two timbres match.

The isolated [Salamander piano notes](https://github.com/Tonejs/audio/tree/master/salamander) remain the basis of the grand. The exposed ending suggested more emphasis on the bass fundamental and a gentler release. In a quiet F♯2 test the spectral center about 65 ms into the note moved from 154 to 130 Hz. The nearby window in the mix was about 119 Hz. These are spectral centers, distinct from the fundamental near 92 Hz. The new grand adds two low-level stereo returns to the lower modes of ordinary notes, and its default release changes from 460 to 1,280 ms. A saved patch keeps its release value. No room recording, cabinet impulse or song audio ships.

## Instrument Workshop

### Note length and paired plucks

The supplied Ovation instrument had a 1.09 s main fit, six extra takes, 99% source detail and eight one-shot pads. Switching the pads to Follow score preserves the fitted sound. A local test held the main pitch for 12 s and checked the tail near 11.9 s. Automatic tests also render the end of a 120 s hold and compare seeks with uninterrupted playback.

Two live attacks around 1.24 and 4.135 s and a separate earlier Pluck Up export had strong peaks near 165 and 263 Hz. With 8,192-sample analysis windows at 48 kHz, the upper peak relative to the lower one was −1.3 and +2.5 dB at 105 ms in the live pair. By 720 ms those ratios were −13.8 and −11.3 dB. The earlier export measured −7.6 then −1.8 dB. These are comparisons of separate performances.

Humanize now varies the initial contact and decay of custom plucks, and allows the upper string in a simultaneous pair to recede. In the local E3 / C4 demonstration at 30% Humanize the two ratios at 105 ms were about −2 and +0.4 dB. At 720 ms they were approximately −6.5 and −4.6 dB. The higher string still rings more strongly than in the live examples. Two gestures give limited evidence for other players and instruments. The personal recordings, instrument and demonstration stay outside the build.

### Plucked-string gestures

**Workshop vibrato.** The two slow and two fast guitar references in the table below have a settled attack before the pitch excursion. Their depths vary substantially. They guided the timing of the movement. The gentle setting is intentionally shallower. A single pluck cannot establish the exact motion of a particular player's hand or how their instrument radiates as it moves.

For a custom pluck, the worker separates harmonic energy from stationary peaks during reconstruction. A continuous fractional read follows the string tension. The lower and upper bands and the fixed body receive different gain changes as the gesture develops. The oscillator continuation uses the same pitch and body controls. The initial 70 ms of the first seven affected notes in the supplied Ovation arrangement matched the plain attacks. Tests check pitch excursion, body stability, repeatable seeks and variation across strings. Compare with Humanize off, and check the same passage with the user's setting. Adjacent semitones in a chord can still beat against one another.

The supplied guitar and flute score and its 48 kHz reference WAV each ran 65.729 s including repeats. In the reference, the strong components of two downward bends at 4.41 and 6.24 s stayed near 783 and 698 Hz. Only the oscillator layer followed the gesture. The Workshop source detail was 99%. With the same pitch curve applied to the moving Fourier peaks, the packaged WAV reaches 698 and 622 Hz respectively. This checks the requested two-semitone travel. The source's pinned resonances remain stationary.

The first F♯3 grace note shared its start with two other attacks. On simultaneous custom plucks a grace note can lead the chord by up to 67 ms, retaining the end of the written note. Hammer-ons and pull-offs enter the next take past the pick transient. The supplied score uses octave pull-offs at 30.39 s. Separate two-semitone tests cover both directions, with and without a preceding grace note.

### Extra recordings

Run `node tools/compareWorkshop.mjs` with the existing acoustic and nylon guitar recordings from `npm run references`. Each study uses a D3 main note, adds F♯2 and A3, and separately compares seven intermediate keys excluded from the fit. The measure is mean cosine similarity of square-root spectral magnitudes at 60, 140, 350 and 650 ms, with Humanize off and default plucked-string settings. A value of 1 means matching spectral shape at those instants.

| Instrument | Additional keys, main only → with takes | Intermediate keys, main only → with takes |
| --- | --- | --- |
| Acoustic guitar | 0.877 → 0.954 | 0.902 → 0.906 |
| Nylon guitar | 0.865 → 0.948 | 0.884 → 0.880 |

The clearest benefit was at the supplied pitches. Results between recordings varied, including a small decline on the nylon set. These cases informed the matching rules. Broader listening tests, different strings and different rooms remain open.

The local Four plucks study uses four contacts near 108 Hz from the supplied recording. The soft and aggressive assignments use relative attack energy. These were repeats of the same gesture, so the dynamic contrast is modest. The three-bar passage played in the extracted editor and exported to WAV, MP3 and MP4. Its 24-bit WAV measured −32.5 LUFS and −19.4 dBTP. User recordings, projects and renders stay outside the app and repository.

### Family detection

These are development checks on real sources. They test whether the analyzer chooses a useful starting family. A fitted frequency is a measurement of a peak or series in the selected window. It may differ from the perceived pitch or a manufacturer's nominal tuning. The examples below were used while tuning the detector, so their results cannot establish accuracy on new recordings.

| Family | Recordings checked | Observations |
| --- | --- | --- |
| Plucked strings | The supplied take, acoustic [AG-PT-set](https://zenodo.org/records/10159492) and electric [EG-IPT](https://zenodo.org/records/15205644), plus [hybrid picking](https://commons.wikimedia.org/wiki/File:Hybrid_picking_chitarra_-_guitar_hybrid_picking.webm) and [strumming](https://commons.wikimedia.org/wiki/File:Chitarra_esercizio_preparatorio_strumming_8.webm) videos | The first six 3 s windows starting 2.56 s apart in the personal recording gave about 108 Hz. The window at 2.2 s yielded 107.64 Hz despite the strong 216 Hz component. Four isolated guitar examples suggested plucks. The hybrid passage at 9 s gave about 110 Hz. In the strum at 3 s the analyzer inferred a 97 Hz series from a chord. Selecting one string is safer. |
| Hollow percussion | neverheardof.me's [Rhoda Thud](https://freesound.org/people/neverheardof.me/sounds/434522/) and [Rhoda Splish](https://freesound.org/people/neverheardof.me/sounds/434516/), RemyMarshal's [bucket side](https://freesound.org/people/RemyMarshal/sounds/861532/) and [rim](https://freesound.org/people/RemyMarshal/sounds/861531/), [RutgerMuller](https://freesound.org/people/RutgerMuller/sounds/103998/) and [Elandre01](https://freesound.org/people/Elandre01/sounds/594389/) knocks | Hollow suggested for all six. The tub thud has a low peak near 49 Hz and a short attack. The two bucket contacts emphasize peaks around 1.6 and 1.0 kHz. The [bucket video](https://bucketdrumming.net/) had a silent audio stream and was useful only for testing rejection. |
| Drumhead | Djembe strikes by [Ramon_Qfwfq](https://freesound.org/people/Ramon_Qfwfq/sounds/507878/) and [reflecs](https://freesound.org/people/reflecs/sounds/21904/), plus [Drums](https://commons.wikimedia.org/wiki/File:Drums.webm) and [Drumming](https://commons.wikimedia.org/wiki/File:Drumming.webm) | The isolated strikes gave 109 and 106 Hz and both suggested drumhead. The mixed videos emphasized noise or ringing metal and gave misleading starting families. [Circular membrane modes](https://www.speech.kth.se/publications/masterprojects/2006/AndreasWagner.pdf#page=12) inform the approximate split between head and shell. One hit cannot uniquely identify either. |
| Chimes and ringing metal | [Wind chime in Japan](https://commons.wikimedia.org/wiki/File:Wind_chime_in_Japan.ogv), [Windchimes](https://commons.wikimedia.org/wiki/File:Windchimes.ogg), [Koshi](https://commons.wikimedia.org/wiki/File:Windglockenspiel.Koshi.ogg), [rain drum video](https://madespecial.store/) and SignatureSoundsOrg [tongue drum A](https://freesound.org/people/SignatureSoundsOrg/sounds/868786/) and [B](https://freesound.org/people/SignatureSoundsOrg/sounds/868784/) | All suggested windchime. Looking for persistent high peaks separately from bass recovered a 5.43 kHz ring in the windy Japanese recording. The rain drum gave about 392 Hz and the tongue drums 524 and 417 Hz. Use drumhead instead for a shorter, damped version. |
| Friction | Wood scratches by [190042](https://freesound.org/people/190042/sounds/487579/) and [takeabeat](https://freesound.org/people/takeabeat/sounds/464126/), [CVLTIV8R scrape](https://freesound.org/people/CVLTIV8R/sounds/814238/) and [rainstick](https://commons.wikimedia.org/wiki/File:Rainstick.ogg) | All suggested scratch. Individual long sine packets sounded pitched. Using random-phase octave bands for the grain made the stroke more diffuse. A rainstick can sound like sustained friction. |
| Drops | [Water drops](https://commons.wikimedia.org/wiki/File:Water_drops_dripping.ogg), [a.lyssa224](https://freesound.org/people/a.lyssa224/sounds/755100/), [pbimal](https://freesound.org/people/pbimal/sounds/646702/) and [Digitalwerk](https://freesound.org/people/Digitalwerk/sounds/813589/) | The four windows suggested drops. Ringing pitches ranged from bass rumble to about 2 kHz. The lowest peaks are unreliable estimates of bubble size. |

The two local editable studies exercised staff playback and the three export formats from the extracted ZIP in a sandboxed iframe. **After the Rain** uses the personal pluck, four sizes and two strike hardnesses of a tub, and a rain drum. **Surface Studies** uses a djembe, a wood scratch and water drops. Stereo decoding at 48 kHz gave the following readings with the project meter. Both MP4s played at 1280 × 720.

| Study | WAV, MP3, MP4 integrated LUFS | Highest measured true peak |
| --- | --- | --- |
| After the Rain | −25.04, −25.04, −25.06 | −10.81 dBTP |
| Surface Studies | −28.30, −28.30, −28.37 | −11.76 dBTP |

The master applies attenuation only. These passages sit below its −23 LUFS ceiling. All original clips, local demo projects and renders stay outside the distributed app and Git. The first Workshop ZIP contained 73 files and measured 1,814,467 bytes compressed and 3,934,082 bytes extracted. The preceding extracted build was 3,868,003 bytes. No samples, neural models or media converters are shipped.

## How the personal touch model works

The local reference is a 51.321 s, mono, 24-bit PCM recording at 48 kHz. I marked 14 separated single-note attacks from about 2.74 to 34.63 seconds and six paired attacks from about 36.96 to 49.17 seconds. The last two chords have different pitches. They get a separate center before the two-note observations are pooled. Incidental noises between deliberate plucks are excluded. The source stays local.

- The strong component near 216 Hz spans 215.83–216.23 Hz in the selected single plucks. A weaker component is near 108 Hz. The model keeps only cents relative to the group median, so it never transposes a song to the reference tuning.
- The early 150 ms levels span roughly −36.6 to −16.2 dBFS. I capped the single-gesture deviation at ±3.5 dB before applying the staff amount. This keeps the quietest contact and the strongest pluck from dominating the mix.
- Each observation pairs early level with the 25 ms attack contrast, the relative power above approximately 586 Hz, and the relative pitch. An 8,192-sample FFT and interpolated peaks estimate these changes. The synthesizer adjusts velocity, contact level, attack time, spectral tilt and tuning together.
- For the dyads, a sliding 30 ms measurement at two prominent frequencies gives approximate offsets of +18, +4, −3, −12, −20 and −21 ms. Resonances and the short measurement window limit that precision. The model caps separation at 20 ms before scaling, keeps a shared hand gesture for simultaneous pitches and interpolates over larger chords. A specified strum or sweep has its own direction and timing.
- The gaps between unaccompanied plucks do not establish timing accuracy against a beat. Small whole-note timing offsets are generated separately. The current keyboard option uses independent key variation. Borrowing these guitar measurements for plucked bass, mandolin and ukulele is an approximation.
- `src/audio/touch-data.js` contains deviations only. A seeded blend of observations yields repeatable takes. The supplied audio remains out of the runtime and the itch ZIP. The paired and single-note observations are a small starting set from one player.

## What changed after comparing performances

The [EG-IPT electric guitar dataset](https://zenodo.org/records/15205644) supplies isolated direct-input performances. The [AG-PT-set acoustic guitar dataset](https://zenodo.org/records/10159492) supplies recordings for string 3 and string 4 at the bridge, over the soundhole and palm muted. The table uses the first 850 ms after an onset threshold for those acoustic files, which can include part of another attack. The last open-string register in each acoustic filename sets the comparison pitch. The remaining rows use an estimate from an early prominent partial. See [reproduction instructions](README.md#repeating-the-performance-analysis) for the precise file selection.

- Two electric muted notes cleared the −20 dB threshold for 140 and 210 ms. The chugs measure 150 and 170 ms. The dead-note rows use those same pitched takes as a contrast. The short dead-note references are the separate G and C sharp contacts below. The acoustic D-string window includes a later attack and its reported 860 ms span is not an isolated decay.
- Two snap pizzicatos lasted 250 and 240 ms. Reducing the decay rate moved both synthesized examples from about 190 ms to 240 ms. The early spectral balance still runs bright.
- The two staccato examples lasted 270 and 240 ms. The simulated notes last 270 and 260 ms at a written 550 ms. The shorter staccatissimo is a deliberate further reduction. Tenuto and let ring extend the same held-note comparison against the two ordinary plucks.
- Both tremolo examples have repeated energy peaks around 0.1 s apart. The engine repeats at about ten picks per second. Measured tremolo and trill tails still last a little longer than the two-second examples.
- The two bowed references and the two magnetic swells were still sounding after the initial pluck model died out. Freezing the modal weights after the transient and increasing the attack time sustains the tone. The current result lacks the continuous spectral movement of a real bow.
- The two natural harmonics range from a long ring to a very short catch. The short example motivated a separate attempted harmonic. These files do not establish that the player intended a failed harmonic.
- On both acoustic strings the bridge example is brighter than the soundhole example. The model reproduces that direction. The third string still has too much fundamental. Neck picking uses the soundhole example as a nearby comparison.

## Gesture comparisons

These pairs compare playing mechanics. The spacing figures are synthesis settings. The lessons do not provide isolated measured stems for those timings. The numerical table below marks related recordings as proxies when the motion or instrument differs. In particular, neither two chord demonstrations nor a pair of muted notes establishes a full acoustic match for a technique.

| Gesture | First comparison | Second comparison | What the model does |
|---|---|---|---|
| Downpick, uppick, alternate | [Stroke transitions](https://www.guitarworld.com/lessons/guitar-strength-ins-and-outs-supersonic-alternate-picking) | [Paul Gilbert patterns](https://www.guitarworld.com/lessons/intense-rock-picking-a-brief-look-at-paul-gilberts-alternate-picking-technique) | Distinct attack weights and tilt. Alternate once per onset, keeping chord voices together. |
| Down and up strum | [Five rhythm patterns](https://www.guitarworld.com/lessons/beginner-lessons/5-essential-strumming-patterns-for-acoustic-guitar) | [Acoustic patterns](https://www.guitarworld.com/acoustic-nation/acoustic-guitar-strumming-patterns) | Spread simultaneous pitches low to high at 14 ms per string or high to low at 11 ms. Shorten at high tempos. |
| Sweep in each direction and open arpeggio | [Seventh chord sweeps](https://www.guitarworld.com/lessons/sweep-picking-seventh-arpeggios) | [Sweep exercises](https://www.premierguitar.com/lessons/shred/get-started-with-sweep-picking) | Sweep in 94 ms steps and release each previous pitch. Space a ringing arpeggio by 135 ms. |
| Double stop | [Interval exercises](https://www.guitarworld.com/lessons/improve-your-double-stops) | [Melodic pairs](https://www.guitarworld.com/lessons/artist-lessons/how-to-use-doublestops-in-a-melody-or-solo) | Use the written simultaneous pitches or add a fifth to one note. The personal take provides six measured examples of finger timing. |
| Chunk and choke | [Ukulele backbeat](https://ukulelemagazine.com/lessons/strumming-lesson-chuck-and-chunk-the-backbeat) | [Four strumming styles](https://ukulelemagazine.com/lessons/strummers-paradise-a-quartet-of-ukulele-strumming-styles-to-add-to-your-repertoire) | The chunk is a 58 ms percussive contact. A choke allows the pitched chord to speak for about 100 ms first. |
| Muted chords and short strokes | [Staccato downstrokes](https://www.guitarworld.com/acoustic-nation/acoustic-nation-lesson-sunday-strum-episode-11staccato-downstrokes) | [Damping exercises](https://www.ukuleleclub.org.uk/uploads/2/1/6/1/21610956/dampening_technique.pdf) | Separate a short pitched stop from a nearly pitchless dead note. |
| Rake | [Guitar technique examples](https://upload.wikimedia.org/wikipedia/commons/7/74/Guitar.pdf#page=57) | [Blues bend exercises](https://texasbluesalley.com/assets/pdfs/Bending-Exercises.pdf#page=8) | Three brief muted contacts precede the main note by up to 83 ms. Reverse rake starts on higher strings. |
| Pick slide and scrape | [Wound string contact](https://www.sweetwater.com/insync/pick-scrape/) | [Pick scrapes](https://www.guitarscholar.co.uk/lessons/pick-scrapes.php) | Falling inharmonic bursts model friction. The card scratches in the table only approximate this texture. |
| Pinch harmonic | [Pick contact](https://www.guitarworld.com/lessons/techniques/pinch-harmonics) | [Pinch introduction](https://www.guitartricks.com/tutorial/1722) | Preserve a little string tone while highlighting multiples of the fourth partial. The two artificial harmonics below are proxies. |
| Bend and release | [Silent bend and release](https://www.youtube.com/watch?v=LOKmp6Hq6-g) | [TAB bend guide](https://mos.musicradar.com/images/Tutorial%20images/Useful%20Tab/musicradar-guitar-tab-guide.pdf#page=1) | Join the rise and return in one continuous phase curve. The upward and downward segments have two individual measured examples each. |

## Additional listening checks

The original ensemble study collected 172 MP3 files. One high tom file was silent. The other 171 yielded measurements. The later drum pass below replaces the original percussion models. Recordings are development inputs only. The original manifest generator is [ensembleRefs.mjs](tools/ensembleRefs.mjs).

- **Muted contacts** — The [downstroke](https://freesound.org/people/SpeedY/sounds/8594/) and [upstroke](https://freesound.org/people/SpeedY/sounds/8595/) lasted 100 and 110 ms above the relative threshold. A second pair, [G](https://freesound.org/people/guitarmaster/sounds/56128/) and [C sharp](https://freesound.org/people/guitarmaster/sounds/56114/), lasted 20 and 25 ms. The fitted dead note loses most string energy immediately, then lets lower body modes decay. It is still shorter than the two electric examples in the table. The first group uses 5 ms RMS frames, with the duration measured between the first and last frames reaching 10% of the maximum.
- **String calibration** — A short-time Fourier transform measures three frequency bands across the attack and decay. Each of the four reference pairs contributes one set of average curves. G and C sharp inform the short stop, the downstroke and upstroke inform the muted brush, and the two acoustic and two electric palm-muted notes inform the pitched stops. These are calibration examples. Bass, mandolin, ukulele and Workshop instruments share the pressure model while keeping their own attacks and modes. Rake timing and the stronger last crossing are playing choices. No isolated rake recordings were fitted.
- **Grouped attacks** — Compare [three recorded sweep exercises](https://www.fundamental-changes.com/sweep-picking-guitar-technique-part-1/), [rhythm strumming](https://commons.wikimedia.org/wiki/File:Chitarra_esercizio_preparatorio_strumming_8.webm) and [hybrid picking](https://commons.wikimedia.org/wiki/File:Hybrid_picking_chitarra_-_guitar_hybrid_picking.webm). The lesson includes count-ins and several tempos. The 94 ms spacing is a performance choice. The sweep gate uses 84% of each gap followed by a short release. Only the final string continues. Chord previews reverse pitch order for upstrokes. A rake leads into one target with three independently muted neighboring pitches from the selected patch.
- **Other listening references** — [Pick slide](https://freesound.org/people/sleep/sounds/1405/) and [slide up](https://freesound.org/people/sleep/sounds/1406/) informed the scrape. [Prepared piano](https://freesound.org/people/Escarielle/sounds/394059/), [a second preparation](https://freesound.org/people/clemza/sounds/412327/), [muted piano](https://freesound.org/people/tur.kis/sounds/680318/) and [muted key](https://freesound.org/people/CAT-FOX_ALEX/sounds/868357/) include different actions and rooms. They do not isolate each material.
- **Ensemble** — The [Philharmonia samples](https://philharmonia.co.uk/resources/sound-samples/) supply measured attacks, release estimates, noise and five spectra of up to 36 harmonics per normal note. The synthesizer interpolates across pitches and available dynamics. Room reflections, fingering colors, mutes and preparations are approximations.
- **Dynamics** — Four repeated quarter notes on MIDI 60 at 120 BPM, Humanize off, pre-monitor live playback measured over two seconds. The f to fff change previously measured about 0.02 LU on acoustic guitar. It now measures about 3.83 LU on guitar and 4.52 LU on grand piano. Calibration attenuates each bank before the existing meter. Very dense or heavily boosted passages may still hit the safety limits.

## Ridged scrapes

A 3.898-second stereo frog güiro recording contains six strokes. In the first three seconds, five separate strokes accumulated 365 ms above the original activity threshold. A resonance around 1.4 kHz made that window look like a chime. Individual strokes were short enough to trigger the drops rule. The analyzer now looks for multiple closely spaced impacts with deep valleys, a shared resonant band and a short tail. It also checks how much energy those groups explain and tests for stable breath harmonics first.

All six separate trims suggested Scratch & brush. The default window did too, on both channels individually and mixed, with cleanup at 0, 55 and 100. The suggested first selection ran from 64 to 308 ms. Four strong contacts were 21, 19 and 19 ms apart. The root remains uncertain. In playback the measured contacts drive the oscillators and replace diffuse brush grain. A held stroke extrapolates the last spacing. Very short runs, overlapping strokes and noisy rooms need more examples.

Comparing the same 24 reference windows before and after this change showed no family changes. The three wind chimes and the rain drum retained the chime suggestion. One tongue-drum example already suggested Wind in the preceding build and still needs investigation. The 166-note wind and brass comparison retained all previous results. The original recording and personal instrument stay out of the release.

## Sound check

The [Four Breaths score](examples/Four-Breaths.pluck.json) plays piccolo, oboe, trumpet and tuba separately for two bars each before combining them. The four presets use the fitted [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e) performances from the Workshop study. Each has a low, middle and high note. Oboe adds a stronger take, trumpet a softer one. The new score contains only built-in IDs and settings. The full 108-note browser export matched the prior custom-instrument WAV byte for byte at 48 kHz and 24 bits. Its integrated level was −30.73 LUFS with a −17.71 dBTP peak. The four presets share family techniques. Register breaks, alternate fingerings and extended techniques still need instrument-specific recordings.

[The diagnostic](tools/checkWorkshop.mjs) tested 22 pitches omitted from the fits. It used two VSCO examples per built-in and seven intermediate notes per guitar. The names below use the library's octave numbering. The guitar and nylon tests used main MIDI 50, low 42 and high 57, then played 44, 45, 47, 49, 52, 54 and 55. The references do not specify the player's string choice. Example pitch and family are known or detected. These are same-library checks of interpolation, with the test note providing gate duration. They cannot establish generalization to unfamiliar instruments, rooms or players.

| Instrument | First test file | Second test file | Spectrum gap, modeled / speed change, in order |
| --- | --- | --- | --- |
| Piccolo | `piccolo_C5_sustain1.wav` | `piccolo_C6_sustain1.wav` | .086 / .118 and .348 / .241 |
| Oboe | `Oboe_Sus_D3_v1_Main.wav` | `Oboe_Sus_F4_v1_Main.wav` | .276 / .443 and .246 / .307 |
| Trumpet | `Sum_SHTrumpet_sus_C3_v3_rr1.wav` | `Sum_SHTrumpet_sus_F4_v3_rr1.wav` | .093 / .145 and .130 / .443 |
| Tuba | `Tuba3_sus_F1_v1_rr1_Mid.wav` | `Tuba3_sus_D2_v1_rr1_Mid.wav` | .023 / .075 and .121 / .186 |

| Mean absolute difference from the cleaned test take | Instrument | Plain speed change of cleaned main take |
| --- | ---: | ---: |
| Estimated pitch | 3.31 cents | 3.49 cents |
| Rise from 10% to 80% of maximum 5 ms RMS | 57 ms | 134 ms |
| Level in the 180–220 ms window relative to peak | 2.10 dB | 1.82 dB |
| Mean spectral cosine distance | .144 | .181 |

The spectrum measure compares the magnitudes of the first 1,500 non-DC bins of a 4,096-sample Hann transform at 3%, 15%, 38% and 72% of the audible span. Lower means closer. The model had a smaller gap on 16 of 22 notes. The simple speed change won on the upper piccolo test and had lower average level error at 200 ms. A late swell can lengthen rise time substantially. The 200 ms reading samples just one point in the decay. Loudness matching uses the integrated meter with a common true-peak ceiling of −20 dBTP for comparisons. Blind A/B randomizes the choices locally. No listener study has been run.

## Workshop wind recordings

The study uses 107 [Philharmonia](https://philharmonia.co.uk/resources/sound-samples/) notes plus 59 sustained [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE) notes from version `4403009`. The original audio stays in the local development folder. The four built-in Workshop instruments include their portable measurements. The Workshop derives each instrument’s tonal data from its own recordings. Tonguing, articulation and playing controls share the existing wind engine.

The [comparison](tools/compareWorkshopWinds.mjs) builds each instrument from the middle take, then adds the low and high takes in the same dynamic group. It holds out the other pitches in that group. The table reports mean cosine similarity between the recorded and generated harmonic amplitudes over the first 18 harmonics, measured at four times from 230 to 620 ms. A score near 1 means similar relative harmonic energy. It does not measure pitch accuracy, the initial attack, room sound, musical phrasing or perceived realism. The comparisons use the detected pitch and the intended family. These recordings informed the design, so they do not constitute an independent test of the classifier.

| Instrument | Source notes | Correct family suggestions | Held-out notes | One take | Three takes |
| --- | ---: | ---: | ---: | ---: | ---: |
| Piccolo | 5 | 5 | 2 | .989 | .992 |
| Flute | 20 | 13 | 7 | .896 | .935 |
| Clarinet | 33 | 29 | 8 | .868 | .890 |
| Oboe | 18 | 14 | 6 | .839 | .851 |
| Trumpet | 20 | 11 | 7 | .969 | .969 |
| French horn | 31 | 28 | 8 | .856 | .924 |
| Trombone | 23 | 22 | 5 | .879 | .897 |
| Tuba | 16 | 15 | 6 | .885 | .913 |

All 272 semitones across the eight test ranges rendered with finite, audible sustain. Automatic family suggestions matched 137 of 166 recordings. Nearest semitone agreed with 144 file labels. Five clarinet and two flute takes differed by one semitone. Fifteen trombone takes measured an octave lower than their labels. In each, the raw waveform correlated more strongly at the estimated period than the labeled one. One of those comparisons was weak at both periods. Pitch labels and estimates both warrant checking. Users can select a family and remap the root key.

## Winds, reeds and brass

[Wind calibration](tools/fitWind.mjs) uses 107 sustained [Philharmonia notes](https://philharmonia.co.uk/resources/sound-samples/) from the existing ensemble set. The set contains 20 flute, 33 clarinet, 31 French horn and 23 trombone notes. The analysis separates the energy around each harmonic from its center, then estimates fine pitch motion from phase differences and short-term pressure from changes in level. These are measurements of recorded sound. They cannot recover a player's actual breath pressure or fingering.

The listening check uses a low D jet after a breathy C5. The [Flutecolors jet whistle](https://www.flutecolors.com/techniques/jetwhistle/) suggested an initial resonance around 1.8 kHz followed by a wider peak near 2.6 kHz and a rapid fall. The model approximates this with a changing set of resonances. [Wind tones](https://www.flutecolors.com/techniques/wind-tones/), [whistle tones](https://www.flutecolors.com/techniques/whistle-tones/) and [flutter tongue](https://www.flutecolors.com/techniques/flatterzunge/) were additional listening references. The [tongue ram](https://www.flutecolors.com/techniques/tongue-stopram/) assumes a C-foot concert flute.

For a 4,096-point Hann window centered 500 ms into the default breathy note at velocity 0.85 and Humanize off, the fraction of power above 6 kHz fell from 17.7% to below 0.1% on flute C5. The other three examples also fell below 0.1% at that point. This checks the unwanted high-frequency layer in these particular examples. It does not measure overall realism. The stopped bell, valve and pad attacks, multiphonic intervals, reed slap and alternate fingerings still need independent player comparisons.

## Drum kit listening and measurement

[Audizer’s CC0 acoustic packs](https://audizer.com/free-drum-kits/acoustic/) provide the references. Studio acoustic uses Big Rusty. Vintage rhythm uses Gogodze Seventies with cymbals from Virtuosity Jazz. Digital punch uses Unruly. All three share selected Virtuosity percussion and Swirly Brushes articulations. See [the exact mapping](tools/drumReferences.mjs). The model synthesizes a new stereo field and high-frequency texture. It removes the periodic burst generator and preserves each instrument’s measured shape through the release.

The Studio acoustic comparison played closed, open and pedal hats, crash, ride, ride bell, kick, snare, side stick, three toms, cowbell and tambourine in that order. In mono MP3 renders of the same phrase, the fraction of power above 5 kHz fell by roughly 32 dB for the kick and 28–36 dB for the toms. The check summed 15 overlapping 2,048-sample Hann spectra per attack with a 512-sample hop. The ride and crash retain bright upper partials.

Run [compareDrums](tools/compareDrums.mjs) to compare attack spectra and the change in level after each strike. With Humanize off, the median absolute tail-level error was under 1 dB per bank in the measured windows. This comparison uses the fitting recordings. New performers, beater choices, tuning changes and damper settings still need independent listening checks.

## Measurements

Each cell gives **recording / model**. The duration runs from the first 10 ms RMS window within 20 dB of the maximum to the end of the last such window. Levels are relative to the peak RMS window. The centroid is energy weighted below 12.5 kHz in the first 4,096-sample Hann frame. A different pitch, instrument, pickup, held duration or articulation can change all three numbers. The strongest early partial only approximates pitch. An octave error is possible. These comparisons diagnose differences. They do not establish perceptual equivalence.

<!-- measurements -->

| Setting | Take | Basis | MIDI | Gate (s) | Duration (ms) | Level at 150 ms (dB) | Early centroid (Hz) |
|---|---|---|---:|---:|---:|---:|---:|
| Normal | ordinario_12-32_1s | same family | 79 | 2 | 1440 / 1250 | -3 / -4 | 824 / 958 |
| Normal | ordinario_08-36_5s | same family | 63 | 2 | 3480 / 2050 | -2 / -2 | 333 / 784 |
| Tight palm mute · chug | muted_48-28_1s | same family | 77 | 1 | 140 / 150 | -24 / -22 | 783 / 722 |
| Tight palm mute · chug | muted_47-16_2s | same family | 66 | 1 | 210 / 170 | -14 / -16 | 557 / 475 |
| Dead note | muted_48-28_1s | same family | 77 | 1 | 140 / 20 | -24 / -96 | 783 / 1131 |
| Dead note | muted_47-16_2s | same family | 66 | 1 | 210 / 30 | -14 / -91 | 557 / 1131 |
| Staccato | staccato_29-30_2s | same family | 73 | 0.55 | 270 / 270 | -4 / -3 | 657 / 1109 |
| Staccato | staccato_30-42_1s | same family | 82 | 0.55 | 240 / 260 | -3 / -7 | 1059 / 1420 |
| Snap pizzicato | snap-pizz_83-51_2s | same family | 81 | 1 | 250 / 240 | -8 / -13 | 901 / 1475 |
| Snap pizzicato | snap-pizz_83-16_2s | same family | 82 | 1 | 240 / 240 | -15 / -13 | 1140 / 1559 |
| Natural harmonic · octave | nat-harmonic_27-04_4s | same family | 57 | 2 | 2270 / 1420 | -4 / -2 | 456 / 493 |
| Natural harmonic · octave | nat-harmonic_27-15_4s | same family | 51 | 2 | 70 / 2000 | -37 / -4 | 362 / 342 |
| Attempted harmonic · soft catch | nat-harmonic_27-04_4s | short catch proxy | 69 | 0.4 | 2270 / 90 | -4 / -53 | 456 / 929 |
| Attempted harmonic · soft catch | nat-harmonic_27-15_4s | short catch proxy | 63 | 0.4 | 70 / 90 | -37 / -55 | 362 / 657 |
| Artificial harmonic · fifth above octave | art-harmonic_48-04_1s | same family | 59 | 2 | 770 / 440 | -6 / -5 | 738 / 881 |
| Artificial harmonic · fifth above octave | art-harmonic_43-02_6s | same family | 40 | 2 | 1410 / 2100 | -9 / -2 | 262 / 285 |
| Pinch harmonic | art-harmonic_48-04_1s | partial selection proxy | 54 | 2 | 770 / 460 | -6 / -11 | 738 / 930 |
| Pinch harmonic | art-harmonic_43-02_6s | partial selection proxy | 40 | 2 | 1410 / 1270 | -9 / -3 | 262 / 346 |
| Chunk · percussive chop | palmstrike-strings_174-04 | impact proxy | 52 | 0.4 | 900 / 70 | -14 / -100 | 352 / 442 |
| Chunk · percussive chop | palmstrike-strings_174-06 | impact proxy | 64 | 0.4 | 40 / 70 | -26 / -100 | 225 / 707 |
| Chord mute · quick stop | palmstrike-body_177-08 | stop proxy | 40 | 0.6 | 220 / 110 | -14 / -75 | 141 / 352 |
| Chord mute · quick stop | palmstrike-strings_174-06 | stop proxy | 64 | 0.6 | 40 / 110 | -26 / -74 | 225 / 826 |
| Pick slide / scrape | scratch-card_171-64 | friction proxy | 67 | 0.5 | 690 / 500 | 0 / -9 | 470 / 2686 |
| Pick slide / scrape | scratch-card_171-28 | friction proxy | 54 | 0.5 | 140 / 510 | -21 / -6 | 1199 / 1072 |
| Behind the nut | behind-nut_165-10 | same family | 61 | 0.8 | 220 / 230 | -17 / -18 | 628 / 2091 |
| Behind the nut | behind-nut_165-16 | same family | 64 | 0.8 | 520 / 320 | -10 / -11 | 1081 / 2950 |
| Bowed attack | arco_189-04_6s | same family | 52 | 5 | 8590 / 5110 | -16 / -13 | 352 / 348 |
| Bowed attack | arco_189-34_6s | same family | 56 | 5 | 7500 / 5100 | -15 / -14 | 290 / 442 |
| Sustained magnetic swell | ebow_207-12_5s | same family | 49 | 5 | 7710 / 5140 | -13 / -14 | 147 / 281 |
| Sustained magnetic swell | ebow_208-20_4s | same family | 60 | 5 | 4910 / 5100 | -18 / -13 | 250 / 400 |
| Tremolo picking | tremolo_12-06_1s | same family | 78 | 2 | 2020 / 2120 | -10 / -8 | 784 / 842 |
| Tremolo picking | tremolo_10-18_3s | same family | 75 | 2 | 2060 / 2160 | -6 / -2 | 605 / 729 |
| Trill · Semitone | trill-minor_103-06_4s | same family | 64 | 2 | 1940 / 2150 | -1 / -3 | 353 / 826 |
| Trill · Semitone | trill-minor_101-18_6s | same family | 49 | 2 | 1970 / 2130 | -3 / -6 | 189 / 335 |
| Hammer-on | hammer-on_11-10_2s | same family | 72 | 0.75 | 720 / 840 | -1 / -3 | 577 / 1057 |
| Hammer-on | hammer-on_07-62_6s | same family | 49 | 0.75 | 690 / 830 | -1 / -5 | 207 / 335 |
| Pull-off | pull-off_11-76_2s | same family | 73 | 0.9 | 920 / 1020 | -3 / -3 | 592 / 1109 |
| Pull-off | pull-off_08-64_5s | same family | 56 | 0.9 | 960 / 990 | -1 / -3 | 255 / 582 |
| Bend up | bend-up-wholetone_120-06_2s | same family | 68 | 0.85 | 760 / 960 | -4 / -2 | 572 / 782 |
| Bend up | bend-up-wholetone_114-14_3s | same family | 68 | 0.85 | 830 / 960 | -4 / -2 | 464 / 782 |
| Bend down · release · Semitone | bend-down-halftone_153-14_5s | same family | 56 | 1.3 | 1510 / 1370 | -2 / -2 | 322 / 582 |
| Bend down · release · Semitone | bend-down-halftone_152-02_6s | same family | 58 | 1.3 | 1200 / 1360 | -2 / -4 | 241 / 654 |
| Bend and release | bend-up-wholetone_120-06_2s | upward segment only | 68 | 1 | 760 / 1090 | -4 / -2 | 572 / 782 |
| Bend and release | bend-up-wholetone_114-14_3s | upward segment only | 68 | 1 | 830 / 1090 | -4 / -2 | 464 / 782 |
| Vibrato · gentle | vibrato-slow_65-20_2s | same family | 70 | 2 | 1540 / 1770 | -3 / -2 | 601 / 877 |
| Vibrato · gentle | vibrato-slow_61-28_6s | same family | 54 | 2 | 2480 / 2010 | -2 / -7 | 239 / 528 |
| Vibrato · wide shake | vibrato-fast_102-28_2s | modulation proxy | 74 | 1.25 | 640 / 1260 | -3 / -3 | 617 / 728 |
| Vibrato · wide shake | vibrato-fast_98-24_6s | modulation proxy | 52 | 1.25 | 1810 / 1290 | -3 / -5 | 210 / 430 |
| Slide up | slide-wholetone_64-50_3s | interval comparison | 73 | 0.8 | 810 / 920 | -5 / -3 | 577 / 1109 |
| Slide up | slide-wholetone_66-34_1s | interval comparison | 81 | 0.8 | 770 / 750 | -2 / -7 | 885 / 1343 |
| Slide down · Semitone | slide-halftone_44-34_5s | interval comparison | 63 | 0.8 | 740 / 930 | -2 / -2 | 317 / 784 |
| Slide down · Semitone | slide-halftone_48-68_1s | interval comparison | 74 | 0.8 | 750 / 880 | -2 / -3 | 798 / 724 |
| Slide up · Fifth | glissando_28-40_3s | same family | 75 | 0.4 | 350 / 530 | -4 / -3 | 657 / 779 |
| Slide up · Fifth | glissando_27-32_4s | same family | 66 | 0.4 | 400 / 520 | -3 / -3 | 434 / 913 |
| Bottleneck glide · Octave | bottleneck-slow_180-02 | same family | 54 | 3 | 3350 / 2260 | -6 / -6 | 302 / 282 |
| Bottleneck glide · Octave | bottleneck-slow_180-04 | same family | 52 | 3 | 2730 / 1620 | -1 / -9 | 185 / 214 |
| Light palm mute · warm | class5_palmmute_string3_G3 | same family | 55 | 0.9 | 190 / 310 | -17 / -10 | 295 / 199 |
| Light palm mute · warm | class5_palmmute_string4_D3 | same family | 50 | 0.9 | 860 / 340 | -13 / -8 | 192 / 196 |
| Tight palm mute · chug | class5_palmmute_string3_G3 | duration contrast | 55 | 0.9 | 190 / 170 | -17 / -15 | 295 / 199 |
| Tight palm mute · chug | class5_palmmute_string4_D3 | duration contrast | 50 | 0.9 | 860 / 170 | -13 / -15 | 192 / 196 |
| Pick near bridge | class6_bridgepick_string3_G3 | same family | 55 | 1 | 860 / 1050 | -2 / -5 | 829 / 455 |
| Pick near bridge | class6_bridgepick_string4_D3 | same family | 50 | 1 | 860 / 1080 | -2 / -3 | 585 / 727 |
| Pick over neck | class7_soundholepick_string3_G3 | contact position proxy | 55 | 1 | 860 / 1030 | -2 / -6 | 362 / 206 |
| Pick over neck | class7_soundholepick_string4_D3 | contact position proxy | 50 | 1 | 860 / 1130 | -3 / -1 | 256 / 265 |
