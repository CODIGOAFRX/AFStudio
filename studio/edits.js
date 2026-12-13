'use strict';
const trackClips=()=>song.tracks.flatMap((t,i)=>t.clips.map(c=>({i,c})));
const selection=()=>trackClips().filter(({c})=>c.uid===selected||many.has(c.uid));
const gridStep=()=>60/song.bpm*Number($('snap').value);
const uiScale=()=>prefs.scale/100;
const held=new Set();
let allowLeft=true,range=null,clipHover=null,dragging=false,prevRight=0;
const toolsMap={p:'pointer',b:'paint',c:'split',d:'erase',e:'select',s:'slip',t:'mute',y:'audition',z:'zoom'};
function setTool(t){
 tool=t;$('timeline').dataset.tool=t;
 main.classList.toggle('cutting',tool==='split');
 for(const k of ['pointer','split','paint'])$(k).classList.toggle('on',t===k);
 const label={pointer:'Dibujar',paint:'Pintar',split:'Cortar',erase:'Borrar',select:'Seleccionar',mute:'Silenciar',audition:'Escuchar',zoom:'Zoom',slip:'Deslizar audio'};
 $('status').textContent='Playlist · '+label[t];
}
function markClips(list){
 const first=list[0];selected=first?.c.uid||'';
 if(first)active=first.i;
 many=new Set(list.slice(1).map(a=>a.c.uid));
 all('.clip').forEach(el=>{
  el.classList.toggle('chosen',el.dataset.clip===selected);
  el.classList.toggle('multi',many.has(el.dataset.clip));
 });
 all('.row[data-track]').forEach((el,i)=>el.classList.toggle('active',i===active));
 all('[data-channel]').forEach(el=>el.classList.toggle('active',+el.dataset.channel===active));
 states();inspector();
}
function removeSelected(){
 const list=selection();if(!list.length)return;
 apply(()=>{for(const {i,c} of list)song.tracks[i].clips=song.tracks[i].clips.filter(x=>x!==c);selected='';many.clear()});
}
function insertClips(list,origin,i){
 if(!list.length)return;
 const start=Math.min(...list.map(a=>a.c.start)),first=Math.min(...list.map(a=>a.i));
 const shift=clamp(i-first,-first,song.tracks.length-1-Math.max(...list.map(a=>a.i)));
 apply(()=>{
  const copies=list.map(a=>{
   const t=song.tracks[a.i+shift];
   const c={...a.c,uid:crypto.randomUUID(),start:Math.max(0,origin+a.c.start-start),pattern:!!a.c.pattern&&shift===0&&!!t.pattern};
   t.clips.push(c);return {i:a.i+shift,c};
  });
  markClips(copies);
 });
}
function duplicateClips(){
 const items=selection();if(!items.length)return;
 insertClips(items,Math.max(...items.map(a=>a.c.start+a.c.duration)),Math.min(...items.map(a=>a.i)));
}
$('delete').onclick=removeSelected;$('duplicate').onclick=duplicateClips;
function changeClips(fn){
 const list=selection();if(list.length)apply(()=>list.forEach(({c,i})=>fn(c,i)));
}
function moveSel(dt,di){
 const list=selection();if(!list.length||list.some(a=>!song.tracks[a.i+di]))return;
 dt=Math.max(dt,-Math.min(...list.map(a=>a.c.start)));
 apply(()=>{
  for(const a of list){
   a.c.start+=dt;
   if(di){const t=song.tracks[a.i];t.clips.splice(t.clips.indexOf(a.c),1);a.i+=di;song.tracks[a.i].clips.push(a.c);a.c.pattern=false}
  }
  markClips(list);
 });
}
function cutAt(t,part=false,across=false){
 const list=(across?trackClips():selection()).filter(({c})=>t-c.start>=.01&&c.start+c.duration-t>=.01);
 if(!list.length)return;
 apply(()=>{
  const right=[];
  for(const {c,i} of list){
   const delta=t-c.start;
   const b={...c,uid:crypto.randomUUID(),start:t,offset:c.offset+delta,duration:c.duration-delta};
   c.duration=delta;if(b.fadeIn!=null)b.fadeIn=.004;if(c.fadeOut!=null)c.fadeOut=.004;
   if(part){if(b.duration>delta)Object.assign(c,b);right.push({i,c})}
   else{song.tracks[i].clips.push(b);right.push({c:b,i})}
  }
  markClips(right);
 });
}
function zoomPoint(value,client){
 const x=(client-main.getBoundingClientRect().left)/uiScale()-parseFloat(getComputedStyle(document.body).getPropertyValue('--left'));
 const t=(main.scrollLeft+x)/scale;
 setZoom(value);main.scrollLeft=t*scale-x;
}
function zoomSelection(list=selection()){
 if(!list.length)return setZoom(0);
 const start=Math.min(...list.map(a=>a.c.start)),end=Math.max(...list.map(a=>a.c.start+a.c.duration));
 setZoom(20*Math.log2(span/(end-start)));main.scrollLeft=start*scale;
}
function reorder(from,to){
 if(!song.tracks[to]||from===to)return;
 apply(()=>{
  const trackToKeep=current(),pattern=patTrack(),rec=song.tracks[armed];
  song.tracks.splice(to,0,song.tracks.splice(from,1)[0]);
  active=song.tracks.indexOf(trackToKeep);patIndex=song.tracks.indexOf(pattern);armed=song.tracks.indexOf(rec);
  mixerSelection.clear();
 });
}
async function clipProps(c){
 if(!c||!available())return;
 if(await modal(`<h2>Propiedades del clip</h2><label>Nombre<input id="cName" value="${esc(c.name)}" maxlength="80" required></label><p>Inicio (s)<input type="number" step="any" min="0" max="86400" id="cStart" value="${c.start}" required></p><p>Duración (s)<input type="number" step="any" min=".001" max="${bank.get(c.id).duration-c.offset+.000001}" id="cLen" value="${c.duration}" required></p>`,'Aplicar'))
 apply(()=>{c.name=$('cName').value;c.start=+$('cStart').value;c.duration=+$('cLen').value});
}
function changePitch(c,by,reverse=false){
 const src=bank.get(c.id),ratio=2**(by/12);
 const len=Math.max(1,Math.round(c.duration*src.sampleRate/ratio));
 const b=new AudioBuffer({numberOfChannels:src.numberOfChannels,length:len,sampleRate:src.sampleRate});
 for(let ch=0;ch<src.numberOfChannels;ch++){
  const a=src.getChannelData(ch),dst=b.getChannelData(ch);
  for(let j=0;j<len;j++){
   const at=c.offset*src.sampleRate+(reverse?len-1-j:j)*ratio,k=Math.floor(at),f=at-k;
   dst[j]=(a[k]||0)*(1-f)+(a[k+1]||0)*f;
  }
 }
 c.id=storeBuffer(b);c.offset=0;c.duration=b.duration;delete c.notes;delete c.pattern;
}
async function addMarker(loopPoint=false){
 const at=pos;
 if(!loopPoint&&!await modal('<h2>Marcador</h2><input id="markerName" maxlength="50" required autofocus>'))return;
 apply(()=>{song.markers??=[];if(loopPoint)song.markers=song.markers.filter(m=>!m.loop);
 song.markers.push({time:at,name:loopPoint?'Loop':$('markerName').value,loop:loopPoint});song.markers.sort((a,b)=>a.time-b.time)},false);
 if(loopPoint&&!loop)$('repeat').click();
}
function pointerSession(el,e,move,end=()=>{}){
 el.setPointerCapture(e.pointerId);dragging=true;
 el.onpointermove=move;
 el.onlostpointercapture=()=>{el.onpointermove=null;el.onlostpointercapture=null;dragging=false;end()};
}
function panEditor(el,e){
 const x=el.scrollLeft,y=el.scrollTop;
 pointerSession(el,e,m=>{el.scrollLeft=x+(e.clientX-m.clientX)/uiScale();el.scrollTop=y+(e.clientY-m.clientY)/uiScale()});
}
main.oncontextmenu=e=>e.preventDefault();
main.addEventListener('pointermove',e=>{clipHover=e.target.closest('.clip')?.dataset.clip});
main.ondblclick=e=>{if(e.target.closest('.clip')&&tool==='pointer')clipProps(pick())};
function editPointer(e){
 const el=e.target,clip=el.closest('.clip'),row=el.closest('[data-track]'),ruler=el.closest('#ticks');
 const rightShift=held.has('ShiftRight'),rightAlt=held.has('AltRight');
 if((e.buttons&6)===6){prevent(e);return chooseTool()}
 if(e.button===1||e.button===2&&e.shiftKey&&!rightShift)return panEditor(main,e);
 if(ruler){
  const at=Math.max(0,(e.clientX-ruler.getBoundingClientRect().left)/uiScale()/scale);
  if(e.ctrlKey){const x=e.clientX;pointerSession(main,e,m=>{const end=at+(m.clientX-x)/uiScale()/scale;range=[Math.max(0,Math.min(at,end)),Math.max(at,end)];showRange()});return}
  return seek(at);
 }
 if(!row)return;
 const i=+row.dataset.track,t=song.tracks[i],c=t.clips.find(a=>a.uid===clip?.dataset.clip);
 const lane=row.querySelector('.lane'),at=(e.clientX-lane.getBoundingClientRect().left)/uiScale()/scale;
 if(e.button===2&&e.ctrlKey){if(c&&e.shiftKey)return zoomSelection([{i,c}]);return zoomSelection()}
 if(c&&e.button===2&&e.altKey&&!rightAlt)return previewAudio(bank.get(c.id),c.name,c.offset,c.duration);
 if(c&&e.button===2&&rightAlt){return apply(()=>c.start=Math.round(c.start/gridStep())*gridStep())}
 if(c&&rightShift){markClips([{i,c}]);return cutAt(snapTo(at,e.altKey),e.button===2,rightAlt)}
 if(e.button===2){
  if(performance.now()-prevRight<300){prevRight=0;return setTool('mute')}
  prevRight=performance.now();
  if(c){markClips([{i,c}]);removeSelected()}return;
 }
 if(e.button!==0)return;
 if(el.closest('.track')){choose(i);return}
 if(tool==='zoom'){if(c)return zoomSelection([{i,c}]);return zoomPoint(zoom+12,e.clientX)}
 if((tool==='select'||e.ctrlKey)&&!rightAlt){
  if(c){
   const was=selection();
   return markClips(e.shiftKey?(was.some(a=>a.c===c)?was.filter(a=>a.c!==c):[...was,{c,i}]):[{c,i}]);
  }
  const startLeft=e.clientX,startTop=e.clientY,box=$('timeline').getBoundingClientRect();
  const rect=document.createElement('div');rect.id='marquee';$('timeline').append(rect);
  const old=e.shiftKey?selection():[];markClips(old);
  pointerSession(main,e,m=>{
   const x=Math.min(startLeft,m.clientX),y=Math.min(startTop,m.clientY),w=Math.abs(startLeft-m.clientX),h=Math.abs(startTop-m.clientY);
   rect.style.cssText=`left:${(x-box.left)/uiScale()}px;top:${(y-box.top)/uiScale()}px;width:${w/uiScale()}px;height:${h/uiScale()}px`;
   const uids=new Set(old.map(a=>a.c.uid));
   all('.clip').forEach(div=>{const d=div.getBoundingClientRect();if(d.left<=x+w&&d.right>=x&&d.top<=y+h&&d.bottom>=y)uids.add(div.dataset.clip)});
   markClips(trackClips().filter(a=>uids.has(a.c.uid)));
  },()=>rect.remove());return;
 }
 if(!c){
  if(['paint','pointer'].includes(tool)&&pick()){
   const source=selection();return insertClips(source,snapTo(at,e.altKey),i);
  }
  choose(i);return seek(snapTo(at,e.altKey));
 }
 if(!selection().some(a=>a.c===c)){
  const linked=c.group?trackClips().filter(a=>a.c.group===c.group):[{c,i}];
  markClips(linked);
 }
 if(el.dataset.fade){
  const before=clone(),prop=el.dataset.fade,base=c[prop]??(prop==='level'?1:.004);
  pointerSession(clip,e,m=>{
   const dx=(m.clientX-e.clientX)/uiScale()/scale;
   if(prop==='level')c.level=clamp(base+(e.clientY-m.clientY)/90,0,2);
   else{
    const left=prop==='fadeIn';
    c[prop]=clamp(base+dx*(left?1:-1),0,Math.max(0,c.duration-(c[left?'fadeOut':'fadeIn']??.004)));
    el.style[left?'left':'right']=Math.min(95,100*c[prop]/c.duration)+'%';
   }
   $('status').textContent=prop==='level'?db(c.level)+' dB':Math.round(c[prop]*1000)+' ms';
  },()=>{if(c[prop]!==before.tracks[i].clips.find(a=>a.uid===c.uid)[prop]){saveState(before);draw();if(playing)playFrom(pos)}});
  return;
 }
 if(rightAlt||tool==='mute')return changeClips(a=>a.muted=!a.muted);
 if(tool==='erase')return removeSelected();
 if(tool==='audition')return previewAudio(bank.get(c.id),c.name,c.offset,c.duration);
 if(tool==='split')return cutAt(snapTo(at,e.altKey));
 const original=clone(),orig={...c},list=selection().map(a=>({...a,from:a.c.start,el:document.querySelector('[data-clip="'+a.c.uid+'"]')}));
 const stretchStart=allowLeft&&el.classList.contains('start'),stretchEnd=el.classList.contains('end');
 let moved=false,delta=0,vertical=0;
 pointerSession(clip,e,m=>{
  if(Math.abs(m.clientX-e.clientX)+Math.abs(m.clientY-e.clientY)<2&&!moved)return;
  moved=true;
  const dx=(m.clientX-e.clientX)/uiScale()/scale;
  const free=m.altKey||held.has('AltLeft')||held.has('AltRight');
  if(stretchStart){
   const change=clamp(snapTo(orig.start+dx,free)-orig.start,-orig.offset,orig.duration-.01);
   c.start=orig.start+change;c.offset=orig.offset+change;c.duration=orig.duration-change;
  }else if(stretchEnd)c.duration=clamp(snapTo(orig.start+orig.duration+dx,free)-orig.start,.01,bank.get(c.id).duration-orig.offset);
  else if(tool==='slip'){
   c.offset=clamp(free?orig.offset-dx:snapTo(orig.offset-dx),0,bank.get(c.id).duration-c.duration);
   waveform(clip.querySelector('canvas'),c,t);
  }else{
   delta=Math.max(snapTo(orig.start+dx,free)-orig.start,-Math.min(...list.map(a=>a.from)));
   const target=document.elementFromPoint(m.clientX,m.clientY)?.closest('[data-track]');
   if(target)vertical=clamp(+target.dataset.track-i,-Math.min(...list.map(a=>a.i)),song.tracks.length-1-Math.max(...list.map(a=>a.i)));
   for(const a of list)a.el.style.left=(a.from+delta)*scale+'px';
   return;
  }
  clip.style.left=c.start*scale+'px';clip.style.width=c.duration*scale+'px';
 },()=>{
  if(!stretchEnd&&!stretchStart&&tool!=='slip'){
   if(e.shiftKey){if(moved)insertClips(list,Math.min(...list.map(a=>a.from))+delta,Math.min(...list.map(a=>a.i))+vertical);else duplicateClips()}
   else if(moved)moveSel(delta,vertical);
   return;
  }
  if(moved){
   if(e.shiftKey&&stretchEnd)for(const other of t.clips)if(other!==c&&other.start>=orig.start+orig.duration-.00001)other.start=Math.max(0,other.start+c.duration-orig.duration);
   saveState(original);draw();if(playing)playFrom(pos)}
 });
}
function showRange(){
 const ticks=$('ticks');if(!ticks)return;
 ticks.style.boxShadow='none';ticks.querySelector('.timeRange')?.remove();
 if(!range)return;
 const el=document.createElement('div');el.className='timeRange';el.style.cssText=`position:absolute;inset:0 auto 0 ${range[0]*scale}px;width:${(range[1]-range[0])*scale}px;background:#ff459144;pointer-events:none`;ticks.append(el);
}
function rangeBySelection(){
 const list=selection();if(!list.length)return;
 range=[Math.min(...list.map(a=>a.c.start)),Math.max(...list.map(a=>a.c.start+a.c.duration))];showRange();
}
function insertTime(del){
 if(!range||range[1]<=range[0])return toast('Selecciona un intervalo con Ctrl y arrastre sobre la regla');
 const [a,b]=range,len=b-a;
 apply(()=>{
  for(const t of song.tracks)t.clips=t.clips.flatMap(c=>{
   if(c.start+c.duration<=a)return [c];
   const next=del?b:a;
   if(c.start>=next){c.start+=del?-len:len;return [c]}
   const parts=[];
   if(c.start<a)parts.push({...c,duration:a-c.start});
   if(c.start+c.duration>next)parts.push({...c,uid:crypto.randomUUID(),start:del?a:b,offset:c.offset+next-c.start,duration:c.duration+c.start-next});
   return parts.filter(p=>p.duration>.001);
  });
  range=null;many.clear();selected='';
 });
}
main.addEventListener('wheel',e=>{
 if(recording||busy)return;
 if(e.ctrlKey){e.preventDefault();zoomPoint(zoom-Math.sign(e.deltaY)*5,e.clientX)}
 else if(e.shiftKey){
  const row=e.target.closest('[data-track]');if(!row)return;
  e.preventDefault();const i=+row.dataset.track,d=Math.sign(e.deltaY);
  if(e.altKey&&clipHover){
   const c=song.tracks[i].clips.find(c=>c.uid===clipHover);if(c)apply(()=>c.start=Math.max(0,c.start-d*60/song.bpm/96));
  }else reorder(i,i+d);
 }
},{passive:false});
function advanceRange(d){
 if(!range)rangeBySelection();
 if(!range)return;
 const duration=range[1]-range[0],start=Math.max(0,range[0]+d*duration);
 range=[start,start+duration];showRange();
}
function extendTracks(d){
 const items=selection(),ids=items.length?items.map(a=>a.i):[active];
 const at=(d<0?Math.min(...ids):Math.max(...ids))+d;
 if(song.tracks[at])markClips(trackClips().filter(a=>ids.includes(a.i)||a.i===at));
}
async function consolidate(fromZero=false,join=false){
 const list=selection();if(!list.length||!available())return;
 const indexes=new Set(list.map(a=>a.i));
 if(join&&indexes.size>1)return toast('Selecciona clips de la misma pista para unirlos');
 if(!join&&song.tracks.length===64)return toast('No queda espacio para otra pista');
 const first=fromZero?0:Math.min(...list.map(a=>a.c.start)),last=Math.max(...list.map(a=>a.c.start+a.c.duration));
 const sources=[...indexes].map(i=>({...song.tracks[i],mute:false,solo:false,clips:list.filter(a=>a.i===i).map(a=>({...a.c,start:a.c.start-first}))}));
 if(!sources.some(t=>t.clips.some(c=>!c.muted)))return toast('La selección está silenciada');
 halt();busy=true;
 try{
  const ac=new OfflineAudioContext(2,Math.ceil(rate*(last-first)),rate);
  let failed=false;
  const strips=await Promise.all(sources.map(async t=>{
   if(join)return {input:ac.destination};
   const input=createRack(ac,await init(ac),t,song.bpm),gain=ac.createGain(),pan=ac.createStereoPanner();
   input.onprocessorerror=()=>failed=true;pan.pan.value=t.pan;gain.gain.value=t.vol;
   input.connect(pan).connect(gain).connect(ac.destination);return {input};
  }));
  playClips({ac,strips},{tracks:sources},0,0);
  const buffer=await ac.startRendering();if(failed)throw Error();
  busy=false;
  apply(()=>{
   const name=join?'Unión':'Consolidado',i=join?list[0].i:song.tracks.length;
   if(join){const t=song.tracks[i];t.clips=t.clips.filter(c=>!list.some(a=>a.c===c))}
   else{
    for(const a of list)a.c.muted=true;
    song.tracks.push({...track(name,'wave',i),vol:1});
   }
   const c=region(storeBuffer(buffer),first,name);song.tracks[i].clips.push(c);markClips([{c,i}]);
  });
  revealTrack();
 }catch{toast('Error al procesar la selección')}finally{busy=false}
}
