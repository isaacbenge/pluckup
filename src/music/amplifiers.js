// A staff owns its insert. Store the controls themselves so a preset edit
// in a later version cannot change the sound of an existing project.
export const supportsAmp=id=>['electric','electricBass','cp80','wurli','workshop-pluck'].includes(id);
export const heads={direct:'Direct',clean:'Clean combo',valve:'Valve drive',stack:'High gain',fuzz:'Fuzz',bass:'Bass head'};
export const cabinets={direct:'No cabinet',open:'Open 1×12',twin:'Twin 2×12',stack:'Closed 4×12',bass:'Bass 4×10'};
export const knobs={
  drive:['Drive',0,100,'%'],compression:['Compression',0,100,'%'],
  tone:['Tone',0,100,'%'],room:['Room',0,100,'%'],
  mix:['Wet mix',0,100,'%'],output:['Output',-24,6,' dB']
};
const preset=(label,head,cab,drive,compression,tone,room,mix,output)=>({
  label,settings:{enabled:true,head,cab,drive,compression,tone,room,mix,output}
});
export const ampPresets={
  clean:preset('Glass clean','clean','open',18,26,62,20,100,0),
  crunch:preset('Villa crunch','valve','twin',62,34,65,36,100,-2),
  lead:preset('Villa lead','valve','twin',77,68,54,69,100,-2),
  heavy:preset('Driven stack','stack','stack',76,39,61,12,100,-2),
  fuzz:preset('Velvet fuzz','fuzz','stack',69,27,43,8,96,-2),
  bass:preset('Bass punch','bass','bass',42,55,47,5,70,0),
  keys:preset('Electric keys','clean','twin',31,42,55,32,80,0),
  squeeze:preset('Compressor only','direct','direct',0,60,50,0,100,0)
};
export const defaultAmp=id=>ampPresets[id==='electricBass'?'bass':id==='wurli'||id==='cp80'?'keys':'crunch'].settings;
export function validateAmp(amp,id){
  if(!supportsAmp(id)||!amp||typeof amp!=='object'||Array.isArray(amp)||
    Object.keys(amp).length!==Object.keys(knobs).length+3||typeof amp.enabled!=='boolean'||
    typeof amp.head!=='string'||!Object.hasOwn(heads,amp.head)||
    typeof amp.cab!=='string'||!Object.hasOwn(cabinets,amp.cab))throw new TypeError('Invalid amplifier');
  for(const [key,[name,min,max]] of Object.entries(knobs)){
    if(!Number.isInteger(amp[key])||amp[key]<min||amp[key]>max)throw new TypeError('Invalid amplifier '+name);
  }
}
export const ampActive=track=>Boolean(track?.amp?.enabled&&track.amp.mix>0);
export const ampTail=track=>ampActive(track)?(track.amp.room ? .45+track.amp.room*.018 : .08):0;
