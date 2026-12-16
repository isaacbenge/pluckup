import {describe,atPosition,baseline,levels,controls} from '../music/expression.js';
import {pieceFor,drumOnLine,playableControl} from '../music/ensemble.js';
import {instrumentInfo,PPQ,MIDI,tuningFor,clamp,duration,pitchName,staffStep,stepMidi,defaultStaff} from '../music/definitions.js';
import {atTick,barIndex,barStart,visibleBars,signatureSteps,keyInfo,adjustment,spell,GRID} from '../music/timeline.js';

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
    let best = draw&&this.instrument==='drums'?this.drumGap*.72:draw ? Math.min(10,this.g*.84) : 16;
    let found;
    for (const item of this.hits) {
      const dist = Math.hypot(x-item.x,y-item.y);
      if (dist < best) { found = item.e; best = dist; }
    }
    return found;
  }
  time(x,step=PPQ/16) {
    let shift=0;
    for(const change of this.signatures) {
      const right=this.x(change.start);
      if(x<right-change.width) break;
      if(x<right) return change.start;
      shift+=change.width;
    }
    const raw=clamp(this.first+(x-this.left-shift)/this.beatWidth*PPQ,this.first,this.last-1);
    const origin=barStart(this.map,barIndex(this.map,raw));
    const snap=Math.min(step,atTick(this.map,raw).beatTicks);
    const tick=origin+Math.round((raw-origin)/snap)*snap;
    return clamp(tick>=this.last?tick-snap:tick,this.first,this.last-GRID);
  }
  target(x,y,mode) {
    const {length,tab,rest,acc,fret} = mode;
    const start = this.time(x,Math.min(duration(length).ticks,PPQ));
    if(this.instrument==='drums'){
      const line=Math.round((this.base[0]-y)/this.drumGap);
      const drum=drumOnLine(line);
      return {start,duration:length,staff:0,...(rest?{type:'rest'}:{type:'note',midi:drum.midi})};
    }
    let staff = Number(y >= this.mid);
    if (rest) return {type:'rest',start,duration:length,staff:tab?Number(y<this.mid):staff};
    if (tab&&this.tuning.length) {
      const string = clamp(Math.round((y-this.tabTop)/this.stringGap),0,this.tuning.length-1);
      const midi = this.tuning[string]+fret;
      return {type:'note',start,duration:length,midi,string,staff:defaultStaff(midi)};
    }
    const step = clamp(lowStep[staff]+Math.round((this.base[staff]-y)*2/this.g),staffStep(MIDI[0]),staffStep(MIDI[1]));
    const alter=acc??adjustment(atTick(this.map,start).key,step);
    return {type:'note',start,duration:length,staff,midi:clamp(stepMidi(step)+alter,...MIDI),string:null,flat:alter<0};
  }
  x(tick) {
    let x=this.left+(tick-this.first)/PPQ*this.beatWidth;
    for(const change of this.signatures) if(tick>=change.start) x+=change.width;
    return x;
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
    this.first=clamp(this.first,0,s.totalTicks-GRID);
    const initial=atTick(this.map,this.first);
    const kit=this.instrument==='drums';
    const marks=signatureSteps(initial.key);
    const mid = this.mid = (h+31)/2;
    const g = this.g = Math.min(w/32,clamp(((this.layoutHeight||h)-37)/21,5.3,13.5));
    const left = this.left = tab ? 80 : Math.round(36+(7.1+marks.length*.92+(initial.beats>=10?.75:0))*g);
    const right = w-Math.min(23,w*.04);
    const available = right-left;
    const target=this.targetTicks=Math.max(1,Math.floor((available+32)/51/this.zoom))*PPQ;
    let end=barStart(this.map,barIndex(this.map,this.first)+1);
    let next=barIndex(this.map,this.first)+2;
    while(barStart(this.map,next)<=this.first+target) end=barStart(this.map,next++);
    if(this.zoom>1) end=this.first+target;
    this.capacity=end-this.first;
    this.span=Math.min(s.totalTicks-this.first,this.capacity);
    this.last = this.first+this.span;
    this.bars=visibleBars(this.map,this.first,this.last);
    // Reserve space on both staves for changed signatures. The inverse hit
    // test excludes these gaps, so they never consume musical time.
    this.signatures=[];
    let extra=0;
    if(!tab) for(const [i,bar] of this.bars.entries()) {
      if(!i) continue;
      const prev=this.bars[i-1].settings,now=bar.settings;
      const before=keyInfo(prev.key).fifths,after=keyInfo(now.key).fifths;
      const count=before===after?0:Math.abs(after||before);
      const meter=prev.meter!==now.meter;
      if(!count&&!meter) continue;
      const width=g*(1+count*.87+(meter?(now.beats>9?2.45:1.6):0));
      this.signatures.push({...bar,count,meter,width,fifths:after||before,natural:after===0});
      extra+=width;
    }
    if(extra>available*.34) {this.signatures=[];extra=0;}
    const beat = this.beatWidth = (available-extra)*PPQ/this.span;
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
        const boundary=this.x(start)-inset-(this.signatures.find(sig=>sig.start===start)?.width??0);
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
        for(const sig of this.signatures) {
          const x=this.x(sig.start)-sig.width-inset+g;
          keyMarks(x,sig.count,sig.fifths>0,sig.natural);
          if(sig.meter) {
            const center=x+g*(sig.count*.87+(sig.settings.beats>9?.93:.58));
            glyph(number(sig.settings.beats),center,base-3*spacing,ink,g*3.7);
            glyph(number(sig.settings.unit),center,base-spacing,ink,g*3.7);
          }
        }
      }
      if(!kit)glyph(0xe000,staffLeft-3,y2,ink,y2-y1,'right');
      lineTo(staffLeft,y1,staffLeft,y2,ink,1.2);
    }
    lineTo(right,y1,right,y2,ink,this.last === s.totalTicks?3:1);
    if (this.last === s.totalTicks) lineTo(right-5,y1,right-5,y2,ink);
    const shown = s.rows.get(this.trackId).filter(e => e.start<this.last && e.end>this.first);
    if (ghost) shown.push(ghost);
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
      const d = duration(e.duration);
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
        // Continuation from the previous page.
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
        glyph(drum.cross?0xe0a9:d.ticks>=2*PPQ?0xe0a3:0xe0a4,x,y,color);
        // Independent beams for the upper cymbals and lower drum voices.
        const down=drum.line<6;
        if(d.ticks<4*PPQ)addStem(+down,{x,y,down,d,color,start:e.start},preview);
      } else if (tab) {
        const fret = e.tab?.fret ?? (preview?mode.fret:null);
        c.fillStyle=paper;c.fillRect(x-10,y-g*.76,20,g*1.52);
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
        if (d.ticks<4*PPQ) {
          const down = y<=base-2*g;
          addStem(e.staff,{x,y,down,d,color,start:e.start},preview);
        }
        if (barIndex(this.map,e.start)!==barIndex(this.map,e.end-1)) {
          c.beginPath();c.strokeStyle=color;c.lineWidth=1.5;c.moveTo(x+g,y+g);
          const endX = this.x(Math.min(e.end,this.last))-g;
          c.quadraticCurveTo((x+endX)/2,y+2.6*g,endX,y+g);c.stroke();
        }
      }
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
        if (t>=this.first && !occupied.has(bar+'-'+staff) &&
          !shown.some(e=>e.staff===staff && e.start<t && e.end>t))
          glyph(0xe4e3,this.x((t+Math.min(this.last,end))/2)-inset,this.base[staff]-(kit?6*this.drumGap:3*g),sub);
      }
    }
  }
}
