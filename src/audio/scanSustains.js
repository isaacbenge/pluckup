import {levelTrace} from './scanPlucks.js';
import {excerpt} from './clip.js';
import {fitSound,peaksAt} from './fitSound.js';
import {fundamental} from './breathFit.js';
import {fitColumn} from './fitColumn.js';
import {detectedNote} from '../music/references.js';
import {frequency} from '../music/definitions.js';

const median=a=>a.slice().sort((a,b)=>a-b)[a.length>>1];
const pitch=hz=>69+12*Math.log2(hz/440);

// Find gaps in a 10 ms envelope first. A breath in the middle of a
// crescendo and a room tail after a tongue stop have different clocks.
function phrases(levels){
  const max=Math.max(...levels);
  const floor=levels.slice().sort((a,b)=>a-b)[Math.floor(.08*levels.length)];
  const minimum=Math.max(.00008,max*.01,Math.min(max*.07,3*floor));
  const result=[];
  let start=-1,peak=0,last=-1;
  for(let i=0;i<levels.length+8;i++){
    const x=levels[i]??0;
    if(x>=Math.max(minimum,.045*peak)){
      if(start<0)start=i;
      last=i;peak=Math.max(x,peak);
    }else if(start>=0&&i-last>=7){
      if(last-start>=8&&peak>=minimum*1.4)result.push([start,last+1]);
      start=-1;peak=0;
    }
  }
  return result;
}

// Track the fundamental independently of the loudest overtone. A change
// must persist across several frames so vibrato doesn't create extra notes.
async function split(source,channel,start,end){
  const parts=[start],points=[];
  let current,change=[];
  for(let i=start;i<end;i+=275){
    const at=Math.max(0,i-9);
    const x=await excerpt(source,at/100,Math.min(3,(end-at+9)/100),channel);
    for(let k=i+4;k<Math.min(end,i+275);k+=5){
      const center=(k-at)*480;
      const h=fundamental(peaksAt(x,center-4096,8192).peaks);
      if(!h)continue;
      const key=pitch(h.hz);
      points.push({k,hz:h.hz,mass:h.mass});
      if(current===undefined||Math.abs(key-current)<.72){
        current=current===undefined?key:.7*current+.3*key;
        change=[];
      }else{
        if(change.length&&Math.abs(key-change[0].key)>.64)change=[];
        change.push({key,k});
        if(change.length===4){
          if(change[0].k-parts.at(-1)>=16&&end-change[0].k>=14)parts.push(change[0].k);
          current=key;change=[];
        }
      }
    }
  }
  return parts.map((a,i)=>{
    const b=parts[i+1]??end;
    return {a,b,connected:i>0,points:points.filter(p=>p.k>=a&&p.k<b)};
  });
}

function centerOf(points){
  const best=Math.max(...points.map(p=>p.mass));
  const good=points.filter(p=>p.mass>=best*.08);
  if(!good.length)return;
  const hz=median(good.map(p=>p.hz));
  const stable=good.filter(p=>Math.abs(pitch(p.hz)-pitch(hz))<.77);
  if(stable.length<good.length*.55)return;
  return {hz:median(stable.map(p=>p.hz)),quality:stable.length/good.length};
}

// A bowed string often excites a broad set of strong upper modes. A
// narrow tone or a low, dark cello is ambiguous, so keep this editable.
function suggestFamily(fit){
  const {bore:b,rootHz:hz}=fit;
  if(!b)return 'brass';
  const peaks=fit.column.bands.map(band=>band?.[0]??0);
  const spread=Math.hypot(...b.pitch)/Math.sqrt(b.pitch.length);
  const edge=Math.hypot(...peaks.slice(Math.floor(3000/hz)))/Math.hypot(...peaks);
  const extent=hz*(1+peaks.findLastIndex(x=>x>=40));
  if(extent>4500&&edge>.1&&(spread>2.5||edge>.24&&hz<500)||
    hz<100&&peaks.filter(Boolean).length>=26&&b.attack>=85||
    hz<285&&extent>1950&&b.attack>=95&&peaks.filter(Boolean).length>=13||
    hz<115&&b.attack>=170&&peaks.filter(Boolean).length>=13)return 'bow';
  return fit.suggestion;
}

export async function scanSustains(source,{cleanup=55,channel='mix',family}={}){
  const seconds=Math.min(180,source.frames/source.sampleRate);
  const trace=await levelTrace(source,channel,seconds);
  const regions=phrases(trace);
  const notes=[],votes={wind:0,reed:0,brass:0,bow:0};
  let attacks=0;
  outer:for(const [start,end] of regions){
    for(const {a,b,points,connected} of await split(source,channel,start,end)){
      if(++attacks>120)break outer;
      const center=centerOf(points);
      if(!center)continue;
      const levels=trace.slice(a,b),peak=Math.max(...levels);
      const onset=a+levels.findIndex(x=>x>peak*.075);
      const first=levels.findIndex(x=>x>peak*.32),last=levels.findLastIndex(x=>x>peak*.32);
      const short=last-first<36&&b-a<95;
      const time=Math.max(0,onset-(connected?0:2))/100;
      const gap=regions.find(([i])=>i>=b)?.[0]??seconds*100;
      const stopAt=b<end?b:Math.min(gap,b+(short?27:5));
      const length=Math.min(3,seconds-time,stopAt/100-time);
      if(length<.16)continue;
      const raw=await excerpt(source,time,length,channel);
      let result;
      try{result=fitSound(raw,cleanup);}
      catch(error){
        if(/silent|No usable frequencies|No sound to capture/.test(error.message))continue;
        throw error;
      }
      const {profile:fit,warnings}=result;
      const hz=fit.bore&&Math.abs(pitch(fit.rootHz)-pitch(center.hz))<.6?fit.rootHz:center.hz;
      fit.rootHz=+hz.toFixed(4);fit.pitched=true;
      const audible=points.filter(p=>p.k/100<time+length);
      const loudest=Math.max(0,...audible.map(p=>p.mass));
      const strong=audible.filter(p=>p.mass>=.08*loudest);
      fit.capture.frames=strong.length;
      fit.capture.matches=strong.filter(p=>Math.abs(pitch(p.hz)-pitch(hz))<.6).length;
      if(connected)fit.capture.context='linked';
      const midi=detectedNote(fit);
      if(midi<21||midi>108)continue;
      // Detached low brass may be many harmonics away from the strongest
      // peak. Measure its moving phase against the nearest tempered note.
      const base=short?frequency(midi):hz;
      const stop=short?Math.min(.55,length):Math.min(2.7,Math.max(.17,(a+last)/100-time));
      const column=fitColumn(cleanup===0?raw:result.clean,base,stop);
      if(!column)continue;
      fit.column={...column,short};
      const quality=center.quality*Math.min(1,length/(short?.4:1.55));
      const style=short?'staccato':'held';
      const row={start:time,length,midi,style,fit,quality,warnings};
      const old=notes.findIndex(n=>n.midi===midi&&n.style===style);
      if(old<0)notes.push(row);
      else if(notes[old].quality<quality)notes[old]=row;
      if(fit.bore&&!short){
        const likely=suggestFamily(fit);
        votes[likely]+=length*quality;
      }
    }
  }
  const suggested=Object.keys(votes).sort((a,b)=>votes[b]-votes[a])[0];
  const selected=family??(votes[suggested]?suggested:'brass');
  for(const n of notes)n.fit.suggestion=selected;
  return {family:selected,notes:notes.sort((a,b)=>a.start-b.start),
    limited:seconds<source.frames/source.sampleRate||attacks>120,attacks};
}
