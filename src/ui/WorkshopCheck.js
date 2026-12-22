import {clamp,pitchName} from '../music/definitions.js';
import {safeText as esc,families} from '../music/workshop.js';
import {fittedSteps,takeRoles} from '../music/references.js';
import {recordingReport} from './WorkshopGuide.js';
import {icon} from './icons.js';

export const checkTake={label:'Test note',guide:'Choose a separate note you did not use to build the instrument. It stays out of the saved sound.'};
const button=(id,label)=>`<button id="${id}" class="outlined">${icon('play',13)}${label}</button>`;
const names={test:'Cleaned take',model:'Instrument',shift:'Pitch shift'};
const roles=keys=>keys.map(key=>takeRoles[key].label).join(', ');

function bandRow(b,board){
  const air=!b.follow;
  const details=air?[]:[['Follows',b.follow],['Fixed',b.fixed],['Unclear',b.mixed]]
    .filter(([,keys])=>keys.length).map(([label,keys])=>label+' · '+roles(keys));
  if(b.also.length)details.push((air?'Also heard in ':'Same pitch · ')+roles(b.also));
  const n=air?b.also.length:Math.max(b.follow.length,b.fixed.length);
  const confidence=!air&&(b.mixed.length||b.follow.length&&b.fixed.length)?'Mixed':
    n>=2?n+' matches':n===1?'One match':air?'Main only':'Estimated';
  const hz=b.hz.toFixed(1)+' Hz';
  const current=board.tracking?.[b.index]??'auto';
  return `<div class="checkBand">
    <div>${hz}<div class="bandMeter"><i style="width:${Math.sqrt(b.level)*100}%"></i></div></div>
    <div><b>${confidence}</b><small>${details.join(' · ')||'Main take'}</small></div>
    ${air?'<span>Harmonic '+(b.index+1)+'</span>':`<select data-resonance="${b.index}" aria-label="${hz} movement">
      ${[['auto','Auto'],['fixed','Pin to body'],['follow','Follow pitch']].map(([value,label])=>
        `<option value="${value}" ${value===current?'selected':''}>${label}</option>`).join('')}</select>`}
  </div>`;
}

function readings(clips){
  const fmt=(x,d,suffix)=>x==null?'—':x.toFixed(d)+suffix;
  return `<table class="checkReadings"><thead><tr><th>Sound</th><th>Pitch</th><th>Rise</th><th>200 ms</th><th>End</th><th>Spectrum gap</th></tr></thead><tbody>
    ${Object.entries(clips).map(([id,c])=>`<tr><th>${button('listen'+id,c.restored&&id==='test'?'Saved take':names[id])}</th>
      <td>${id==='test'?fmt(c.hz,1,' Hz'):fmt(c.cents,1,' ¢')}</td><td>${c.rise} ms</td>
      <td>${fmt(c.tail,1,' dB')}</td><td>${fmt(c.end,0,' ms')}</td><td>${id==='test'?'Reference':fmt(c.distance,3,'')}</td></tr>`).join('')}
    </tbody></table>
    <small>Pitch error is in cents. Rise measures 10–80% of peak. The level at 200 ms is relative to peak.
    End measures time to the last sound above 5% of peak. A smaller spectrum gap means closer frequency content. A dash means no reliable reading.</small>
    ${clips.test.restored?'<small>Saved take uses the Fourier reconstruction. Choose a separate recording to test against original audio.</small>':''}
    ${clips.shift?`<small>Pitch shift changes the speed of one ${clips.shift.restored?'reconstructed':'cleaned'} take from the comparison instrument.</small>`:''}`;
}

