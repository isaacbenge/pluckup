# Pluck Up

An audio-first, multi-track editor for the browser. Play a score, shape individual oscillators and export the result. The editor is an independent application. It does not load MuseScore Studio or its project files.

## Run locally and package

Use Node 18 or later. Run `npm start` and open the HTTP address printed by the server. Browser modules and workers need HTTP. The runtime files are already in the project. The app and packaging scripts have no external runtime dependencies.

- `npm test` checks ownership, validation, save hydration, note entry, shared timing, independent track routing, mixdown, TAB fingering, phase cancellation, FFT, loudness and peak control.
- `npm run build` produces `dist/itch` from an explicit allowlist.
- `npm run itch:zip` rebuilds and verifies `pluck-up-itch.zip` on Windows. Upload as an HTML project when ready. A 1280 × 720 or larger landscape embed with fullscreen enabled is a good starting size. Use HTTPS for MP4 and permit downloads in the embedding frame.

## Make a custom instrument

1. Open **Add staff → Instrument Workshop** or **Instrument Settings → Instrument Workshop**. Choose **Choose a recording** for a single sound or a solo performance. Choose **Multiple recordings** to start with a main take and add examples. Files stay on your device.
2. Drag the selection across the waveform or enter a start and length. Choose **15 ms to 3 seconds** with a single clean attack and as much decay as possible. For background hiss, include a little quiet room tone. Compare **Original**, **Cleaned** and **Removed noise**. Lower Cleanup if it removes the sound you want. For a stereo clip try one side if the mix sounds hollow.
3. Click **Shape instrument**. The suggested family is a starting point. Choose plucked strings, bowed strings, wind, reed, brass, mallets and hollow hits, drums, windchime, scratch and brush, or drops and rain. Set the root key and listen to nearby notes. **Keep tuning** preserves the measured detuning. **Fixed pitch** triggers the same nominal pitch on every key.
4. Compare **Short** (⅛ second) and **Long** (4 seconds) on the root key. Short notes release quickly. Long notes keep the initial strike and continue the ringing frequencies beyond the recording. The three-second limit applies only to the source selection. Clicking a Workshop note on the staff previews its written duration at the local tempo, up to eight seconds. Use Play to hear full ties and longer holds.
5. Play a pad to edit its name, semitone offset, velocity, hardness and trigger. New pads **Follow score**. **One shot** plays the recorded span even on a short note. For an older instrument, click **All pads follow score** to switch the whole board. Use a shared choke group to stop the previous sound when another pad plays.
6. Apply to the staff or save the instrument as a portable file. **Pads** below the staff changes the keyboard to eight pads. In this mode **1–8** trigger pads. Select mode auditions them, and the pencil enters score notes. Each note keeps its pitch and pad slot. **Instrument Settings → Edit instrument & pads** reopens the design.

### Record a güiro

When the recording contains several separate scrapes, choose **Use first scrape** or trim the selection yourself. **Scratch & brush** recognizes groups of short contacts that repeatedly excite the same resonance. The instrument keeps the timing and levels of up to 96 contacts. A longer held key continues the stroke at the last measured spacing. A güiro has no certain musical root, so set **Root key** where you want to play the original sound and enable **Keep tuning** to keep its exact frequency. Reimport the recording to analyze a sound created before this change.

### Test a note before saving

**Next recording** suggests one recording to improve. For example, if the low notes were all staccato it may suggest recording a low held note. Follow the button to review the recording, add an example or replace the indicated key. Check the suggested mapping before accepting. A single take is still enough to play.

Open **Sound check** from **Shape instrument**. Expand **Check individual takes** to see pitch, attack and release evidence for each take, separate ranges for held notes and other articulations, and the largest pitch gap. These are recording checks. They cannot guarantee that a generated note will sound right. Older instruments without those measurements show **Unverified**.

With at least three clear, separate pitches played the same way, **Leave out** temporarily removes all examples at one interior key and plays it from the remaining notes. When the main take is left out, the comparison uses a new root and automatic resonance tracking. Regular playback and saves keep all the selected notes. One cleaned example from the scan is kept in memory until the Workshop closes. A **Saved take** uses the stored Fourier reconstruction when that cleaned recording is unavailable.

For an independent test, choose a separate recording of the same instrument at a pitch you left out of the build. Use one isolated note with the same microphone position. Check the suggested key. That separate recording stays in the open dialog and is excluded from saved instruments and scores.

Compare **Cleaned take**, **Instrument** and **Pitch shift** at matched loudness. For a blind comparison, check **Start comparisons blind** before choosing the file. Listen to the recording, then A and B. Your selection reveals the identities locally. The key selector lets you check octave errors. The playback-speed comparison uses the cleaned main take from this session, or the reconstructed main take for a saved instrument. Legacy instruments without Fourier detail offer the first two sounds only.

**Resonances** shows supporting takes for the main frequencies. A match is evidence from another recording, never a probability. Low and high notes help reveal whether a peak shifts. **Pin to body** keeps a modeled resonance steady. **Follow pitch** moves it with the key. Listen an octave away with less Source detail, then raise it to check the whole sound. **Auto** restores the inferred behavior. Trimming a new main take clears those choices. For blown instruments the table shows which takes share each harmonic. Their harmonics already move with pitch.

