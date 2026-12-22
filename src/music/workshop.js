// Catalog descriptions are shared by track validation, UI and the renderer.
// Only numeric sound data and board settings travel with a song.
export const families={
  bow:{label:'Bowed strings',family:'plucked',axes:['Body resonance','Bow pressure'],hint:'Hold the bow for the written note. Use String sound on the score to switch between Arco and Pizzicato.'},
  pluck:{label:'Plucked strings',family:'plucked',axes:['Body resonance','String weight'],hint:'Retune the string while the body keeps its resonances. Try Arco to hear a sustained bow.'},
  wind:{label:'Wind · flutes & whistles',family:'wind',engine:'air',axes:['Warmth','Air flow'],hint:'A focused air jet drives an open tube. Use a steady flute, piccolo or whistle note.'},
  reed:{label:'Reed · clarinet & oboe',family:'reed',engine:'air',axes:['Warmth','Reed pressure'],hint:'The reed drives the bore. Add lower and higher notes to capture register changes.'},
  brass:{label:'Brass · horns & trumpets',family:'brass',engine:'air',axes:['Warmth','Lip pressure'],hint:'Stronger lip pressure brings out upper harmonics. Add a loud note to capture the bell’s edge.'},
  hollow:{label:'Mallets & hollow hits',pitchedContact:true,axes:['Body resonance','Damping'],hint:'Marimba, woodblock, castanets and taps. The attack and the body move together across the keyboard.'},
  skin:{label:'Drums',axes:['Shell ring','Head damping'],hint:'Shape the drumhead and shell, then choose a pad in the kit.'},
  chime:{label:'Windchime',axes:['Sympathetic ring','Suspension damping'],hint:'Shorter tubes play higher. Split partials ring independently.'},
  scratch:{label:'Scratch & brush',pitchedContact:true,axes:['Surface ring','Roughness'],hint:'Higher keys drag faster. Use for brushes, zippers and ridged scrapes like a güiro.'},
  drops:{label:'Drops & rain',axes:['Surface ring','Drop density'],hint:'One drop at 45. Raise density above 45 for a shower of smaller drops.'}
};
export const workshopTypes=Object.fromEntries(Object.entries(families).map(([id,entry])=>['workshop-'+id,{
  ...entry,kind:id,family:entry.family??'percussion',spread:.48,
  defaults:id==='bow'?{volume:85,harmonics:36,attack:3,release:240,brightness:50,click:45}:entry.engine==='air'?{volume:85,harmonics:36,attack:3,release:150,brightness:50,click:45}:{volume:84,harmonics:32,attack:1,release:id==='chime'?1550:410,brightness:50,click:50}
}]));
export const detailDefault=family=>({bow:96,wind:82,reed:82,brass:82,hollow:78,skin:82,scratch:82,drops:86,pluck:38,chime:63})[family];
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
