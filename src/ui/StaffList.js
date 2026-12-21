import {labelFor} from '../music/workshop.js';
import {builtins as INSTRUMENTS} from '../music/definitions.js';
import {icon} from './icons.js';
import {instrumentOptions} from './layout.js';
import {Score} from './Score.js';

const markup=`<div class="staffHeader">
  <div class="rowControls">
    <button data-action="focus" class="staffNumber" title="Select staff"></button>
    <button data-action="muted" title="Mute" aria-label="Mute">M</button>
    <button data-action="solo" title="Solo" aria-label="Solo">S</button>
    <button data-action="remove" title="Remove staff" aria-label="Remove staff">${icon('trash',15)}</button>
  </div>
  <img class="staffArt" alt="">
  <label class="select staffChoice"><span></span>${icon('down',14)}
    <select>${instrumentOptions}</select>
  </label>
  <button data-action="settings" title="Instrument Settings" aria-label="Instrument Settings">${icon('sliders',15)}<span>Instrument Settings</span></button>
</div>
<div class="staffSheet">
  <canvas tabindex="0"></canvas>
  <div class="playhead staffHead"></div>
  <div class="barControls"></div>
  <div class="marquee" hidden></div>
  <span class="pitchHint" hidden></span>
</div>`;

// Stable nodes preserve pointer capture, keyboard focus and scroll position
// during edits. Every row receives the same view range and timeline.
export default class StaffList {
  scores=new Map();
  constructor(container,theme,attach) {
    this.container=container;
    this.theme=theme;
    this.attach=attach;
  }
  create(trackId) {
    const row=document.createElement('section');
    row.className='staffRow';
    row.dataset.track=trackId;
    row.innerHTML=markup;
    const sc=new Score(row.querySelector('canvas'),this.theme);
    sc.trackId=trackId;
    sc.row=row;
    sc.head=row.querySelector('.staffHead');
    sc.barControls=row.querySelector('.barControls');
    sc.abort=new AbortController();
    this.scores.set(trackId,sc);
    this.attach(sc);
    return sc;
  }
  layout(zoom) {
    const list=this.container,style=getComputedStyle(list);
    const header=parseFloat(style.getPropertyValue('--rowTop'));
    const base=Math.max(parseFloat(style.getPropertyValue('--minRow')),list.clientHeight/this.scores.size);
    // Keep controls usable in overview. Beyond 300% reserve extra space
    // for placing short subdivisions without making a staff taller again.
    const scale=Math.min(3,zoom);
    const height=Math.max(132+header,base*scale);
    list.style.gridAutoRows=height+'px';
    for(const sc of this.scores.values()){
      sc.layoutHeight=base-header;
      sc.staffScale=scale;
    }
    return height;
  }
  sync(s,previous) {
    const {first=0,zoom=1}=previous??{};
    for(const [id,score] of this.scores) {
      if(s.rows.has(id)) continue;
      score.abort.abort();
      score.row.remove();
      this.scores.delete(id);
    }
    this.container.classList.toggle('single',s.tracks.length===1);
    for(const [i,track] of s.tracks.entries()) {
      const sc=this.scores.get(track.id)??this.create(track.id);
      const {row}=sc;
      const current=track.id===s.activeId;
      const number=i+1;
      const label=labelFor(track,INSTRUMENTS);
      if(this.container.children[i]!==row) this.container.insertBefore(row,this.container.children[i]??null);
      row.setAttribute('aria-label',`Staff ${number}, ${label}`);
      row.classList.toggle('active',current);
      row.classList.toggle('quiet',!track.audible);
      row.querySelector('.staffNumber').textContent=String(number).padStart(2,'0');
      row.querySelector('.staffNumber').setAttribute('aria-pressed',current);
      row.querySelector('[data-action=remove]').disabled=s.tracks.length===1;
      for(const key of ['muted','solo']) row.querySelector(`[data-action="${key}"]`).setAttribute('aria-pressed',track[key]);
      const select=row.querySelector('select');
      select.setAttribute('aria-label','Staff '+number+' instrument');
      if(sc.instrument!==track.instrument||sc.boardId!==track.boardId) {
        sc.instrument=track.instrument;
        sc.boardId=track.boardId;
        select.querySelector('[data-custom]')?.remove();
        if(track.board){const item=new Option(label,track.instrument);item.dataset.custom='';select.prepend(item);}
        row.querySelector('.staffArt').src='./assets/'+(track.board?'workshop':track.instrument)+'.svg';
        row.querySelector('.staffChoice span').textContent=label;
      }
      select.value=track.instrument;
      sc.canvas.setAttribute('aria-label',`Staff ${number}, ${label}. Click to enter notes. Drag to move. Right-click or press X for dynamics and technique.`);
      sc.canvas.id=current?'scoreCanvas':'';
      sc.first=first;
      sc.zoom=zoom;
    }
    return this.scores.get(s.activeId);
  }
  dispose() {
    for(const score of this.scores.values()) score.abort.abort();
  }
}
