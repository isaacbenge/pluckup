import {tuplets,defaultSpace,graceSteps} from '../music/rhythm.js';
import {KEYS,meterName} from '../music/timeline.js';
import {icon} from './icons.js';
import {DURATIONS,MACROS,builtins as INSTRUMENTS,METERS,TEMPO,MAX_FRET} from '../music/definitions.js';

export const button = (id,label,symbol,text='',cls='') =>
  `<button id="${id}" title="${label}" aria-label="${label}" class="${cls}">${icon(symbol)}${text}</button>`;
const split = '<span class="split"></span>';
const option = (v,l=v) => `<option value="${v}">${l}</option>`;
export const meterOptions=METERS.map(m=>option(m,meterName(m))).join('');
export const keyOptions=[false,true].map(minor=>
  `<optgroup label="${minor?'Minor':'Major'}">${KEYS.filter(k=>k.minor===minor).map(k=>option(k.id,k.label)).join('')}</optgroup>`
).join('');
export const meterValue=value=>METERS.find(m=>String(m)===value);
export const instrumentOptions=Object.entries(INSTRUMENTS).map(([key,d])=>option(key,d.label)).join('');
const tool = (id,label,key) =>
  `<button data-tool="${id}" title="${label} (${key})" aria-label="${label}">${icon(id)}</button>`;