function listen(view,clips){
  const box=view.el('wsResults');
  const bind=(id,key)=>view.bind(id,()=>view.api.playClip(clips[key].signal,Float32Array.of(.105)));
  const reveal=(first,choice)=>{
    view.api.stopPreview();
    const other=first==='model'?'shift':'model';
    box.innerHTML=`<div class="wsRow"><b>${first?'A · '+names[first]+'　 B · '+names[other]:'Matched loudness'}</b>
      ${choice?'<span>You chose '+choice+'</span>':''}
      ${clips.shift?'<button class="outlined" id="wsBlind">Blind A/B</button>':''}</div>
      ${readings(clips)}`;
    for(const key in clips)bind('listen'+key,key);
    if(clips.shift)view.bind('wsBlind',blind);
  };
  const blind=()=>{
    view.api.stopPreview();
    const [a,b]=Math.random()<.5?['model','shift']:['shift','model'];
    box.innerHTML=`<b>Which sounds closer to the recording?</b>
      <div class="wsRow">${button('listenTest',clips.test.restored?'Saved take':'Recording')}${button('listenA','A')}${button('listenB','B')}</div>
      <div class="wsRow"><button class="outlined" id="pickA">Choose A</button><button class="outlined" id="pickB">Choose B</button>
      <button class="outlined" id="reveal">Just reveal</button></div>`;
    bind('listenTest','test');bind('listenA',a);bind('listenB',b);
    view.bind('pickA',()=>reveal(a,'A'));view.bind('pickB',()=>reveal(a,'B'));
    view.bind('reveal',()=>reveal(a));
  };
  if(clips.shift&&view.blind)blind();else reveal();
}

