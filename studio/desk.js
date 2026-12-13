'use strict';
let patIndex=0,voiceIndex=0,patMode=false,timeMode=false,tab='all',preview=null;
const repeatUI=(n,fn)=>Array.from({length:Math.max(n,0)},(_,i)=>fn(i)).join('');
const patTrack=()=>song.tracks[patIndex]?.pattern?song.tracks[patIndex]:null;
const beatSpan=()=>240/(patTrack()?.pattern.bpm||song.bpm);
function updateClock(t){
 const s=t*song.bpm/15;
 $('clock').textContent=timeMode?time(t)+':'+String(Math.floor(t*100)%100).padStart(2,'0'):
  (1+Math.floor(s/16))+':'+String(1+Math.floor(s%16)).padStart(2,'0')+':'+String(Math.floor(s%1*24)).padStart(2,'0');
 $('units').textContent=timeMode?'M:S:CS':'B:S:T';
 $('seek').value=1000*t/Math.max(.1,patMode?beatSpan():lengthOf(song));
 const led=$('lights').children[Math.floor(t*16/beatSpan())%16];
 const last=$('lights').querySelector('.now');
 if(led!==last||!playing){last?.classList.remove('now');if(playing)led?.classList.add('now')}
 const shape=$('wave'),g=shape.getContext('2d');
 g.clearRect(0,0,100,32);g.strokeStyle=prefs.theme==='neon'?prefs.accent:'#d5eff1';g.beginPath();g.moveTo(0,16);
 const data=playing?live?.level?.wave:null;
 if(data)for(let i=0;i<100;i++)g.lineTo(i,16-data[10*i]*14);
 else g.lineTo(100,16);
 g.stroke();
 $('bars').style.setProperty('--level',Math.min(100,(lastPeak[song.tracks.length]||0)*115)+'%');
}
function emptyRows(){
 return repeatUI(24-song.tracks.length,j=>`<div class="row spare"><button data-do="add" class="track" title="Añadir pista de voz">Track ${song.tracks.length+j+1}<i class="led"></i></button><div class="lane"></div></div>`);
}
function emptyInserts(){
 return repeatUI(32-song.tracks.length,j=>{
  const n=song.tracks.length+j+1;
  return `<button data-insert="${n}" class="strip vacant" title="Crear Insert ${n}"><div class="insertNum">${n}</div><strong>Insert ${n}</strong><div class="strip-tools"><i class="led"></i><i class="mini"></i></div><div class="levels"><i class="dummy"></i><div class="meter"></div></div><output>0.0 dB</output><div class="sends"><i></i></div></button>`;
 });
}
function fxSlots(t){
 return repeatUI(10-t.fx.length,i=>`<button class="slot" data-do="fxadd" title="Añadir efecto">${icon('triangle')}Slot ${i+t.fx.length+1}<span class="spacer"></span><i class="mini"></i><i class="led"></i></button>`)+
 '<button id="plugin" title="Cargar plugin externo">'+icon('plug')+'Plugin .wasm</button>';
}
function rackRow(t,i,r,j){
 const voice=!!r, target=r||t;
 const v=target.vol,pan=target.pan;
 const id=voice?`data-voice="${j}"`:`data-audio="${i}"`;
 const color=voice?['#5971a7','#a46456','#909454','#a2535f','#548c93','#956298'][j%6]:t.color;
 const knobFor=k=>knob(k==='vol'?'Volumen':'Panorama',k,k==='vol'?v:pan,k==='vol'?0:-1,k==='vol'?1.5:1,i,k==='vol'?db(v)+' dB':Math.round(pan*100)+'%').replace('data-control=',voice?'data-parameter=':'data-control=');
 return `<div class="channel ${r?.zip?'zipped':''}" style="--c:${color}" ${id}>
 <button class="led ${target.mute?'off':''}" data-mute title="Silenciar"></button>
 ${knobFor('pan')}${knobFor('vol')}
 <button class="route" data-route title="Mostrar en el mixer">${i+1}</button>
 <button class="sample" data-sample title="${esc(target.name)}"><span>${esc(target.name)}</span>${icon(voice?(r.sound<9?'drum':'keys'):t.type)}</button>
 <button class="selector ${active===i&&(!voice||voiceIndex===j)?'sel':''}" data-sel title="Seleccionar canal"></button>
 ${voice?'<div class="steps">'+r.steps.map((n,k)=>`<button title="${esc(r.name)} · ${k+1}" aria-pressed="${!!n}" class="step ${k%8>=4?'pink':''} ${n?'hit':''}" data-step="${k}"></button>`).join('')+'</div>':`<button class="audioPreview" data-sel title="Mostrar en Playlist">${t.clips.length?'<canvas></canvas>':icon('mic')}</button>`}
 </div>`;
}
function drawRack(){
 if(!patTrack())patIndex=song.tracks.findIndex(t=>t.pattern);
 const pat=patTrack(),filter=$('rackFilter').value;
 if(!pat)patMode=false;
 if(!pat?.pattern.rows[voiceIndex])voiceIndex=0;
 const options=song.tracks.map((t,i)=>t.pattern?`<option value="${i}">Pattern ${1+song.tracks.slice(0,i).filter(t=>t.pattern).length}</option>`:'').join('');
 $('patSelect').innerHTML=options||'<option>Sin patrón</option>';
 if(pat)$('patSelect').value=patIndex;
 $('channels').innerHTML=(pat&&filter!=='audio'?pat.pattern.rows.map((r,j)=>rackRow(pat,patIndex,r,j)).join(''):'')+
 (filter!=='drums'?song.tracks.map((t,i)=>t.pattern?'':rackRow(t,i)).join(''):'');
 if(!$('channels').children.length)$('channels').innerHTML='<button data-do="newPat">Añadir patrón</button>';
 all('.audioPreview canvas').forEach(canvas=>{const t=song.tracks[+canvas.closest('.channel').dataset.audio];waveform(canvas,t.clips[0],t)});
 $('lights').innerHTML=repeatUI(16,()=>'<i></i>');
}
function drawDesk(){
 drawRack();
 $('masters').innerHTML=knob('Volumen general','vol',song.master,0,1.5,song.tracks.length,db(song.master)+' dB')+knob('Panorama de pista','pan',current().pan,-1,1,active,Math.round(current().pan*100)+'%');
 $('patterns').innerHTML=song.tracks.map((t,i)=>`<button style="--c:${t.color}" data-pick="${i}" class="${active===i?'sel':''}">${icon(t.pattern||t.type==='keys'?'piano':'wave')}${esc(t.name)}</button>`).join('');
 $('overview').innerHTML=song.tracks.map(t=>`<div style="--c:${t.color}">${t.clips.map(c=>`<i style="left:${100*c.start/lengthOf(song)}%;width:${100*c.duration/lengthOf(song)}%"></i>`).join('')}</div>`).join('');
 const used=new Set(song.tracks.flatMap(t=>t.clips.map(c=>c.id)));
 $('ram').textContent=Math.ceil([...used].reduce((n,id)=>n+bank.get(id).length*bank.get(id).numberOfChannels*4,0)/1048576)+' MB';
 $('loadLine').style.width=Math.min(100,song.tracks.length*100/64)+'%';
 browserTree();
}
function editPattern(change){
 const t=patTrack();if(!t||!available())return;
 apply(()=>{change(t.pattern.rows);rebuildPattern(t);active=patIndex;selected='';many.clear()});
}
function newPattern(){
 if(!available()||song.tracks.length>=64)return;
 apply(()=>{
  patIndex=active=song.tracks.length;voiceIndex=0;selected='';
  const t=track('Pattern '+(song.tracks.filter(t=>t.pattern).length+1),'drum',active);
  t.pattern=patternData(song.bpm);rebuildPattern(t);song.tracks.push(t);
  $('rackFilter').value='all';
 });
 showPanel('rack',true);revealTrack();
}
function revealTrack(){
 const row=main.querySelector('[data-track="'+active+'"]');
 row?.scrollIntoView({block:'nearest'});
 $('strips').querySelector('.strip.active')?.scrollIntoView({inline:'nearest',block:'nearest'});
}
function previewSound(sound,note=60,velocity=1){
 const data=synth(sound,note,.38);
 const b=new AudioBuffer({numberOfChannels:1,sampleRate:rate,length:data.length});
 b.copyToChannel(data,0);previewAudio(b,kit[sound],0,b.duration,velocity);
}
async function previewAudio(buffer,name,offset=0,length=buffer.duration,velocity=1){
 if(recording)return;
 await unlock();preview?.stop();
 preview=ctx.createBufferSource();preview.buffer=buffer;
 const volume=ctx.createGain();volume.gain.value=prefs.volume/100*velocity;
 preview.connect(volume).connect(ctx.destination);preview.start(0,offset,Math.min(length,8));
 $('preview').querySelector('span').textContent=name;
 const g=$('preview').querySelector('canvas').getContext('2d'),a=buffer.getChannelData(0);
 g.clearRect(0,0,180,48);g.fillStyle='#beccd1';
 for(let i=0;i<180;i++){
  const step=Math.min(length,8)*buffer.sampleRate/180;let peak=0;
  for(let j=0;j<step;j+=Math.max(1,step/64))peak=Math.max(peak,Math.abs(a[Math.floor(offset*buffer.sampleRate+i*step+j)]||0));
  g.fillRect(i,24-peak*23,1,Math.max(1,peak*46));
 }
}
const favorites=new Set(JSON.parse(localStorage.getItem('favorites')||'[]'));
const browserFolders=[
 ['Current project','file','song'],['Recent files','clock','song'],['Plugin database','plug','fx'],['Plugin presets','plug','fx'],['Channel presets','rack','sound'],['Mixer presets','mixer','fx'],['Scores','piano','song'],['Audio','wave','song'],['Demo projects','folder','song'],['Packs','folder','sound'],['Recorded','mic','song'],['Rendered','wave','song'],['Sounds','speaker','sound'],['Templates','folder','song'],['User data','folder','song']
];
let expanded=new Set(['Packs','Drums']);
function browserTree(){
 const search=$('search').value.toLowerCase(),tree=$('tree');
 const action=(id,label,ico='file')=>`<button data-do="${id}">${icon(ico)}${esc(label)}</button>`;
 const tracks=(filter=()=>true)=>song.tracks.map((t,i)=>filter(t)?`<button data-pick="${i}">${icon(t.type)}${esc(t.name)}</button>`:'').join('');
 const sounds=(start=0,end=18)=>kit.map((v,i)=>i>=start&&i<end&&v.toLowerCase().includes(search)&&(tab!=='fav'||favorites.has(i))?`<div class="sound"><button data-sound="${i}" title="Escuchar · Doble clic para añadir al rack">${icon('wave')}${v}</button><button data-fav="${i}" class="${favorites.has(i)?'starred':''}" title="Favorito">${icon('star')}</button></div>`:'').join('');
 const folder=(name,ico,inside,k)=>`<div class="branch" style="--f:${['#adc1c9','#adcf99','#9cbfe1','#d4a9cf','#91c5cc','#b0acd6','#df9392','#cbccd2','#acaec4','#deb39b'][k%10]}"><button data-folder="${name}">${icon(ico)}${name}</button>${expanded.has(name)?'<div>'+inside+'</div>':''}</div>`;
 const data=[
 tracks()+action('rename','Renombrar'),action('cfg-files','Copias locales')+action('open','Abrir proyecto'),
 action('quickPlugin','Plugin .wasm','plug')+action('fxadd','Efectos','mixer'),
 Object.entries(fxNames).map(([k,v])=>`<button data-effect="${k}">${icon('plug')}${v}</button>`).join(''),
 sounds(9),action('resetMix','Restablecer mezcla'),action('viewNotes','Piano roll'),action('import','Importar audio')+tracks(t=>t.clips.length),
 action('example','Medianoche'),folder('Drums','drum',sounds(0,9),9)+folder('Bass','bass',sounds(9,12),2)+folder('Keys','keys',sounds(12,15),1)+folder('Synth','wave',sounds(15),3),
 tracks(t=>t.type==='mic')+action('record','Grabar voz'),action('export','Exportar WAV'),sounds(),action('new','Proyecto vacío'),action('save','Guardar proyecto')+action('open','Abrir proyecto')];
 tree.innerHTML=(search||tab==='fav'?sounds():browserFolders.map(([n,ico,group],i)=>tab==='all'||group===tab?folder(n,ico,data[i],i):'').join(''))||'<p>Sin resultados</p>';
}
$('tree').ondblclick=e=>{
 const b=e.target.closest('[data-sound]');if(!b||!available())return;
 if(!patTrack())newPattern();
 if(!patTrack())return;
 if(patTrack().pattern.rows.length>=24)return toast('Máximo de 24 canales por patrón');
 editPattern(rows=>{voiceIndex=rows.length;rows.push(drumRow(+b.dataset.sound))});
 $('channels').scrollTop=$('channels').scrollHeight;
};
const panels={rack:'viewRack',browser:'viewBrowser',playlist:'viewList',console:'panel'};
function panelState(){
 for(const [id,b] of Object.entries(panels))$(b).classList.toggle('on',!$(id).hidden);
 $('topWindows').hidden=$('rack').hidden&&$('playlist').hidden;
}
function showPanel(id,show=$(id).hidden){
 document.querySelector('.maxed')?.classList.remove('maxed');
 $(id).hidden=!show;
 
 panelState();drawRack();
}
function maximize(id){
 const win=$(id),on=win.classList.contains('maxed');
 document.querySelector('.maxed')?.classList.remove('maxed');
 win.classList.toggle('maxed',!on);if(win.classList.contains('floating'))win.style.zIndex=++front;drawRack();
}
const menus={
 edit:[['undo','Deshacer'],['redo','Rehacer'],['duplicate','Duplicar clip'],['delete','Eliminar clip'],['split','Cortar'],['rename','Nombre del proyecto']],
 add:[['add','Pista de voz'],['import','Importar audio'],['newPat','Patrón'],['fxadd','Efecto']],
 patterns:[['newPat','Nuevo patrón'],['viewNotes','Piano roll'],['fill','Rellenar cada cuatro pasos'],['mode','PAT / SONG']],
 view:[['viewList','Playlist    F5'],['viewRack','Channel rack    F6'],['viewNotes','Piano roll    F7'],['panel','Mixer    F9'],['viewBrowser','Browser    Alt F8'],['layout','Restaurar vista']],
 options:[['cfg-midi','MIDI settings · F10'],['cfg-audio','Audio settings'],['cfg-general','General settings'],['cfg-files','File settings'],['cfg-theme','Theme settings'],['cfg-project','Project info · F11'],['cfg-keys','Atajos de teclado'],['latency','Compensación de grabación'],['repeat','Repetir proyecto'],['magnet','Ajustar a la rejilla'],['readTime','Cambiar contador']],
 tools:[['freeze','Congelar / descongelar'],['resetMix','Restablecer mezcla'],['quickPlugin','Cargar plugin'],['export','Exportar WAV']]
};
function menuFor(el){
 const pop=$('commands');
 pop.innerHTML=menus[el.dataset.menu].map(([id,title])=>`<button data-do="${id}" ${$(id)?.disabled?'disabled':''}>${title}</button>`).join('');
 const box=el.getBoundingClientRect();pop.style.left=Math.min(box.left,innerWidth-222)+'px';pop.style.top=Math.min(box.bottom,innerHeight-245)+'px';pop.showPopover();
}
function setMode(pat){
 if(!available())return;
 halt(true);
 if(pat&&!patTrack())newPattern();
 patMode=!!patTrack()&&pat;states();
}
$('mode').onclick=()=>setMode(!patMode);
$('readTime').onclick=$('lcd').onclick=()=>{timeMode=!timeMode;display(pos)};
$('seek').oninput=e=>seek(e.target.value/1000*(patMode?beatSpan():lengthOf(song)));
$('newPat').onclick=newPattern;
$('patSelect').onchange=e=>{if(available()){patIndex=+e.target.value;voiceIndex=0;choose(patIndex);if(playing&&patMode)playFrom(0)}};
$('rackFilter').onchange=drawRack;
$('viewNotes').onclick=$('noteMode').onclick=notes;
$('fill').onclick=()=>editPattern(rows=>{rows[voiceIndex].steps=Array.from({length:16},(_,i)=>i%4?0:60)});
$('quickSave').onclick=()=>$('save').click();
$('quickPlugin').onclick=()=>{if(available())$('pluginFile').click()};
$('guide').onclick=()=>$('help').click();
$('search').oninput=browserTree;
$('collapse').onclick=()=>{expanded.clear();browserTree()};
$('refresh').onclick=()=>{expanded=new Set(['Packs','Drums']);$('search').value='';$('tabs').firstChild.click()};
$('mixerSize').onchange=e=>$('strips').style.setProperty('--strip',e.target.value+'px');
$('compact').onclick=()=>{const sel=$('mixerSize');sel.selectedIndex=(sel.selectedIndex+1)%sel.length;sel.dispatchEvent(new Event('change'))};
$('overview').onclick=e=>seek((e.clientX-$('overview').getBoundingClientRect().left)/$('overview').clientWidth*span);
$('listen').onclick=()=>{
 const c=pick()||current().clips[0];
 if(c)previewAudio(bank.get(c.id),c.name,c.offset,c.duration);
 else toast('Selecciona un clip para escuchar');
};
for(const [id,b] of Object.entries(panels))$(b).onclick=()=>showPanel(id);
for(const el of all('.window>.title'))el.ondblclick=e=>{if(!e.target.closest('button,select'))maximize(el.parentElement.id)};
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 const d=b.dataset;
 if(!b.closest('#commands'))$('commands').hidePopover();
 if(d.menu)return menuFor(b);
 if(d.do){
  $('commands').hidePopover();$('menu').hidePopover();
  if(d.do.startsWith('cfg-'))return config(d.do.slice(4));
  if(d.do==='layout'){resetLayout();return}
  return $(d.do)?.click();
 }
 if(d.max)return maximize(d.max);
 if(d.tab){tab=d.tab;all('#tabs button').forEach(el=>el.classList.toggle('on',el===b));browserTree();return}
 if(d.folder){expanded.has(d.folder)?expanded.delete(d.folder):expanded.add(d.folder);browserTree();return}
 if(d.fav){const n=+d.fav;favorites.has(n)?favorites.delete(n):favorites.add(n);localStorage.setItem('favorites',JSON.stringify([...favorites]));browserTree();return}
 if(d.sound)return previewSound(+d.sound);
 if(d.effect&&current().fx.length<59)return apply(()=>current().fx.unshift({kind:+d.effect,label:fxNames[d.effect],amount:.32,off:false}));
 if(d.pick!==undefined&&available()){
  const i=+d.pick,t=song.tracks[i];if(t.pattern)patIndex=i;
  choose(i,t.clips[0]?.uid);revealTrack();return;
 }
 if(d.insert){
  apply(()=>{while(song.tracks.length<+d.insert){const i=song.tracks.length;song.tracks.push(track('Insert '+(i+1),'wave',i))}
   active=+d.insert-1;selected='';
  });revealTrack();return;
 }
 const row=b.closest('.channel');
 if(!row||!available())return;
 const voice=row.dataset.voice!==undefined,i=voice?patIndex:+row.dataset.audio;
 if(voice)voiceIndex=+row.dataset.voice;
 const r=voice?patTrack().pattern.rows[voiceIndex]:song.tracks[i];
 if(d.step!==undefined){
  editPattern(()=>{const j=+d.step;r.steps[j]=r.steps[j]?0:60;if(r.quiet)r.quiet[j]=false;if(r.timing)r.timing[j]=0;if(r.gain)r.gain[j]=1});
  if(!playing&&r.steps[+d.step])previewSound(r.sound);return;
 }
 if('mute' in d){if(voice)editPattern(()=>r.mute=!r.mute);else apply(()=>r.mute=!r.mute,false);return}
 choose(i);
 if('route' in d)showPanel('console',true);
 if('sample' in d){if(voice)previewSound(r.sound);else $('listen').click()}
 revealTrack();
});
document.addEventListener('input',e=>{
 const el=e.target;if(!el.dataset.parameter)return;
 el.parentElement.style.setProperty('--rot',(-140+280*(el.value-el.min)/(el.max-el.min))+'deg');
});
document.addEventListener('change',e=>{
 const el=e.target;if(!el.dataset.parameter)return;
 const j=+el.closest('.channel').dataset.voice;
 editPattern(rows=>rows[j][el.dataset.parameter]=+el.value);
});
panelState();
let front=30;
function resetLayout(){
 for(const w of all('.window')){
  w.classList.remove('floating','maxed');
  w.removeAttribute('style');
  w.hidden=false;
 }
 $('browser').hidden=false;
 panelState();drawRack();
}
function constrain(win,x,y,w,h){
 const frame=$('workspace');
 w=Math.min(w,frame.clientWidth);h=Math.min(h,frame.clientHeight);
 win.style.width=w+'px';win.style.height=h+'px';
 win.style.left=clamp(x,0,frame.clientWidth-w)+'px';
 win.style.top=clamp(y,0,frame.clientHeight-h)+'px';
}
function keepInBounds(){
 for(const w of all('.window.floating:not(.maxed):not([hidden])'))constrain(w,w.offsetLeft,w.offsetTop,w.offsetWidth,w.offsetHeight);
}
for(const win of all('.window')){
 const title=win.querySelector('.title');
 title.title='Arrastra para mover · Doble clic para maximizar · Clic derecho para acoplar';
 title.oncontextmenu=e=>{
  e.preventDefault();win.classList.remove('floating','maxed');win.removeAttribute('style');
 };
 win.addEventListener('pointerdown',()=>{
  if(win.classList.contains('floating'))win.style.zIndex=++front;
 });
 title.onpointerdown=e=>{
  if(e.button!==0||e.target.closest('button,input,select')||win.classList.contains('maxed'))return;
  const parent=$('workspace').getBoundingClientRect(),box=win.getBoundingClientRect();
  const x=box.left-parent.left,y=box.top-parent.top;
  title.setPointerCapture(e.pointerId);
  title.onpointermove=m=>{
   const dx=m.clientX-e.clientX,dy=m.clientY-e.clientY;
   if(Math.abs(dx)+Math.abs(dy)<5)return;
   if(!win.classList.contains('floating')){
    win.classList.add('floating');win.style.zIndex=++front;
   }
   constrain(win,x+dx,y+dy,box.width,box.height);
  };
  title.onlostpointercapture=()=>{title.onpointermove=null;keepInBounds()};
 };
}
new ResizeObserver(keepInBounds).observe($('workspace'));