const slider = ([key,[label,min,max]]) => `
<label class="macro" data-key="${key}"><span>${label}</span><output></output>
<input type="range" min="${min}" max="${max}" aria-label="${label}" data-macro="${key}"></label>`;
const close = button('','Close','close','','dismiss');
export function layout() {
  return `<header>
    <div class="identity">
      <div class="brand"><img src="./assets/mark.svg" alt=""><span>Pluck Up</span></div>
      ${split}
      <button id="project" aria-label="Project menu" title="Project menu"><span id="title"></span>${icon('down',15)}</button>
      <div class="popover" id="files" hidden>
        ${button('rename','Rename project','draw','Rename')}
        ${button('new','New blank project','plus','New project')}
        ${button('open','Open project file','folder','Open project…')}
        ${button('save','Download project file','save','Save project…')}
        ${button('demo','Load example','score','Load example')}
        <hr>${button('guide','Keyboard shortcuts and help','help','Quick guide')}
        ${button('full','Toggle fullscreen','expand','Fullscreen')}
        <small id="autosave"></small>
      </div>
      <input id="file" type="file" accept=".json,.pluck,application/json" hidden>
    </div>
    <div class="transport">
      ${button('start','Back to start (Home)','start')}
      ${button('play','Play (Space)','play')}
      ${button('stop','Stop','stop')}
      ${button('loop','Loop song','loop')}
      <div class="playbackTime">
        <input id="time" aria-label="Playback time" aria-describedby="timeHelp" value="00:00.00"
          title="Jump to a time in minutes and seconds, or total seconds" type="text"
          maxlength="18" autocomplete="off" spellcheck="false" enterkeyhint="go">
        <div id="timeHelp"><b id="timeRange"></b><span id="timeTip" role="status"></span></div>
      </div>
      <div class="master" title="Master volume · Playback and previews only">
        ${button('mute','Mute playback','volume')}
        <input id="master" aria-label="Master volume" type="range" min="0" max="100">
        <output id="level" for="master"></output>
      </div>
    </div>
    <div class="actions">
      ${button('undo','Undo (Ctrl+Z)','undo')}${button('redo','Redo (Ctrl+Shift+Z)','redo')}
      ${split}${button('quickSave','Save project (Ctrl+S)','save')}
      ${button('export','Export','export','<span>Export</span>','accent')}
    </div>
  </header>
  <nav class="toolbar" aria-label="Notation tools">
    <div class="scroll-tools">
      <div class="tools">${tool('select','Select','V')}${tool('draw','Draw','D')}${tool('erase','Erase','E')}</div>
      ${split}
      <div class="durations">${DURATIONS.map((d,i) => `<button data-duration="${d.id}" title="${d.id} (${i+1})" aria-label="${d.id}"><span class="glyph">${d.note}</span></button>`).join('')}</div>
      ${split}
      <div class="rhythmTools">
        ${button('dot','Dotted value (.) · Shift for double dot','dotted')}
        <button id="tuplets" title="Tuplets (Ctrl + 2–9)" aria-label="Tuplets" aria-expanded="false" aria-controls="tupletMenu"><b>3</b>${icon('down',13)}</button>
      </div>
      <button id="rest" title="Enter rests (R)" aria-label="Rest"><span class="glyph">${DURATIONS[3].rest}</span><span>Rest</span></button>
      ${split}
      <div class="rhythmTools">
        ${button('tie','Tie same pitches or extend one note (T)','tie')}
        ${button('slur','Slur adjacent notes (S)','slur')}
        ${button('grace','Grace note (G)','grace')}
        <label class="select" id="graceChoice" title="Grace pitch relative to main note"><span></span>${icon('down',12)}
          <select id="graceStep" aria-label="Grace note interval">${graceSteps.map(n=>option(n,(n>0?'+':'')+n+' semitone'+(Math.abs(n)===1?'':'s'))).join('')}</select>
        </label>
      </div>
      ${split}
      <div id="accidentals">${['Flat','Natural','Sharp'].map((v,i) => `<button title="${v}" aria-label="${v}" data-acc="${i-1}"><span class="glyph">${String.fromCharCode(0xe260+i)}</span></button>`).join('')}</div>
      <label id="frets" hidden>Fret <select aria-label="Fret" id="fret">${Array.from({length:MAX_FRET+1},(_,i)=>option(i)).join('')}</select></label>
    </div>
    <div class="timing">
      <label class="tempo" title="Tempo in beats per minute">${icon('metronome',18)}<input aria-label="Tempo" id="tempo" type="number" min="${TEMPO[0]}" max="${TEMPO[1]}"> <small>BPM</small></label>
      ${split}
      <label class="select keyChoice" title="Key signature"><span id="keyLabel"></span>${icon('down',15)}<select aria-label="Key signature" id="key">${keyOptions}</select></label>
      <span class="split keyChoice"></span>
      <label class="select" title="Time signature"><span id="meterLabel"></span>${icon('down',15)}<select aria-label="Time signature" id="meter">${meterOptions}</select></label>
      ${split}
      ${button('addStaff','Add staff','plus','<span>Add staff</span>','outlined')}
    </div>
  </nav>
  <div class="popover" id="tupletMenu" aria-label="Tuplet options" hidden>
    <button data-tuplet="0">Straight notes<small>Off</small></button>
    ${tuplets.slice(2).map((label,i)=>`<button data-tuplet="${i+2}"><b>${i+2}:${defaultSpace[i+2]}</b>${label}<small>Ctrl+${i+2}</small></button>`).join('')}
    <button data-tuplet="custom">Custom ratio…</button>
  </div>
  <div class="workspace">
    <div class="editor">
      <div class="scoreControls">
        <div class="segments">
          ${button('score','Grand staff','score','Score')}
          ${button('tab','Guitar and bass tablature','tab','TAB')}
        </div>
        <button id="expression" title="Dynamics & technique (X) · Right-click notes or a position" aria-label="Dynamics and technique"><i>ƒ</i><span>Expression</span></button>
        <div id="selectionTools" hidden>
          <span id="selectionCount"></span>
          ${button('copy','Copy selection (Ctrl+C)','copy','<span>Copy</span>')}
          ${button('paste','Paste at playhead (Ctrl+V)','paste','<span>Paste</span>')}
        </div>
        <div class="scoreActions">
          ${button('out','Zoom out','minus')}<button id="zoom" title="Reset zoom">100%</button>${button('in','Zoom in','plus')}
          ${split}${button('addBar','Append empty bar','plus','<span>Add bar</span>','outlined')}
        </div>
      </div>
      <div id="staffList" aria-label="Instrument staves"></div>
      <div class="navigation">
        ${button('previous','Previous bars','left')}
        <span id="pages"></span>
        ${button('next','Next bars','right')}
        <input type="range" aria-label="Scroll through bars" id="scroll" min="0" step="any" title="Middle-drag to pan · Wheel for staves · Shift + wheel for bars">
        ${button('more','Bar options','dots')}
        <div class="popover" id="barMenu" hidden>
          ${button('repeats','Repeats and jumps at playhead','loop','Repeats & jumps…')}
          ${button('jump','Go to bar','right','Go to bar…')}
          ${button('duplicate','Copy current bar to end','copy','Copy bar to end')}
          ${button('trim','Remove last empty bar','minus','Remove last empty bar')}
        </div>
        ${button('help','Quick guide','help')}
      </div>
      <section class="monitor">
        <div class="monitorBar">
          <h2><button id="toggleField" aria-controls="plotBox" aria-expanded="false" title="Show tone field">${icon('field',20)}Tone field ${icon('down',15)}</button></h2>
          <span id="stats"></span>
          <div class="plotModes">
            <button id="spectrum" title="Source tones before summing">Spectrum</button><button id="fft" title="Fourier analysis of the summed audio">FFT</button><button id="wave">Waveform</button>
          </div>
          ${button('enlarge','Expand tone field','expand')}
        </div>
        <div id="plotBox">
          <canvas id="plot" aria-label="Tone visualization. Click to seek."></canvas>
          <div class="playhead" id="plotHead"></div>
        </div>
      </section>
      <div class="keyboard">
        <button id="padSwitch" class="outlined" hidden>Pads</button><div id="playPads" hidden></div>
        ${button('lower','Lower keyboard one octave','left')}
        <div id="keys"></div>
        ${button('higher','Raise keyboard one octave','right')}
      </div>
    </div>
    <aside>
      <div class="instrument">
        <div class="sectionLabel"><h2 id="panelTitle">Instrument Settings</h2>${button('audition','Audition instrument','volume')}${button('hidePanel','Close sound controls','close')}</div>
        <img id="illustration" alt="">
        <label class="select choice">
          <span id="instrumentLabel"></span>${icon('down',17)}
          <select id="instrument" aria-label="Instrument">${instrumentOptions}</select>
        </label>
        <button id="ampSettings" class="outlined" hidden>Amp &amp; effects <small></small>${icon('right',15)}</button>
        <button id="kitSettings" class="outlined" hidden>Customize drum kit</button>
        <button id="workshopSettings" class="outlined">Instrument Workshop</button>
      </div>
      <section class="shaping">
        <div class="sectionLabel"><h2>Sound shaping</h2>${button('reset','Restore instrument defaults','reset')}</div>
        <div class="sliders">${Object.entries(MACROS).map(slider).join('')}
          <label class="macro" id="humanizeLabel">Humanize<output></output>
          <input id="humanize" type="range" min="0" max="100" aria-label="Humanize"><small id="takeSource"></small></label>
          <button class="outlined" id="newTake" title="Vary timing, touch and tuning. Undo to return to the last take.">New take</button>
        </div>
      </section>
      <div class="partials">
        <button id="layers">${icon('layers')}Tone editor ${icon('right',16)}</button>
      </div>
    </aside>
  </div>
  <dialog id="dialog"><div class="dialogTitle"><h2></h2>${close}</div><div id="dialogBody"></div></dialog>
  <div id="toast" role="status" hidden></div>`;
}
