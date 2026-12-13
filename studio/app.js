'use strict';
let correction=Number(localStorage.getItem('compensation')||0);
let started=0,origin=0,run=0,raf,mode='idle',snapshot=null,savedRev=-1,lastPeak=[];
const clone=()=>structuredClone(song);
function mark(flag=true){dirty=flag;notify(flag?'dirty':'clean');rev++;states()}
function saveState(previous=clone()){
 undo.push(previous);if(undo.length>prefs.undo)undo.splice(0,undo.length-prefs.undo);redo=[];mark();
 const used=new Set([song,...undo].flatMap(s=>s.tracks.flatMap(t=>t.clips.map(c=>c.id))));
 for(const a of clipboard)used.add(a.c.id);
 for(let id of bank.keys())if(!used.has(id))bank.delete(id);
}
function available(){
 if(recording||busy){toast('Termina la operación en curso primero');return false}
 return true;
}
function apply(change,restart=true){
 if(!available())return;
 const prev=clone();change();saveState(prev);draw();
 if(playing&&restart)playFrom(pos);else live?.update(song);
}
function historyStep(src,dest){
 if(!available()||!src.length)return;
 halt();dest.push(clone());song=src.pop();active=Math.min(active,song.tracks.length-1);
 if(armed>=song.tracks.length)armed=-1;
 selected='';many.clear();mixerSelection.clear();mark();draw();
}
function choose(i,id=''){
 active=i;selected=id;many.clear();
 all('.row').forEach((el,j)=>el.classList.toggle('active',j===i));
 all('.strip').forEach((el,j)=>el.classList.toggle('active',j===i));
 all('.clip').forEach(el=>el.classList.toggle('chosen',el.dataset.clip===id));
 all('.clip.multi').forEach(el=>el.classList.remove('multi'));drawDesk();inspector();states();
}
function halt(reset=false){
 run++;cancelAnimationFrame(raf);stopClicks();
 live?.close();live=null;playing=false;
 if(reset){pos=0;main.scrollLeft=0}
 all('.meter div').forEach(m=>m.style.clipPath='inset(100% 0 0)');
 lastPeak=[];display(pos);states();
}
function tick(){
 if(!playing)return;
 pos=origin+Math.max(0,ctx.currentTime-started);
 if(!recording&&pos>=(patMode?beatSpan():lengthOf(song))){
  if(loop||patMode)playFrom(patMode?0:(song.markers?.find(m=>m.loop&&m.time<lengthOf(song))?.time||0));else halt(true);
  return;
 }
 if(recording){
  if(pos>=span-.05)arrange();
  const canvas=$('takeWave'),peaks=recording.peaks;
  if(canvas){
   const w=Math.min(10000,Math.max(2,Math.round((pos-recording.start)*scale)));
   canvas.width=w;canvas.height=64;
   const g=canvas.getContext('2d');g.fillStyle='#ff8296';
   for(let j=0;j<w;j++){
    const a=peaks[Math.floor(j/w*peaks.length)]||.005;
    g.fillRect(j,32-a*32,1,Math.max(1,a*64));
   }
  }
 }
 if(prefs.follow&&pos*scale-main.scrollLeft>main.clientWidth-115)main.scrollLeft=pos*scale-100;
 display(pos);
 all('.meter div').forEach((m,i)=>{
  const peak=recording&&i===active?recording.peaks.at(-1)||0:(live.strips[i]||live).level();
  const level=lastPeak[i]=Math.max(peak,(lastPeak[i]||0)*.91);
  m.style.clipPath='inset('+clamp(-40*Math.log10(level||.00001),0,100)+'% 0 0)';
 });
 raf=requestAnimationFrame(tick);
}
async function playFrom(t){
 halt();const token=run;
 try{
  await unlock();const mix=await buildMix(ctx,song,true);
  if(token!==run){mix.close();return}
  live=mix;origin=t;started=ctx.currentTime+.012;
  if(patMode&&patTrack()){
   const pat=patTrack(),source=pat.clips.find(c=>c.pattern);
   if(!source){halt();toast('El patrón no tiene clips. Pulsa un paso para crearlo.');return}
   const playback={tracks:song.tracks.map((a,i)=>({clips:i===patIndex?[{...source,start:0,offset:0,duration:beatSpan()}]:[]}))};
   live.strips.forEach(ch=>ch.bounce=null);
   playClips(live,playback,t,started);
  }else playClips(live,song,t,started);
  startClicks(t,started);playing=true;states();tick();
 }catch(e){halt();toast('No se pudo iniciar el audio. '+e.message);if(recording)throw e}
}
function toggle(){
 if(recording)return stopTake();
 if(!available())return;
 if(playing)return halt();
 if(!lengthOf(song))return toast('Importa una pista o graba una toma');
 playFrom(pos>=(patMode?beatSpan():lengthOf(song))?0:pos);
}
async function take(){
 if(recording)return stopTake();
 if(!available())return;
 if(patMode)setMode(false);
 halt();busy=true;
 let stream;
 try{
  await unlock();await init(ctx);if(prefs.countIn)await countIn();
  stream=await microphone(prefs);
  const node=new AudioWorkletNode(ctx,'af-recorder',{channelCount:1,channelCountMode:'explicit',processorOptions:{frames:prefs.capture}});
  const src=ctx.createMediaStreamSource(stream),before=clone();
  if(armed<0||song.tracks[armed].pattern||song.tracks[armed].clips.some(c=>c.start+c.duration>pos+.001)){
   if(song.tracks.length>=64)throw Error('Límite de pistas alcanzado');
   armed=song.tracks.length;song.tracks.push(track('Voz '+(armed+1),'mic',armed));
  }
  active=armed;selected='';
  const rec=recording={node,src,stream,before,start:pos,chunks:[],peaks:[],total:0};
  node.port.onmessage=({data})=>{
   if(!data){rec.flush?.();return}
   rec.chunks.push(data);rec.total+=data.length;
   let peak=0;for(let x of data)peak=Math.max(peak,Math.abs(x));rec.peaks.push(peak);
  };
  stream.getAudioTracks()[0].onended=()=>{if(recording===rec)stopTake()};
  notify('rec');draw();revealTrack();
  await playFrom(pos);
  rec.compensation=prefs.autoOffset?(ctx.baseLatency||0)+(ctx.outputLatency||0)+(stream.getAudioTracks()[0].getSettings().latency||0)+(prefs.limiter ? .006:0)+started-ctx.currentTime:0;
  src.connect(node);node.connect(ctx.destination);
 }catch(e){
  stream?.getTracks().forEach(t=>t.stop());
  if(recording)song=recording.before;
  recording=null;notify('idle');draw();
  toast(e.name==='NotAllowedError'?'Permite el acceso al micrófono en Windows y en AF Studio':e.name==='NotFoundError'?'No se ha detectado ningún micrófono':'No se pudo grabar. '+e.message);
 }finally{busy=false}
}
async function stopTake(){
 const rec=recording;if(!rec||busy)return;
 busy=true;halt();
 try{
  await new Promise(resolve=>{rec.flush=resolve;rec.node.port.postMessage('stop');setTimeout(resolve,300)});
  rec.src.disconnect();rec.node.disconnect();rec.stream.getTracks().forEach(t=>t.stop());
  if(rec.total<ctx.sampleRate*.06){song=rec.before;armed=active=Math.min(active,song.tracks.length-1);return}
  const b=ctx.createBuffer(1,rec.total,ctx.sampleRate);
  let at=0;for(let part of rec.chunks){b.copyToChannel(part,0,at);at+=part.length}
  const c=region(storeBuffer(b),rec.start,'Toma '+(current().clips.length+1));
  // Estimación de latencia de reproducción, entrada y anticipación del transporte.
  const shift=Math.min(b.duration-.02,rec.compensation+correction/1000);
  c.offset=Math.max(0,shift);c.duration-=c.offset;c.start+=Math.max(0,-shift);
  current().clips.push(c);selected=c.uid;saveState(rec.before);
  toast('Toma grabada · '+b.duration.toFixed(2)+' s');
 }finally{
  rec.stream.getTracks().forEach(t=>t.stop());pos=rec.start;
  main.scrollLeft=Math.max(0,pos*scale-100);recording=null;notify('idle');busy=false;draw();
 }
}
function modal(markup,ok='Aceptar'){
 $('content').innerHTML=markup;$('ok').textContent=ok;
 const d=$('dialog');d.returnValue='cancel';d.showModal();
 return new Promise(resolve=>d.onclose=()=>resolve(d.returnValue==='ok'));
}
async function confirmReplace(){
 if(!available())return false;
 return !dirty||await modal('<h2>¿Descartar los cambios?</h2><p>El proyecto actual tiene cambios sin guardar.</p>','Descartar');
}
function replaceProject(s){
 halt(true);many.clear();mixerSelection.clear();range=null;clipboard=[];patMode=false;patIndex=0;song=s;undo=[];redo=[];selected='';zoom=0;$('zoom').value=0;
 armed=s.tracks.findLastIndex(t=>t.type==='mic');active=Math.max(0,armed);
 mark(false);draw();main.scrollTop=0;
 if(s.tracks.some(t=>t.fx.some(f=>f.hash&&!modules.has(f.hash))))toast('Hay plugins ausentes. Vuelve a cargar los archivos .wasm originales.');
}
async function importFiles(files){
 if(!available()||!files.length)return;
 halt();busy=true;
 const previous=clone(),failed=[];
 try{
  await unlock();
  for(const file of files){
   if(song.tracks.length>=64){failed.push(file.name);continue}
   try{
    const audio=await ctx.decodeAudioData(await file.arrayBuffer());
    const title=file.name.replace(/\.[^.]+$/,'').slice(0,80);
    const t=track(title,'wave',song.tracks.length);
    t.clips.push(region(storeBuffer(audio),0,title));song.tracks.push(t);
    active=song.tracks.length-1;selected=t.clips[0].uid;
   }catch{failed.push(file.name)}
  }
  if(previous.tracks.length!==song.tracks.length){saveState(previous);draw();revealTrack()}
  if(failed.length)toast('No se pudo importar '+failed.join(', ').slice(0,100));
 }finally{busy=false}
}
function download(blob,extension){
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);
 a.download=song.name.replace(/[\\/:*?"<>|]/g,'-')+'.'+extension;
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
host?.addEventListener('message',({data})=>{
 if(data==='saved'&&rev===savedRev)mark(false);
 if(data!=='cancel')toast(data==='saved'?'Proyecto guardado':data==='mid'?'MIDI exportado':data==='wav'?'Mezcla exportada':'Error al guardar el archivo');
});
async function exportWav(){
 if(!available())return;
 if(!lengthOf(song))return toast('Añade audio antes de exportar');
 halt();busy=true;$('export').disabled=true;toast('Renderizando la mezcla…');
 try{download(await renderAudio(song),'wav')}
 catch(e){toast('No se pudo exportar. '+e.message)}
 finally{busy=false;$('export').disabled=false}
}
async function editTrack(){
 if(!available())return;
 const t=current();
 if(!await modal(`<h2>Opciones de pista</h2><input id="title" aria-label="Nombre" required maxlength="80" value="${esc(t.name)}"><p><label><input id="removeTrack" type="checkbox" style="width:auto;height:auto" ${song.tracks.length===1?'disabled':''}> Eliminar esta pista y sus clips</label></p>`,'Aplicar'))return;
 apply(()=>{
  if($('removeTrack').checked){
   song.tracks.splice(active,1);if(armed===active)armed=-1;else if(armed>active)armed--;
   active=Math.min(active,song.tracks.length-1);selected='';
  }else t.name=$('title').value.trim()||t.name;
 });
}
async function addFx(){
 if(!available())return;
 if(current().fx.length>=59)return toast('Máximo de 59 efectos adicionales por canal');
 if(!await modal('<h2>Añadir efecto</h2><select id="kind" aria-label="Efecto">'+Object.entries(fxNames).map(([v,n])=>`<option value="${v}">${n}</option>`).join('')+'<option value="11">Plugin externo de AF Studio (.wasm)</option></select>','Añadir'))return;
 const kind=+$('kind').value;
 if(kind===11)return $('pluginFile').click();
 apply(()=>{const list=current().fx,first=list.findIndex(f=>f.hash);list.splice(first<0?list.length:first,0,{kind,label:fxNames[kind],amount:kind===7?.17:.4,off:false})});
 $('inspector').lastChild.scrollTop=100000;
}
async function toggleFreeze(){
 if(!available())return;
 const t=current();halt();
 if(getFreeze(t,song.bpm)){
  frozen.delete(t);inspector();toast('Efectos en tiempo real');return;
 }
 if(!t.clips.length)return;
 if(t.fx.some(f=>f.hash&&!modules.has(f.hash)))return toast('Carga los plugins ausentes antes de congelar');
 busy=true;$('freeze').disabled=true;$('freeze').textContent='Procesando…';
 try{
  await freezeTrack(t,song.bpm);
  toast('Pista congelada. Editar clips o efectos la descongela.');
 }catch(e){toast('No se pudo congelar la pista. '+e.message)}
 finally{busy=false;inspector()}
}
function snapTo(t,free=false){
 const unit=60/song.bpm*Number($('snap').value);
 return Math.max(0,snap&&!free?Math.round(t/unit)*unit:t);
}
function seek(t){
 if(!available())return;
 pos=Math.max(0,t);display(pos);if(playing)playFrom(pos);
}
function setZoom(v){
 zoom=clamp(v,0,100);$('zoom').value=zoom;arrange();
 main.scrollLeft=Math.max(0,pos*scale-main.clientWidth*.3);
}
function correctionLabel(){
 $('latency').textContent='Compensación · '+(prefs.autoOffset?'Auto':'Manual')+(correction?(correction>0?' + ':' − ')+Math.abs(correction)+' ms':'');
}
correctionLabel();
$('latency').onclick=async()=>{
 if(!available())return;
 if(await modal('<h2>Sincronización de la voz</h2><p>AF Studio estima el retardo con los datos del dispositivo. Si tu voz queda tarde, añade milisegundos. Si entra pronto, usa un valor negativo. Se aplicará a las próximas tomas.</p><input aria-label="Corrección en milisegundos" type="number" min="-500" max="500" required id="ms" value="'+correction+'">','Aplicar')){
  correction=+$('ms').value;localStorage.setItem('compensation',correction);correctionLabel();
 }
};
function click(id,fn){$(id).onclick=()=>{$('menu').hidePopover();fn()}}
click('home',()=>{if(available())halt(true)});
click('play',toggle);click('stop',()=>recording?stopTake():halt(true));click('record',take);
click('repeat',()=>{loop=!loop;states()});
click('version',()=>{if(!available())return;apply(()=>{song.name=song.name.replace(/(?: v(\d+))?$/,(_,n)=>' v'+(Number(n||1)+1))},false);$('save').click()});
click('save',()=>{if(available()){savedRev=rev;download(pack(song),'afstudio')}});
click('open',()=>{if(available())$('projectFile').click()});
click('import',()=>{if(available())$('audioFile').click()});click('export',exportWav);
click('new',async()=>{if(await confirmReplace()){bank.clear();replaceProject({name:'Sin título',bpm:100,master:.9,tracks:[track('Voz principal')]})}});
click('example',async()=>{if(await confirmReplace()){bank.clear();replaceProject(demo())}});
click('rename',async()=>{
 if(available()&&await modal(`<h2>Nombre del proyecto</h2><input id="title" maxlength="70" required aria-label="Nombre del proyecto" value="${esc(song.name)}">`))
 apply(()=>song.name=$('title').value.trim()||song.name,false);
});
click('help',()=>modal('<h2>AF Studio</h2><p>F5 · Playlist &nbsp; F6 · Channel rack &nbsp; F7 · Piano roll &nbsp; F9 · Mixer</p><p>Arrastra el título de una ventana para separarla. Haz doble clic para maximizarla o clic derecho para acoplarla. VIEW permite restaurar la vista.</p><p>Pulsa los pasos para editar el ritmo. PAT reproduce un compás y SONG la sesión. En Browser, haz doble clic en un sonido para añadirlo al patrón.</p><p>Importa pistas o arrástralas a la sesión. Pulsa R para grabar en la pista preparada. Si hay audio por delante, se creará otra pista. Usa auriculares para evitar que la base se cuele en la toma.</p><p>Pulsa en la regla para situarte. Arrastra los clips para moverlos y sus extremos para recortar. Haz doble clic en un dial para restablecerlo.</p><p>Espacio · Iniciar y detener<br>Ctrl Espacio · Pausa<br>Ctrl H · Detener sonido<br>P / E / C · Dibujar, seleccionar o cortar<br>Alt · Ignorar rejilla al mover, recortar o cortar<br>F1 · Buscar atajos y consultar compatibilidad<br>F10 · Preferencias y búfer de audio<br>Ctrl B · Duplicar clip<br>Supr · Eliminar clip<br>Ctrl Z / Y · Deshacer y rehacer<br>Ctrl S / O · Guardar y abrir</p><p>El tempo cambia la rejilla y el eco. Los plugins externos usan el formato .wasm de AF Studio y deben cargarse de nuevo al reiniciar.</p>','Cerrar'));
click('tips',()=>config('keys'));
click('add',()=>{
 if(song.tracks.length>=64)return toast('Límite de 64 pistas');
 apply(()=>{armed=active=song.tracks.length;song.tracks.push(track('Voz '+(active+1),'mic',active));selected=''});
 revealTrack();
});
click('undo',()=>historyStep(undo,redo));click('redo',()=>historyStep(redo,undo));
for(const id of ['pointer','split','paint'])click(id,()=>{
 tool=id;$('timeline').dataset.tool=id;main.classList.toggle('cutting',id==='split');
 for(const k of ['pointer','split','paint'])$(k).classList.toggle('on',id===k);
});
click('duplicate',()=>{const c=pick();if(c)apply(()=>{
 const copy={...c,start:c.start+c.duration,uid:crypto.randomUUID()};
 current().clips.push(copy);selected=copy.uid;
})});
click('delete',()=>{if(pick())apply(()=>{current().clips=current().clips.filter(c=>c.uid!==selected);selected=''})});
click('magnet',()=>{$('magnet').classList.toggle('on',snap=!snap)});
click('minus',()=>setZoom(zoom-10));click('plus',()=>setZoom(zoom+10));click('fit',()=>setZoom(0));
$('zoom').oninput=e=>setZoom(+e.target.value);
$('tempo').onchange=e=>{const n=clamp(Math.round(+e.target.value),40,240);apply(()=>setBpm(n));states()};
click('panel',()=>showPanel('console'));
click('closeMix',()=>$('panel').click());
click('resetMix',()=>apply(()=>{song.master=1;song.tracks.forEach(t=>Object.assign(t,{vol:1,pan:0,solo:false,mute:false}))},false));
$('audioFile').onchange=e=>{importFiles([...e.target.files]);e.target.value=''};
$('projectFile').onchange=async e=>{
 const file=e.target.files[0];e.target.value='';
 if(!file||!await confirmReplace())return;
 halt();busy=true;
 try{replaceProject(await unpack(file))}catch{toast('El proyecto no es válido o está incompleto')}finally{busy=false}
};
$('pluginFile').onchange=async e=>{
 const file=e.target.files[0];e.target.value='';if(!file||!available())return;
 if(!await modal('<h2>¿Cargar '+esc(file.name)+'?</h2><p>Usa solo plugins de confianza para AF Studio. Un efecto incompatible puede interrumpir el audio.</p>','Cargar'))return;
 try{
  const prev=new Set(modules.keys()),hash=await loadPlugin(file);
  if(!prev.has(hash)&&song.tracks.some(t=>t.fx.some(f=>f.hash===hash))){draw();if(playing)playFrom(pos);return}
  apply(()=>current().fx.push({kind:11,hash,label:file.name.replace(/\.wasm$/i,''),amount:.5,off:false}));
 }catch{toast('Plugin incompatible con AF Studio')}
};
document.ondragover=e=>e.preventDefault();
document.ondrop=e=>{e.preventDefault();importFiles([...e.dataTransfer.files])};
document.addEventListener('click',e=>{
 const b=e.target.closest('button');
 if(b){
  if(b.id==='freeze')return toggleFreeze();
  if(b.id==='take')return take();
  if(b.id==='edit'||b.dataset.edit!==undefined){if(b.dataset.edit!==undefined&&available())choose(+b.dataset.edit);return editTrack()}
  if(b.id==='cut')return apply(()=>current().cut=!current().cut,!!getFreeze(current(),song.bpm));
  if(b.id==='fxadd')return addFx();
  if(b.id==='plugin'&&available())return $('pluginFile').click();
  if(b.dataset.remove!==undefined)return apply(()=>current().fx.splice(+b.dataset.remove,1));
  if(b.dataset.bypass!==undefined)return apply(()=>{const f=current().fx[+b.dataset.bypass];f.off=!f.off},!!getFreeze(current(),song.bpm));
  if(b.dataset.prop){
   const i=+b.dataset.index,t=song.tracks[i],k=b.dataset.prop;
   if(k==='arm'){if(available()){armed=armed===i?-1:i;active=i;selected='';draw()}return}
   return apply(()=>t[k]=!t[k],false);
  }
  return;
 }
 const s=e.target.closest('[data-channel]');
 if(!recording&&!busy&&s&&!s.classList.contains('master')&&!e.target.closest('input,label'))choose(+s.dataset.channel);
});
document.addEventListener('input',e=>{
 const el=e.target,k=el.dataset.control;if(!k||busy)return;
 snapshot??=clone();
 const i=+el.dataset.index,t=song.tracks[i],v=+el.value;
 if(t&&!['pan','vol'].includes(k)&&frozen.has(t)){
  if(recording){toast('Descongela la pista antes de grabar');inspector();snapshot=null;return}
  frozen.delete(t);$('freeze').textContent='Congelar';$('freeze').classList.remove('on');
  if(playing)playFrom(pos);
 }
 if(!t)song.master=v;
 else if(k.startsWith('eq'))t.eq[+k[2]]=v;
 else if(k.startsWith('fx'))t.fx[+k.slice(2)].amount=v;
 else t[k]=v;
 if(k==='vol'){
  const strip=$('strips').querySelector('[data-channel="'+i+'"]');
  if(strip)strip.querySelector('output').textContent=db(v)+' dB';
 }
 if(k==='vol'||k==='pan'){
  all('[data-index="'+i+'"][data-control="'+k+'"]').forEach(n=>{
   n.value=v;
   if(n.closest('.dial'))n.parentNode.style.setProperty('--rot',(-140+280*(v-n.min)/(n.max-n.min))+'deg');
  });
 }
 else if(el.closest('.dial')){
  el.parentNode.style.setProperty('--rot',(-140+280*(v-el.min)/(el.max-el.min))+'deg');
  el.title=k.startsWith('eq')?v+' dB':Math.round(v*100)+'%';
 }
 live?.update(song);
});
document.addEventListener('change',e=>{if(e.target.dataset.control&&snapshot){saveState(snapshot);snapshot=null}});
document.ondblclick=e=>{
 const el=e.target;
 if(el.dataset.control||el.dataset.parameter){
  el.value=(el.dataset.control||el.dataset.parameter)==='vol'?1:0;el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));
 }else if(el.closest('.track')&&!el.closest('button'))editTrack();
};
document.onpointerdown=e=>{
 const el=e.target;
 if(el.closest('.dial')&&el.tagName==='INPUT'){
  e.preventDefault();el.setPointerCapture(e.pointerId);
  const old=+el.value;
  el.onpointermove=m=>{el.value=old+(e.clientY-m.clientY+m.clientX-e.clientX)*(el.max-el.min)/145;el.dispatchEvent(new Event('input',{bubbles:true}))};
  el.onlostpointercapture=()=>{el.onpointermove=null;el.dispatchEvent(new Event('change',{bubbles:true}))};return;
 }
 if(!el.closest('button')&&!busy&&!recording&&el.closest('main'))editPointer(e);
};
draw();
new ResizeObserver(()=>{if(!busy)arrange()}).observe(main);
new ResizeObserver(()=>{if(!busy)drawRack()}).observe($('rack'));

