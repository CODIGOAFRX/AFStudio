'use strict';
let area='playlist',channelClipboard=null,undoToggle=false,browseIndex=-1,soloBackup=null;
const panelIds=Object.keys(panels);
const prevent=e=>{e.preventDefault();e.stopPropagation()};
function focusPanel(id){
 if(!id||!panels[id])return;
 area=id;for(const k of panelIds)$(k).classList.toggle('focused',k===id);
 if($(id).classList.contains('floating'))$(id).style.zIndex=++front;
}
focusPanel(area);
for(const id of panelIds){
 $(id).addEventListener('pointerdown',()=>focusPanel(id),true);
 $(id).addEventListener('pointerenter',()=>{if(prefs.aim&&!dragging&&!$('dialog').open)focusPanel(id)});
 $(panels[id]).addEventListener('click',()=>{if(!$(id).hidden)focusPanel(id)});
}
window.addEventListener('blur',()=>held.clear());
window.addEventListener('keyup',e=>held.delete(e.code),true);
function moveVoice(index,to){
 const r=patTrack()?.pattern.rows;if(!r?.[to])return;
 editPattern(rows=>{rows.splice(to,0,rows.splice(index,1)[0]);voiceIndex=to});
}
function focusVoice(j){
 if(!patTrack())return;
 voiceIndex=clamp(j,0,patTrack().pattern.rows.length-1);
 choose(patIndex);$('channels').querySelector('[data-voice="'+voiceIndex+'"]')?.scrollIntoView({block:'nearest'});
}
function pattern(delta,absolute=false){
 const ids=song.tracks.map((t,i)=>t.pattern?i:-1).filter(i=>i>=0);
 if(!ids.length)return;
 const i=absolute?delta:clamp(ids.indexOf(patIndex)+delta,0,ids.length-1);
 if(ids[i]===undefined)return;
 $('patSelect').value=ids[i];$('patSelect').dispatchEvent(new Event('change'));
}
function cloneTrack(i,insert=true){
 if(!song.tracks[i]||song.tracks.length>=64)return;
 apply(()=>{
  const t=structuredClone(song.tracks[i]);t.name+=' #2';for(const c of t.clips)c.uid=crypto.randomUUID();
  const rec=song.tracks[armed],pat=patTrack();
  active=insert?i+1:song.tracks.length;song.tracks.splice(active,0,t);
  if(t.pattern)patIndex=active;else patIndex=song.tracks.indexOf(pat);
  armed=song.tracks.indexOf(rec);selected='';many.clear();
 });
}
async function namePattern(){
 if(!patTrack())return;
 const t=patTrack();let color=t.color;
 const promise=modal(`<h2>Nombre del patrón</h2><input id="pName" value="${esc(t.name)}" required autofocus maxlength="70"><input id="pColor" type="color" value="${color}">`,'Aplicar');
 $('pName').select();
 const random=e=>{if(e.key==='F2'){prevent(e);$('pColor').value=colors[Math.floor(Math.random()*colors.length)]}};
 document.addEventListener('keydown',random,true);
 if(await promise)apply(()=>{t.name=$('pName').value;t.color=$('pColor').value;for(const c of t.clips)if(c.pattern)c.name=t.name});
 document.removeEventListener('keydown',random,true);
}
function removePattern(){
 if(!patTrack())return;
 apply(()=>{
  const rec=song.tracks[armed];song.tracks.splice(patIndex,1);if(!song.tracks.length)song.tracks.push(track('Voz principal'));
  active=0;armed=song.tracks.indexOf(rec);selected='';many.clear();patIndex=-1;
 });
}
function rotate(r,d){
 for(let k of ['steps','timing','gain','quiet'])if(r[k])d>0?r[k].unshift(r[k].pop()):r[k].push(r[k].shift());
}
async function graph(){
 const row=patTrack()?.pattern.rows[voiceIndex];if(!row)return;
 const values=row.gain||Array(16).fill(1);
 if(await modal('<h2>Velocidad · '+esc(row.name)+'</h2><div id="graph">'+values.map((v,i)=>`<input type="range" min="0" max="1" step=".01" value="${v}" aria-label="Paso ${i+1}">`).join('')+'</div>','Aplicar'))
 editPattern(()=>row.gain=Array.from(all('#graph input'),el=>+el.value));
}
function changeGroup(d){
 const filter=$('rackFilter');filter.selectedIndex=(filter.selectedIndex+d+filter.length)%filter.length;drawRack();
}
function rackKey(combo,e){
 const rows=patTrack()?.pattern.rows,r=rows?.[voiceIndex];if(!r)return false;
 const n=+e.key||10,idx=n-1;
 if(/^([0-9]|Ctrl\+[0-9])$/.test(combo)&&rows[idx]){
  if(e.ctrlKey)editPattern(()=>{
   if(soloBackup?.rows===rows){rows.forEach((v,i)=>v.mute=soloBackup.values[i]||false);soloBackup=null}
   else{soloBackup={rows,values:rows.map(v=>v.mute)};rows.forEach((v,i)=>v.mute=i!==idx)}
  });else editPattern(()=>rows[idx].mute=!rows[idx].mute);
  return true;
 }
 const actions={
  ArrowUp:()=>focusVoice(voiceIndex-1),ArrowDown:()=>focusVoice(voiceIndex+1),
  PageDown:()=>changeGroup(-1),PageUp:()=>changeGroup(1),
  'Shift+ArrowUp':()=>focusVoice(voiceIndex-1),'Shift+ArrowDown':()=>focusVoice(voiceIndex+1),
  'Alt+c':()=>{if(rows.length<24)editPattern(()=>rows.splice(++voiceIndex,0,structuredClone(r)))},
  'Alt+Delete':()=>{if(rows.length>1)editPattern(()=>rows.splice(voiceIndex,1))},
  'Alt+ArrowUp':()=>moveVoice(voiceIndex,voiceIndex-1),'Alt+ArrowDown':()=>moveVoice(voiceIndex,voiceIndex+1),
  'Alt+m':()=>$('rack').classList.toggle('no-route'),
  'Alt+z':()=>editPattern(()=>r.zip=true),'Alt+u':()=>editPattern(()=>r.zip=false),
  'Ctrl+c':()=>channelClipboard=structuredClone(r),
  'Ctrl+v':()=>{if(channelClipboard)editPattern(()=>{for(const k of ['steps','timing','gain','quiet'])r[k]=structuredClone(channelClipboard[k])})},
  'Ctrl+x':()=>{channelClipboard=structuredClone(r);editPattern(()=>r.steps.fill(0))},
  'Ctrl+k':graph,
  'Ctrl+Enter':()=>{showPanel('playlist',true);focusPanel('playlist')},
  'Ctrl+Shift+ArrowRight':()=>editPattern(()=>rotate(r,1)),'Ctrl+Shift+ArrowLeft':()=>editPattern(()=>rotate(r,-1))
 };
 if(actions[combo]){actions[combo]();return true}return false;
}
$('rack').addEventListener('wheel',e=>{
 if(!e.shiftKey||!available())return;
 e.preventDefault();const d=Math.sign(e.deltaY);
 if(e.target.closest('.title'))pattern(d);
 else{const j=+(e.target.closest('[data-voice]')?.dataset.voice??voiceIndex);moveVoice(j,j+d)}
},{passive:false});
$('channels').addEventListener('contextmenu',e=>{
 const step=e.target.closest('[data-step]');if(!step)return;
 prevent(e);if(step.getAttribute('aria-pressed')==='true')step.click();
});
function mixerMark(){
 all('[data-channel]').forEach(el=>el.classList.toggle('chose',mixerSelection.has(+el.dataset.channel)));
}
$('strips').addEventListener('click',e=>{
 const s=e.target.closest('[data-channel]');if(!s||s.classList.contains('master'))return;
 if(e.ctrlKey&&e.shiftKey){
  prevent(e);const i=+s.dataset.channel;if(!mixerSelection.size)mixerSelection.add(active);
  if(mixerSelection.has(i))mixerSelection.delete(i);else mixerSelection.add(i);
 }else mixerSelection.clear();
 mixerMark();
},true);
$('strips').addEventListener('wheel',e=>{
 if(!e.shiftKey||!available())return;
 const i=+(e.target.closest('[data-channel]')?.dataset.channel??active);
 if(song.tracks[i]){e.preventDefault();reorder(i,i+Math.sign(e.deltaY))}
},{passive:false});
async function exportTracks(allSelected){
 if(!available())return;
 const ids=allSelected&&mixerSelection.size?[...mixerSelection]:[allSelected?active:armed];
 const s=clone();s.tracks=s.tracks.filter((_,i)=>ids.includes(i));
 if(!lengthOf(s))return toast('No hay audio en las pistas elegidas');
 s.tracks.forEach(t=>{t.mute=false;t.solo=false});
 halt();busy=true;
 try{download(await renderAudio(s),'wav')}finally{busy=false}
}
function mixerKey(combo){
 const actions={
  s:()=>apply(()=>current().solo=!current().solo,false),
  'Alt+s':()=>apply(()=>{const on=!current().solo;song.tracks.forEach((t,i)=>t.solo=i===active&&on);current().mute=false},false),
  'Alt+ArrowRight':()=>reorder(active,active+1),'Alt+ArrowLeft':()=>reorder(active,active-1),
  'Alt+r':()=>exportTracks(false),'Alt+Shift+r':()=>exportTracks(true),
  'Ctrl+a':()=>{mixerSelection=new Set(song.tracks.map((_,i)=>i));mixerMark()},
  'Ctrl+Enter':()=>$('console').classList.toggle('no-properties'),F2:editTrack,
  'Alt+l':()=>{showPanel('rack',true);if(current().pattern)patIndex=active;drawRack();focusPanel('rack')},
 };
 if(actions[combo]){actions[combo]();return true}return false;
}
function browserSounds(){return [...all('#tree [data-sound]')]}
function browseBy(d,hear=true){
 const sounds=browserSounds();if(!sounds.length)return;
 browseIndex=(browseIndex+d+sounds.length)%sounds.length;
 sounds.forEach((b,i)=>b.classList.toggle('highlight',i===browseIndex));
 sounds[browseIndex].scrollIntoView({block:'nearest'});if(hear)sounds[browseIndex].click();
}
function replaceVoice(n){
 const r=patTrack()?.pattern.rows[voiceIndex];if(!r)return toast('Selecciona un patrón');
 editPattern(()=>{r.sound=n;r.name=kit[n]});
}
$('tree').addEventListener('click',e=>{
 const b=e.target.closest('[data-sound]');if(!b)return;
 browseIndex=browserSounds().indexOf(b);
 if(e.ctrlKey&&e.altKey){prevent(e);replaceVoice(+b.dataset.sound)}
},true);
const browseBack=[],browseNext=[];
const locationInTree=()=>({branches:[...expanded],top:$('tree').scrollTop,search:$('search').value,index:browseIndex,tab});
$('tree').addEventListener('pointerdown',e=>{
 if(!e.target.closest('[data-folder],[data-sound]'))return;
 browseBack.push(locationInTree());if(browseBack.length>80)browseBack.shift();browseNext.length=0;
},true);
function browseHistory(back,next){
 if(!back.length)return;
 next.push(locationInTree());const loc=back.pop();
 expanded=new Set(loc.branches);$('search').value=loc.search;
 $('tabs').querySelector('[data-tab="'+loc.tab+'"]')?.click();browserTree();
 $('tree').scrollTop=loc.top;browseIndex=loc.index;browserSounds()[browseIndex]?.classList.add('highlight');
}
$('tree').addEventListener('click',e=>{
 const item=e.target.closest('[data-sound]');if(!item)return;
 if(e.shiftKey){prevent(e);item.classList.toggle('highlight')}
 else for(const b of browserSounds())b.classList.toggle('highlight',b===item);
},true);
const previewCanvas=$('preview').querySelector('canvas');
previewCanvas.oncontextmenu=e=>e.preventDefault();
previewCanvas.onpointerdown=e=>{
 if(!(e.shiftKey||e.button===2)||!preview?.buffer)return;
 const b=preview.buffer,rect=previewCanvas.getBoundingClientRect(),at=b.duration*clamp((e.clientX-rect.x)/rect.width,0,.999);
 previewAudio(b,$('preview').querySelector('span').textContent,at,b.duration-at);
};
function browserKey(combo){
 const actions={
  'Ctrl+f':()=>{$('search').focus();$('search').select()},
  Backspace:()=>browseHistory(browseBack,browseNext),'Shift+Backspace':()=>browseHistory(browseNext,browseBack),
  'Ctrl+ArrowUp':()=>$('collapse').click(),F3:()=>browseBy(1,false),
  'Shift+ArrowUp':()=>browseBy(-1),'Shift+ArrowDown':()=>browseBy(1),
  ArrowUp:()=>browseBy(-1,false),ArrowDown:()=>browseBy(1,false),
  Enter:()=>{const el=browserSounds()[browseIndex];if(el)replaceVoice(+el.dataset.sound)}
 };
 if(actions[combo]){actions[combo]();return true}return false;
}
function shortcutReset(){
 const a=trackClips().find(a=>a.c.uid===clipHover);if(a)markClips([a]);
}
function jumpMarker(d){
 const markers=(song.markers||[]).filter(m=>d>0?m.time>pos+.001:m.time<pos-.001);
 if(markers.length)seek((d>0?markers[0]:markers.at(-1)).time);
}
function clipboardCopy(){clipboard=structuredClone(selection())}
function clipKey(combo){
 if(toolsMap[combo]){setTool(toolsMap[combo]);return true}
 const actions={
  5:()=>zoomSelection(),7:()=>changeClips(c=>changePitch(c,-1)),8:()=>changeClips(c=>changePitch(c,1)),9:()=>changeClips(c=>changePitch(c,0,true)),
  Delete:removeSelected,Home:()=>seek(0),Insert:()=>{if(!selection().length)shortcutReset();cutAt(pos)},
  'Alt+g':()=>changeClips(c=>delete c.group),'Alt+m':()=>changeClips(c=>c.muted=true),'Alt+Shift+m':()=>changeClips(c=>c.muted=false),
  'Alt+p':()=>$('playlist').classList.toggle('no-picker'),
  'Alt+t':()=>addMarker(),'Ctrl+t':()=>addMarker(),
  'Ctrl+a':()=>markClips(trackClips()),'Ctrl+b':duplicateClips,'Ctrl+c':clipboardCopy,
  'Ctrl+d':()=>{markClips([]);range=null;showRange()},'Ctrl+Delete':()=>insertTime(true),'Ctrl+Insert':()=>insertTime(false),
  'Ctrl+Alt+c':()=>consolidate(),'Ctrl+Alt+Shift+c':()=>consolidate(true),'Ctrl+g':()=>consolidate(false,true),
  'Ctrl+Alt+Home':()=>{allowLeft=!allowLeft;toast('Recorte izquierdo '+(allowLeft?'activado':'desactivado'))},
  'Ctrl+ArrowLeft':()=>advanceRange(-1),'Ctrl+ArrowRight':()=>advanceRange(1),
  'Ctrl+Alt+ArrowUp':()=>extendTracks(-1),'Ctrl+Alt+ArrowDown':()=>extendTracks(1),
  'Ctrl+Alt+Insert':()=>{cutAt(pos,false,true);range=[pos,pos+gridStep()];insertTime(false)},
  'Ctrl+ArrowUp':()=>{choose(Math.max(0,active-1));revealTrack()},'Ctrl+ArrowDown':()=>{choose(Math.min(song.tracks.length-1,active+1));revealTrack()},
  'Ctrl+v':()=>insertClips(clipboard,pos,active),'Ctrl+x':()=>{clipboardCopy();removeSelected()},
  'Ctrl+Enter':rangeBySelection,
  PageUp:()=>setZoom(zoom+10),PageDown:()=>setZoom(zoom-10),
  'Shift+f':()=>{const enabled=main.classList.toggle('showFades');toast('Fundidos y ganancia '+(enabled?'visibles':'ocultos'))},
  'Shift+s':()=>setTool('slip'),
  'Shift+0':()=>main.scrollLeft=Math.max(0,pos*scale-main.clientWidth/2),
  'Shift+1':()=>setZoom(20),'Shift+2':()=>setZoom(45),'Shift+3':()=>setZoom(70),'Shift+4':()=>setZoom(0),
  'Shift+5':()=>zoomSelection(),'Shift+z':()=>zoomSelection(),
  'Shift+c':()=>{const c=pick();if(c)markClips(trackClips().filter(a=>a.c.id===c.id))},
  'Ctrl+Shift+b':()=>cloneTrack(active),
  'Ctrl+Shift+v':()=>changeClips(c=>{c.id=storeBuffer(bank.get(c.id));c.pattern=false}),
  'Shift+g':()=>{const g=crypto.randomUUID();changeClips(c=>c.group=g)},
  'Shift+i':()=>markClips(trackClips().filter(a=>!many.has(a.c.uid)&&selected!==a.c.uid)),
  'Shift+ArrowLeft':()=>moveSel(-gridStep(),0),'Shift+ArrowRight':()=>moveSel(gridStep(),0),
  'Shift+ArrowUp':()=>moveSel(0,-1),'Shift+ArrowDown':()=>moveSel(0,1),
  'Shift+q':()=>changeClips(c=>c.start=Math.round(c.start/gridStep())*gridStep()),
  'Shift+t':()=>addMarker(true)
 };
 if(actions[combo]){actions[combo]();return true}return false;
}
function panelCycle(){
 const visible=panelIds.filter(id=>!$(id).hidden);
 if(!visible.length)return resetLayout();
 focusPanel(visible[(visible.indexOf(area)+1)%visible.length]);
}
function allWindows(except=false){
 for(const id of ['playlist','rack','console'])$(id).hidden=except?area!==id:true;
 panelState();
}
function stepUndo(){
 if(prefs.classicUndo&&undoToggle&&redo.length){historyStep(redo,undo);undoToggle=false}
 else if(undo.length){historyStep(undo,redo);undoToggle=true}
}
function globalKey(combo,e){
 if(/^Alt\+[0-9]$/.test(combo)&&e.code.startsWith('Digit')){recover((+e.key||10)-1);return true}
 if(e.code.startsWith('Numpad')){
  if(e.altKey&&e.code==='NumpadMultiply'){jumpMarker(1);return true}
  if(e.altKey&&e.code==='NumpadDivide'){jumpMarker(-1);return true}
  if(e.altKey&&+e.key>=2&&+e.key<=6){prefs.octave=+e.key;savePrefs();return true}
  if(/^Numpad[1-9]$/.test(e.code)){pattern(Number(e.code.slice(-1))-1,true);return true}
  const actions={Numpad0:()=>seek(pos+1),NumpadAdd:()=>pattern(1),NumpadSubtract:()=>pattern(-1),NumpadDivide:()=>seek(pos-240/song.bpm),NumpadMultiply:()=>seek(pos+240/song.bpm)};
  if(actions[e.code]){actions[e.code]();return true}
 }
 const actions={
  'Ctrl+z':stepUndo,'Ctrl+Alt+z':()=>{historyStep(undo,redo);undoToggle=false},'Ctrl+y':()=>historyStep(redo,undo),
  'Ctrl+Shift+m':'exportMidi','Ctrl+n':'version','Ctrl+o':'open','Ctrl+r':'export','Ctrl+s':'save','Ctrl+Shift+s':'save','Ctrl+Shift+h':resetLayout,
  'Ctrl+F4':newPattern,F4:()=>{newPattern();namePattern()},'Shift+F4':()=>{const i=song.tracks.findIndex(t=>t.pattern?.rows.every(r=>!r.steps.some(Boolean)));if(i<0)newPattern();else{patIndex=i;choose(i)}},
  F2:()=>area==='rack'?namePattern():editTrack(),
  'Ctrl+Shift+c':()=>cloneTrack(patIndex),'Ctrl+Shift+Delete':removePattern,
  'Ctrl+Shift+Insert':()=>{const i=patIndex;newPattern();if(i>=0)reorder(active,i)},
  'Ctrl+Shift+p':()=>{showPanel('browser',true);expanded.add('Current project');browserTree();focusPanel('browser')},
  'Ctrl+Shift+ArrowUp':()=>reorder(patIndex,patIndex-1),'Ctrl+Shift+ArrowDown':()=>reorder(patIndex,patIndex+1),
  l:'mode',r:'record',Backspace:'magnet',Space:()=>recording?stopTake():playing?halt(true):toggle(),
  'Ctrl+Space':toggle,'Ctrl+h':()=>{preview?.stop();if(recording)stopTake();else halt(true)},
  'Ctrl+m':metronome,'Ctrl+p':()=>{prefs.countIn=prefs.countIn?0:1;savePrefs();toast('Cuenta de entrada · '+prefs.countIn)},
  'Ctrl+t':()=>{prefs.typing=!prefs.typing;savePrefs();toast('Teclado musical '+(prefs.typing?'activado':'desactivado'))},
  'Ctrl+e':()=>{prefs.stepEdit=!prefs.stepEdit;savePrefs();midistep=0;toast('Edición por pasos '+(prefs.stepEdit?'activada':'desactivada'))},
  Enter:()=>{if($('playlist').hidden)showPanel('playlist',true);maximize('playlist')},
  Escape:()=>{if(document.querySelector(':popover-open'))document.querySelector(':popover-open').hidePopover();else{showPanel(area,false);panelCycle()}},
  F1:()=>config('keys'),F5:'viewList',F6:'viewRack',F7:'viewNotes',F8:'fxadd',F9:'panel',F10:()=>config('midi'),F11:()=>config('project'),F12:()=>allWindows(),
  Tab:panelCycle,'Alt+F8':'viewBrowser','Ctrl+F11':()=>document.body.classList.toggle('hide-header'),'Ctrl+F12':()=>allWindows(true),
  'Shift+F8':()=>{showPanel('browser',true);expanded.add('Plugin database');$('tabs').querySelector('[data-tab=fx]').click();focusPanel('browser')},
  'Ctrl+f':()=>{showPanel('browser',true);focusPanel('browser');$('search').focus()},
  'Ctrl+Shift+F10':()=>config('audio'),
  'Alt+Enter':()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen().catch(()=>toast('Pantalla completa no disponible')),
  F3:()=>chooseTool()
 };
 const fn=actions[combo];if(!fn)return false;if(typeof fn==='string')$(fn).click();else fn();return true;
}
async function chooseTool(){
 const list=['Dibujar','Pintar','Cortar','Borrar','Seleccionar','Deslizar audio','Silenciar','Escuchar','Zoom'];
 if(await modal('<h2>Herramientas de Playlist</h2><select id="toolList">'+Object.entries(toolsMap).map(([k,t],i)=>`<option value="${t}" ${t===tool?'selected':''}>${k.toUpperCase()} · ${list[i]}</option>`).join('')+'</select>'))setTool($('toolList').value);
}
function comboFor(e){
 const key=(e.altKey||e.ctrlKey)&&/^Key[A-Z]$/.test(e.code)&&e.key.length!==1?e.code.slice(-1).toLowerCase():e.code==='Space'?'Space':/^Digit/.test(e.code)?e.code.slice(-1):e.key.length===1?e.key.toLowerCase():e.key;
 return (e.ctrlKey?'Ctrl+':'')+(e.altKey?'Alt+':'')+(e.shiftKey?'Shift+':'')+key;
}
document.addEventListener('keydown',e=>{
 held.add(e.code);let combo=comboFor(e);
 if($('dialog').open){
  if(['Escape','F10'].includes(e.key)&&$('dialog').querySelector('.prefs')){$('dialog').close('cancel');prevent(e)}
  else if(e.key==='F7'&&$('piano')&&!$('piano').closest('[hidden]')){$('ok').click();prevent(e)}
  return;
 }
 if(e.target=== $('search')&&['F3','ArrowDown','ArrowUp','Enter'].includes(e.key)){
  if(e.key==='Enter')$('search').blur();browserKey(combo);prevent(e);return;
 }
 if(e.target.matches('input:not([type=range]),textarea,[contenteditable=true]'))return;
 if(e.target.matches('select')&&/^(Arrow|Enter| )/.test(e.key))return;
 if(dragging)return;
 if(recording||busy){
  if(['Space','Ctrl+Space','r','Ctrl+h','Escape'].includes(combo)){prevent(e);if(!e.repeat&&recording)stopTake()}
  return;
 }
 if(e.repeat&&!/(Arrow|Page|Numpad)/.test(e.code)){prevent(e);return}
 if(prefs.typing&&!e.ctrlKey&&!e.altKey&&e.key.length===1){
  const n='zsxdcvgbhnjm,l.;/'.indexOf(e.key.toLowerCase()),up='q2w3er5t6y7ui9o0p'.indexOf(e.key.toLowerCase());
  if(!e.shiftKey&&(n>=0||up>=0)){inputNote((prefs.octave+1)*12+(n>=0?n:12+up),prefs.velocity/100);prevent(e);return}
  if(e.shiftKey&&toolsMap[e.key.toLowerCase()])combo=e.key.toLowerCase();
 }
 const local={rack:rackKey,playlist:clipKey,browser:browserKey,console:mixerKey};
 if((!e.code.startsWith('Numpad')&&local[area]?.(combo,e))||globalKey(combo,e))prevent(e);
},true);
$('exportMidi').onclick=()=>{if(available())downloadMidi()};
