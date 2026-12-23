# Pluck Up development checklist

Maintain this file with the code. Check a line and strike it through when its stated behavior ships. If only one use case works, keep the remaining case open on a separate line. Each new sound needs a short editable test passage, a live and exported render, comparisons against two named performances, a loudness check and a note on limits in [Technique comparisons](Technique-comparisons.md).

Start with [custom instruments](#custom-instruments-and-soundboards), [performance](#performance-and-expression), [instrument techniques](#instrument-techniques), [score editing](#score-editing-and-playback) or the [instrument index](#instrument-index). Prioritize audible performance and editing. Print layout can wait.

## Custom instruments and soundboards

Follow [From a three-second sound to a playable instrument](Custom-instruments.md) for the product flow, acoustic assumptions, architecture, reference measurements and size budgets. The work below is planned unless checked. Keep the entire sound-creation workflow local and free of AI models.

### Workshop priorities

- [x] ~~Transpose the recorded strike on Mallets & hollow hits and Scratch & brush. Test fixed pitch independently from one-shot playback and verify octave shifts on woodblocks.~~
- [x] ~~Scan one file for plucked notes. Review pitches, hear original and built sounds, keep two or up to 24, and mark estimated tails. Check overlap on harp arpeggios and koto.~~
- [x] ~~Track harmonics after noisy attacks, follow a long pluck past the dense capture and compare withheld keys across four plucked instruments. Ship the four presets and an editable example.~~
- [x] ~~Report confidence separately for pitch, attack, natural release and register coverage. Suggest a specific missing recording and retain a held-out test take when enough pitches are available.~~ [Recording guide and listening results](Technique-comparisons.md#recording-guide)
- [x] ~~Keep one pick attack on notes between measured strings and bring the other resonances in by 100 ms. Blend the first 100 ms of harmonic energy between neighboring takes of the same articulation for wind, reed, brass and bow.~~
- [x] ~~Find a softer pluck under a ringing string, reduce earlier partials, recover shared harmonics when supported by new overtones and measure the incoming strike separately. Label separated notes and estimated tails in the Workshop. Rebuild the plucked presets.~~
- [x] ~~Recognize a near-unison string pair as one course when several harmonics show the same tuning split and the predicted beats. Keep the pair together during transposition and extended notes. Save the measurements and update the oud preset.~~
- [x] ~~Extract two or three simultaneous plucks with independent harmonic evidence. Test adjacent keys, a fifth, a triad and a doubled string alongside a separate note. Prefer a clear solo recording of the same key.~~
- [ ] Handle harder cases including octave courses, weak or missing fundamentals, very short chords and dense strums. Distinguish a deliberately damped ending from a cut. Preserve subtle differences in pick position and pressure when the closest recordings use different attacks.
- [ ] Learn bow changes, contact, pressure, bridge position, bow noise and vibrato from sustained phrases. Test violin, viola, cello and double bass on new players, pitches and articulations.
- [x] ~~Scan a recording for held and detached notes on wind, reed, brass and bowed strings. Save distinct articulations at the same pitch and let users correct the suggestions.~~
- [ ] Improve separation of slurs, rapid repeated tonguing, register changes, overblowing, valves and natural releases. Verify against unseen notes and held-out dynamics. Test ambiguous cello and brass, sharp high flutes and repeated notes of different lengths.
- [ ] Compare reconstructions with independent performances on the same instrument at matched loudness. Report the weakest notes and listening results alongside spectral measures.

1. **Multiple recordings of an instrument**
   - [x] ~~Keep one recording sufficient. Offer optional low, high, soft, aggressive, muted and second normal takes. Allow new files and separate trims of one long file.~~
   - [x] ~~Offer single and multiple recording paths on entry. Begin with Main take, queue files for assignment, infer small pitch intervals and keep keyboard corrections optional.~~
   - [x] ~~Make new pads follow the score, preserve older one-shots, offer a board-wide switch and compare short and long root notes. Sustain measured modes beyond the trim without repeating the attack. Test short releases, long holds and seeking in six families.~~
   - [x] ~~Vary the attack and decay of paired custom plucks with Humanize, including the Fourier detail. Compare against two live Ovation plucks.~~
   - [x] ~~Preview staff notes at score tempo. Move the reconstructed string peaks during bends, slides and vibrato. Reduce repeated attacks on hammer-ons and pull-offs, and give grace plucks space in chords. Verify pitch travel against a saved song and its WAV.~~
   - [x] ~~Separate the string and stationary body during custom vibrato, preserve pick attacks, vary tension across a chord and check gentle and wide motion at high source detail.~~
   - [ ] Validate the extended decay against held toy piano, guitar and struck metal recordings. Measure string balance across players, intervals, dynamics and larger chords.
   - [x] ~~Check and correct the played note, compare Main only and With takes, replace or remove examples without rebuilding the soundboard.~~
   - [x] ~~Blend partial strength, phase, loss, attack and Fourier detail at note onset from pitch, dynamics, mute and seeded Humanize. Share the response across preview, tone field, playback and exports.~~
   - [x] ~~Validate versioned reference sets, support earlier projects and portable boards, test rollback, sharing, undo and repeatable seeks across all six families.~~
   - [x] ~~Show the takes supporting each resonance and flag mixed or missing evidence. Show matching harmonic orders for blown instruments. Pin a main resonance or make it follow pitch on the six other families. Validate edits and preserve them through import, undo and export.~~
   - [x] ~~Flag duplicated takes, unclear direction, missing steady breath and overlapping test windows. Check fourteen intermediate notes on steel and nylon guitar.~~
   - [ ] Measure pairs on known adjacent strings at the same pitch, then check the transition across a string change. Improve the level 200 ms after plucking and repeat with a second player. Test quiet and forceful winds on both sides of a register break, especially the high piccolo.
   - [ ] Add guided microphone recording and auto-split repeating notes. Fit soft and hard performances at multiple registers, estimate variation from more than two takes and model differences between object sizes.
2. **Interchangeable components**
   - [x] ~~Recognize short runs of ridged contacts inside Scratch & brush. Isolate one stroke, save its timing and relative force, and excite measured resonances without a continuous noise layer. Check the six frog güiro strokes, chimes, drums, drops, voices and sustained winds.~~
   - [ ] Check different güiros, scrapers and speeds, overlapping strokes, noisy rooms and quiet strokes. Fit acceleration on extended strokes and distinguish struck tongue drums from steady flute tones.
   - [ ] Compare a pen tap with a pen drag and a zipper. Separate pitched resonance from moving contact speed, tooth spacing, pressure and roughness. Compare isolated droplets, rain and ringing chimes with a common resonator and separate exciters.
   - [ ] Add sustained friction for bowed tin. Separate a kazoo's buzzing membrane from the driving voice, then test the analyzer with wind and reed examples.
   - [ ] Separate excitation, vibrating material, body and damping into editable parts. Drive a second object's resonances with a captured strike, breath, scrape or spoken sound.
   - [ ] Add material and mute controls for wood, glass, metal, cloth, rubber and water. Provide portable component recipes, shared fits, level-matched comparisons and an editable mug-to-piano example.
3. **Sound changes on the score**
   - [ ] Draw staff ranges and curves for contact, hardness, pressure, tension, body size, material, damping and effects. Support changes during held notes with continuous phase, seek, undo, repeats and offline rendering.
4. **Continuous excitation and sustained sounds**
   - [ ] Model attacks, stable sustain, transitions and releases. Extend short recordings into long notes with legato, pressure, register changes, gentle fluctuations and a controllable noise floor. Follow the wind, reed, brass and voice tasks below, then add bow friction and rubbed glass.
5. **Interactive Fourier editing**
   - [ ] Solo, move, paint, suppress and retune peaks in the tone field. Freeze one instant as a sustained sound, edit trajectories, phase, decay and pitch tracking, and keep edits reversible over the original fit.
6. **Environment and sympathetic resonance**
   - [ ] Add shared room and underwater responses. Couple frequencies across tracks, starting with open piano strings and snare wires. Bound energy and CPU cost and test seeks, mute, solo and export.

### Feasibility and first playable version

- [x] ~~Measure the existing release, compare the profile and illustration costs and check the default itch HTML5 restrictions against the packaging script.~~
- [x] ~~Check the supplied recording with a three-second window. Confirm the strong 216 Hz line could cause an octave error and identify the weaker harmonic series near 108 Hz.~~
- [x] ~~Document the family-specific keyboard and pad proposal with a 1,000-instrument capacity estimate.~~
- [x] ~~Prototype moving string harmonics, stationary body resonances and independent impact timing on the supplied pluck.~~
- [x] ~~Compare with plain resampling on at least two unused notes of six instruments. Measure pitch, attack rise, level after 200 ms and spectral distance. Add optional level-matched blind listening to Sound check.~~
- [ ] Run a listener study on held-out performances. Measure preference, longer decay and release shape, and repeat with unfamiliar instruments and players.
- [x] ~~Check [real recordings and performance videos](Technique-comparisons.md#instrument-workshop) across all six families, including bucket hits and steel tongue drums.~~
- [ ] Record controlled pairs of different tub sizes and chime lengths. Compare physical size changes against the single-hit estimates.
- [x] ~~Open local mono and stereo PCM WAV recordings, including files longer than three minutes. Check the header, select a channel, trim to 15 ms–3 s, cancel or retry. Keep audio local.~~
- [x] ~~Use browser decoders for supported compressed audio and video within size and duration limits.~~
- [x] ~~Estimate a steady noise floor from quiet windows, attenuate it with a smoothed mask, and audition the original, cleaned and removed signals with a shared reference gain.~~
- [ ] Add manual noise-region selection, a dedicated hum filter, adjustable attack protection, weak-tail recovery and perceptual loudness matching.
- [x] ~~Detect silence, possible clipping, multiple attacks, uncertain roots and cut tails. Offer retrimming, family choice, root assignment, original tuning and fixed pitch.~~
- [x] ~~Suggest a family from periodicity, harmonic relationships, spectral concentration, persistence and transient timing. Explain the suggestion and allow overrides.~~
- [ ] Separate overlapping notes, distinguish environmental broadband noise from brushes and improve pitch confidence on chords and bell clusters.
- [x] ~~Run cancellable fitting in a worker. Use a shared FFT, inverse transform, impact spectrum, modal phases, decay estimates and timing data.~~
- [x] ~~Retain changes through a short sound with overlapping Fourier frames, including quiet speech consonants. Feed the reconstructed sound into retuned hollow and drumhead resonances.~~
- [x] ~~Provide Source detail, Model only and My sound comparisons. Let an older file recover detail from its original recording without resetting the board. Warn that the reconstructed sound can be recognizable.~~
- [x] ~~Check short-sound reconstruction, preservation of silence and treble, legacy playback, malformed data, seeking, file reopening and the three exports.~~
- [ ] Compare word intelligibility at distant pitches, limit artifacts on dense chords and measure the cost of many three-second profiles on low-end phones.
- [x] ~~Register versioned profiles and boards, validate settings, ranges, IDs and references, and commit an instrument as one undoable warehouse change.~~
- [x] ~~Resolve custom and built-in instruments for the keyboard, compatible techniques, score, plucked TAB, preview, playback, tone field and all three exports.~~
- [x] ~~Open Instrument Workshop from Add staff and Instrument Settings. Preview the root and nearby notes. Map A0–C8 and flag distant keys as estimates.~~
- [x] ~~Share one profile across eight editable pads with names, pitch offsets, hardness, velocity, one-shot or note-length triggers, choke groups and shortcuts 1–8.~~
- [x] ~~Write editable score notes with fixed pad slots and preserve the slot when copying, pasting, renaming or reloading.~~
- [ ] Add movable and deletable pads with permanent IDs and migration from fixed slots. Preserve prior gestures when rearranging a board.
- [x] ~~Save a portable instrument with its board, cache named copies in IndexedDB and embed each used profile once in project files. Exclude source recordings.~~

### Sound families and performance controls

- [x] ~~Plucked strings — move the string series, preserve off-series body peaks, vary string weight, contact and damping, and retain plucked techniques.~~
- [ ] Fit actual string length, gauge, stiffness, strike position and dissipation from multiple pitches. Add independent piano hammer and soundboard models.
- [x] ~~Hollow tubs and blocks — vary cavity, shell, contact and loss separately. Make an eight-pad study with four sizes and two strike hardnesses from one tub sound.~~
- [x] ~~Assign Workshop drum sounds to individual pads of a standard kit. Audition them with the beater, damper, tuning, pan and level settings. Support project, library and portable sounds, undo, reload and shared profiles.~~
- [x] ~~Keep mallets and hollow objects on a pitched staff. Allow an existing pitched drum instrument to keep its melodic pads.~~
- [ ] Let users collect several different hits in one Workshop session, map them to pads together and export a reusable whole-kit file.
- [x] ~~Drumhead — change tension using approximate membrane modes, retain shell peaks, vary damping and hardness.~~
- [ ] Distinguish a different drum radius from changing head tension. Add density, hand pressure, membrane coupling and strike position.
- [x] ~~Windchimes — fit inharmonic modes, vary tube lengths, beating, independent decay, suspension damping and striker hardness.~~
- [ ] Add scale presets for racks and seeded wind gestures with swinging contact and collision timing.
- [x] ~~Scratches and brushes — vary contact speed, noise texture, stroke duration and fixed surface response.~~
- [ ] Add continuous strokes, explicit path and force controls, loops and tuned resonators.
- [x] ~~Drops and rain — preserve the original impact, reuse the fitted attack and resonances for extra droplets, vary density and stereo position.~~
- [x] ~~Use measured scrape accents to vary contact timing across keys. Reduce added grain on detailed takes and avoid doubling a measured chime pair.~~
- [ ] Track a droplet’s pitch rise separately from the slower surface resonance. Check against isolated drops and tuned rain drums.
- [ ] Fit shakers and wind separately. Preserve measured timing distributions and expose adjustable spread and impact hardness.
- [x] ~~Offer optional additional clips of the same instrument. Estimate fixed versus moving modes and preserve the first fit for comparison.~~
- [x] ~~Detect sustained sounds from overlapping spectra. Measure onset, pressure variation, pitch drift, energy around harmonics and five stages of harmonic response. Suggest Wind, Reed or Brass with manual override.~~
- [x] ~~Use uploaded takes for wind, reed and brass scales, warmth and pressure controls, tonguing and family articulations. Audition a scale, short note or long hold before applying.~~
- [x] ~~Compare single and three-take instruments with held-out notes from eight instruments, including piccolo. Sweep semitones across recorded registers.~~
- [ ] Improve automatic separation of trumpet, reed, high flute, pitched percussion and voice. Test on new players and phone recordings. Detect uncertain octaves and show alternative roots.
- [ ] Learn register breaks and breath transitions from connected phrases. Validate with blind comparisons including the attack, room, release and extreme registers.
- [ ] Flutes, recorders and panpipes — separate air-jet noise from tube modes, estimate bore and end correction, and model overblowing, breath and tonguing.
- [ ] Whistles, ocarinas and human whistling — distinguish duct, cavity and lip sources, with pressure, pitch drift, glides and air leakage.
- [ ] Kazoo and other mirlitons — separate hummed excitation from buzzing membrane response. Control membrane tension, buzz threshold and tube color independently.
- [ ] Single and double reeds, free reeds and brass — fit reed or lip excitation, pressure thresholds, bore resonances, register breaks and breath independently.
- [ ] Voice — begin with a held vowel. Separate voiced pitch, vocal tract envelope, noise and breath. Preserve the vowel while changing pitch and duration independently.
- [ ] Choir — add overlapping soprano, alto, tenor and bass zones with smooth transitions, reference clips per section, singer count and seeded phrasing, breath and tuning.
- [x] ~~Verify seeded reloads and exercise live playback, WAV, MP3 and MP4 using two editable multi-staff studies. Check exported loudness and true peak.~~
- [ ] Verify seeded gestures across arbitrary seeks, undo and all formats at extreme dynamics and high polyphony.

### Library scale and itch release checks

- [x] ~~Measure the Workshop against the 1 MB extracted allowance and 8–64 KB profile target. The first build added about 66 KB extracted. Sample study profiles used about 0.6–1.6 KB each.~~
- [ ] Replace the eager profile module with a small searchable index, demand-loaded sound banks and shared SVG sheets. Keep only active banks and a bounded cache in memory.
- [ ] Share techniques, velocity curves, body parameters and instrument variants. Avoid full copies per key, dynamic or technique. Add extra measured data where listening tests justify it.
- [ ] Build a 1,000-instrument stress fixture. Track the proposed 300 MB extracted target, initial download, total file count, largest file, longest path and bytes per family. Keep the existing [itch HTML5 checks](https://itch.io/docs/creators/html5#zip-file-requirements).
- [ ] Benchmark a low-powered phone and desktop for analysis time, first note latency, peak memory, dense polyphony, choir layers and export performance. Confirm library size does not determine active voice cost.
- [x] ~~Test the extracted ZIP over nested HTTP and in an iframe. Check the package excludes user recordings.~~
- [x] ~~Block IndexedDB in an iframe. Reopen an embedded project, edit a board and load a portable instrument file. Check browser decoding with a tub MP3 and rain-drum MP4.~~
- [ ] Test fully offline project reopening, interrupted bank loads and oversized compressed files on mobile devices.

## Performance and expression

### Working in this build

- [x] ~~Multiple synchronized instrument rows with a shared key, meter and tempo map. Per-row assignment, mute, solo, level and settings.~~
- [x] ~~Click bar menus for local or continuing timing changes. Set key, meter and BPM on a new project.~~
- [x] ~~Grand staff and TAB views, eight durations from breve through 64th, chords, rests, box select, move, copy and paste.~~
- [x] ~~Right-click a note or a position, press X or choose Expression. Preview a sound, apply to a note, selection, chord or staff, then undo or redo.~~
- [x] ~~Keep each staff marking active until that setting changes. Allow local exceptions, restore inheritance or return all settings to normal.~~
- [x] ~~Identify staff changes above the music and note overrides below it. Keep overrides when copying notes and copy staff marks with a bar.~~
- [x] ~~Save and validate expressions and takes. Load projects made before either existed.~~
- [x] ~~Synthesize from sine components and impact modes. Edit gain, inversion, phase, pitch, attack, delay and release. Inspect the tone field, FFT and waveform.~~
- [x] ~~Monitor fader, mute, live limiting, integrated loudness and peak control for WAV, MP3 and MP4.~~
- [x] ~~Humanize plucked attacks with linked level, contact, upper harmonics and relative intonation from 14 single attacks. Use six two-note gestures for chord timing. Set zero for exact repeats or choose a reproducible new take.~~
- [x] ~~Apply the same take in playback, seeking and exports. Allow a separate optional variation for key strikes.~~

### Next listening tests

- [ ] Collect paired, isolated performances for each proxy in the comparison report, starting with pinch harmonics, rakes, muted chord stops, pick scrape, both sweep directions and ukulele chunks.
- [ ] Separate performer style from the instrument response using two players, multiple strings, several frets, three strengths and two hand positions.
- [ ] Estimate the relative timing of three fingers directly. Check the current extrapolation from two strings on four-, five- and six-note chords.
- [ ] Record to a click to distinguish individual timing scatter from accelerando or rubato. Save per-player push, drag, swing, drift and phrase-level tendencies.
- [ ] Fit individual attack, sustain, release, pitch relaxation and fret noise distributions by instrument and register. Measure real key presses, bow strokes, breath and drum hits separately.
- [ ] Expose independent amount controls for timing, touch, tuning and tone. Add per-note locks, saved performance presets, compare takes and regenerate only a highlighted phrase.
- [ ] Support importing a local calibration take with guided note detection, trimming, attack rejection and a private preview. Keep the original file off the network.
- [ ] Perform blind level-matched comparisons with held-out recordings. Record per-take error, reference provenance and acceptable limits for each family.
- [ ] Check for repeated attacks at high BPM, clipping after codec conversion, missing tails, cancellation, scheduling stalls, excess CPU and long-song memory growth.

### Dynamics and phrasing

- [x] ~~Written velocity, niente, pppp, ppp, pp, p, mp, mf, f, ff, fff and ffff.~~
- [x] ~~Accent, marcato, staccato, staccatissimo, tenuto and let ring.~~
- [x] ~~Sforzando (sfz), forte-piano (fp) and sforzando-piano (sfp) attack and decay.~~
- [ ] Extend absolute levels through ppppp, pppppp, fffff and ffffff. Fit per-instrument response and upper loudness bounds.
- [ ] Add subito p, subito f, subito pp, subito ff, più p, più f, meno p, meno f, mezzo, quasi niente and al niente.
- [ ] Add sf, sff, sffz, sfffz, fz, rf, rfz, rinforzando, forzando, sfpp, sfzp, ffp, ffpp, pf, mfp and fpp. Specify attack strength, return level and duration separately.
- [ ] Represent composite accents, soft attacks, tenuto-staccato, portato, louré, detached legato, wedge, stress and unstress. Allow separate attack and length marks.
- [ ] Implement cresc., decresc., dim., poco a poco, morendo, smorzando, calando, perdendosi, estinto and swell. Automate pressure and timbre within sustained notes.
- [x] ~~Select one held note, a chord or a passage to draw < and > with editable start and end levels. Preserve the curve with notes across copy, paste, save, playback and export.~~
- [x] ~~Check the gap from f to fff in live and offline playback after per-instrument gain calibration.~~
- [ ] Add niente circles, dashed variants, text, editable handles, explicit joins and an opening at the apex of a swell.
- [ ] Resolve consecutive hairpins, missing endpoints, repeated sections, overlapping voices and manual velocity overrides. Offer linear, exponential, ease and user-drawn curves.
- [ ] Add staff, voice, linked-staff, section and full-score dynamic scopes, gradual controller moves, independent mixer automation and a visible effective velocity.
- [ ] Add breath commas and caesuras, fermata lengths from very short to very long, charged pauses, delayed releases and conductor holds. Keep staves synchronized.
- [ ] Add accelerando, ritardando, rallentando, stringendo, allargando, rubato, rubato recovery, a tempo, tempo primo, metric modulation and beat-level tempo points.
- [ ] Add dotted and double-dotted metronome units, tempo ranges and text terms from larghissimo through prestissimo. Include swing ratios, shuffle, straight cancellation and uneven beat groupings.
- [ ] Add trill starts and endings, trills with accidentals, upper and lower mordents, prall, turns and inverted turns, delayed turns, schlepper, shakes and baroque combinations.
- [x] ~~Add a single grace note with a selectable upper or lower semitone interval and a bounded share of the note duration.~~
- [ ] Add acciaccaturas, appoggiaturas, grouped grace notes before and after the beat, crushed notes, slides into ornaments and configurable stolen time.
- [x] ~~Connect adjacent pitches with legato slurs. Tie matching pitches across bar lines and extend a single note with one command.~~
- [ ] Add ties across repeat endings, laissez vibrer, ties into silence, partial chord ties and per-note pedaling.

## Instrument techniques

### Fretted, plucked and resonating strings

- [x] ~~Light warm palm mute, tight chug, percussive chunk, dead note and quick chord choke.~~
- [x] ~~Natural octave harmonic, short attempted harmonic, artificial twelfth and pinch harmonic approximations.~~
- [x] ~~Snap pizzicato, behind-the-nut color, scratch by pick slide, bowed attack and sustained magnetic swell.~~
- [x] ~~Bridge and neck picking colors, individual up and down strokes and alternating directions across consecutive attacks.~~
- [x] ~~Tremolo picking, muted string rake, double stops, down and up strums, down and up sweeps and spread arpeggios.~~
- [x] ~~Rework dead notes and chord stops. Use the instrument’s own modes and noise for downstrokes, upstrokes and both rake directions, including Workshop plucks. Preview a chord for strums and separated sweeps.~~
- [x] ~~Fit separate frequency-dependent decay curves for dead notes, muted strums and palm mutes. Apply them to the patch and Workshop frames and use independent string attacks for both rake directions.~~
- [ ] Compare additional isolated bass, mandolin and ukulele mutes with their current guitar-derived damping. Measure string crossings in isolated rakes in both directions, including playing at the edge of a fretboard.
- [x] ~~Up and down bends, bend and return, gentle and wide vibrato, hammer-on, pull-off, slide either way, bottleneck and trill. Choose pitch distance from a quarter tone to an octave.~~
- [ ] Follow the next written note on a chosen string for hammer-ons, pull-offs and shifts. Support linked chains across bars, slides out of a note, muted slides, slides into a chord and glissando endpoints.
- [ ] Represent fretted string, finger, actual harmonic node and sounding overtone separately. Model touch pressure, mistimed release, partial misses, tapped, harp, artificial and pinch harmonics on different strings.
- [ ] Add pre-bend, bend hold, quarter bends, bend and re-bend, delayed release, unison and oblique bends, pedal steel bends and bend with independent vibrato. Draw timed control points.
- [ ] Model hand vibrato along and across a string, fingertip roll, neck shake, whammy bar dip, dive and return, scoop, flutter and tremolo arm vibrato.
- [ ] Use physical string order for upstrokes, reentrant tuning and crossed voicings. Set pick angle, resistance, pick thickness, nail or flesh, plastic, felt, metal, rest stroke and free stroke.
- [ ] Set picking speed and group accents. Add economy picking, inside and outside crossings, crosspicking, hybrid, chicken picking, Travis thumb patterns, alternating bass, banjo rolls and clawhammer.
- [ ] Add rasgueado, abanico, golpe, alzapúa, picado, apoyando, tirando, campanella, apoyando sweeps, flamenco tremolo, thumb brush, finger fan, split stroke and fan return.
- [ ] Model fret buzz, partial barre, capo transitions, behind-the-bridge plucks, pick chirps, fret squeaks, left-hand slaps, ghost notes, palm pressure ramps and string release noise.
- [ ] Add two-handed tapping, tap harmonics, hammer from silence, right-hand damping, fretting-hand mute, per-string sustain, selective chord cuts and open-string sympathetic resonance.
- [ ] Model paired mandolin courses, detune, pick drag between courses, split-string attack, mandolin chop, tremolo swell, bouzouki and twelve-string course balance.
- [ ] Add ukulele island patterns, chuck with thumb or palm, split brush, rolls, fan strum, clawhammer, fingerpicking, neck bend and reentrant chord voicing.
- [ ] Add electric bass finger rotation, thumb, slap, pop, double thumb, left-hand ghost, rake across lower strings, foam mute, flatwound versus roundwound, fretless mwah, slides and dead spots.
- [ ] Add upright walking bass release, two-finger jazz pizzicato, slap backbeat, body hit, gut versus steel, thumb position and arco transitions.
- [ ] Add guitar body kick, palm strike, snare on strings, nail taps, neck knock, scratch rhythm, soundboard knock and simultaneous percussion with pitched strings.
- [x] ~~Apply per-staff compression, clean and overdriven amp heads, high gain, fuzz, bass amplification, cabinet filtering, tone, room, wet mix and output trim to electric instruments and Workshop plucks. Compare dry and amplified takes, persist and bypass settings.~~
- [x] ~~Check isolated amp and compression examples, compare chords with the stereo arrangement, and test tails, seeks, chord interaction, stem isolation and export levels.~~
- [ ] Model pickup selection and position, coil combinations and polarity, acoustic body resonance, piezo contact, feedback, volume swell, wah and ebow placement.
- [ ] Add lap and pedal steel bars, blocking, pedals and knee levers, slants, behind-bar pulls, resonator cones, slide material and sympathetic drones.
- [ ] Add lever and pedal harp tuning, enharmonics, pedal diagrams, bisbigliando, près de la table, sons étouffés, fingernails, tapping, xylophonic effect, glissando scales, harmonics, pedal buzz and damping.
- [ ] Add oud and lute risha strokes, sitar meend, jawari and taraf resonance, sarod nail slides, tanpura cycles, shamisen bachi and sawari, koto presses and scrapes, guzheng tremolo and bent plucks.
- [ ] Add hammered dulcimer alternating beaters, regional tuning courses, guqin stopped and floating tones, pipa tremolo, banjo head and bridge damping and autoharp chord bars.

### Piano, keyboards and prepared resonators

- [x] ~~Grand, upright, CP80 electric grand and Wurlitzer EP200 with measured changing partials and attack noise.~~
- [x] ~~Compare the clean grand ending with the existing piano profile. Adjust bass partial balance, early stereo reflections and the default release while retaining saved release times.~~
- [x] ~~Sustain, half pedal, flutter, repedal, lift and return, resonance, soft and practice rails, sostenuto capture and sympathetic response to held silent keys.~~
- [ ] Model separate damper positions, individual key-up thumps and acoustic coupling between all sounding strings.
- [ ] Implement continuous pedal travel, differentiated grand and upright soft pedal mechanisms, tre corde release and manual retakes.
- [ ] Model hammer mass, voicing hardness, hammer-string contact point, escapement, partial key depression, key bed knock, repetition threshold, key return, action clicks and pedal linkage noise.
- [ ] Model one-, two- and three-string unisons, stretch tuning, inharmonicity, duplex scale, beating, bridge coupling, soundboard bloom, lid positions, una corda shift and room interaction.
- [x] ~~Silent keys, pedal washes, finger legato, repeated notes and chords, octave tremolo, upward and downward rolls, turns, trills and mordents.~~
- [ ] Add partial key release, overtone tracking and hand redistribution.
- [x] ~~White-key, black-key, chromatic, knuckle, nail and descending glissandi, palm and forearm clusters and open fifths.~~
- [ ] Add key-surface rubs and glissandi with user-selected endpoints.
- [x] ~~String piano with finger, nail, plectrum and muted pluck, finger stop, touch harmonic, twist, winding scrape, string sweep, bowed and rubbed sounds and magnetic sustain.~~
- [x] ~~Inside-piano bass taps, bridge, soundboard, rim, key bed and lid percussion. Combine inside and keyboard sounds on one staff.~~
- [ ] Choose fingertip, mallet, brush, stick and palm separately for inside-piano percussion.
- [x] ~~Add 27 piano preparations as per-note and staff colors, including wedges, metal fasteners, loose objects, glass, water, tack and toy rods.~~
- [ ] Locate preparations on individual strings in a unison and model their mass, stiffness and damping.
- [ ] Calibrate rattling thresholds, split lengths, buzz and multiple collisions for loose and fixed metal preparations.
- [ ] Simulate water in a piano using added mass, moving resonances, variable damping, splashes, slosh and droplets. Keep the model entirely virtual.
- [ ] Extend resonating bowls, glass and ping-pong balls to interact with nearby notes. Add transducers, feedback piano, celeste rail and detuned felt.
- [ ] Add harpsichord registers, quill release, buff stop, lute stop, coupling and pluck position. Add clavichord tangent, Bebung pitch pressure and shared courses.
- [ ] Add tine, reed and electro-acoustic pianos with pickup distance, tine bark, release and damper noise, stereo tremolo and chorus. Add Clavinet switches and mute.
- [ ] Add pipe organ stops by rank and footage, mixtures, manuals, couplers, pedals, swell shutters, wind pressure, chiff, tremulant and release acoustics. Add tonewheel drawbars, leakage, key click, percussion and rotating speaker.

### Bowed strings

- [x] ~~Build editable Violin and Cello presets from measured bow and pizzicato references. Add a Bowed strings family and Arco and Pizzicato choices on string staves.~~
- [x] ~~Estimate a continuous bow from plucked string modes and a released pluck from sustained string harmonics. Compare against bowed guitar, cello and violin.~~
- [ ] Learn pluck position, bow response and bow changes on paired recordings of the same instrument. Separate successive pizzicato and staccato takes at the same pitch automatically.

- [ ] Set bow direction, change point, bow length, speed, hair angle, pressure, bridge distance and contact region from frog through tip. Maintain continuous bow energy across slurs and string changes.
- [ ] Implement détaché, grand détaché, martelé, martellato, legato, portato, louré, hooked strokes, collé, accented attack, on-string staccato and slurred staccato.
- [ ] Implement spiccato, sautillé, flying staccato, flying spiccato, ricochet, jeté, saltando, rebounding arpeggios, bariolage and circular bow.
- [ ] Support measured and unmeasured bow tremolo, fingered tremolo, alternating strings, tremolo ponticello, bow vibrato, finger vibrato, progressive vibrato and non vibrato.
- [ ] Support sul ponticello, molto ponticello, ordinario, sul tasto, flautando, over fingerboard, moving contact, subharmonics, overpressure scratch, airy bow and bow crunch.
- [ ] Add con sordino, senza sordino, metal practice mute, hand mute, bridge mute, scordatura, open strings, position shifts, string indications, portamento and finger substitution.
- [ ] Add left-hand and nail pizzicato, Bartók snap, pizzicato tremolo, two-hand pizzicato, strummed pizzicato, secco and ringing jazz pizzicato.
- [ ] Add natural, artificial and double harmonics, touch fourth and fifth, harmonic trill, harmonic glissando, false harmonics, whistles, multiphonics and sympathetic open strings.
- [ ] Add double, triple and quadruple stops with crossing time, broken chords, divisi, unison, solo and section balance. Constrain fingering by instrument and tuning.
- [ ] Add col legno battuto and tratto, bow behind bridge or on tailpiece, bowed wood, vertical scrape, fingerboard knocks, tapping the body, tuning pegs, bow stick clicks and scratch crescendos.
- [ ] Model viola d’amore and hardanger sympathetic strings, fiddle drones, viol frets, erhu slides and pressure, hurdy-gurdy wheel and buzzing bridge, nyckelharpa keys and bow friction.

### Brass

- [x] ~~Measure harmonic amplitude and phase through attacks and sustained playing in horn and trombone. Model four registers of detached trombone and a held high C. Keep late reflections independent of the tongue.~~
- [x] ~~Use fitted harmonic motion in Workshop brass and reeds, including the oboe. Add a loud tuba reference and test soft, medium and strong dynamics.~~
- [ ] Compare detached horn, oboe and tuba with new recordings. Check the change between a held note and a detached one at several pitches and dynamics, including very quick repeated notes.
- [ ] Compare trombone releases in a dry room and a hall. Measure multiple attacks at each pitch, intermediate registers and held low notes. Check transitions with players.

- [x] ~~French horn and trombone with register and dynamic interpolation, tongue attacks, double, triple, flutter and doodle tonguing, shakes, bends, slides and lip trills.~~
- [x] ~~Horn and brass colors including stopped, half valve, cuivré, bells up, open, straight, bucket, cup, practice, solotone, plunger, echo and harmon.~~
- [x] ~~Replace the shared looping hiss with resonances matched to the horn and trombone registers, model a short mechanical tap, and refine lip trills, rips and wah motion.~~

- [ ] Model breath reservoir, embouchure, lip vibration, pressure, bore and bell, register transitions, attacks, sustained tone, vibrato, fatigue, valve travel and slide length.
- [ ] Calibrate the tongue and air attacks against isolated takes across registers and validate portato and connected notes with brass players.
- [ ] Animate mute stem travel, continuous plunger opening and closing, hat and bell into stand.
- [ ] Add stopped mute, hunting calls and natural horn crooks. Calibrate bell hand position continuously.
- [ ] Add brass falls, short and long doos, doit, shake, flip, scoop, smear, rip, ghost attack, bends, portamento, half-valve slide, valve tremolo and lip slurs.
- [ ] Add trombone slide positions, alternate positions, continuous slide glissando, partial breaks, legato tongue, trigger register and hand-muted effects.
- [ ] Add trumpet and cornet pedal tones, high compression, piccolo valves and flugelhorn warmth. Add low brass breath lag, valve clank and tuba subtones.
- [ ] Add sung and played multiphonics, split tones, growl, lip buzz, mouthpiece only, aeolian air, valve clicks, slap, inhaled sounds and coordinated breath breaks.

### Woodwinds, reeds and free reeds

- [x] ~~Concert flute and clarinet at concert pitch. Shared wind articulation, breath, ornament, trill, vibrato and pitch controls.~~
- [x] ~~Flute overblowing, jet and whistle tones, tongue ram, covered, bamboo, split and alternate fingering colors. Clarinet chalumeau, register key, altissimo, slap, air, growl, half-hole, alternate fingering, multiphonic and squeak.~~
- [x] ~~Measure pitch, pressure and harmonic spread on the flute and clarinet. Shape breathy tone, reed air and fingering changes with the instrument’s resonances. Connect the pitches within ornaments.~~
- [x] ~~Give the jet whistle a short rise, flare and decay. Separate tongue ram, key click, whistle and reed slap. Add listening and spectral regression checks.~~
- [ ] Measure isolated breath-only, key and valve sounds, tongue rams, split tones and paired alternate fingerings across registers. Compare several jet lengths and fingerings with additional players.

- [ ] Model breath and embouchure pressure, bore length, finger tone holes, reed stiffness and moisture, air leakage, register vents, overblowing, breath time and key noise.
- [ ] Refine continuous air release, note-to-note slurring and key transitions using measured attacks from multiple players.
- [ ] Add bends, scoop, portamento, fall, shakes, half-holing, alternate fingerings, bisbigliando, timbre trills, microtones, harmonics, growl, slap tongue, multiphonics and circular breathing.
- [x] ~~Offer piccolo with the flute performance controls and the Workshop measurements.~~
- [ ] Add flute singing while playing and headjoint-only effects. Calibrate piccolo-specific techniques and range transitions.
- [ ] Recorders, whistles, ocarinas and end-blown flutes need breath bends, windway noise, chiff, cuts, taps, rolls, crans, finger slides, glottal stops and overblown registers.
- [ ] Clarinet and sax need subtone, throat tones, chalumeau and clarion crossing, register pops, altissimo, reed bite, lip fall, split tones, pads, subtone glissandi and mouthpiece effects.
- [ ] Oboe, cor anglais, bassoon and contrabassoon need double-reed crow, delicate attacks, half-hole and vent keys, reed-only squeals, fragile high notes and low resonance.
- [ ] Add bagpipe drones, chanter ornaments, grace-note groups, doublings, birls, throws and bag pressure. Add shawm, duduk and double-pipe finger articulation.
- [ ] Add harmonica blow and draw, bends, overblow and overdraw, tongue blocking, split chords, hand cup, wah, train rhythm and vibrato.
- [ ] Add accordion push and pull, bellows accents, shakes, register couplers, musette beating, bass buttons, free bass, valve noise and air button. Model concertina direction, harmonium pumping, melodica breath and sheng chords.

### Drum kit, orchestral percussion and objects

- [x] ~~One percussion staff with 14 General MIDI positions, matching pads, simultaneous hits, closed/pedal hi-hat choke and three starting kits.~~
- [x] ~~Customize sound, beater, damping, tuning, level and pan per piece. Support wood sticks, rods, hands, felt mallets, hard tips and wire brushes.~~
- [x] ~~Single and double hits, open and buzz rolls, ghost notes, rimshot, flam, drag, hand choke and brush sweep. Cloth, gel, tape and ring damping.~~
- [x] ~~Rebuild all three kits with measured impact, stereo decay and resonant modes. Give closed, open and pedal hats, crash, ride and ride bell independent profiles. Choke the previous hat in previews.~~
- [x] ~~Test kick and tom treble energy, cymbal sustain, repeatable random seeks, cloth damping, kit tuning and polarity cancellation.~~

- [ ] Model drumhead modes with strike location, tension, shell depth, snare bed, multiple heads, resonant coupling, air loading, shell sound and damping.
- [ ] Add sticks in wood and nylon, rods, wire and plastic brushes, felt, yarn, rubber, leather, wood and metal mallets, superballs, bow, palms, nails and fingertips.
- [ ] Add multiple bounce, ruffs, diddles, paradiddles, ratamacues, rolls by subdivision, press rolls, dead strokes and stickings.
- [ ] Snare center, edge, rim, rimshot, ping, cross-stick, rim click, hoop, shell, snares on and off, loose wires, sympathetic buzz and one-handed roll.
- [ ] Add towel, wallet, felt strip, pillow in kick, head pressure and movable damping positions.
- [ ] Add brush sweep arcs, circles, reverse swish, taps, slap, wire scrape, dragging rods and cross-hand patterns. Support simultaneous brush and stick.
- [ ] Kick needs heel up and down, beater buried or rebounding, feather, slide doubles, heel-toe, double pedal and felt versus wood click. Toms need rim, edge, pitch dives and damped fills.
- [ ] Hi-hat needs continuous openness, distinct tip and shoulder, half-open sizzle, splash, bark and heel stomp.
- [ ] Extend cymbals with separate edge and shoulder strikes, stack, china, rivets, cymbal scrape, bowing, stick swirl, suspended rolls and paired clashes.
- [ ] Timpani need center and sweet spot, dead stroke, stick change, damping, roll density, pedal glissando during sustain, sympathetic ringing, rim clicks and objects placed on the head.
- [ ] Orchestral bass drum, concert tom, field drum, tenor, marching snare, bass line and quads need hand alternation, split parts, crossover scrapes, mallet zones and damped unisons.
- [ ] Add triangle open and muffled hits, corner roll, wind chime sweeps, crotale bowing, gong bloom, tam-tam swell, gong immersion pitch shift, bowed plates and rubbed metal.
- [ ] Add tambourine thumb and shake rolls, knee strikes, jingles, cabasa turns, maraca reversals, seed shakers, güiro scrape lengths, claves, castanet rolls, flexatone bends and vibraslap decay.
- [ ] Add cowbell mouth and side, agogô squeeze, temple blocks, log drum, woodblocks, ratchet, slapstick, sandpaper, whip, chains, coins and found-object impacts.
- [ ] Add virtual rain drum struck with mallet, raindrops on a membrane, storm intensity, droplets on metal, waterphone, ocean drum, rainstick tilt, thunder sheet, wind machine and water-filled bowls.
- [ ] Add claps by cup shape, finger snaps, chest and thigh slaps, stomps, heel and toe taps, tap shoes, hand rub, breath rhythm and coordinated group claps.

### Hand percussion and pitch

- [ ] Add hand drum glissandi with independent membrane pressure, moving palm, thumb bend, elbow bend, sliding heel, fingertip friction and continuous release while the struck pitch decays.
- [ ] Tabla needs dayan and bayan stroke families, open and closed bols, syahi modes, left-hand bass bends, pressure glissandi, rolls and simultaneous bols.
- [ ] Conga and bongo need bass, open, closed slap, muted tone, heel-tip, palm, finger flick, nail slide and sourdine. Djembe and ashiko need bass, tone, slap and hand damping.
- [ ] Darbuka, doumbek, riq, bendir, bodhrán and frame drums need doum, tek, ka, snaps, split fingers, rim taps, jingles, tipper rolls and back-hand pressure.
- [ ] Add talking drum squeeze, cuíca friction, udu hole coverage, clay resonance, calabash water displacement, ghatam belly opening, mridangam pressure, kanjira bends and pakhawaj bass strokes.
- [ ] Add cajón front slap, bass, snare corner, hand squeeze, brushes and rear port. Add handpan ding, tone fields, harmonic taps, shoulder, tak, gu port, sympathetic coupling and muted rolls.
- [ ] Add steel pan zones and mallet rolls, tongue drum overtone taps, kalimba tine flick, buzz, wah, nail scrape and overlapping resonance.

### Pitched percussion and bells

- [ ] Add marimba, xylophone, glockenspiel and xylorimba bar modes, node dead spots, edge and end strike, hard and soft mallets, dead stroke, independent four-mallet rolls and glissandi.
- [ ] Vibraphone needs continuously variable motor, fan phase, pedal lift and half damping, mallet damping, bowed notes, harmonics and pitch bends with a second mallet.
- [ ] Add tubular and hand bells, tower bells, carillon, bell tree and gongs with partials, clapper rebounds, hand damping, martellato, pluck, shake and singing bell friction.
- [ ] Add glass harmonica, bottles, water glasses, tuned bowls, musical saw and wineglass squeal with friction, beating, fluid level, bow speed and mallet strikes.
- [ ] Add gamelan interlocking pairs, gender damping, gangsa mutes, gong cycles and tuning sets. Add balafon membrane buzz, resonator gourds, lithophone and tuned bamboo.

### Voice, choir, sound design and synthesis

- [ ] Model vocal folds, vowel formants, diphthongs, consonant transitions, breaths, nasal resonance, register change, glottal attack, falsetto, chest, head and mixed voice.
- [ ] Add legato syllables, ties through vowels, consonant timing, melisma, spoken rhythm, whisper, hum, whistle, mouth percussion, beatbox and overtone singing.
- [ ] Add choir size, singer placement, unison spread, syllable alignment, synchronized breaths, stagger breathing, divisi, portamento, vibrato rate and individual pitch drift.
- [ ] Add additive partial envelopes, FM, AM, ring modulation, phase modulation, pulse-width, subharmonics, alias-controlled wave shapes, wavetable morph, granular synthesis and spectral freeze.
- [ ] Add theremin gestures, ribbon glides, analog portamento, oscillator drift, filters, LFOs, envelope followers, sequencer pulses, MIDI mappings, automation lanes and modulation routing.
- [ ] Add modal, waveguide and coupled-resonator components, collision and friction exciters, noise bands, resonant cavities and interchangeable virtual materials.
- [ ] Add analysis of user-owned sounds into tracks of partials, resynthesis with controllable density and phase, sparse residuals, time stretch, pitch shift, spectral interpolation and comparison playback.
- [ ] Scale dense overlap with bounded worker queues, voice stealing based on audibility, silence culling, cached transforms, streaming render, seek checkpoints and an optional WASM backend.

## Score editing and playback

- [x] ~~Edit the transport timer in seconds or minutes and seconds. Jump to later passes while playing or paused. Keep score shortcuts out of the time input and retain the current repeat on score edits.~~

This audit follows the [MuseScore Studio handbook](https://handbook.musescore.org/) and its [topic index](https://handbook.musescore.org/llms.txt). The handbook is a moving target. These are implementation tasks for a browser studio, including some extensions. Compare behavior and import fixtures again at each major release. The list does not establish complete MuseScore compatibility.

### Editing and navigation

- [ ] Add project templates, instrument search by family and range, custom ensembles, transposing instruments, staff reordering, linked and independent staves, visible groups, brackets and staff names.
- [x] ~~Scroll vertically with the wheel anywhere over the staves. Pan with Shift + wheel, horizontal scroll or middle drag. Scale notation and rows with the zoom buttons, keeping the selected staff visible.~~
- [ ] Add timeline navigator, jump to rehearsal marks and events, overview of section density, full score and focused part, markers, zoom to selection and follow-playhead options.
- [ ] Add four independent voices per staff, voice exchange, stem-independent overlapping notes, unison voices, cross-staff notes, staff type changes, mid-score instrument changes and cues.
- [ ] Add letter and octave shortcuts, pitch-first and duration-first input, insert, replace, repitch, rhythm-only, live metronome entry, step MIDI, real-time MIDI and virtual keyboard split.
- [ ] Add lasso across rows, ranges and discontiguous selections, selection filters, select similar, find pitches, cut, paste special, paste into voice, fill, repeat, transpose on paste and copied staff markings.
- [ ] Add insert or remove measures anywhere, split and join, measure properties, pickup, irregular and unmetered measures, hide empty staves, implode, explode, linked parts, excerpts and conductor cues.
- [ ] Add palettes and searchable commands, pinned favorites, inspector for common and mixed properties, drag handles, snapping, alignment, reset, style defaults and multi-selection propagation.

### Rhythm, notation and form

- [x] ~~Support single and double dots, duplets through nonuplets, custom tuplets and drift-free groups at whole-tick precision for notes and rests.~~
- [ ] Add longa, maxima, 128th through 1024th, triple and quadruple dots, nested tuplets, proportional notation and sub-tick precision.
- [ ] Add composite, additive, alternating, irrational, polymetric and local signatures. Support separate beat grouping, displayed meter, actual length, common time, cut time and courtesy changes.
- [ ] Add selectable beams, cross-staff beams, feathering, flags, custom stem length and direction, tremolo bars, no stems, slash rhythm, repeat noteheads, regrouping and automatic rest placement.
- [ ] Add barlines, partial and spanning barlines, custom numbering, pickups, hidden counts, multimeasure rests, measure repeats, double bars, section gaps and final bars.
- [ ] Add C, F and G clefs, octave-transposing clefs, percussion and custom TAB clefs, clef changes, ottava and quindicesima, concert pitch, transposition, ambitus and respelling by key.
- [ ] Add double sharps and flats, cautionary accidentals, parentheses, accidental state within measure, custom key signatures, open key, quarter tones, just intonation, historical temperaments and Scala tunings.
- [ ] Add notehead groups, shape notes, slash, cross and diamond, ghost parentheses, colored notes, cue sizes, drum noteheads, mensural notation, Mensurstrich and custom staff lines.
- [x] ~~Support repeat starts and ends, nested pairs, first and second endings, D.C., D.S., Fine, Coda and Segno. Preview the order, bound repeats and follow jumps in playback and exports.~~
- [ ] Add custom repeat counts, additional endings, multiple named destinations, play-on-pass flags, courtesy restoration and configurable repeat handling after jumps.
- [ ] Add ties, slurs and other spanners across breaks. Specify how pedal, tempo, dynamics and playing technique resume after jumps, repeat endings and playback seeks.
- [ ] Add notation symbols, rhythmic slashes, improvisation regions, slash fill, editable arpeggio direction and speed, glissando scales and two-note measured and unmeasured tremolo.

### Idiomatic notation and text

- [ ] Track [guitar techniques](https://handbook.musescore.org/idiomatic-notation/guitar/guitar-techniques) and [bends](https://handbook.musescore.org/idiomatic-notation/guitar/guitar-bends) through TAB and standard notation with exact fingering overrides, slur endpoints and playback.
- [ ] Add instrument-specific tuning and string counts including mandolin, high-G and low-G ukulele, banjo and extended bass. Add capo, partial capo, alternate tunings, tuning pegs, fret limits, tied fret display and rhythm placement.
- [ ] Add fretboard diagrams, chord legend, barrés, fingering labels, open and muted strings, automatic voicing, left-handed mirroring, chord symbols, slash bass, realization and transposition.
- [ ] Add harp pedal diagrams and lever states, accordion register symbols, piano pedal lines and retakes, sticking, custom drum shortcuts and staff tab linking.
- [ ] Add title, subtitle, composer and credits, rich text, lyrics and verse lanes, syllable hyphens and extenders, vocal elision, chord fonts, Nashville numbers, Roman numerals, figured bass and fingering.
- [ ] Add system, staff and expression text, rehearsal marks, tempo text, custom lines, text frames, verse and movement metadata, symbol palette, music fonts and user-defined styles.
- [ ] Add independently editable automation lanes for dynamics and articulation. Check playback and visual behavior against [dynamics and hairpins](https://handbook.musescore.org/notation/expressive-markings/dynamics-and-hairpins).

### Mixer, files and delivery

- [ ] Add playback speed independent of export, count-in, metronome, selection loop and punch range, notes-only versus full mix audition, anchor rewind and scrub.
- [ ] Add per-track pan, stereo width, polarity, fader automation, sends, submixes, solo safe, buses, sidechain, returns, stereo meters, loudness history and contribution to the final mix.
- [ ] Add EQ, compression, gate, limiter, transient shaping, delay, flanger, phaser, chorus, reverb, early reflections, rooms, saturation and bypass with latency compensation.
- [ ] Map instrument changes and playing flags to local sound presets. Assess SoundFont, SFZ, MuseSounds and online sound mappings, browser-compatible plugins and a separate desktop bridge for licensed VST instruments and effects.
- [ ] Add MIDI in and out, MIDI learn, expression controllers, MPE, channel assignment, latency alignment, quantization, tap tempo, transport synchronization and recording overdubs.
- [ ] Add clips and regions, piano roll, audio waveform tracks, slicing, fades, crossfades, time stretch, beat matching, tempo detection, take lanes, grouping, bounce, freeze and remix automation.
- [ ] Add native project migrations, corruption recovery, named autosave checkpoints, local project browser, safe replace prompt, metadata, portable bundles and large-score streaming.
- [ ] Add MusicXML and MXL, MSCX and MSCZ, MIDI type 0 and 1, Guitar Pro, MEI, ABC and supported legacy converters. Document lossy fields with round-trip examples and import previews.
- [ ] Add FLAC, Ogg, stems, individual tracks, selected range, markers, separate audio and video settings, codec tests, progress, cancel, background export and streaming download. Evaluate optional FFmpeg conversion.
- [ ] Add visual export modes for scrolling score, piano roll, spectrum, customizable backgrounds and performance cursor. Add PNG, SVG, PDF, printed parts and Braille export.
- [ ] Add optional sharing via explicit user action, project links, audio publishing, revision history, portable offline copies and license metadata. Verify backup and recovery in restricted iframe storage.

### Layout, access and maintenance

- [ ] Add page and continuous layout, spacing stretch, optical collision handling, margin presets, system distances, custom sizes, cross-system spanners, line and page breaks, section breaks, movements and part extraction.
- [ ] Add title and text frames, images, page numbers, headers and footers, staff spacing and scaling, hiding unused staves, multicolumn credits, printing and batch parts. Keep editable sound timing separate from print position.
- [ ] Add keyboard traversal and focus order for every note, accessible event list, spoken pitch and duration, Braille input and display, touch hit areas, reduced motion, contrast and configurable text scaling.
- [ ] Add translations, local note names, language switching, color themes, toolbar customization, dockable panels, multiple workspaces, shortcut editor, personal palettes, styles, templates and preference reset.
- [ ] Add plugin capabilities and permission controls, offline help and examples, release notes, troubleshooting, safe mode, diagnostics, crash recovery, factory settings, project conversion help and regression fixtures.
- [ ] Track the handbook section by section. Recheck new 4.x pages, unsupported desktop integrations and platform details before claiming parity.

## Instrument index

The following entries cover the 646 unique instrument IDs in [MuseScore Studio 4.7.8’s instrument catalog](https://github.com/musescore/MuseScore/blob/v4.7.8/share/instruments/instruments.xml). Distinct transpositions, staff types, ensemble placeholders and TAB presets count as separate entries. A check here means a corresponding sound is available. Separate playing and notation work is listed above. Pluck Up also has separate CP80 and Wurlitzer models. The upright bass currently covers pizzicato.

### Woodwinds (171)

- [ ] Winds · `winds`
- [ ] Piccolo · `eb-piccolo`
- [ ] Piccolo · `db-piccolo`
- [x] ~~Piccolo · `piccolo`~~
- [ ] Treble Flute · `treble-flute`
- [ ] Danso · `danso`
- [ ] Daegeum · `daegeum`
- [ ] Soprano Flute · `soprano-flute`
- [ ] Irish Flute · `irish-flute`
- [ ] Traverso · `traverso`
- [x] ~~Flute · `flute`~~
- [ ] Alto Flute · `alto-flute`
- [ ] Bass Flute · `bass-flute`
- [ ] Contra-alto Flute · `contra-alto-flute`
- [ ] Contrabass Flute · `contrabass-flute`
- [ ] Sub Contra-alto Flute · `subcontra-alto-flute`
- [ ] Double Contrabass Flute · `double-contrabass-flute`
- [ ] Hyperbass Flute · `hyperbass-flute`
- [ ] Dizi · `a-dizi`
- [ ] Dizi · `g-dizi`
- [ ] Dizi · `f-dizi`
- [ ] Dizi · `e-dizi`
- [ ] Dizi · `d-dizi`
- [ ] Dizi · `c-dizi`
- [ ] Shakuhachi · `shakuhachi`
- [ ] Hichiriki · `hichiriki`
- [ ] Fife · `fife`
- [ ] Tin Whistle · `d-tin-whistle`
- [ ] Tin Whistle · `c-tin-whistle`
- [ ] Tin Whistle · `bflat-tin-whistle`
- [ ] Slide Whistle · `slide-whistle`
- [ ] French Flageolet · `french-flageolet`
- [ ] English Flageolet · `english-flageolet`
- [ ] flageolet · `flageolet`
- [ ] Garklein Recorder · `garklein-recorder`
- [ ] Sopranino Recorder · `sopranino-recorder`
- [ ] Soprano Recorder · `soprano-recorder`
- [ ] recorder · `recorder`
- [ ] Alto Recorder · `alto-recorder`
- [ ] Tenor Recorder · `tenor-recorder`
- [ ] Bass Recorder · `bass-recorder`
- [ ] Greatbass Recorder · `greatbass-recorder`
- [ ] Contrabass Recorder · `contrabass-recorder`
- [ ] Soprano Ocarina · `c-soprano-ocarina`
- [ ] ocarina · `ocarina`
- [ ] Soprano Ocarina · `bb-soprano-ocarina`
- [ ] Soprano Ocarina · `g-soprano-ocarina`
- [ ] Soprano Ocarina · `f-soprano-ocarina`
- [ ] Alto Ocarina · `c-alto-ocarina`
- [ ] Alto Ocarina · `bb-alto-ocarina`
- [ ] Alto Ocarina · `g-alto-ocarina`
- [ ] Alto Ocarina · `f-alto-ocarina`
- [ ] Bass Ocarina · `c-bass-ocarina`
- [ ] gemshorn · `gemshorn`
- [ ] Soprano Gemshorn · `soprano-gemshorn`
- [ ] Alto Gemshorn · `alto-gemshorn`
- [ ] Tenor Gemshorn · `tenor-gemshorn`
- [ ] Bass Gemshorn · `bass-gemshorn`
- [ ] Pan Flute · `pan-flute`
- [ ] quena · `quena`
- [ ] Quena · `c-quena`
- [ ] Quena · `g-quena`
- [ ] Quena · `f-quena`
- [ ] Quena · `d-quena`
- [ ] Castilian Dulzaina · `fs-castilian-dulzaina`
- [ ] Piccolo Heckelphone · `piccolo-heckelphone`
- [ ] Piccolo Oboe · `piccolo-oboe`
- [ ] Baroque Oboe · `baroque-oboe`
- [x] ~~Oboe · `oboe`~~
- [ ] Oboe d’amore · `oboe-d'amore`
- [ ] Oboe da caccia · `oboe-da-caccia`
- [ ] English Horn · `english-horn`
- [ ] Bass Oboe · `bass-oboe`
- [ ] Heckelphone · `heckelphone`
- [ ] Lupophone · `lupophone`
- [ ] Sopranino Shawm · `sopranino-shawm`
- [ ] Soprano Shawm · `soprano-shawm`
- [ ] Alto Shawm · `alto-shawm`
- [ ] Tenor Shawm · `tenor-shawm`
- [ ] Bass Shawm · `bass-shawm`
- [ ] Great Bass Shawm · `great-bass-shawm`
- [ ] Cromorne · `cromorne`
- [ ] crumhorn · `crumhorn`
- [ ] Soprano Crumhorn · `soprano-crumhorn`
- [ ] Alto Crumhorn · `alto-crumhorn`
- [ ] Tenor Crumhorn · `tenor-crumhorn`
- [ ] Bass Crumhorn · `bass-crumhorn`
- [ ] Greatbass Crumhorn · `greatbass-crumhorn`
- [ ] cornamuse · `cornamuse`
- [ ] Soprano Cornamuse · `soprano-cornamuse`
- [ ] Alto Cornamuse · `alto-cornamuse`
- [ ] Tenor Cornamuse · `tenor-cornamuse`
- [ ] Bass Cornamuse · `bass-cornamuse`
- [ ] Soprano Kelhorn · `soprano-kelhorn`
- [ ] Alto Kelhorn · `alto-kelhorn`
- [ ] Tenor Kelhorn · `tenor-kelhorn`
- [ ] Bass Kelhorn · `bass-kelhorn`
- [ ] Greatbass Kelhorn · `greatbass-kelhorn`
- [ ] Sopranino Rauschpfeife · `sopranino-rauschpfeife`
- [ ] rauschpfeife · `rauschpfeife`
- [ ] Soprano Rauschpfeife · `soprano-rauschpfeife`
- [ ] Duduk · `f-duduk`
- [ ] Duduk · `e-duduk`
- [ ] Duduk · `d-duduk`
- [ ] Duduk · `c-duduk`
- [ ] Duduk · `b-duduk`
- [ ] Duduk · `bb-duduk`
- [ ] duduk · `duduk`
- [ ] Duduk · `a-duduk`
- [ ] Duduk · `g-duduk`
- [ ] Bass Duduk · `a-bass-duduk`
- [ ] Shenai · `shenai`
- [ ] Piccolo Clarinet · `piccolo-clarinet`
- [ ] Soprano Clarinet · `soprano-clarinet`
- [ ] Clarinet · `eb-clarinet`
- [ ] Clarinet · `d-clarinet`
- [ ] Clarinet · `c-clarinet`
- [ ] Clarinet · `bb-clarinet`
- [x] ~~clarinet · `clarinet`~~
- [ ] Clarinet · `a-clarinet`
- [ ] Clarinet · `g-clarinet`
- [ ] Basset Clarinet · `basset-clarinet`
- [ ] Alto Clarinet · `alto-clarinet`
- [ ] Basset Horn · `basset-horn`
- [ ] bass-clarinet · `bass-clarinet`
- [ ] Bass Clarinet · `bb-bass-clarinet`
- [ ] Bass Clarinet (bass clef) · `bb-bass-clarinet-bass-clef`
- [ ] Bass Clarinet · `a-bass-clarinet`
- [ ] Bass Clarinet (bass clef) · `a-bass-clarinet-bass-clef)`
- [ ] Contra-alto Clarinet · `contra-alto-clarinet`
- [ ] Contrabass Clarinet · `contrabass-clarinet`
- [ ] Sopranino Chalumeau · `sopranino-chalumeau`
- [ ] Soprano Chalumeau · `soprano-chalumeau`
- [ ] Alto Chalumeau · `alto-chalumeau`
- [ ] chalumeau · `chalumeau`
- [ ] Tenor Chalumeau · `tenor-chalumeau`
- [ ] Bass Chalumeau · `bass-chalumeau`
- [ ] Pocket Sax · `d-xaphoon`
- [ ] Pocket Sax · `xaphoon`
- [ ] Pocket Sax · `bb-xaphoon`
- [ ] Pocket Sax · `g-xaphoon`
- [ ] Tarogato · `tarogato`
- [ ] Octavin · `octavin`
- [ ] Sopranissimo Saxophone · `sopranissimo-saxophone`
- [ ] Sopranino Saxophone · `sopranino-saxophone`
- [ ] Aulochrome · `aulochrome`
- [ ] Soprano Saxophone · `soprano-saxophone`
- [ ] Mezzo-Soprano Saxophone · `mezzo-soprano-saxophone`
- [ ] Heckelphone-clarinet · `heckelphone-clarinet`
- [ ] Alto Saxophone · `alto-saxophone`
- [ ] Melody Saxophone · `melody-saxophone`
- [ ] saxophone · `saxophone`
- [ ] Tenor Saxophone · `tenor-saxophone`
- [ ] Baritone Saxophone · `baritone-saxophone`
- [ ] Bass Saxophone · `bass-saxophone`
- [ ] Contrabass Saxophone · `contrabass-saxophone`
- [ ] Subcontrabass Saxophone · `subcontrabass-saxophone`
- [ ] Bassoon · `bassoon`
- [ ] Contrabassoon · `contrabassoon`
- [ ] Reed Contrabass · `reed-contrabass`
- [ ] Dulcian · `dulcian`
- [ ] Rackett · `rackett`
- [ ] Sopranino Sarrusophone · `sopranino-sarrusophone`
- [ ] sarrusophone · `sarrusophone`
- [ ] Soprano Sarrusophone · `soprano-sarrusophone`
- [ ] Alto Sarrusophone · `alto-sarrusophone`
- [ ] Tenor Sarrusophone · `tenor-sarrusophone`
- [ ] Baritone Sarrusophone · `baritone-sarrusophone`
- [ ] Bass Sarrusophone · `bass-sarrusophone`
- [ ] Contrabass Sarrusophone · `contrabass-sarrusophone`
- [ ] Bagpipe · `bagpipe`

### Free reed (27)

- [ ] Accordion · `accordion`
- [ ] Bandoneon · `bandoneon`
- [ ] Concertina · `concertina`
- [ ] harmonica · `harmonica`
- [ ] 10-Hole Diatonic Harmonica · `harmonica-d10high-g`
- [ ] 10-Hole Diatonic Harmonica · `harmonica-d10f`
- [ ] 10-Hole Diatonic Harmonica · `harmonica-d10d`
- [ ] 10-Hole Diatonic Harmonica · `harmonica-d10c`
- [ ] 10-Hole Diatonic Harmonica · `harmonica-d10a`
- [ ] 10-Hole Diatonic Harmonica · `harmonica-d10g`
- [ ] 10-Hole Diatonic Harmonica · `harmonica-d10low-d`
- [ ] 12-Hole Chromatic Harmonica · `harmonica-c12c`
- [ ] 12-Hole Chromatic Harmonica · `harmonica-c12g`
- [ ] 12-Hole Chromatic Harmonica · `harmonica-c12tenor-c`
- [ ] 14-Hole Chromatic Harmonica · `harmonica-c14c`
- [ ] 16-Hole Chromatic Harmonica · `harmonica-c16c`
- [ ] 20-Hole Chordet Harmonica · `harmonica-chordet`
- [ ] Bass Hohner Harmonica · `bass-harmonica-hohner`
- [ ] Bass Huang Harmonica · `bass-harmonica-huang`
- [ ] Bass Harmonica · `bass-harmonica`
- [ ] Melodica · `melodica`
- [ ] Shō · `sho`
- [ ] sheng · `sheng`
- [ ] Soprano Sheng · `soprano-sheng`
- [ ] Alto Sheng · `alto-sheng`
- [ ] Tenor Sheng · `tenor-sheng`
- [ ] Bass Sheng · `bass-sheng`

### Brass (110)

- [ ] Brass · `brass`
- [ ] Horn · `c-horn-alto`
- [ ] Horn · `bb-horn-alto`
- [ ] Horn · `a-horn`
- [ ] Horn · `ab-horn`
- [ ] Horn · `g-horn`
- [ ] Horn · `e-horn`
- [ ] Horn · `eb-horn`
- [ ] Horn · `d-horn`
- [x] ~~Horn · `horn`~~
- [ ] Horn · `c-horn`
- [ ] Horn (bass clef) · `c-horn-bass`
- [ ] Horn · `bb-horn-basso`
- [ ] Vienna Horn · `vienna-horn`
- [ ] Wagner Tuba · `bb-wagner-tuba`
- [ ] Wagner Tuba · `f-wagner-tuba`
- [ ] wagner-tuba · `wagner-tuba`
- [ ] Cornet · `eb-cornet`
- [ ] Cornet · `c-cornet`
- [ ] Cornet · `bb-cornet`
- [ ] Cornet · `a-cornet`
- [ ] Saxhorn · `saxhorn`
- [ ] Alto Horn · `f-alto-horn`
- [ ] Alto Horn · `eb-alto-horn`
- [ ] Baritone Horn · `baritone-horn`
- [ ] Baritone Horn (treble clef) · `baritone-horn-treble`
- [ ] Baritone Horn (Central European, treble clef) · `baritone-horn-central-europe-treble`
- [ ] Baritone Horn (Central European) · `baritone-horn-central-europe`
- [ ] Posthorn · `posthorn`
- [ ] Piccolo Trumpet · `bb-piccolo-trumpet`
- [ ] piccolo-trumpet · `piccolo-trumpet`
- [ ] Piccolo Trumpet · `a-piccolo-trumpet`
- [ ] Trumpet · `f-trumpet`
- [ ] Trumpet · `e-trumpet`
- [ ] Trumpet · `eb-trumpet`
- [ ] Trumpet · `d-trumpet`
- [ ] Trumpet · `c-trumpet`
- [x] ~~Trumpet · `trumpet`~~
- [ ] Trumpet · `bb-trumpet`
- [ ] Trumpet · `a-trumpet`
- [ ] Pocket Trumpet · `pocket-trumpet`
- [ ] Slide Trumpet · `slide-trumpet`
- [ ] Tenor Trumpet · `tenor-trumpet`
- [ ] Bass Trumpet · `eb-bass-trumpet`
- [ ] Bass Trumpet · `c-bass-trumpet`
- [ ] bass-trumpet · `bass-trumpet`
- [ ] Bass Trumpet · `bb-bass-trumpet`
- [ ] Baroque Trumpet · `f-baroque-trumpet`
- [ ] Baroque Trumpet · `eb-baroque-trumpet`
- [ ] Baroque Trumpet · `d-baroque-trumpet`
- [ ] Baroque Trumpet · `c-baroque-trumpet`
- [ ] Baroque Trumpet · `bb-baroque-trumpet`
- [ ] baroque-trumpet · `baroque-trumpet`
- [ ] Bugle · `bugle`
- [ ] Soprano Bugle · `soprano-bugle`
- [ ] Alto Bugle · `alto-bugle`
- [ ] Mellophone · `mellophone`
- [ ] Baritone Bugle · `baritone-bugle`
- [ ] Euphonium Bugle · `euphonium-bugle`
- [ ] Mellophone Bugle · `mellophon-bugle`
- [ ] Contrabass Bugle · `contrabass-bugle`
- [ ] Fiscorn · `fiscorn`
- [ ] Flugelhorn · `flugelhorn`
- [ ] Kuhlohorn · `kuhlohorn`
- [ ] Alto Ophicleide · `f-alto-ophicleide`
- [ ] Alto Ophicleide · `eb-alto-ophicleide`
- [ ] ophicleide · `ophicleide`
- [ ] Bass Ophicleide · `c-bass-ophicleide`
- [ ] Bass Ophicleide · `bb-bass-ophicleide`
- [ ] Contrabass Ophicleide · `eb-contrabass-ophicleide`
- [ ] Cornettino · `cornettino`
- [ ] cornett · `cornett`
- [ ] Soprano Cornett · `soprano-cornett`
- [ ] Alto Cornett · `alto-cornett`
- [ ] Tenor Cornett · `tenor-cornett`
- [ ] Serpent · `serpent`
- [ ] Soprano Trombone · `soprano-trombone`
- [ ] Alto Trombone · `alto-trombone`
- [ ] Tenor Trombone · `tenor-trombone`
- [x] ~~Trombone · `trombone`~~
- [ ] Trombone (treble clef) · `trombone-treble`
- [ ] Bass Trombone · `bass-trombone`
- [ ] Contrabass Trombone · `contrabass-trombone`
- [ ] Cimbasso · `cimbasso`
- [ ] Alto Sackbut · `alto-sackbut`
- [ ] Tenor Sackbut · `tenor-sackbut`
- [ ] Bass Sackbut · `bass-sackbut`
- [ ] Euphonium · `euphonium`
- [ ] Euphonium (treble clef) · `euphonium-treble`
- [x] ~~Tuba (unspecified) · `tuba`~~
- [ ] f-tuba · `f-tuba`
- [ ] eb-tuba · `eb-tuba`
- [ ] Bass Tuba · `bass-eb-tuba`
- [ ] Bass Tuba · `bass-f-tuba`
- [ ] Bass Tuba (treble clef) · `eb-tuba-treble`
- [ ] Contrabass Tuba · `c-tuba`
- [ ] Contrabass Tuba · `bb-tuba`
- [ ] Contrabass Tuba (treble clef) · `bb-tuba-treble`
- [ ] Sub-Contrabass Tuba · `subcontrabass-tuba`
- [ ] Sousaphone · `bb-sousaphone`
- [ ] Sousaphone (treble clef) · `bb-sousaphone-treble`
- [ ] Sousaphone (concert pitch) · `sousaphone`
- [ ] Helicon · `helicon`
- [ ] Conch · `conch`
- [ ] Horagai · `horagai`
- [ ] Alphorn · `alphorn`
- [ ] Rag Dung · `rag-dung`
- [ ] Didgeridoo · `didgeridoo`
- [ ] Shofar · `shofar`
- [ ] Vuvuzela · `vuvuzela`

### Pitched percussion (46)

- [ ] Timpani · `timpani`
- [ ] Roto-Toms · `roto-toms`
- [ ] Tubaphone · `tubaphone`
- [ ] Lead Steel Pan · `soprano-steel-drums`
- [ ] Double Tenor Steel Pans · `alto-steel-drums`
- [ ] Double Second Steel Pans · `tenor-steel-drums`
- [ ] Guitar Steel Pans · `guitar-steel-drums`
- [ ] Triple Cello Steel Pans · `cello-steel-drums`
- [ ] Four Cello Steel Pans · `cello-steel-drums-four`
- [ ] Tenor Bass Steel Pans · `tenor-bass-steel-drums`
- [ ] Steel Pans · `steel-drums`
- [ ] Bass Steel Pans · `bass-steel-drums`
- [ ] Glockenspiel · `glockenspiel`
- [ ] Xylophone · `xylophone`
- [ ] Xylomarimba · `xylomarimba`
- [ ] Vibraphone · `vibraphone`
- [ ] Dulcimer · `dulcimer`
- [ ] Cimbalom · `cimbalom`
- [ ] Marimba (grand staff) · `marimba`
- [ ] Marimba (single staff) · `marimba-single`
- [ ] Bass Marimba · `bass-marimba`
- [ ] Contrabass Marimba · `contrabass-marimba`
- [ ] Crotales · `crotales`
- [ ] Almglocken · `almglocken`
- [ ] Chimes · `tubular-bells`
- [ ] Carillon · `carillon`
- [ ] Tuned Gongs · `tuned-gongs`
- [ ] Handbells · `hand-bells`
- [ ] Handchimes · `hand-chimes`
- [ ] Orff Soprano Glockenspiel · `orff-soprano-glockenspiel`
- [ ] Orff Alto Glockenspiel · `orff-alto-glockenspiel`
- [ ] Orff Soprano Metallophone · `orff-soprano-metallophone`
- [ ] Orff Soprano Xylophone · `orff-soprano-xylophone`
- [ ] metallophone · `metallophone`
- [ ] Orff Alto Metallophone · `orff-alto-metallophone`
- [ ] Orff Alto Xylophone · `orff-alto-xylophone`
- [ ] Orff Bass Metallophone · `orff-bass-metallophone`
- [ ] Orff Bass Xylophone · `orff-bass-xylophone`
- [ ] Flexatone · `flexatone`
- [ ] Musical Saw · `musical-saw`
- [ ] Musical Glasses · `musical-glasses`
- [ ] Glass Harmonica · `glass-harmonica`
- [ ] Tuned Klaxon Horns · `tuned-klaxon-horns`
- [ ] Alto Kalimba · `alto-kalimba`
- [ ] Kalimba · `kalimba`
- [ ] Treble Kalimba · `treble-kalimba`

### Unpitched percussion (99)

- [ ] Automobile Brake Drums · `automobile-brake-drums`
- [ ] Bongos · `bongos`
- [ ] Janggu · `janggu`
- [ ] Samul Janggu · `samul-janggu`
- [ ] Sanjo Janggu · `sanjo-janggu`
- [ ] Ko-Tsuzumi · `ko-tsuzumi`
- [ ] O-Tsuzumi · `o-tsuzumi`
- [ ] Chinese Tom-Toms · `chinese-tom-toms`
- [ ] Sogo · `sogo`
- [ ] Bass Drum · `bass-drum`
- [ ] Okedo-Daiko · `okedo-daiko`
- [ ] Snare Drum · `snare-drum`
- [ ] Concert Toms · `tom-toms`
- [ ] Congas · `congas`
- [ ] Shime-Daiko · `shime-daiko`
- [ ] Kakko · `kakko`
- [ ] Xiaogu · `xiaogu`
- [ ] Doumbek · `doumbek`
- [ ] Djembe · `djembe`
- [ ] Cajón · `cajon`
- [ ] Cuíca · `cuica`
- [ ] Drum Kit (large) · `drumset`
- [ ] Drum Kit (minimal) · `drum-kit-4`
- [x] ~~Drum Kit (common) · `drum-kit-5`~~
- [ ] Field Drum · `military-drum`
- [ ] Frame Drum · `frame-drum`
- [ ] Bangu · `bangu`
- [ ] Piccolo Snare · `piccolo-snare-drum`
- [ ] Slit Drum · `slit-drum`
- [ ] Tablas · `tablas`
- [ ] Timbales · `timbales`
- [ ] Buk · `buk`
- [ ] Samul Buk · `samul-buk`
- [ ] Sori Buk · `sori-buk`
- [ ] Taiko · `taiko`
- [ ] Tsuri-Daiko · `tsuri-daiko`
- [ ] Miya-Daiko · `miya-daiko`
- [ ] Dagu · `dagu`
- [ ] Anvil · `anvil`
- [ ] Shōko · `shoko`
- [ ] Kane · `kane`
- [ ] Bell Plate · `bell-plate`
- [ ] Bell Tree · `bell-tree`
- [ ] Bowl Gongs · `bowl-gongs`
- [ ] Chains · `chains`
- [ ] China Cymbal · `china-cymbal`
- [ ] Opera Gong · `opera-gong`
- [ ] Wind Gong · `wind-gong`
- [ ] Daluo · `daluo`
- [ ] Xiaoluo · `xiaoluo`
- [ ] Dabo · `dabo`
- [ ] Naobo · `naobo`
- [ ] Kkwaenggwari · `kkwaenggwari`
- [ ] Cowbell · `cowbell`
- [ ] Agogô Bells · `agogo-bells`
- [ ] Suspended Cymbal · `crash-cymbal`
- [ ] Hand Cymbals · `cymbal`
- [ ] Finger Cymbals · `finger-cymbals`
- [ ] Hi-hat · `hi-hat`
- [ ] Iron Pipes · `iron-pipes`
- [ ] Mark Tree · `mark-tree`
- [ ] Metal Castanets · `metal-castanets`
- [ ] Metal Wind Chimes · `metal-wind-chimes`
- [ ] Ride Cymbal · `ride-cymbal`
- [ ] Sleigh Bells · `sleigh-bells`
- [ ] Splash Cymbal · `splash-cymbal`
- [ ] Tam-tam · `tam-tam`
- [ ] Jing · `jing`
- [ ] Thundersheet · `thundersheet`
- [ ] Triangle · `triangle`
- [ ] Bamboo Wind Chimes · `bamboo-wind-chimes`
- [ ] Castanets · `castanets`
- [ ] Claves · `claves`
- [ ] Ban · `ban`
- [ ] Güiro · `guiro`
- [ ] Temple Blocks · `temple-blocks`
- [ ] Log Drum · `log-drum`
- [ ] Wood Blocks · `wood-blocks`
- [ ] Bangzi · `bangzi`
- [ ] Wooden Wind Chimes · `wooden-wind-chimes`
- [ ] Cabasa · `cabasa`
- [ ] Glass Wind Chimes · `glass-wind-chimes`
- [ ] Maracas · `maracas`
- [ ] Quijada · `quijada`
- [ ] Ratchet · `ratchet`
- [ ] Sandpaper Blocks · `sandpaper-blocks`
- [ ] Shaker · `shaker`
- [ ] Shekere · `shekere`
- [ ] Shell Wind Chimes · `shell-wind-chimes`
- [ ] Stones · `stones`
- [ ] Tambourine · `tambourine`
- [ ] Tubo · `tubo`
- [ ] Vibraslap · `vibraslap`
- [ ] Whip · `whip`
- [ ] Cannon · `cannon`
- [ ] Bird Call · `bird-call`
- [ ] Ocean Drum · `ocean-drum`
- [ ] General MIDI Percussion · `percussion-synthesizer`
- [ ] Mixed Percussion · `percussion`

### Marching percussion (5)

- [ ] Marching Snare Drum · `marching-snare`
- [ ] Marching Tenor Drums · `marching-tenor-drums`
- [ ] Show-Style Tenors · `marching-show-tenors`
- [ ] Marching Bass Drums · `marching-bass-drums`
- [ ] Marching Cymbals · `marching-cymbals`

### Body percussion (4)

- [ ] Finger Snap · `finger-snap`
- [ ] Hand Clap · `hand-clap`
- [ ] Slap · `slap`
- [ ] Stamp · `stamp`

### Vocals (18)

- [ ] Boy Soprano · `boy-soprano`
- [ ] Soprano · `soprano`
- [ ] Soprano (C clef) · `soprano-c-clef`
- [ ] Mezzo-soprano · `mezzo-soprano`
- [ ] Mezzo-soprano (C clef) · `mezzo-soprano-c-clef`
- [ ] Countertenor · `countertenor`
- [ ] Alto · `alto`
- [ ] Alto (C clef) · `alto-c-clef`
- [ ] Contralto · `contralto`
- [ ] Tenor · `tenor`
- [ ] Tenor (C clef) · `tenor-c-clef`
- [ ] Baritone · `baritone`
- [ ] Baritone (C clef) · `baritone-c-clef`
- [ ] Voice · `voice`
- [ ] Bass · `bass`
- [ ] Women · `women`
- [ ] Men · `men`
- [ ] Kazoo · `kazoo`

### Keyboards (18)

- [ ] Celesta · `celesta`
- [ ] Clavichord · `clavichord`
- [ ] Clavinet · `clavinet`
- [ ] Harpsichord · `harpsichord`
- [ ] Virginal · `virginal`
- [x] ~~Electric Piano · `electric-piano`~~ → CP80 and Wurlitzer
- [x] ~~Grand Piano · `grand-piano`~~ → Grand Piano
- [ ] Honky Tonk Piano · `honky-tonk-piano`
- [x] ~~Piano · `piano`~~ → Grand Piano
- [ ] Toy Piano · `toy-piano`
- [x] ~~Upright Piano · `upright-piano`~~ → Upright Piano
- [ ] Hammond Organ · `hammond-organ`
- [ ] Organ · `organ`
- [ ] Percussive Organ · `percussive-organ`
- [ ] Pipe Organ · `pipe-organ`
- [ ] Rotary Organ · `rotary-organ`
- [ ] Harmonium · `harmonium`
- [ ] Reed Organ · `reed-organ`

### Electronic instruments (27)

- [ ] Mallet Synthesizer · `mallet-synthesizer`
- [ ] Ondes Martenot · `ondes-martenot`
- [ ] Atmosphere Synthesizer · `atmosphere-synth`
- [ ] Bass Synthesizer · `bass-synthesizer`
- [ ] Bowed Synthesizer · `bowed-synth`
- [ ] Brass Synthesizer · `brass-synthesizer`
- [ ] Brightness Synthesizer · `brightness-synth`
- [ ] Choir Synthesizer · `choir-synth`
- [ ] Crystal Synthesizer · `crystal-synth`
- [ ] Echoes Synthesizer · `echoes-synth`
- [ ] Effect Synthesizer · `effect-synth`
- [ ] Goblins Synthesizer · `goblins-synth`
- [ ] Halo Synthesizer · `halo-synth`
- [ ] Metallic Synthesizer · `metallic-synth`
- [ ] New Age Synthesizer · `new-age-synth`
- [ ] Pad Synthesizer · `pad-synth`
- [ ] Poly Synthesizer · `poly-synth`
- [ ] Rain Synthesizer · `rain-synth`
- [ ] Saw Synthesizer · `saw-synth`
- [ ] Sci-fi Synthesizer · `sci-fi-synth`
- [ ] Sine Synthesizer · `sine-synth`
- [ ] Soundtrack Synthesizer · `soundtrack-synth`
- [ ] Square Synthesizer · `square-synth`
- [ ] String Synthesizer · `string-synthesizer`
- [ ] Sweep Synthesizer · `sweep-synth`
- [ ] Theremin · `theremin`
- [ ] Warm Synthesizer · `warm-synth`

### Plucked strings (98)

- [x] ~~Irish Harp · `irishHarp`~~
- [ ] Harp · `harp` (concert pedal harp)
- [ ] Cavaquinho · `cavaquinho`
- [ ] Cavaquinho (tablature) · `cavaquinho-tablature`
- [ ] Soprano Guitar · `soprano-guitar`
- [ ] Alto Guitar · `alto-guitar`
- [x] ~~Electric Guitar · `electric-guitar`~~ → Electric Guitar
- [ ] Electric Guitar (treble clef) · `electric-guitar-treble-clef`
- [x] ~~Acoustic Guitar · `guitar-steel`~~ → Acoustic Guitar
- [ ] Acoustic Guitar (treble clef) · `guitar-steel-treble-clef`
- [x] ~~Classical Guitar · `guitar-nylon`~~ → Nylon Guitar
- [ ] Guitar (treble clef) · `guitar-nylon-treble-clef`
- [ ] Electric Guitar (tablature) · `electric-guitar-tablature`
- [ ] Classical Guitar (tablature) · `guitar-nylon-tablature`
- [ ] Acoustic Guitar (tablature) · `guitar-steel-tablature`
- [ ] Pedal Steel Guitar · `pedal-steel-guitar`
- [ ] Baritone Guitar · `baritone-guitar`
- [ ] Contra Guitar · `contra-guitar`
- [ ] 7-string Guitar · `7-string-guitar`
- [ ] 7-string Guitar (tablature) · `7-string-guitar-tablature`
- [ ] 11-string Alto Guitar · `11-string-alto-guitar`
- [ ] 12-string Guitar · `12-string-guitar`
- [ ] 5-str. Electric Bass · `5-string-electric-bass`
- [ ] 5-str. Electric Bass (high C/tenor) · `5-string-electric-bass-high-c`
- [ ] 5-str. Electric Bass (tablature) · `5-string-electric-bass-tab`
- [ ] 5-str. Electric Bass (high C/tenor) (tablature) · `5-string-electric-bass-tab-high-c`
- [ ] 6-str. Electric Bass · `6-string-electric-bass`
- [ ] 6-str. Electric Bass (tablature) · `6-string-electric-bass-tab`
- [x] ~~Bass Guitar · `bass-guitar`~~ → Electric Bass
- [ ] Electric Bass · `electric-bass`
- [ ] Fretless Electric Bass · `fretless-electric-bass`
- [ ] acoustic-bass · `acoustic-bass`
- [x] ~~Acoustic Bass Guitar · `acoustic-bass-guitar`~~ → Acoustic Bass
- [ ] Double Bass (plucked) · `double-bass-plucked`
- [ ] Bass Guitar (tablature) · `bass-guitar-tablature`
- [ ] Electric Bass (tablature) · `electric-bass-4-str-tab`
- [ ] Banjo · `banjo`
- [ ] Tenor Banjo · `tenor-banjo`
- [ ] Banjo (tablature) · `banjo-tablature`
- [ ] Irish Tenor Banjo · `irish-tenor-banjo`
- [ ] Irish Tenor Banjo (tablature) · `irish-tenor-banjo-tablature`
- [x] ~~Tenor Ukulele · `tenor-ukulele`~~ → Tenor Ukulele
- [ ] Ukulele · `ukulele`
- [ ] Ukulele (low G) · `ukulele-low-g`
- [ ] Ukulele (tablature) · `ukulele-4-str-tab`
- [ ] Baritone Ukulele · `baritone-ukulele`
- [x] ~~Mandolin · `mandolin`~~ → Mandolin
- [ ] Mandolin (tablature) · `mandolin-tablature`
- [ ] Alto Mandola · `alto-mandola`
- [ ] Mandola · `mandola`
- [ ] Tenor Mandola · `tenor-mandola`
- [ ] Octave Mandolin · `octave-mandolin`
- [ ] Mandocello · `mandocello`
- [ ] Mtn. Dulcimer · `mtn-dulcimer-std`
- [ ] Mtn. Dulcimer (tablature) · `mtn-dulcimer-std-chrom-tab`
- [ ] Mtn. Dulcimer - Baritone · `mtn-dulcimer-baritone`
- [ ] Mtn. Dulcimer - Baritone (tablature) · `mtn-dulcimer-bartn-chrom-tab`
- [ ] Mtn. Dulcimer - Bass · `mtn-dulcimer-bass`
- [ ] Mtn. Dulcimer - Bass (tablature) · `mtn-dulcimer-bass-chrom-tab`
- [ ] Lute · `lute`
- [ ] Lute (tablature) · `lute-tablature`
- [ ] Tenor Lute · `ren.-tenor-lute-5-course`
- [ ] Tenor Lute · `ren.-tenor-lute-6-course`
- [ ] Tenor Lute · `ren.-tenor-lute-7-course`
- [ ] Tenor Lute · `ren.-tenor-lute-8-course`
- [ ] Tenor Lute · `ren.-tenor-lute-9-course`
- [ ] Tenor Lute · `ren.-tenor-lute-10-course`
- [ ] Tenor Lute · `baroque-lute-13-course`
- [ ] Theorbo · `theorbo-14-course`
- [ ] Archlute · `archlute-14-course`
- [ ] Piccolo Balalaika · `balalaika-piccolo`
- [ ] balalaika · `balalaika`
- [ ] Prima Balalaika · `balalaika-prima`
- [ ] Secunda Balalaika · `balalaika-secunda`
- [ ] Alto Balalaika · `balalaika-alto`
- [ ] Bass Balalaika · `balalaika-bass`
- [ ] Contrabass Balalaika · `balalaika-contrabass`
- [ ] Bouzouki · `bouzouki-3-course`
- [ ] Bouzouki · `bouzouki-4-course`
- [ ] Guzheng · `guzheng`
- [ ] Guqin · `guqin`
- [ ] Pipa · `pipa`
- [ ] Yangqin · `yangqin`
- [x] ~~Gayageum · `gayageum`~~ (Kayagum Zither)
- [x] ~~Koto · `koto`~~
- [x] ~~Oud · `oud`~~
- [ ] Shamisen · `shamisen`
- [ ] Sitar · `sitar`
- [ ] Prim · `prim`
- [ ] Brač · `brac`
- [ ] Bugarija · `bugarija`
- [ ] Berda · `berda`
- [ ] Čelo · `celo`
- [ ] Bandurria · `bandurria`
- [ ] Bandurria (tablature) · `bandurria-tablature`
- [ ] Laúd · `laud`
- [ ] Laúd (tablature) · `laud-tablature`
- [ ] Canarian Timple · `timple-canario`
- [ ] Canarian Timple (tablature) · `timple-canario-tablature`

### Strings (23)

- [ ] Strings · `strings`
- [ ] double-bass · `double-bass`
- [x] ~~Violin · `violin`~~
- [ ] Violins (section) · `violins`
- [ ] Viola · `viola`
- [ ] Violas (section) · `violas`
- [x] ~~Violoncello · `violoncello`~~ → Cello
- [ ] Violoncellos (section) · `violoncellos`
- [x] ~~Contrabass · `contrabass`~~ → Upright Bass, with estimated arco
- [ ] Contrabasses (section) · `contrabasses`
- [ ] Treble Viol · `treble-viol`
- [ ] Alto Viol · `alto-viol`
- [ ] Pardessus de viole · `pardessus-de-viole`
- [ ] Tenor Viol · `tenor-viol`
- [ ] Baryton · `baryton`
- [ ] Bass Viol · `viola-da-gamba`
- [ ] Bass Viol (tablature) · `viola-da-gamba-tablature`
- [ ] Violone · `violone`
- [ ] Violone · `d-violone`
- [ ] Octobass · `octobass`
- [ ] Erhu · `erhu`
- [ ] Nyckelharpa · `nyckelharpa`
- [ ] Ajaeng · `ajaeng`