### Scan a solo performance

Open **Instrument Workshop → Choose a recording**. If the opening sounds sustained and the file exceeds three seconds, the Workshop can take you straight to review. Otherwise click **Find held & short notes**. **Trim one sound** returns to the waveform. Use **Find plucked notes** for a series of plucks.

Play one note at a time with a short pause between notes. A held note and a detached attack can share a key. The scanner checks up to three minutes or 120 attacks, then keeps one candidate per pitch and articulation. It measures up to three seconds per note and keeps up to 24 selected takes. It can also separate a steady change of pitch without a pause. Check rapid runs, vibrato and overlapping notes by ear.

1. Confirm **Sound family** and use **Original** and **Built** to compare each note. Correct the pitch or change **Held** to **Staccato** if necessary. A note near a pitch boundary is flagged.
2. Choose **Build instrument**. The map lists the notes actually captured. **Short** and **Long** audition the root. Use **Manage recordings → Other mapped notes** to inspect or remove other articulations.
3. Use **Staccato** or **Staccatissimo** on the score to trigger the closest detached example. A gate shorter than 180 ms also favors detached attacks unless connected. With no held take nearby the model estimates the sustain from a short note. Recording additional held notes in different registers improves that estimate.

### Bow and pluck the same instrument

Choose **Violin** or **Cello** under **Add staff**, or choose **Bowed strings** when reviewing a recording. For a mixed performance, mark recovered plucks as **Pizzicato** before building. A single bow recording is enough to estimate a pluck. Both presets have recorded plucked and bowed examples.

Right-click a note or position on a string staff and choose **String sound → Arco · bow** or **Pizzicato · pluck**. Return to **Default string sound** to hear the staff’s normal technique. On a guitar or another plucked instrument, Arco estimates continuous bow pressure from its measured string response. On these instruments Pizzicato gives a shorter, damped finger pluck. Compare both in the Workshop. The [Horsehair and Steel score](examples/Horsehair-and-Steel.pluck.json) demonstrates violin, cello and guitar in turn.

### Make a wind, reed or brass instrument

Choose **Piccolo**, **Oboe**, **Trumpet** or **Tuba** directly under **Add staff**. To customize one, open **Instrument Settings → Edit a Workshop copy**. Applying changes creates a custom instrument on that staff and leaves the preset available. Try the [Four Breaths score](examples/Four-Breaths.pluck.json) to hear each in turn and then together.

Try [Bell and Reed](examples/Bell-and-Reed.pluck.json) for a short French horn, trombone, tuba and oboe study. Each instrument plays alone before the quartet enters. For trombone, compare **Staccato** to the same pitch held. **Breath & attack** changes the tongue sound. **Release** changes how long the room rings. Set Release to zero to remove the room. The tuba includes a louder take that comes in as you move from *mf* toward *fff*.

Record a single clear note for one to two seconds, including its start. **Wind** suits flute, piccolo and whistle, **Reed** suits clarinet and oboe, and **Brass** suits trumpet, horn and tuba. Check the suggested family and root. Similar tones can be ambiguous. Try **Scale** to hear eight pitches in sequence. **Warmth** softens the upper harmonics. The other control changes air flow, reed pressure or lip pressure. **Source detail** brings in the recorded attack and changes in tone, pressure and tuning. Right-click notes on the staff for the family’s techniques.

One take works. For a larger range add low and high notes at a similar strength, then a soft or strong take near the main pitch. A short clip without a steady portion uses its resonance peaks and may sound less like the instrument. The editor estimates unrecorded registers and techniques.

### Build a drum kit from recordings

Choose **Drums** and tap the destination pad to preview a sound. **Add kit** creates a standard drum staff. On an existing kit, open **Instrument Settings → Instrument Workshop** to replace just one pad. Save to the library to reuse a drum across projects or download its instrument file. **Customize drum kit → Sound** lists built-in banks, drums already in the song and library drums. **Load drum file** imports a portable sound directly onto a pad. Choose the beater, damping, tuning, level and pan there. The project embeds each used profile.

Use **Mallets & hollow hits** for woodblocks, marimba bars, castanets and taps on vessels. Use **Scratch & brush** for a güiro or a zipper. Both families transpose the recorded contact across the keyboard. With **Source detail** at 100, a natural hit uses only the captured Fourier sound. **Set all to One shot** preserves the entire hit, even on short notes. **Fixed pitch** separately disables transposition. For a tuned membrane, choose **Drums** and enable **Play as a pitched instrument instead**. For a shower of impacts in **Drops & rain**, raise density above 45.

### Make a plucked instrument from one performance

Choose **Instrument Workshop → Choose a recording → Find plucked notes**. The scanner reads up to the first three minutes or 120 attacks on your device. Keep up to 24 pitches. Listen to **Original** and **Built** for each candidate, correct the assigned key if necessary, and uncheck any stray sounds. **Lowest + highest** makes a two-note version. **Auto select** restores the spread across the file. **Build instrument** opens the usual soundboard.

