'use strict';
const defaults={startup:'demo',noteStyle:'en',waveColor:'#ff8cc6',stepColor:'#ff2994',meterColor:'#ff2994',separateColors:false,autoSave:0,copies:5,theme:'neon',accent:'#ff2994',contrast:100,scale:100,input:'',output:'',sample:48000,frames:128,capture:512,autoOffset:true,agc:false,noise:false,cancelEcho:false,limiter:true,metro:false,metroLevel:30,countIn:0,volume:45,follow:true,undo:35,classicUndo:true,aim:true,typing:false,octave:4,velocity:85,midichannel:0,midi:'',midiRecord:false,keyLabels:true,stepEdit:false,showHints:true,showPeaks:true};
let prefs={...defaults,...JSON.parse(localStorage.getItem('af.prefs')||'{}')};
function savePrefs(){localStorage.setItem('af.prefs',JSON.stringify(prefs))}
function skin(p){
 const root=document.documentElement;
 root.dataset.theme=p.theme;
 root.style.setProperty('--accent',p.accent);
 root.style.setProperty('--stepColor',p.separateColors?p.stepColor:p.accent);
 root.style.setProperty('--meterColor',p.separateColors?p.meterColor:p.accent);
 document.body.style.zoom=p.scale/100;
 $('desktop').style.filter=p.contrast===100?'none':'contrast('+p.contrast+'%)';
 $('hint').style.visibility=p.showHints?'visible':'hidden';
 document.body.classList.toggle('no-peaks',!p.showPeaks);
}
skin(prefs);
async function audioContextFor(p){
 const options={sampleRate:p.sample,latencyHint:p.frames/p.sample};
 if(p.frames>=128&&'renderQuantumSize' in AudioContext.prototype)options.renderSizeHint=p.frames;
 let ac;
 try{ac=new AudioContext(options)}catch(e){if(!options.renderSizeHint)throw e;delete options.renderSizeHint;ac=new AudioContext(options)}
 try{
  if(p.output){if(!ac.setSinkId)throw Error('Salida no compatible');await ac.setSinkId(p.output)}
  await init(ac);
  return ac;
 }catch(e){await ac.close();throw e}
}
function microphone(p){
 const audio={channelCount:1,autoGainControl:p.agc,noiseSuppression:p.noise,echoCancellation:p.cancelEcho,sampleRate:{ideal:p.sample},latency:{ideal:p.frames/p.sample}};
 if(p.input)audio.deviceId={exact:p.input};
 return navigator.mediaDevices.getUserMedia({audio});
}
let metTimer,metBus,midis,midistep=0;
function beep(bus,at,first){
 const osc=ctx.createOscillator(),gain=ctx.createGain();
 osc.frequency.value=first?1470:990;gain.gain.setValueAtTime(prefs.metroLevel*.003,at);
 gain.gain.exponentialRampToValueAtTime(.0001,at+.049);
 osc.connect(gain).connect(bus);osc.start(at);osc.stop(at+.05);
}
function stopClicks(){clearInterval(metTimer);metBus?.disconnect();metBus=null}
function startClicks(t,when){
 stopClicks();if(!prefs.metro||!ctx)return;
 const beat=60/song.bpm;let next=Math.ceil(t/beat-1e-6);
 metBus=ctx.createGain();metBus.connect(ctx.destination);
 function schedule(){while(when+next*beat-t<ctx.currentTime+.18){const at=when+next*beat-t;if(at>=ctx.currentTime-.02)beep(metBus,at,next%4===0);next++}}
 schedule();metTimer=setInterval(schedule,55);
}
async function countIn(){
 const n=prefs.countIn*4,d=60/song.bpm;
 for(let j=0;j<n;j++)beep(ctx.destination,ctx.currentTime+.01+d*j,j%4===0);
 toast('Cuenta de entrada · '+n+' pulsos');
 await new Promise(resolve=>setTimeout(resolve,n*d*1000));
}
function metronome(){
 prefs.metro=!prefs.metro;savePrefs();if(playing)startClicks(pos,ctx.currentTime);
 states();toast('Metrónomo '+(prefs.metro?'activado':'desactivado'));
}
function midiListen(){
 if(!midis)return;
 for(const port of midis.inputs.values()){
  port.onmidimessage=port.id!==prefs.midi?null:e=>{
   const [status,note,v]=e.data;
   if((status&240)!==144||!v||prefs.midichannel&&prefs.midichannel!==(status&15)+1)return;
   inputNote(note,v/127,prefs.midiRecord);
  };
 }
}
function inputNote(n,v=1,write=prefs.stepEdit){
 const r=patTrack()?.pattern.rows[voiceIndex];if(!r||recording||busy)return;
 n=clamp(n,1,96);previewSound(r.sound,n,v);
 if(write&&!$('dialog').open){
  const step=playing?Math.floor(pos*16/beatSpan())%16:midistep++%16;
  editPattern(()=>{r.steps[step]=n;r.gain??=Array(16).fill(1);r.gain[step]=v;if(r.quiet)r.quiet[step]=false});
 }
}
const tabs={audio:'Audio',midi:'MIDI',general:'General',files:'Archivos',theme:'Temas',project:'Proyecto',keys:'Atajos'};
function option(id,label,opts){
 return `<label>${label}<select name="${id}" id="cfg-${id}">${opts.map(v=>Array.isArray(v)?`<option value="${esc(v[0])}">${esc(v[1])}</option>`:`<option>${v}</option>`).join('')}</select></label>`;
}
const check=(id,label)=>`<label class="check"><input type="checkbox" name="${id}">${label}</label>`;
const num=(id,label,min,max)=>`<label>${label}<input type="number" step="1" name="${id}" min="${min}" max="${max}" required></label>`;
function detailsAudio(ac){
 if(!ac)return 'Pulsa «Probar salida» para consultar los valores efectivos.';
 const ms=n=>Number.isFinite(n)&&n>0?(n*1000).toFixed(2)+' ms':'sin dato';
 return `${ac.sampleRate} Hz · Renderizado ${ac.renderQuantumSize||128} muestras · Base ${ms(ac.baseLatency)} · Salida ${ms(ac.outputLatency)}`;
}
let pendingSettings=false;
async function config(page='audio'){
 if($('dialog').open||pendingSettings||!available())return;
 if(playing)halt();pendingSettings=true;
 const nativeRate=[44100,48000,88200,96000],sizes=[128,256,512,1024,2048,4096];
 const p={...prefs,correction,projectName:song.name,author:song.author||'',info:song.info||'',bpm:song.bpm};
 const html=`<section class="prefs"><div class="prefsHead"><h2>AF Studio</h2><nav>${Object.entries(tabs).map(([k,v])=>`<button type="button" data-page="${k}">${v}</button>`).join('')}</nav></div>
 <div data-pane="audio">
 <h3>Dispositivo de audio</h3>
 <div class="pair">${option('input','Entrada de grabación',[])}${option('output','Salida de reproducción',[])}</div>
 <div class="cfgActions"><button type="button" id="checkInput">Autorizar y detectar entradas</button><button type="button" id="checkOutput">Probar salida</button></div>
 <h3>Frecuencia y búfer</h3>
 <div class="triple">${option('sample','Frecuencia (Hz)',nativeRate)}${option('frames','Búfer solicitado (muestras)',sizes)}${option('capture','Bloque de grabación',sizes)}</div>
 <div class="readings"><b id="requested"></b><span id="actual">${detailsAudio(ctx)}</span></div>
 <p>WebView2 puede ajustar el búfer solicitado. El bloque de grabación controla el envío de muestras desde el micrófono. El búfer físico depende del controlador de Windows.</p>
 <div class="pair">${num('correction','Corrección de entrada (ms)',-500,500)}${check('autoOffset','Compensación automática')}</div>
 <div class="pair">${check('agc','Ganancia automática')}${check('noise','Supresión de ruido')}${check('cancelEcho','Cancelación de eco')}${check('limiter','Compresor del máster')}</div>
 </div>
 <div data-pane="midi"><h3>Entrada MIDI</h3>
 <div class="pair">${option('midi','Dispositivo',[])}${option('midichannel','Canal',[[0,'Todos'],...Array.from({length:16},(_,i)=>i+1)])}</div>
 <div class="cfgActions"><button type="button" id="getMidi">Detectar dispositivos MIDI</button></div>
 ${check('midiRecord','Escribir en el canal seleccionado al tocar')}
 <p id="midiInfo">Las notas entran en el instrumento seleccionado del patrón. Cada paso admite una nota. En reproducción se toma la posición del transporte.</p>
 <h3>Teclado del equipo</h3>${check('typing','Tocar notas con el teclado del ordenador (Ctrl+T)')}
 <div class="pair">${option('octave','Octava inicial',[2,3,4,5,6])}${num('velocity','Intensidad (%)',1,100)}</div>
 ${check('stepEdit','Escribir las notas paso a paso (Ctrl+E)')}
 </div>
 <div data-pane="general"><h3>Edición</h3>
 <div class="pair">${option('startup','Al abrir AF Studio',[['demo','Medianoche'],['blank','Proyecto vacío']])}${option('noteStyle','Nomenclatura de notas',[['en','Do = C'],['es','Do = Do'],['de','Si = H']])}</div>
 <div class="pair">${num('undo','Niveles de deshacer',1,100)}${num('volume','Volumen de preescucha (%)',0,100)}</div>
 ${check('classicUndo','Ctrl+Z alterna deshacer y rehacer')}${check('follow','Seguir el cursor de reproducción')}${check('aim','Enfocar panel al pasar el ratón')}${check('keyLabels','Nombres de nota en Piano roll')}
 <h3>Transporte</h3>${check('metro','Metrónomo (Ctrl+M)')}<div class="pair">${num('metroLevel','Volumen del metrónomo (%)',0,100)}${option('countIn','Cuenta de entrada',[[0,'Desactivada'],[1,'1 compás'],[2,'2 compases']])}</div></div>
 <div data-pane="files"><h3>Copias de seguridad</h3>
 <div class="pair">${option('autoSave','Guardado automático',[[0,'Desactivado'],[1,'Cada minuto'],[5,'Cada 5 minutos'],[10,'Cada 10 minutos'],[15,'Cada 15 minutos']])}${num('copies','Máximo de copias locales',1,10)}</div>
 <p>Las copias incluyen el audio completo. Se guardan en el perfil local de AF Studio cuando hay cambios y se detiene el transporte. Al superar el máximo se reemplazan las más antiguas de cualquier proyecto.</p>
 <div class="cfgActions"><button type="button" id="makeCopy">Crear copia ahora</button></div>
 <h3>Recuperar una copia local</h3><div id="backups"></div></div>
 <div data-pane="theme"><h3>Apariencia</h3>
 <div class="pair">${option('theme','Tema',[['neon','AF · Tinta'],['classic','Clásico']])}<label>Acento de Tinta<input type="color" name="accent"></label></div>
 ${check('separateColors','Usar colores independientes para pasos, medidores y ondas destacadas')}
 <div class="triple"><label>Pasos<input type="color" name="stepColor"></label><label>Medidores<input type="color" name="meterColor"></label><label>Ondas<input type="color" name="waveColor"></label></div>
 <div class="pair">${option('contrast','Contraste (%)',[90,95,100,105,110])}${option('scale','Escala de interfaz (%)',[80,90,100,105,110,120])}</div>
 ${check('showHints','Mostrar información del proyecto')}${check('showPeaks','Mostrar medidores de nivel')}
 <div class="cfgActions"><button type="button" id="resetTheme">Restablecer Tinta</button></div>
 </div>
 <div data-pane="project"><h3>Información del proyecto</h3>
 <div class="pair"><label>Título<input name="projectName" maxlength="70" required></label><label>Autor<input name="author" maxlength="90"></label></div>
 <label>Notas<textarea name="info" maxlength="4096" rows="5"></textarea></label>
 ${num('bpm','Tempo del proyecto (BPM)',40,240)}
 <p>El tempo cambia la rejilla, el eco y los patrones editables. Las grabaciones mantienen su velocidad original.</p>
 <div class="readings">${song.tracks.length} pistas · ${time(lengthOf(song))} · 4/4 · WAV 44,1 kHz, 16 bits</div></div>
 <div data-pane="keys"><div class="filters"><input type="search" id="findKey" placeholder="Buscar acción o tecla…" aria-label="Buscar atajo"><select id="keyArea"><option value="">Todas las ventanas</option>${[...new Set(shortcuts.map(k=>k[0]))].map(k=>`<option>${esc(k)}</option>`).join('')}</select><select id="coverage"><option value="">Todos</option><option value="1">Activos</option><option value="2">Parciales</option><option value="0">Pendientes</option></select></div><div id="results"></div></div>
 <div id="cfgError" role="status"></div></section>`;
 const promise=modal(html,'Aplicar');
 const form=$('dialog').querySelector('form'),fields=form.elements;
 const f=id=>fields.namedItem(id);
 const msg=x=>$('cfgError').textContent=x;
 function show(id){
  all('[data-page]').forEach(b=>b.classList.toggle('sel',b.dataset.page===id));
  all('[data-pane]').forEach(d=>d.hidden=d.dataset.pane!==id);
  page=id;msg('');if(id==='files')showBackups();
 }
 function fill(){
  for(let key in p){
   const el=f(key);if(!el)continue;
   if(el.type==='checkbox')el.checked=p[key];else el.value=p[key];
  }
 }
 function update(){
  for(let key in p){
   const el=f(key);if(!el)continue;
   p[key]=el.type==='checkbox'?el.checked:typeof p[key]==='number'?Number(el.value):el.value;
  }
  $('requested').textContent='Objetivo de salida · '+(1000*p.frames/p.sample).toFixed(2)+' ms';
  skin(p);
 }
 const choices=(el,list,selected)=>{
  el.replaceChildren(...list.map(([id,n])=>new Option(n,id)));
  if(selected&&list.every(([id])=>id!==selected))el.add(new Option('Dispositivo no disponible',selected));
  el.value=selected;
 };
 async function devices(){
  const list=await navigator.mediaDevices.enumerateDevices().catch(()=>[]);
  if(!$('dialog').open||!f('output'))return;
  for(let kind of ['input','output']){
   const nodes=list.filter(d=>d.kind==='audio'+kind&&d.deviceId&&d.deviceId!=='default');
   choices(f(kind),[['','Predeterminado de Windows'],...nodes.map((d,i)=>[d.deviceId,d.label||'Dispositivo '+(i+1)])],p[kind]);
  }
  if(!('setSinkId' in AudioContext.prototype))f('output').disabled=true;
 }
 function midiOptions(){choices(f('midi'),[['','Desactivado'],...[...(midis?.inputs.values()||[])].map(d=>[d.id,d.name])],p.midi)}
 function results(){
  const norm=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s/g,'').replaceAll('control','ctrl').replaceAll('supr','del').replaceAll('mayus','shift');
  const term=norm($('findKey').value),area=$('keyArea').value,status=$('coverage').value;
  const items=shortcuts.filter(([a,k,n,state])=>(!area||a===area)&&(!status||status===String(state))&&norm(k+' '+n+' '+a).includes(term));
  $('results').innerHTML=`<p>${items.length} coincidencias · Teclado de Windows</p>`+items.map(([a,k,n,state])=>`<div><span>${a}</span><kbd>${esc(k)}</kbd><b>${esc(n)}</b><small class="s${state}">${['Pendiente','Activo','Parcial'][state]}</small></div>`).join('');
 }
 for(let b of all('[data-page]'))b.onclick=()=>show(b.dataset.page);
 $('makeCopy').onclick=async()=>{
  try{msg(await backupNow(prefs.copies)?'Copia local guardada.':'Termina la operación en curso.');showBackups()}
  catch{msg('No se pudo guardar una copia local. Comprueba el espacio disponible.')}
 };
 $('getMidi').onclick=async()=>{
  try{
   if(!navigator.requestMIDIAccess)throw Error();
   midis=await navigator.requestMIDIAccess({sysex:false});midiOptions();
   $('midiInfo').textContent=midis.inputs.size+' entradas MIDI disponibles.';
  }catch{msg('Acceso MIDI no disponible. Comprueba los permisos y la conexión.')}
 };
 $('checkInput').onclick=async()=>{
  try{const stream=await microphone({...p,input:''});stream.getTracks().forEach(t=>t.stop());await devices();msg('Dispositivos actualizados. Micrófono cerrado.')}
  catch{msg('No se pudo acceder al micrófono. Revisa los permisos de Windows.')}
 };
 let demoContext;
 $('checkOutput').onclick=async()=>{
  try{
   await demoContext?.close();demoContext=await audioContextFor(p);await demoContext.resume();
   const ac=demoContext,o=ac.createOscillator(),gain=ac.createGain();
   gain.gain.value=.045;gain.gain.exponentialRampToValueAtTime(.0001,ac.currentTime+.37);
   o.connect(gain).connect(ac.destination);o.start();o.stop(ac.currentTime+.4);
   $('actual').textContent=detailsAudio(ac);msg('');
  }catch(e){msg('Salida no disponible. '+e.message)}
 };
 $('resetTheme').onclick=()=>{for(const k of ['theme','accent','stepColor','meterColor','waveColor','separateColors','contrast','scale','showHints','showPeaks'])p[k]=defaults[k];fill();update()};
 $('findKey').oninput=$('keyArea').onchange=$('coverage').onchange=results;
 $('content').querySelector('.prefs').oninput=e=>{if(e.target.name)update()};
 show(page);midiOptions();fill();results();
 $('requested').textContent='Objetivo de salida · '+(1000*p.frames/p.sample).toFixed(2)+' ms';
 devices();
 form.oninvalid=e=>show(e.target.closest('[data-pane]').dataset.pane);
 form.onsubmit=async e=>{
  if(e.submitter?.value!=='ok')return;
  e.preventDefault();update();$('ok').disabled=true;
  try{
   if(['sample','frames','output'].some(k=>p[k]!==prefs[k])||page==='audio'){
    const next=await audioContextFor(p);await next.resume();
    const previous=ctx;ctx=next;await previous?.close();
   }
   $('dialog').close('ok');
  }catch(err){msg('No se pudo aplicar. '+err.message)}
  finally{$('ok').disabled=false}
 };
 const accepted=await promise;form.onsubmit=null;form.oninvalid=null;
 await demoContext?.close().catch(()=>{});pendingSettings=false;
 if(accepted){
  const {projectName,author,info,bpm,correction:c,...rest}=p;
  prefs=rest;savePrefs();correction=c;localStorage.setItem('compensation',c);correctionLabel();
  if(song.name!==projectName||(song.author||'')!==author||(song.info||'')!==info||song.bpm!==bpm)
   apply(()=>{song.name=projectName;song.author=author;song.info=info;setBpm(bpm)});
  midiListen();
  if(page==='audio')toast(detailsAudio(ctx));
 }
 skin(prefs);draw();
}
function setBpm(n){
 if(n===song.bpm)return;
 for(const t of song.tracks)if(t.pattern){
  const ratio=t.pattern.bpm/n;t.pattern.bpm=n;
  for(const c of t.clips)if(c.pattern){c.start*=ratio;c.offset*=ratio;c.duration*=ratio}
  rebuildPattern(t);
 }
 song.bpm=n;
}
$('device').onclick=()=>config();
