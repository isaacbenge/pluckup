// Catalog descriptions are shared by track validation, UI and the renderer.
// Only numeric sound data and board settings travel with a song.
export const families={
  pluck:{label:'Plucked strings',family:'plucked',axes:['Body resonance','String weight'],hint:'Retune the string while the body keeps its resonances.'},
  hollow:{label:'Hollow hit',axes:['Cavity ring','Wall damping'],hint:'Keys resize the vessel while the strike keeps its timing.'},
  skin:{label:'Drumhead',axes:['Shell ring','Head damping'],hint:'Tune the membrane with the keys. The shell stays put.'},
  chime:{label:'Windchime',axes:['Sympathetic ring','Suspension damping'],hint:'Shorter tubes play higher. Split partials ring independently.'},
  scratch:{label:'Scratch & brush',axes:['Surface ring','Roughness'],hint:'Higher keys drag faster over the same surface.'},
  drops:{label:'Drops & rain',axes:['Surface ring','Drop density'],hint:'Higher keys make smaller droplets. Increase density for a shower.'}
};
export const workshopTypes=Object.fromEntries(Object.entries(families).map(([id,entry])=>['workshop-'+id,{
  ...entry,kind:id,family:entry.family??'percussion',spread:.48,
  defaults:{volume:84,harmonics:32,attack:1,release:id==='chime'?1550:410,brightness:50,click:50}
}]));
export const detailDefault=family=>({hollow:78,skin:75,scratch:60,drops:48,pluck:38,chime:34})[family];
export const sourceMix=(profile,board)=>profile.frames?(board.detail??detailDefault(board.family)):0;
export const workshopType=family=>'workshop-'+family;
export function defaultPads(root) {
  // Keep eight distinct notes available even near the keyboard limits.
  const offsets=root>96?[-17,-15,-12,-10,-7,-5,-3,0]:root<33?[0,2,4,5,7,9,11,12]:[-12,-7,-5,0,2,4,7,12];
  const names={'-12':'Low','-7':'Low fourth','-5':'Low fifth',0:'Root',2:'Second',4:'Third',7:'Fifth',12:'Octave'};
  return offsets.map((steps,i)=>({
    label:names[steps]??'Pad '+(i+1),steps,hardness:30+(i%4)*15,velocity:85,gate:'hold',choke:0
  }));
}
export function defaultBoard(name,family,root) {
  return {name,family,root,body:55,texture:45,keepTuning:false,unpitched:false,pads:defaultPads(root)};
}
export const padPitch=(board,index)=>Math.min(108,Math.max(21,board.root+board.pads[index].steps));
export const labelFor=(track,info)=>track.board?.name??info[track.instrument].label;
export const safeText=value=>String(value).replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