- For a natural instrument, play one note normally and let it decay before the next. Two clear notes a register apart help more than two copies of the same pluck. For a zither, include a few middle strings if their tone changes suddenly.
- For arpeggios, **Separated** means the scanner measured the ringing string before the next pick and reduced it in the new note. **Estimated tail** means there was too little clear decay, so the Workshop continued the strongest oscillations. For an intentionally dry sound, keep the note short in the score.
- **From chord** marks notes extracted from a simultaneous two- or three-note pluck. **Original** plays the full chord. **Built** plays the selected key. Each pitch needs distinct harmonics at the attack and during the decay. Dense strums, octaves and very short chords can merge. An isolated pluck is still the clearest reference.
- **Paired** means two strings ringing as one note, as on an oud. The number in cents estimates how far apart the strings are tuned. Play the pair together and let it ring for one to two seconds. The Workshop checks for the same tuning split across several harmonics and measures how their combined volume pulses. It keeps both strings on one key and uses that spacing when transposing and sustaining notes. Perfect unisons and very slow beats can be indistinguishable from a single string.
- On a key between recorded strings, one take supplies the pick. The other resonances fade in from 24 to 100 ms. This works on saved instruments. To separate strings in a previously imported recording, scan the original file again.
- Manual trims retain up to three seconds. The automatic scan also follows the loudness of isolated sustained plucks for up to eight seconds. **Long ring** marks these. Later decay uses measured frequencies, a level curve and phase alignment. Notes beyond that evidence are approximations.
- The main, lowest and highest takes remain editable. Open **Manage recordings → Other mapped notes** to audition or remove intermediate takes. **Sound check** flags recorded keys. Try it with a new pitch you left out.
- For quick listening, open [Four Strings at Dawn](examples/Four-Strings-at-Dawn.pluck.json). The first four bars feature **Kayagum Zither**, **Koto**, **Oud** and **Irish Harp** in that order, followed by four bars together. Find them under **Add staff**. Open **Instrument Settings → Edit a Workshop copy** to customize one.

For wind, reed, brass and bowed instruments, choose **Find held & short notes**. Keep held and staccato takes separately. When a note falls between two recorded pitches with the same articulation, the first 100 ms draw on the strength and timing of individual harmonics in both recordings. Connected notes skip the new attack.

### Refine an instrument with extra takes

In **Multiple recordings**, choose up to seven files together or add them individually. The first file opens as **Main take**. Trim one clear note at normal strength and click **Use main take**. Select a role below, then choose a waiting file, browse or select **Use another section** from the last recording. Only accepted takes are saved. Keep the microphone in the same place. Include one attack per selection and let it ring out. You can also start with one sound and click **Add recordings** later.

| Take | What to play | Where to hear it |
| --- | --- | --- |
| Low note / High note | Play a little lower or higher at normal strength. Even a whole step helps. Pitch mapping is automatic. | Keys in that register favor the example. The full keyboard stays available. Turn off **Fixed pitch** to hear pitch changes. |
| Soft / Aggressive | The main note gently or firmly. Avoid clipping. | Quieter and louder note velocities, pad velocities and score dynamics. Try **p** and **fff**. |
| Muted | Dampen the main note as you play it. | Palm mutes, dead notes, chunks and chord mutes on plucked strings. **Staccatissimo** works for all six families. |
| Second take | Repeat the main note at normal strength. | **Humanize** varies attacks. **New take** changes the sequence. Set Humanize to zero to turn off variation. |

Compare **Main only** and **With takes**. If the pitches are too close to distinguish, the chosen role still guides tone color. **Adjust pitch mapping** lets you correct an estimate. Click **Shape instrument** to continue. **Manage recordings** lets you replace or remove a take later. **Edit trim** is available while the source file is open in the current Workshop session. The saved instrument keeps Fourier measurements for each take. Keep the recordings for future retrimming.

### Make a drum that keeps the sound of a word

Select the complete word, including its quiet ending. Listen to **Cleaned** to check that the consonants survived. Choose **Mallets & hollow hits** for a vessel or **Drums** for a membrane. Compare **Model only** and **My sound** at the root key. Raise **Source detail** to hear more of the word, or lower it to emphasize the strike. At zero you hear the original resonances and impact model alone. The default for a hollow hit is 78. Use **One shot** on a pad to let the whole word finish even on short notes.

Older files still open. The improved transposition can change how existing instruments sound. To recover detail, open the instrument, choose **Add original recording**, select the matching sound, then click **Add source detail** and save a new copy. The existing model, key, tuning and pad edits stay in place. The original audio is necessary because the earlier file omitted the changes between sounds.

**Privacy.** New instrument and project files contain a compact series of Fourier measurements that can reproduce recognizable speech. Setting the slider to zero leaves this information in the file. Only share a project or instrument if you are comfortable sharing the sound.

Long recordings are welcome. A mono or stereo RIFF WAV can be longer than three minutes. The worker reads PCM in chunks, including 8, 16, 24 and 32-bit integers and 32-bit float, at 8–192 kHz. The overview of very long files is approximate. Selected samples come from the original frames. Other formats depend on the browser's audio decoder and are limited to 64 MB and ten minutes. Use PCM WAV if a video or compressed file fails to open.