export function showCheck(view){
  view.role=null;
  const {board,profile}=view.data;
  const air=families[board.family].engine==='air';
  const bands=view.api.bandEvidence(view.data).filter(b=>air||b.index<32);
  const test=view.check;
  const drum=board.family==='skin'&&!view.pitchedDrum;
  const guide=view.api.recordingGuide(view.data,drum);
  const automatic=!test&&guide.tests.length>0;
  const guessed=test?.profile.pitched&&profile.pitched?board.root+fittedSteps(profile,test.profile):board.root;
  const midi=board.unpitched?board.root:clamp(test?.midi??guessed,21,108);
  const other=board.root>96?board.root-12:board.root+12;
  view.view(`<div class="wsRow"><button class="outlined" id="wsCheckBack">${icon('left',14)}Shape instrument</button>
    <strong>Sound check</strong><span class="wsLead">${esc(board.name)}</span></div>
    ${recordingReport(guide,board.unpitched||drum)}
    <div class="checkTest">
      <div class="wsRow"><strong>${test?esc(test.name):automatic?'Predict a recorded note':'Compare a new note'}</strong>
        <input type="file" id="wsTestFile" accept="audio/*,video/*,.wav,.mp3,.flac,.m4a,.mp4,.webm" hidden>
        <button id="wsTest" class="outlined">${icon('folder',16)}${test?'Change recording':'Choose test recording'}</button></div>
      ${test?`<div class="wsRow">
        <label>Test key <select id="wsCheckKey" ${board.unpitched?'disabled':''}>${Array.from({length:88},(_,i)=>
          `<option value="${i+21}" ${midi===i+21?'selected':''}>${pitchName(i+21)}</option>`).join('')}</select></label>
        <small>${board.unpitched?'Fixed pitch':test.profile.pitched&&profile.pitched?'Check the detected key':'Choose the key you played'}</small>
        <button id="wsForget" class="outlined">Clear test</button></div>
        ${test.warnings.length?'<small>'+esc(test.warnings.join(' · '))+'</small>':''}
        ` :automatic?`<div class="wsRow">
          <label>Leave out <select id="wsCheckKey">${guide.tests.map((c,i)=>`<option value="${i}">${c.label}</option>`).join('')}</select></label>
          <small id="wsBracket"></small></div>`:
        `<small>${checkTake.guide} To test automatically, include at least three clear, separate pitches played the same way.</small>`}
      ${test||automatic?'<small id="wsCoverage"></small><div id="wsResults" role="status"></div>':''}
      ${!test&&view.main?'<button class="outlined" id="wsTestReuse">Use another section of the main file</button>':''}
      ${profile.frames?`<label class="checkBlind"><input type="checkbox" id="wsStartBlind" ${view.blind?'checked':''}> Start comparisons blind</label>`:''}
    </div>
    <div class="wsRow checkBandTitle"><strong>${air?'Harmonics':'Resonances'} · main take</strong>
      ${button('checkRoot',pitchName(board.root))}${board.unpitched?'':button('checkOctave',pitchName(other))}
      ${air?'':'<button class="outlined" id="wsAuto">Reset to auto</button>'}</div>
    <small>${board.unpitched&&!air?'Turn off Fixed pitch in Shape instrument to hear changes across keys. ':''}${air?'Check which takes share each harmonic. These frequencies move with the note.':
      'Low and high takes reveal movement. Pin a resonance to keep its frequency steady, or let it follow the key. Try an octave away with Source detail turned down.'}</small>
    <div class="checkBands" tabindex="0" aria-label="Recorded frequency bands">${bands.map(b=>bandRow(b,board)).join('')||'No clear harmonic peaks.'}</div>`);
  const leave=()=>{view.serial++;view.api.cancelAnalysis();};
  view.bind('wsCheckBack',()=>{leave();view.design();view.el('wsCheck').focus();});
  const file=view.el('wsTestFile');
  view.bind('wsTest',()=>file.click());
  file.onchange=()=>view.open(file.files[0],{role:'check'});
  if(view.el('wsTestReuse'))view.bind('wsTestReuse',()=>view.open(view.main.file,{role:'check',
    window:{...view.main,start:view.main.start+view.main.length}}));
  if(view.el('wsStartBlind'))view.el('wsStartBlind').onchange=e=>{view.blind=e.target.checked;};
  view.bind('checkRoot',()=>view.play(board.root));
  if(!board.unpitched)view.bind('checkOctave',()=>view.play(other));
  const compare=async()=>{
    if(!test&&!automatic)return;
    const serial=++view.serial;
    const key=+view.el('wsCheckKey').value;
    const choice=automatic&&guide.tests[key];
    if(choice){
      view.el('wsBracket').textContent='Between '+pitchName(choice.lower)+' and '+pitchName(choice.upper);
      view.el('wsCoverage').textContent='This test leaves out every take at '+pitchName(choice.midi)+
        '. The full instrument keeps all your notes.'+(choice.midi===board.root?' The test uses a different root and automatic resonance tracking.':'');
    }else{
      const {side,lower,upper,exact,estimated}=view.api.checkRange(view.data,key);
      view.el('wsCoverage').textContent=board.unpitched?'All keys play the same pitch.':
        estimated?'The pitch range is uncertain. Check the low and high note mappings.':
        exact?'A take already covers this key. Try a different pitch to test the range.':
        side?'Beyond the recorded range. Add a '+side+' note near '+pitchName(key)+' to improve this register.':
        'Between recorded notes '+pitchName(lower)+' and '+pitchName(upper)+'.';
    }
    const box=view.el('wsResults');
    box.textContent='Matching loudness and comparing notes…';
    try{
      const clips=choice?await view.api.checkOmitted(view.data,choice,view.retained,view.main?.clean):
        await view.api.checkSound(view.data,{clean:test.clean,profile:test.profile},key,view.main?.clean);
      if(serial===view.serial)listen(view,clips);
    }catch(e){if(serial===view.serial){box.textContent='';view.error(e);}}
  };
  if(test||automatic){
    if(test)view.bind('wsForget',()=>{leave();view.check=null;showCheck(view);});
    view.el('wsCheckKey').onchange=e=>{if(test)test.midi=+e.target.value;compare();};
    compare();
  }
  if(air)return;
  view.bind('wsAuto',()=>{leave();delete view.data.board.tracking;showCheck(view);});
  for(const selector of view.root.querySelectorAll('[data-resonance]')){
    selector.onchange=()=>{
      try{
        view.data=view.api.trackResonance(view.data,+selector.dataset.resonance,selector.value);
        view.api.stopPreview();compare();
      }catch(e){selector.value=view.data.board.tracking?.[selector.dataset.resonance]??'auto';view.error(e);}
    };
  }
}
