import {connections,gracePitch,noteTicks,rhythmAt,snapTime,writtenTicks} from '../music/rhythm.js';
import {describe,atPosition,baseline,levels,controls} from '../music/expression.js';
import {pieceFor,drumOnLine,playableControl} from '../music/ensemble.js';
import {instrumentInfo,PPQ,MIDI,tuningFor,clamp,duration,pitchName,staffStep,stepMidi,defaultStaff} from '../music/definitions.js';
import {atTick,barIndex,barStart,visibleBars,signatureSteps,keyInfo,adjustment,spell} from '../music/timeline.js';

export function surface(canvas) {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const scale = Math.min(3,devicePixelRatio || 1);
  if (canvas.width !== Math.round(w*scale) || canvas.height !== Math.round(h*scale)) {
    canvas.width = Math.round(w*scale);
    canvas.height = Math.round(h*scale);
  }
  const c = canvas.getContext('2d');
  c.setTransform(scale,0,0,scale,0,0);
  c.clearRect(0,0,w,h);
  return {c,w,h};
}
export const beatPixels=62;
export const beatWidthFor=zoom=>beatPixels*(zoom<=1?zoom:zoom<=2?1+(zoom-1)/2:zoom-.5);
const lowStep = [staffStep(64),staffStep(43)];
export const zooms = [.5,.75,1,1.25,1.5,2,3,4,6,8,12,16];
export class Score {
  constructor(canvas,theme) {
    this.canvas = canvas;
    this.theme = theme;
    this.zoom = 1;
    this.first = 0;
    this.hits = [];
  }
  position(event) {
    const rect = this.canvas.getBoundingClientRect();
    return {x:event.clientX-rect.left,y:event.clientY-rect.top};
  }
  markAt(x,y) {
    return this.labelsAt?.find(m=>x>=m.x&&x<m.end&&Math.abs(y-m.y)<9);
  }
  hit(x,y,draw=false) {
    let best = draw&&this.instrument==='drums'?this.drumGap*.72:draw ? this.g*.84 : Math.max(16,this.g);
    let found;
    for (const item of this.hits) {
      const dist = Math.hypot(x-item.x,y-item.y);
      if (dist < best) { found = item.e; best = dist; }
    }
    return found;
  }
  raw(x){
    return this.first+(x-this.left)*PPQ/this.beatWidth;
  }
  time(x,pattern=PPQ/16){
    const raw=clamp(this.raw(x),0,this.total-1);
    const origin=barStart(this.map,barIndex(this.map,raw));
    const snap=t=>snapTime(t,origin,pattern,atTick(this.map,raw).beatTicks);
    let tick=snap(raw);
    if(tick>=this.total){
      const step=typeof pattern==='number'?Math.min(pattern,atTick(this.map,raw).beatTicks):
        pattern.tuplet?noteTicks(pattern):Math.min(duration(pattern.duration).ticks,atTick(this.map,raw).beatTicks,PPQ)/2**(pattern.dots||0);
      tick=snap(tick-step);
    }
    return clamp(tick,origin,this.total-1);
  }
  target(x,y,mode) {
    const {length,tab,rest,acc,fret,dots,tuplet,grace}=mode;
    const pattern={duration:length,dots,tuplet};
    const start=this.time(x,pattern);
    const data={start,...rhythmAt(pattern,start,barStart(this.map,barIndex(this.map,start)))};
    if(!rest&&grace)data.grace=grace;
    if(this.instrument==='drums'){
      const line=Math.round((this.base[0]-y)/this.drumGap);
      const drum=drumOnLine(line);
      return {...data,staff:0,...(rest?{type:'rest'}:{type:'note',midi:drum.midi})};
    }
    let staff = Number(y >= this.mid);
    if (rest) return {type:'rest',...data,staff:tab?Number(y<this.mid):staff};
    if (tab&&this.tuning.length) {
      const string = clamp(Math.round((y-this.tabTop)/this.stringGap),0,this.tuning.length-1);
      const midi = this.tuning[string]+fret;
      return {type:'note',...data,midi,string,staff:defaultStaff(midi)};
    }
    const step = clamp(lowStep[staff]+Math.round((this.base[staff]-y)*2/this.g),staffStep(MIDI[0]),staffStep(MIDI[1]));
    const alter=acc??adjustment(atTick(this.map,start).key,step);
    return {type:'note',...data,staff,midi:clamp(stepMidi(step)+alter,...MIDI),string:null,flat:alter<0};
  }
  x(tick) {
    return this.left+(tick-this.first)/PPQ*this.beatWidth;
  }
  y(e,step) {
    const shift=e.staff===0 ? Math.max(0,Math.ceil((step-50)/7)) : Math.min(0,Math.floor((step-19)/7));
    return this.base[e.staff]-(step-shift*7-lowStep[e.staff])*this.g/2;
  }
  draw(s,mode,ghost) {
    const {c,w,h} = surface(this.canvas);
    if (!w || !h) return;
    const {ink,paper,sub,line,rust,blue,gridLight} = this.theme;
    const tab = mode.tab&&tuningFor(this.instrument).length>0;
    this.tuning=tuningFor(this.instrument);
    this.map=s.timeline;
    const kit=this.instrument==='drums';
    const mid=this.mid=(h+31)/2;
    const g=this.g=Math.min(w/11,clamp(((this.layoutHeight||h)-37)/21,5.3,13.5)*(this.staffScale??1));
    // Keep the clef gutter and tick scale identical on every row. Key and
    // meter changes are flagged on the ruler and pinned as they scroll past.
    if(this.gutterMap!==this.map){
      this.keySpace=this.map.reduce((n,part)=>Math.max(n,Math.abs(keyInfo(part.key).fifths)),0);
      this.gutterMap=this.map;
    }
    // A large clef on a phone must leave room for the notes. The ruler
    // and toolbar keep the key and meter available in this compact view.
    const gutter=32+(7.3+this.keySpace*.89)*g;
    const compact=this.zoom>1&&gutter>w*.52;
    const left=this.left=Math.round(compact?Math.max(72,6.25*g):gutter);
    const beat=this.beatWidth=beatWidthFor(this.zoom);
    this.total=s.totalTicks;
    this.capacity=Math.max(1,Math.floor((w-left-24)*PPQ/beat));
    if(this.centerTick!=null){
      this.first=this.centerTick-this.capacity/2;
      this.centerTick=null;
    }
    this.first=clamp(this.first,0,Math.max(0,s.totalTicks-this.capacity));
    this.span=Math.min(s.totalTicks,this.capacity);
    this.last=this.first+this.span;
    this.bars=visibleBars(this.map,this.first,this.last);
    const initial=atTick(this.map,this.first);
    const marks=signatureSteps(initial.key);
    const right=this.right=this.x(this.last);
    const inset = Math.min(g*1.65,beat*.32);
    this.base = [mid-2.35*g,mid+6.35*g];
    this.drumGap=Math.max(2,Math.min(g*.91,(h-80)/14));
    if(kit)this.base=[mid+5*this.drumGap];
    this.stringGap = Math.min(g*1.95,(h-72)/6);
    this.tabTop = mid-(this.tuning.length*.5-.2)*this.stringGap;
    this.hits = [];
    const y1 = tab ? this.tabTop : this.base[0]-(kit?this.drumGap*8:g*4);
    const y2 = tab ? this.tabTop+(this.tuning.length-1)*this.stringGap : kit?this.base[0]:this.base[1];
    const staffLeft = Math.max(21,Math.round(2.6*g));
    const lineTo = (x,y,xx,yy,color=ink,width=1) => {
      c.beginPath(); c.strokeStyle=color;c.lineWidth=width;c.moveTo(x,y);c.lineTo(xx,yy);c.stroke();
    };
    const glyph = (code,x,y,color=ink,size=4*g,align='center') => {
      c.font=size+'px Bravura';c.fillStyle=color;c.textAlign=align;c.textBaseline='alphabetic';
      c.fillText(typeof code==='string'?code:String.fromCodePoint(code),x,y);
    };
    const label = (text,x,y,size,color=sub,weight=550) => {
      c.fillStyle=color;c.textAlign='center';c.textBaseline='middle';
      c.font=weight+' '+size+'px DM';c.fillText(text,x,y);
    };
    // Ruler, bar lines and beat guides share the same tick mapping as input.
    lineTo(0,28.5,w,28.5,line);
    const division = beat>320?16:beat>160?8:beat>55?4:2;
    for(const {start,end,settings} of this.bars) {
      if(start>this.first) {
        const boundary=this.x(start)-inset;
        lineTo(boundary,y1,boundary,y2,sub,1.2);
      }
      for(let tick=start;tick<Math.min(end,this.last);tick+=Math.min(settings.beatTicks,PPQ/division)) {
        if(tick<this.first) continue;
        const x=this.x(tick),strong=(tick-start)%settings.beatTicks===0;
        lineTo(x,strong?22:25,x,28,strong?sub:line);
        if ((strong || beat>160) && tick!==start) {
          c.setLineDash([2,5]);
          lineTo(x,32,x,h-9,gridLight);
          c.setLineDash([]);
        }
      }
    }
    if (tab) {
      for (let i=0;i<this.tuning.length;i++) {
        const y=y1+i*this.stringGap;
        label(pitchName(this.tuning[i])[0],18,y,12);
        lineTo(32,y,right,y,sub);
      }
      for (let i=0;i<3;i++) label('TAB'[i],49,mid+g*(i*1.55-1.95),g*1.55,ink,800);
    } else {
      for (const [staff,base] of this.base.entries()) {
        const spacing=kit?this.drumGap*2:g;
        for (let i=0;i<5;i++) lineTo(staffLeft,base-i*spacing,right,base-i*spacing,sub,.95);
        glyph(kit?0xe069:staff?0xe062:0xe050,staffLeft+1.9*g,base-(kit?2:staff?3:1)*spacing);
        if(compact)continue;
        const keyMarks=(x,count,sharp,natural=false)=>{
          if(kit)return;
          const offsets=sharp?[8,5,9,6,3,7,4]:[4,7,3,6,2,5,1];
          for(let i=0;i<count;i++) glyph(natural?0xe261:sharp?0xe262:0xe260,x+i*.87*g,
            base-(offsets[i]-(staff?2:0))*g/2,ink,g*3.3);
        };
        keyMarks(staffLeft+4.05*g,marks.length,keyInfo(initial.key).fifths>0);
        const number=n=>String(n).split('').map(v=>String.fromCodePoint(0xe080+Number(v))).join('');
        glyph(number(initial.beats),left-g*2.6,base-3*spacing);
        glyph(number(initial.unit),left-g*2.6,base-spacing);
      }
      if(!kit)glyph(0xe000,staffLeft-3,y2,ink,y2-y1,'right');
      lineTo(staffLeft,y1,staffLeft,y2,ink,1.2);
    }
    if(this.last===s.totalTicks){
      lineTo(right,y1,right,y2,ink,3);
      lineTo(right-5,y1,right-5,y2,ink);
    }
    const row=s.rows.get(this.trackId);
    if(this.linkRow!==row){
      this.linkRow=row;
      this.links=row.some(e=>e.link)?connections(row):new Map();
    }
    const links=this.links;
    const shown = row.filter(e => e.start<this.last && e.end>this.first);
    if(ghost){ghost.end=ghost.start+noteTicks(ghost);shown.push(ghost);}
    const graceNotes=[],tuplets=new Map();
    const beams = [[],[]];
    const occupied = new Set();
    const rhythms = new Set();
    const addStem=(lane,entry,preview)=>{
      const last=beams[lane].at(-1),{start,d}=entry;
      if(!preview&&last&&d.flags&&last.d.flags===d.flags&&last.start+last.d.ticks===start&&
        barIndex(this.map,start)===barIndex(this.map,last.start)&&Math.floor(start/PPQ)===Math.floor(last.start/PPQ)){
        entry.prev=last;last.next=entry;
      }
      beams[lane].push(entry);
    };
    for (const e of shown) {
      const preview = ghost===e;
      const d={...duration(e.duration),ticks:noteTicks(e)};
      const baseTicks=duration(e.duration).ticks;
      const selected=mode.selected.has(e.id);
      const color = preview?blue:selected?rust:ink;
      const spelling=e.midi?spell(e.midi,atTick(this.map,e.start).key,e.flat):null;
      const x = this.x(Math.max(e.start,this.first));
      let y;
      const drum=kit&&e.midi?pieceFor(e.midi):null;
      if(kit)y=this.base[0]-(drum?.line??4)*this.drumGap;
      else if (e.type==='rest') y = tab ? (e.staff?y1-1.8*g:y2+1.7*g) : this.base[e.staff]-g*(e.duration==='whole'?3:2);
      else if (tab) y = y1+(e.tab?.string ?? e.string ?? 0)*this.stringGap;
      else y = this.y(e,spelling.step);
      if (e.start < this.first) {
        // Sustain crossing the left edge of the viewport.
        lineTo(left-9,y,this.x(Math.min(e.end,this.last))-5,y,blue,2);
        continue;
      }
      if (preview) c.globalAlpha=.55;
      else {
        this.hits.push({x,y,e});
        occupied.add(barIndex(this.map,e.start)+'-'+(kit?0:e.staff));
      }
      if (selected) {
        c.fillStyle=this.theme.warm;c.beginPath();c.arc(x,y,g*1.13,0,Math.PI*2);c.fill();
        lineTo(x,y+g*1.3,this.x(Math.min(this.last,e.end))-2,y+g*1.3,rust,2);
      }
      if (e.type==='rest') {
        glyph(d.rest,x,y,color);
      } else if (drum) {
        if(drum.line>=10)for(let l=10;l<=drum.line;l+=2){
          const yy=this.base[0]-l*this.drumGap;
          lineTo(x-g,yy,x+g,yy,sub,1);
        }
        glyph(drum.cross?0xe0a9:baseTicks>=2*PPQ?0xe0a3:0xe0a4,x,y,color);
        // Independent beams for the upper cymbals and lower drum voices.
        const down=drum.line<6;
        if(baseTicks<4*PPQ)addStem(+down,{x,y,down,d,color,start:e.start},preview);
      } else if (tab) {
        const fret = e.tab?.fret ?? (preview?mode.fret:null);
        c.fillStyle=paper;c.fillRect(x-Math.max(g,10),y-g*.76,Math.max(g,10)*2,g*1.52);
        label(fret??'×',x,y,Math.max(12,g*1.35),fret==null?rust:color,740);
        const rhythm=e.start+'-'+e.staff;
        if(!rhythms.has(rhythm)) glyph(d.note,x,e.staff?y1-g:y2+2.65*g,color,g*2.45);
        rhythms.add(rhythm);
      } else {
        const base = this.base[e.staff];
        const octaves=Math.round((spelling.step-lowStep[e.staff]-(base-y)*2/g)/7);
        if(octaves) label(pitchName(e.midi),x,y-Math.sign(octaves)*g*1.18,10,blue);
        for (let j=base-5*g;j>=y-.1;j-=g) lineTo(x-g,j,x+g,j,sub,1.1);
        for (let j=base+g;j<=y+.1;j+=g) lineTo(x-g,j,x+g,j,sub,1.1);
        const {accidental}=spelling;
        if (accidental!==null) glyph(0xe261+accidental,x-g*1.3,y,color,3.6*g);
        glyph(d.id==='breve'?0xe0a0:d.id==='whole'?0xe0a2:d.id==='half'?0xe0a3:0xe0a4,x,y,color);
        if (baseTicks<4*PPQ) {
          const down = y<=base-2*g;
          addStem(e.staff,{x,y,down,d,color,start:e.start},preview);
        }
        if (!links.has(e)&&barIndex(this.map,e.start)!==barIndex(this.map,e.end-1)) {
          c.beginPath();c.strokeStyle=color;c.lineWidth=1.5;c.moveTo(x+g,y+g);
          const endX = this.x(Math.min(e.end,this.last))-g;
          c.quadraticCurveTo((x+endX)/2,y+2.6*g,endX,y+g);c.stroke();
        }
      }
      for(let i=0;i<(e.dots??0);i++){
        c.fillStyle=color;c.beginPath();
        c.arc(x+g*(1.02+i*.52),y-.31*g,Math.max(1.45,g*.17),0,Math.PI*2);c.fill();
      }
      if(e.tuplet){
        const count=e.tuplet.count;
        const size=writtenTicks(e)*e.tuplet.space;
        const begin=e.start-Math.round((e.slot??0)*size/count);
        const lane=kit||tab?0:e.staff;
        const id=[begin,size,count,lane].join('/');
        const base=tab||kit?y1:this.base[lane]-4*g;
        const t=tuplets.get(id)??{x,right:x,y:base-1.6*g,count};
        t.x=Math.min(t.x,x);t.right=Math.max(t.right,x);
        if(!tab&&e.midi)t.y=Math.min(t.y,y-(y>base+2*g?4.35:1.65)*g);
        tuplets.set(id,t);
      }
      if(e.grace)graceNotes.push({e,x,y,color});
      c.globalAlpha=1;
    }
    for (const entries of beams) {
      for (const first of entries) {
        if (first.prev) continue;
        const group=[first];
        while (group.at(-1).next) group.push(group.at(-1).next);
        const direction = first.down ? 1 : -1;
        const edge=(first.down?Math.max:Math.min)(...group.map(item=>item.y));
        const end=edge+direction*g*(3.25+Math.max(0,first.d.flags-2)*.55);
        const y=kit?clamp(end,Math.min(48,edge-g),Math.max(h-31,edge+g)):end;
        const stemX = item => item.x-direction*g*.53;
        for (const note of group) lineTo(stemX(note),note.y,stemX(note),y,note.color,g*.125);
        if (group.length===1 && first.d.flags) {
          glyph(0xe240+2*(first.d.flags-1)+Number(first.down),stemX(first)-.05*g,y,first.color,4*g,'left');
        } else if(group.length>1) {
          for (let i=0;i<first.d.flags;i++) {
            const yy = y-direction*g*(i*.73+.17);
            lineTo(stemX(first),yy,stemX(group.at(-1)),yy,first.color,g*.46);
          }
        }
      }
    }
    for(const {x,right,y,count} of tuplets.values()){
      const center=(x+right)/2,top=Math.max(50,y);
      if(right-x>17){
        for(const dir of [-1,1]){
          const edge=dir<0?x-4:right+4;
          lineTo(edge,top+4,edge,top,blue);
          lineTo(edge,top,center+dir*8,top,blue);
        }
      }
      label(count,center,top,12,blue,760);
    }
    for(const {e,x,y,color} of graceNotes){
      const midi=gracePitch(e);
      const atLine=e.start===barStart(this.map,barIndex(this.map,e.start));
      const xx=atLine&&x>left+3*g?x-inset-g*1.65:x-g*1.22;
      const spelling=spell(midi,atTick(this.map,e.start).key);
      const yy=kit||tab?y-g*1.55:this.y(e,spelling.step);
      glyph(0xe0a4,xx,yy,color,g*2.6);
      lineTo(xx+g*.34,yy,xx+g*.34,yy-g*2.2,color,1.1);
      lineTo(xx-g*.23,yy-g*.83,xx+g*.86,yy-g*1.74,color,1.2);
      if(tab||kit)label(pitchName(midi),xx,yy-g*2.85,9,blue);
      else if(spelling.accidental!==null)glyph(0xe261+spelling.accidental,xx-g*.89,yy,color,g*2.4);
    }
    const coords=links.size?new Map(this.hits.map(hit=>[hit.e,hit])):null;
    const drawnLinks=new Set();
    for(const [a,b] of links){
      if(drawnLinks.has(a))continue;
      const tie=a.link==='tie',offset=(tie?.83:1.05)*g;
      let tail=b,lowest=-Infinity;
      // A connected phrase gets one arc. Ties remain visible individually.
      while(!tie&&tail.link==='slur'&&links.has(tail)){
        lowest=Math.max(lowest,coords.get(tail)?.y??-Infinity);
        drawnLinks.add(tail);
        tail=links.get(tail);
      }
      const start=coords.get(a),end=coords.get(tail);
      if(!start&&!end)continue;
      const x1=start?start.x+g*.38:left-7,x2=end?end.x-g*.38:right+5;
      const yStart=(start??end).y+offset,yEnd=(end??start).y+offset;
      c.beginPath();c.moveTo(x1,yStart);
      const bottom=Math.max(yStart,yEnd,lowest);
      c.quadraticCurveTo((x1+x2)/2,bottom+(tie?1.2:1.8)*g,x2,yEnd);
      c.strokeStyle=mode.selected.has(a.id)?rust:tie?ink:blue;c.lineWidth=1.7;c.stroke();
    }
    for(const m of s.song.navigation??[]){
      const a=barStart(this.map,m.bar),b=barStart(this.map,m.bar+1);
      if(a>=this.last||b<=this.first)continue;
      for(const sign of [1,-1]){
        const tick=sign>0?a:b;
        if(!(sign>0?m.left:m.right)||tick<this.first||tick>this.last)continue;
        const x=this.x(tick)-(tick===s.totalTicks?0:inset);
        lineTo(x,y1,x,y2,ink,2.6);lineTo(x+sign*3.8,y1,x+sign*3.8,y2,ink);
        for(const y of (tab?[(y1+y2)/2]:this.base.map(v=>v-(kit?4*this.drumGap:2*g))))
          for(const d of [-.5,.5]){
            c.beginPath();c.fillStyle=ink;c.arc(x+sign*7.8,y+g*d,1.65,0,Math.PI*2);c.fill();
          }
      }
    }
    this.labelsAt=[];
    const trackMarks=s.markings.get(this.trackId);
    const family=instrumentInfo[this.instrument].family;
    const visible=values=>Object.fromEntries(Object.entries(values).filter(([k])=>controls[k]&&playableControl(controls[k],family)));
    const drawn=new Set();
    const curves=s.rows.get(this.trackId).filter(e=>e.expression?.curve);
    for(let i=0;i<curves.length;i++){
      const e=curves[i],{from,to,a,b}=e.expression.curve;
      if(drawn.has(e.start))continue;
      drawn.add(e.start);
      let j=i+1;
      while(curves[j]?.start===e.start)j++;
      const next=curves[j],v=next?.expression.curve;
      const join=v&&v.from===from&&v.to===to&&v.a>a;
      const end=join?next.start:e.end;
      if(e.start>=this.last||end<=this.first||a===1)continue;
      const x1=this.x(Math.max(e.start,this.first)),x2=this.x(Math.min(end,this.last)),y=h-24;
      const wide=t=>.5+4*(levels[from]<levels[to]?t:1-t);
      for(const sign of [-1,1])lineTo(x1,y+sign*wide(a),x2,y+sign*wide(join?v.a:b),rust,1.2);
      if(!a&&e.start>=this.first)label(from,x1-13,y,11,rust,800);
      if((join?v.a:b)===1&&end<=this.last)label(to,Math.min(w-12,x2+11),y,11,rust,800);
    }
    const drawLabels=(items,y,color,staff)=>{
      c.font='700 11px DM';
      c.textAlign='left';c.textBaseline='middle';
      for(let i=0;i<items.length;i++){
        const {start,values,note,carry}=items[i];
        const x=carry?7:this.x(start)-4;
        const limit=items[i+1]?this.x(items[i+1].start)-6:w-4;
        const text=(carry?'↪ ':staff?'▸ ':'')+describe(values);
        let short=text;
        const width=Math.min(limit-x,c.measureText(text).width+9);
        if(width<3)continue;
        while(short&&c.measureText(short).width+7>width)short=short.slice(0,-1);
        if(text!==short)short=short.length>1?short.slice(0,-1)+'…':'';
        c.fillStyle=paper;c.fillRect(x,y-7,width,14);
        c.fillStyle=color;
        if(short)c.fillText(short,x+3,y);
        else c.fillRect(x,y-3,Math.min(width,5),6);
        this.labelsAt.push({x,end:x+width,y,tick:start,note,title:(staff?'Staff · ':'Note · ')+describe(values,true)});
      }
    };
    const flags=trackMarks.filter(m=>m.start>=this.first&&m.start<this.last)
      .map(m=>({start:m.start,values:visible(m.values)})).filter(m=>Object.keys(m.values).length);
    if(this.first&&flags[0]?.start!==this.first) {
      const prev=trackMarks.findLast(m=>m.start<this.first);
      const inherited=visible(atPosition(trackMarks,this.first));
      if(prev&&Object.keys(inherited).some(k=>inherited[k]!==baseline[k]))
        flags.unshift({start:prev.start,values:inherited,carry:true});
    }
    for(const {x,y,e} of this.hits)if(e.pad!=null)label('P'+(e.pad+1),x+g*1.1,y-g*1.2,9,blue);
    const local=[];
    for(const e of shown) {
      if(!e.expression||e.start<this.first||local.at(-1)?.start===e.start)continue;
      const values=visible(e.expression);
      if(Object.keys(values).length)local.push({start:e.start,values,note:e});
    }
    drawLabels(flags,39,blue,true);
    drawLabels(local,h-11,rust,false);
    if (!tab && !ghost) {
      for (const {bar,start:t,end} of this.bars) for(let staff=0;staff<this.base.length;staff++) {
        if ((t+end)/2>=this.first&&(t+end)/2<this.last && !occupied.has(bar+'-'+staff) &&
          !shown.some(e=>e.staff===staff && e.start<t && e.end>t))
          glyph(0xe4e3,this.x((t+end)/2)-inset,this.base[staff]-(kit?6*this.drumGap:3*g),sub);
      }
    }
  }
}