Projects retain the fitted numbers and board settings. Keep the original separately for retrimming. The named library uses IndexedDB and may be unavailable or cleared in an iframe. Download a portable instrument or project for a durable copy. No AI model, uploaded audio or sound service is required. [Test recordings and limits](Technique-comparisons.md#instrument-workshop) · [Planned improvements](Todo.md#custom-instruments-and-soundboards)

## Write and listen

The first session contains an original eight-bar example, *Autumn Light*. Open the project title menu to start a blank project, rename, load the example or save an editable JSON file. Local storage is best effort and depends on the browser's iframe settings. Save project files to keep independent versions.

- **Add staff** opens the instrument picker. Each row has its own notes, rests, instrument and synthesis patch. Scroll vertically for additional staves. All rows share the key, meter, tempo, playback position, bar navigation and zoom. Change instruments directly in a row using its name. This loads the new preset and keeps the pitches. Undo restores the previous patch.
- Select a staff number to target keyboard input or paste. **Instrument Settings** opens that row’s side panel. Select **Tone field** at the bottom to expand the combined spectrum, FFT or waveform. Both panels start closed.
- **M** mutes a staff. **S** solos one or more staves. These switches affect the complete mix, including exports. Auditioning an instrument remains possible when its staff is muted. Remove a staff with its trash icon. A nonempty staff prompts before removal. Undo restores its notes, tone and position.
- **New project** asks for a title, key signature, time signature and tempo before creating a blank four-bar score. Cancel keeps the current score. There are 30 major and minor keys, 13 meters and a 30–300 quarter-note BPM range.
- Click **⋯** to the left of a bar number to edit it. **From this bar** changes each updated setting independently until its next change. **This bar only** overrides the underlying values for one measure. **Inherit previous bar** removes all explicit settings at that bar. The top controls apply from the playhead bar. Changes in tempo are instantaneous at bar boundaries. Sustained notes follow the tempo across those boundaries.
- Keys set the default sharps and flats for staff entry. Toggle ♮ for a natural or click it again to follow the key. Changing key keeps recorded pitches. The ruler labels changes. The signature at the left edge follows the first visible bar. Zoom in to read crowded changes. Meters change bar lines while keeping notes at their musical ticks.
- Draw on the score, or use the piano for step entry. Hold Shift to add chord tones. In Select mode the keyboard auditions pitches. TAB uses standard four-string tuning for basses (E1–A1–D2–G2) and six-string guitar tuning for other voices, fret 0–24. Pitches without an available string have an ×.
- D draws, E erases, V selects, R toggles rests, 1–8 choose durations from breve through 64th. Different pitches can sound simultaneously. A rest replaces intersecting notes on its staff. In Select mode, change duration with the toolbar, move notes with the arrows or drag, and delete with Backspace or Delete.
- Press V and drag a box from empty space, Shift-click to add or remove notes, or use Ctrl/⌘+A for all events on the active staff. Use **Copy** or Ctrl/⌘+C, then **Paste** or Ctrl/⌘+V. Copy moves the cursor to the end of the selection. Click the ruler for a different paste point. Repeat paste to extend a phrase. Each group edit is one undo step. The internal clipboard preserves chords, spacing, velocities, compatible fingerings and explicit rests across projects within the same tab. Pasting replaces conflicting events, with the same rules as drawing.
- Click the ruler or tone display to seek. Space starts or pauses, Home rewinds. Zoom in for short durations. Bar controls add, trim empty trailing bars, jump, or copy a bar to the end. Notes beyond the end extend the project. Meter changes move bar lines and preserve the absolute musical timing.

### Continuous score

Each quarter note occupies 62 pixels at 100% zoom. A 4/4 bar therefore stays 248 pixels wide, and 3/4 takes 186 pixels. The last bar never stretches to fill the viewport. Middle-drag to pan in both directions. Wheel anywhere over the score to scroll vertically. Shift + wheel, trackpad horizontal scroll and the bottom scrollbar move through time. Use + and − to zoom, or click the percentage to reset. At 200% staves and notes double in size and bars are 1.5 times as wide. At very high zoom the vertical size stops at 300% while beat spacing keeps increasing for short subdivisions.

### Rhythm and phrasing

- In Draw, choose a duration, then toggle the dotted note with **.** or Shift-click the same button for a double dot. Both work on rests. In Select, these controls edit the selection.
- Click the **3** menu to choose a duplet through nonuplet. Custom ratios support 2–16 notes in the time of 1–16. For three eighths in one quarter beat choose eighth and 3:2, then enter three pitches. The setting stays active until **Straight notes**. Ctrl or Alt with 2–9 selects a preset where the browser allows. Applying a tuplet to a selection packs the selected attacks together in time order. Chord members occupy a single slot. Boundaries round to whole ticks at 960 ticks per quarter.
- Select consecutive notes and press **T** to tie matching pitches or **S** to slur the line. A tie plays as one sustained note using the initial attack. A slur keeps distinct pitches and connects them with overlap and a gentler attack. Press again to clear. A single selected note connects to the next adjacent note. If a matching pitch is missing, T creates a continuation of the same value when there is space. Connections follow adjacent notes on the staff.
- Use **G** or the small grace-note button and set a signed semitone interval. One short note sounds at the start of the written value and borrows up to 76 ms from it.

### Repeats and jumps

Click the clock beside Play, type a time such as **0:48.25** or **48.25**, then press **Enter**. **Escape** cancels. The clock follows the recording, including repeated sections and jumps, so you can go straight to a later pass. Playback continues if it was running. While you edit the time, the clock holds your entry and score shortcuts are inactive.

Right-click the ruler, open a bar’s **⋯ → Repeats & jumps**, or use the bottom bar menu at the playhead. Changes affect every staff. Check the order preview before applying. The editor retains one written copy of each note. Playback, loop, WAV, MP3 and MP4 use the expanded order. Clicking the ruler seeks to the first visit to a bar.

- Start repeat acts before the bar. End repeat acts after it and returns once. Without a start marker the repeat begins at the beginning or after the preceding repeat. Nested repeat pairs are supported.
- For **1, 2, 1, 3, 4**, put a start repeat on bar 1, first ending and end repeat on bar 2, and second ending on bar 3. For a multi-bar first ending mark its first bar, then the end repeat on its last bar. Two consecutive ending markers also imply a repeat immediately before the second ending.
- **D.C.** returns to the start. **D.S.** returns to Segno. **Al Fine** stops after the Fine bar on the return. **Al Coda** follows To Coda on the return and resumes at Coda. The player performs one return jump per run, skips repeats on the return and supports one Segno and one Coda destination. The panel flags missing destinations.
- Ctrl+Z undoes, Ctrl+Shift+Z redoes, Ctrl+S downloads the project. Playback pauses on hiding the tab. No audio starts on page load.

## Dynamics, technique and takes

Right-click a note in Score or TAB. On a touch screen choose Select, tap the note and choose **ƒ Expression**. Press **X** for the same editor. A selection lets you change one setting while keeping each note’s other markings. **Preview** auditions the first attack or chord with the chosen controls. Alternate picking previews a short sequence. **Apply** commits one undo step.

- Right-click empty space or a rest to set a position. In Select mode you can also click empty space, then press X. The snap grid follows the entry duration, up to one beat. Each setting continues on this staff until its next explicit change. A sustained note keeps the settings at its attack.
- Blue labels above the music are staff changes. Click a label to edit it. **End here** sets all staff controls back to normal. **Remove mark** restores what came before. Choose the first **Follow** option on one control to remove just its override.
- Rust labels below the music show note exceptions. **Clear** returns a note to the staff settings. Explicit note markings travel with notes when copied. Staff markings stay at the timeline position unless you duplicate the whole bar. String-only controls sleep while the staff plays a keyboard instrument.
- Choose a dynamic from pppp through ffff or select niente, sfz, fp or sfp. Choose articulation separately. The same menu on plucked instruments adds string sound, pick or chord stroke, pitch motion and interval. Try combining a light mute with alternate picking, or a sustained chord with a slow arpeggio.
- Write simultaneous pitches for strumming, sweeping or arpeggios. Choosing one of these on a chord targets the whole chord by default. A downstroke runs from low to high pitch. Double stop adds a fifth to an isolated note. Write a pair for another interval. Hammer-ons, pull-offs, bends and slides play within a note’s duration. They use the interval control and leave other written notes untouched.
- Under **Instrument Settings**, **Humanize** defaults to 28% on modeled plucked instruments, 16% on drums and 0% on keyboards. Set 0% for mechanical repeats or choose **New take** to vary a performance. Undo restores the previous take. The project saves the take number. The single-sine mode disables variation. Playback and exports resolve the same musical gestures. Quick auditions can vary each time.
- On a Workshop plucked string, **Vibrato · gentle** lets the pick land first. A small change in string tension accompanies a shift in the balance of the soundboard and strings. **Vibrato · wide shake** gives solo notes more pitch travel. Adjust **Body resonance** in the Workshop to change the strength of the body response.
- See [performance measurements and limits](Technique-comparisons.md) and the [development checklist](Todo.md). The 16-second project in `output/previews/Humanize comparison.pluck.json` alternates fixed and 85% variation every four seconds, first on a single note and then on two. `Pick and Bloom.pluck.json` in the same folder demonstrates three interacting staves.

### Shape a phrase

Select notes on a staff and press **X**. Choose **<** for crescendo or **>** for diminuendo. Pick the two dynamics and apply. A single note swells or fades across its duration. For a group, the first and last attacks receive the selected levels. Intermediate levels follow score time, with a smooth change in dB during held notes. Copy and paste keep each note’s portion of the curve. A fixed dynamic replaces it. **Remove** clears only the curve. The following notes resume the staff marking.

- **String direction** — Choose a chord. A down strum goes from low pitch to high and leaves strings ringing. A sweep briefly sounds each pitch in turn before landing on the last one. Up reverses the order. An isolated note stays one pitch in the score. Preview demonstrates the motion on a chord. For a single target try Rake or Reverse rake. To use a recording, select Plucked strings in the Workshop.
- **Muted strings** — Choose Dead note for a short single contact or combine it with a strum for a muted chord. Light palm mute leaves more of the note ringing. Tight palm mute damps the upper partials earlier. Rake and Reverse rake add three muted strokes leading into the written note. If a neighboring TAB string is unavailable, the sound uses a virtual interval of five semitones per string.
- **Piano** — Combine a keyboard gesture, pedal, inside-piano action and preparation. Try half pedal and an upward roll, then a bolt and muted pluck. For sympathetic resonance, hold a silent key and strike another note while it is held. Set sostenuto on the staff to catch the notes held at that point. Use End here to release it. Pedal tails have finite lengths.
- **Winds and brass** — Flute, piccolo, clarinet, oboe, trumpet, French horn, trombone and tuba use concert pitch. Pick an attack and ornament, then choose fingering, reed or bell color. Trills use the specified interval. The register key and overblowing can change the sounding pitch. A two-note trill or turn takes priority over repeated tongue attacks on the same note. In Instrument Settings, use **Breath & attack** to control the strength of the air and key transients with Resonance enabled. On flute try Breathy tone, a low D with Jet whistle, then a held Whistle tone. A jet ends after a short burst even when the written note is longer.
- **Drums** — Choose **Add staff → Drum Kit**. Draw on the five-line percussion staff or use the 14 labeled pads. Shift + tap layers hits. Select mode auditions. Arrow keys move one percussion position. A pedal or closed hat cuts the previous open hat. Choose **Instrument Settings → Customize drum kit** for Studio acoustic, Vintage rhythm or Digital punch. A preset resets the draft. Select a piece to change just its bank, beater, damping, tuning, stereo position and level. Apply makes one undoable change.

Run `node tools/showcase.mjs` to make four editable scores and MP3s in `output/previews`. **Crossing Strings** compares up and down gestures, mutes and rakes. **Bell and Breath** plays flute, clarinet, horn and trombone in turn. **Marigold** combines those four with piano and drums. **Copper Room** isolates the hats, crash, ride, bell and shells before a drum groove.

## Amp and effects

Open **Instrument Settings → Amp & effects** on an electric guitar, electric bass, CP80, Wurlitzer or Workshop plucked string. A new staff plays dry. Audition **Dry** and **With effects** to compare the same notes and take. Choose **Apply to staff** to keep the settings in the project. Switch **On** to **Bypassed** and apply to keep the controls for later. Cancel discards the draft. Resetting the instrument or assigning another one clears the amp.

- Try **Villa crunch** for clipped guitar chords and **Villa lead** for a more sustained line. **Driven stack** and **Velvet fuzz** push the distortion further. **Glass clean**, **Bass punch**, **Electric keys** and **Compressor only** give gentler starting points.
- **Drive** pushes the input into the amp. **Compression** smooths differences in level. Choose **Direct** to skip the distortion stage and **No cabinet** to remove speaker filtering. **Tone** tilts the balance, **Room** adds stereo reflections and **Wet mix** blends in the processed sound. At 0% the entire insert is bypassed. **Output** trims the result in dB. Lower **Instrument level** to sit further back in the mix with the same drive.
- Chords and note releases share one amp on their staff. Other staves keep their own processing. The source dots represent the original partials. Use the waveform or FFT to see the processed mix. Playback and file export use the same amp renderer before their respective master meters.
- Run `node tools/showcase.mjs --afterglow` to make an editable five-staff example and an MP3 in `output/previews`. Solo the two electric guitar rows in turn. Bars 3–4 feature the crunch chords and bars 5–8 carry the lead. Listen for the unamplified grand in the last two bars.

## Sound and output

Master volume starts at 50% each session and affects playback and previews. Instrument level also affects exports. Desktop Chrome was used for development. A browser's output volume cannot establish actual headphone sound pressure.

The worker renders 48 kHz stereo blocks. The mix uses K weighting, 400 ms blocks with 100 ms hops, absolute and relative gates and 4× intersample peak estimation from [ITU-R BS.1770-5](https://www.itu.int/rec/R-REC-BS.1770/en). Exports measure the whole song first, then apply a single downward trim targeting −23 LUFS, with a −4 dBTP ceiling and a −17 LUFS momentary limit. This preserves relative dynamics. Quiet material stays quiet. Lossy codecs may change the final readings slightly. Live playback uses short look-ahead blocks with slow gain recovery, a shared output ceiling and a separate monitor fader. The live trim can differ from the full-song trim.

- WAV uses 24-bit stereo PCM. Classic RIFF has a 4 GiB size limit.
- MP3 uses 320 kbps stereo LAME.
- MP4 is an animated tone field with a waveform and stereo audio, 1280 × 720 at 24 fps. The worker prefers H.264 and AAC with VP9 and Opus fallbacks when supported by WebCodecs. Availability depends on browser and device. Use localhost or HTTPS.
- There is no fixed bar count. File exports must fit available browser memory. The score view prioritizes timing over print engraving. Print layout, continuous hairpins and fingering-aware legato between separate notes remain on the checklist.

## How the instruments work

The runtime uses mathematical oscillators. `src/audio/profiles.js` contains spectral coefficients derived from 309 reference notes across 12 instruments. The MP3 sources cover 30 grand piano, 37 acoustic guitar, 30 upright piano, 39 mandolin, 29 nylon guitar, 17 electric guitar, 17 electric bass and 12 upright bass notes. The hollowbody acoustic bass uses 44 original mono PCM24 WAV files. The original lossless FLAC sources cover 22 CP80, 19 Wurlitzer EP200 and 13 tenor ukulele notes. There is no PCM, MP3 or sampled instrument playback in the ZIP. See [instrument sources and attribution](licenses/instruments.txt).

With Resonance enabled, the nearest measured pitch provides each harmonic's carrier and its time-varying sine and cosine weights. Offset, gain, polarity, tuning, phase and additional envelopes apply to each layer. The Click control excites a bank of short windowed sinusoidal modes derived from the attack residual. The highest piano keys include separate soundboard modes. Unmeasured pitches transpose the closest available profile. It is an approximation, particularly in extreme registers. The mandolin references span G3–A6 and the ukulele references span C4–C6. Changing instrument changes timbre. The acoustic bass models a Washburn AB95 hollowbody with a short speaking string length. The upright bass uses soft pizzicato. The bass WAV bank is mapped by sounding pitch, one octave below its file labels. The nylon guitar input marked D5 is centered near 622 Hz and mapped as D♯5.

Use **Tone editor → Single sine** for an isolated oscillator. Duplicate and invert a copy to demonstrate cancellation. Change phase, pitch or offset to hear interference. Up to 128 layers per note can be edited. Source spectrum dots sample the synthesis envelopes. FFT analyzes the summed mono mix before loudness processing. Waveform shows the two channels. The displayed source count includes short attack components.

### Plucked-string comparisons

Run `node tools/checkPluckedStrings.mjs` to hold out each interior pitch in turn. The [comparison notes](Technique-comparisons.md#plucked-string-scan) distinguish this interpolation test from matching the input recording. Run `node tools/checkWorkshop.mjs --legacy` for the older default pluck mix. The default run uses new instrument settings.

To recalibrate with authorized sources, pass the four WAV paths to `node tools/fitPluckedStrings.mjs` in kayagum, koto, oud, Irish harp order. Inspect the candidate lists under `output/kayagum` before rerunning with `--write`. The generated `src/music/capturedStringData.js` contains numerical profiles that reproduce individual notes. Source WAVs and analysis reports stay outside the build.

### Sustained instruments and bowed strings

With the ensemble and VSCO catalogs below in place, run `node tools/bowRefs.mjs` to retrieve the local bowed and plucked references. Run `node tools/fitBows.mjs` to review the scan report in `output/bow`. Add `--write` to rebuild the two string presets. Run `node tools/checkSustains.mjs "path/to/real_trombone.wav"` to check five wind exercises, both bowed presets and an optional supplied recording. The scan takes its timing and pitches from the audio. The separate preset calibration still requires the original exercise. See the [results and limits](Technique-comparisons.md#automatic-sustained-instruments).

### Workshop wind comparisons

With development dependencies installed, use `node tools/ensembleRefs.mjs` for the Philharmonia set and `node tools/workshopWindRefs.mjs` for the VSCO set. Run `node tools/compareWorkshopWinds.mjs` to analyze the local sustained notes, compare held-out recordings and render every semitone between the low and high takes. Add `--examples` to write portable numerical fits under `output/ensemble`. The comparison leaves built-in instruments unchanged. See [results and limits](Technique-comparisons.md#workshop-wind-recordings).

### Ensemble calibration

Run `node tools/checkRecordingGuide.mjs sustain "path/to/solo.wav"` for a wind or bowed recording or replace `sustain` with `pluck`. The tool prints the evidence summary and writes the first eligible three-way comparison under `output/quality`. See the [recording guide](Technique-comparisons.md#recording-guide) for thresholds and limits.

Run `node tools/checkWorkshop.mjs` with the local VSCO, guitar and nylon references for the [22-note Sound check study](Technique-comparisons.md#sound-check). It verifies the main wind measurements against the recordings, then compares each unused note with both the rendered instrument and a speed change of its cleaned main take.

The Four Breaths presets in `src/music/capturedWindData.js` use the four portable Workshop fits. The original flute, clarinet, horn and trombone register profiles live in `src/audio/ensembleData.js`. From the project root run `node tools/ensembleRefs.mjs` with curl and network access, then `node tools/fitEnsemble.mjs` after installing the development dependencies. Development references and comparisons stay in `output/ensemble`. Only the normal wind and brass notes contribute to this bank. See [comparison notes and limits](Technique-comparisons.md) and [credits](licenses/instruments.txt).

To rebuild the horn and trombone motion data, run `node tools/fitBoreMotion.mjs "path/to/real_trombone.wav"` with the original 13.47 second exercise, the local Philharmonia MP3 files and `output/ensemble/analysis.json` from the ensemble calibration. The time offsets are specific to that exercise. The tuba preset also uses the first 2.5 seconds of the VSCO `Tuba3_sus_A#1_v3_rr1_Mid.wav` as its Hard take. See the [comparison and limitations](Technique-comparisons.md#brass-and-reed-motion).

Run `node tools/fitWind.mjs` after `node tools/fitEnsemble.mjs` to rebuild `src/audio/windData.js`. This measures the spread around the first six harmonics in each register, plus 20 ms pitch and pressure changes for the sustained notes. At playback the engine uses small groups of nearby sines that move with the playable pitch. The reference recordings stay in `output/ensemble`. The shorter jet and key gestures use separate models in `src/audio/windExcitation.js`.

### Muted strings

The optional `node tools/fitStringTouch.mjs` step uses four muted MP3s from `node tools/ensembleRefs.mjs` and two pairs of WAVs from the playing reference commands below. Run it after both sets of references are available. It estimates the decay of three spectral regions in each pair. Only the averaged dB values go into `src/audio/stringTouchData.js`. The engine applies them to the selected patch’s complex partials and Workshop Fourier frames. The contact recordings stay outside the build. Recheck the timing and brightness with `node tools/compare-playing.mjs`. The comparison table includes the calibration examples.

### Drum calibration

Each of the three kits has separate closed, open and pedal hi-hats, crash, ride and ride bell. The staff and pad assignments stay the same in older projects. Their sound changes. The Vintage rhythm and Digital punch settings retain the old bank IDs for compatibility and now use differently voiced acoustic kits. Closed and pedal hats choke the preceding hat on the same staff in both score playback and pad auditions. The untouched crash can ring for over nine seconds. For a short crash, choose **Hand choke** on the note or adjust the damping on the piece.

The 56 models in `src/audio/drumData.js` come from [six CC0 acoustic libraries](https://audizer.com/free-drum-kits/acoustic/). Each uses 512-sample analysis windows at impact and 2,048-sample windows as it rings. Strong sinusoids retain phase. The remaining energy drives a stereo spectrum whose bands change independently at each time step. The inverse Fourier transform synthesizes the hit locally and reuses it within a bounded cache. The 24 default layers edit frequency bands. The top band includes the air above the cymbal. Turn down Click to soften the initial impact or Brightness for a darker sound.

To regenerate these models, run `node tools/drumReferences.mjs` with curl, tar and network access. It downloads and extracts the packs under `output/drums`. Run `node tools/fitDrums.mjs` and `node tools/compareDrums.mjs` to rebuild the data and write a comparison of each hit against its fitting input. The editor, automated tests and itch build use the committed data and need no downloads.

### Repeating the analysis

Only this optional process needs `npm ci` and network access for reference downloads. Run `npm run references`, `npm run calibrate` and `npm run compare`. The MP3s, FLACs, WAVs and analysis reports stay in `output/references` outside the runtime allowlist. Calibration fits up to 64 sustained carriers to each key and fits additional windowed sine components to the residual attack. The comparison uses square-root spectral magnitude cosine similarity at 60, 140, 350 and 850 ms. These are checks against the fitting inputs. They do not measure perceptual realism or performance on new recordings.

### Repeating the performance analysis

The optional developer measurements run locally. No build step needs a microphone or downloads a reference file. The root `untitled.wav` is a private input. Keep it outside version control. The 48 kHz mono analysis uses the twenty reviewed event windows specific to that file. Running `node tools/measure-touch.mjs` regenerates `src/audio/touch-data.js` with bounded relative deviations. Keep the checked-in table when that take is unavailable.

To reproduce the comparison table, use the public archives named in [the report](Technique-comparisons.md), observing their terms. The local scripts expect the same archive versions and small end-directory ranges. The range limits keep the multi-gigabyte archives out of this workspace. Run these commands from the project root in PowerShell with Node 18.17 or newer.

```powershell
New-Item -ItemType Directory -Path output -Force
curl.exe -fsSL --range 23741203027-23745403026 --max-filesize 4200000 -o output/eg-index.bin https://zenodo.org/records/15205644/files/EG-IPT.zip
curl.exe -fsSL --range 6745421615-6749621614 --max-filesize 4200000 -o output/ag-index.bin https://zenodo.org/records/10159492/files/aGPTset_z.zip
node tools/playing-references.mjs HB-couple/DI
node tools/acoustic-references.mjs
node tools/inspect-playing.mjs
node tools/compare-playing.mjs
```

## Extension points

Keep technique names, defaults, validation and inherited markings together in `src/music/expression.js` and `src/music/ensemble.js`. The warehouse owns registered staff marks and note overrides. The editor sends minimal patches through `StudioInterface`. `src/audio/performance.js` turns resolved markings into scheduled voices and time-varying partials. Reuse that path for future previews, exports and displays.

`StudioInterface` composes the registered model factory, `ScoreWarehouse`, observers, audio transport and file renderer once. The warehouse owns the composition, track map and event map. Events hold track IDs and integer start times, with 960 ticks per quarter note. Snapshots derive duration, fingering and bar information. Stable IDs and schema versions survive saves. Imports hydrate registered subclasses before replacing the document. Edits replace touched models, and undo history shares unchanged models. UI-only state includes selection, viewport and open menus. The controller owns an independent clipboard. The composition stores base settings and sparse per-field changes by zero-based bar. One-bar overrides sit in the change record’s `local` object. `src/music/timeline.js` derives sections with bar, tick and absolute time offsets shared by notation, playback, the spectrum, FFT and file renderers. Older files default to C major with no changes.

Add data-only variants to `src/music/definitions.js`. Add new behavioral model types in `src/music/models.js` and register them in `StudioInterface`. Snapshots include a per-track event index for the staves, an active track and the complete sorted event list for playback. The track order follows the warehouse map. Focusing a staff changes the edit target without restarting audio or creating an undo step. The renderer sums voices from all audible tracks before applying loudness control. The active track never sets the overall mix gain. Earlier single-track saves remain readable. Synthesis and file encoders consume snapshots independently of the notation UI. Avoid duplicating document state in workers or views.
