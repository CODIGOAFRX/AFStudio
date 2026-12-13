'use strict';
let scoreCopy=[];
async function notes(){
 if(!available())return;
 if(!patTrack())newPattern();
 if(!patTrack())return;
 const rows=structuredClone(patTrack().pattern.rows),selectedSteps=new Set();
 const strings=prefs.noteStyle==='es'?['Do','Do#','Re','Re#','Mi','Fa','Fa#','Sol','Sol#','La','La#','Si']:['C','C#','D','D#','E','F','F#','G','G#','A','A#',prefs.noteStyle==='de'?'H':'B'];
 let index=clamp(voiceIndex,0,rows.length-1),r=rows[index],cursor=0,mode='p',snap=true,ghost=false,help=false,showNames=prefs.keyLabels,drums=false,width=1;
 let lane='gain',interpolate=false,lastGhost=0;
 const history=[],future=[],fields=['steps','timing','gain','quiet'];
 for(const row of rows){row.timing??=Array(16).fill(0);row.gain??=Array(16).fill(1);row.quiet??=Array(16).fill(false)}
 const tools={p:'Dibujar',b:'Pintar',d:'Borrar',t:'Silenciar',e:'Seleccionar',y:'Escuchar',z:'Zoom'};
 let html=`<h2 id="rollTitle"></h2><div class="rollTools"><select id="instrument" aria-label="Sonido">${kit.map((name,i)=>`<option value="${i}">${name}</option>`).join('')}</select>
 <select id="rollMode" aria-label="Herramienta">${Object.entries(tools).map(([k,v])=>`<option value="${k}">${v} · ${k.toUpperCase()}</option>`).join('')}</select>
 <input id="importMidi" type="file" accept=".mid,.midi" hidden><button type="button" title="Importar primer compás · Ctrl+M" id="readScore">MIDI ↓</button><button type="button" title="Exportar notas del canal · Ctrl+Shift+M" id="writeScore">MIDI ↑</button><button type="button" id="rollSnap"></button><label>Velocidad <input type="range" id="rollGain" min="0" max="1" step=".01"></label><output id="rollInfo"></output></div><div id="piano">`;
 for(let n=72;n>=48;n--)html+=`<div class="keyRow ${strings[n%12].includes('#')?'black':''}"><button type="button" data-key="${n}"></button>${repeatUI(16,j=>`<button type="button" data-col="${j}" data-note="${n}"></button>`)}</div>`;
 const ok=modal(html+'</div><div id="events" hidden><button type="button" id="property"></button><div id="barsEdit">'+repeatUI(16,i=>'<i data-event="'+i+'"></i>')+'</div></div>','Aplicar'),el=$('piano'),cells=Array.from(el.querySelectorAll('[data-col]'));
 const occupied=()=>r.steps.flatMap((n,j)=>n?[j]:[]);
 const target=()=>occupied().filter(j=>!selectedSteps.size||selectedSteps.has(j));
 const select=ids=>{selectedSteps.clear();ids.forEach(j=>selectedSteps.add(j))};
 const read=j=>fields.map(k=>r[k][j]);
 const put=(j,a=[0,0,1,false])=>fields.forEach((k,i)=>r[k][j]=a[i]);
 const entries=()=>target().map(j=>[j,read(j)]);
 const save=()=>structuredClone({index,rows});
 function checkpoint(){history.push(save());if(history.length>60)history.shift();future.length=0}
 function restore(from,to){
  if(!from.length)return;
  to.push(save());const state=from.pop();rows.splice(0,rows.length,...state.rows);index=state.index;r=rows[index];select([]);
 }
 function paint(){
  $('rollTitle').textContent='Piano roll · '+(index+1)+' / '+rows.length+' · '+r.name;
  $('instrument').value=r.sound;$('rollMode').value=mode;$('rollSnap').textContent=snap?'Rejilla':'Libre';
  $('rollGain').value=r.gain[cursor];$('rollInfo').textContent=(cursor+1)+' / 16 · '+Math.round(r.gain[cursor]*100)+'%';
  $('property').textContent=lane==='gain'?'Velocidad':'Tiempo';
  for(const bar of $('barsEdit').children){
   const j=+bar.dataset.event,value=lane==='gain'?r.gain[j]:r.timing[j]+.5;
   bar.style.setProperty('--value',100*value+'%');bar.style.opacity=r.steps[j]?1:.24;
   bar.title=(j+1)+' · '+Math.round(r[lane][j]*100)+'%';
  }
  el.style.setProperty('--rollWidth',width*100+'%');
  for(const key of el.querySelectorAll('[data-key]')){
   const n=+key.dataset.key;
   key.textContent=showNames?strings[n%12]+(Math.floor(n/12)-1):n;
   key.classList.toggle('scaleKey',help&&!strings[n%12].includes('#'));
   key.parentElement.hidden=drums&&n!==60&&!r.steps.includes(n);
  }
  for(const b of cells){
   const j=+b.dataset.col,n=+b.dataset.note,on=r.steps[j]===n;
   b.className=on?'note'+(selectedSteps.has(j)?' marked':'')+(r.quiet[j]?' quiet':''):ghost&&rows.some(a=>a!==r&&a.steps[j]===n)?'ghost':'';
   if(on){b.style.setProperty('--nudge',100*r.timing[j]+'%');b.style.setProperty('--velocity',100*r.gain[j]+'%')}
  }
 }
 function change(fn){checkpoint();for(const j of target())fn(j)}
 function stepChannel(d,filled=false){
  for(let i=1;i<=rows.length;i++){
   const k=(index+rows.length+i*d)%rows.length;
   if(!filled||rows[k].steps.some(Boolean)){index=k;r=rows[k];select([]);break}
  }
 }
 function reposition(map,copy=false,list=entries()){
  if(!list.length)return;
  const next=list.map(([j,a])=>[map(j),a]);
  if(next.some(([j])=>j<0||j>15))return;
  checkpoint();if(!copy)list.forEach(([j])=>put(j));
  next.forEach(([j,a])=>put(j,a));select(next.map(a=>a[0]));cursor=next[0][0];
 }
 function zoomRoll(z,ids=target()){
  width=clamp(z??16/Math.max(1,Math.max(...ids)-Math.min(...ids)+1),1,8);
  paint();el.scrollLeft=ids.length?Math.min(...ids)*(el.scrollWidth-68)/16:0;
 }
 function transpose(d){change(j=>r.steps[j]=clamp(r.steps[j]+d,48,72))}
 function nudge(j,d){r.timing[j]=clamp(r.timing[j]+d,-.49,.49)}
 function take(){scoreCopy=entries()}
 function erase(){change(j=>put(j));select([])}
 function cycleLane(){lane=lane==='gain'?'timing':'gain';$('events').hidden=false}
 function giveSpace(remove){
  const indices=selectedSteps.size?target():[cursor],start=Math.min(...indices),count=Math.max(...indices)-start+1;
  if(!remove&&r.steps.slice(-count).some(Boolean)){return $('rollTitle').textContent='No hay espacio al final para desplazar las notas'}
  checkpoint();
  if(remove)for(let j=start;j<16;j++)put(j,j+count<16?read(j+count):undefined);
  else for(let j=15;j>=start;j--)put(j,j>=start+count?read(j-count):undefined);
  select([]);
 }
 function selectNeighbor(direction){
  const ids=target();if(!ids.length)return;
  const span=Math.max(...ids)-Math.min(...ids)+1,first=Math.min(...ids)+span*direction;
  const next=occupied().filter(j=>j>=first&&j<first+span);if(next.length)select(next);
 }
 const commands={
  'Shift+Enter':()=>$('events').hidden=!$('events').hidden,f:cycleLane,'Shift+f':cycleLane,
  i:()=>{interpolate=!interpolate;$('events').hidden=false;$('barsEdit').classList.toggle('lineMode',interpolate)},
  'Ctrl+Delete':()=>giveSpace(true),'Ctrl+Insert':()=>giveSpace(false),
  'Ctrl+ArrowLeft':()=>selectNeighbor(-1),'Ctrl+ArrowRight':()=>selectNeighbor(1),
  'Ctrl+Enter':()=>{const ids=target();select(occupied().filter(j=>j>=Math.min(...ids)&&j<=Math.max(...ids)))},
  'Shift+0':()=>el.scrollLeft=(pos%beatSpan()/beatSpan())*el.scrollWidth-el.clientWidth/2,
  'Ctrl+m':()=>$('importMidi').click(),'Ctrl+Shift+m':()=>downloadMidi(r),
  'Ctrl+z':()=>restore(history,future),'Ctrl+Alt+z':()=>restore(history,future),'Ctrl+y':()=>restore(future,history),
  'Ctrl+a':()=>select(occupied()),'Ctrl+d':()=>select([]),'Shift+i':()=>select(occupied().filter(j=>!selectedSteps.has(j))),
  'Shift+o':()=>select(occupied().filter((_,i)=>i%2===1)),'Shift+r':()=>select(occupied().filter(()=>Math.random()<.5)),
  'Shift+m':()=>{const group=Math.floor(Math.random()*4);select(occupied().filter(j=>Math.floor(j/4)===group))},
  'Ctrl+c':take,'Ctrl+x':()=>{take();erase()},'Ctrl+v':()=>reposition(j=>j-scoreCopy[0][0]+cursor,true,scoreCopy),
  'Ctrl+b':()=>{const ids=target();reposition(j=>j+Math.max(...ids)-Math.min(...ids)+1,true)},
  Delete:erase,Backspace:()=>snap=!snap,
  'Ctrl+ArrowUp':()=>transpose(12),'Ctrl+ArrowDown':()=>transpose(-12),
  'Shift+ArrowUp':()=>transpose(1),'Shift+ArrowDown':()=>transpose(-1),
  'Shift+ArrowLeft':()=>reposition(j=>j-1),'Shift+ArrowRight':()=>reposition(j=>j+1),
  'Ctrl+Shift+ArrowLeft':()=>{checkpoint();rotate(r,-1);select([])},'Ctrl+Shift+ArrowRight':()=>{checkpoint();rotate(r,1);select([])},
  'Alt+ArrowLeft':()=>change(j=>nudge(j,-.04)),'Alt+ArrowRight':()=>change(j=>nudge(j,.04)),
  'Alt+ArrowUp':()=>transpose(1),'Alt+ArrowDown':()=>transpose(-1),
  'Alt+m':()=>change(j=>r.quiet[j]=true),'Alt+Shift+m':()=>change(j=>r.quiet[j]=false),
  'Alt+v':()=>ghost=!ghost,'Alt+b':()=>help=!help,'Alt+y':()=>reposition(j=>15-j),
  'Alt+r':()=>change(j=>r.gain[j]=.4+Math.random()*.6),
  'Alt+q':()=>change(j=>r.timing[j]=0),'Ctrl+q':()=>change(j=>r.timing[j]=0),'Shift+q':()=>change(j=>r.timing[j]=0),
  g:()=>stepChannel(-1),k:()=>stepChannel(1),h:()=>stepChannel(-1,true),j:()=>stepChannel(1,true),
  'Shift+k':()=>stepChannel(1),'Shift+h':()=>stepChannel(1,true),m:()=>showNames=!showNames,n:()=>drums=!drums,
  PageUp:()=>zoomRoll(width*1.25),PageDown:()=>zoomRoll(width/1.25),'Shift+1':()=>zoomRoll(2),'Shift+2':()=>zoomRoll(3),'Shift+3':()=>zoomRoll(5),
  'Shift+4':()=>zoomRoll(1),'Shift+5':()=>zoomRoll(),'Shift+6':()=>zoomRoll(null,occupied())
 };
 function handle(e){
  if(e.target.matches('select')&&e.key.startsWith('Arrow')&&!e.ctrlKey&&!e.shiftKey&&!e.altKey)return;
  const key=comboFor(e);
  if(tools[key])mode=key;
  else if(commands[key])commands[key]();else return;
  prevent(e);paint();
 }
 $('property').onclick=()=>{cycleLane();paint()};
 const editor=$('barsEdit');
 editor.oncontextmenu=e=>e.preventDefault();
 editor.onpointerdown=e=>{
  const box=editor.getBoundingClientRect();
  const indexAt=m=>clamp(Math.floor(16*(m.clientX-box.x)/box.width),0,15);
  const height=m=>clamp((box.bottom-m.clientY)/box.height,0,1);
  const first=indexAt(e),initial=height(e);
  const set=(j,value)=>r[lane][j]=lane==='gain'?value:clamp(value-.5,-.49,.49);
  checkpoint();const original=[...r[lane]];
  function move(m){
   const j=cursor=indexAt(m);
   if(mode==='z')return;
   if(e.button===2||mode==='d')r[lane][j]=lane==='gain'?1:0;
   else if(interpolate&&j!==first){
    r[lane]=[...original];
    for(let k=Math.min(first,j);k<=Math.max(first,j);k++)set(k,initial+(height(m)-initial)*(k-first)/(j-first));
   }else set(j,height(m));
   paint();
  }
  move(e);pointerSession(editor,e,move);
 };
 $('readScore').onclick=()=>$('importMidi').click();
 $('writeScore').onclick=()=>downloadMidi(r);
 $('importMidi').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';if(!file)return;
  try{
   const events=await readMidiBar(file);if(!$('dialog').open||el!==$('piano'))return;
   checkpoint();for(let j=0;j<16;j++)put(j,events[j]);select(occupied());paint();
   $('rollTitle').textContent='MIDI · Primer compás · Una nota por paso · C3 a C5';
  }catch(err){$('rollTitle').textContent=err.message}
 };
 $('instrument').onchange=e=>{checkpoint();r.sound=+e.target.value;r.name=kit[r.sound];paint()};
 $('rollMode').onchange=e=>mode=e.target.value;
 $('rollSnap').onclick=()=>{snap=!snap;paint()};
 $('rollGain').onpointerdown=checkpoint;
 $('rollGain').oninput=e=>{for(const j of selectedSteps.size?target():[cursor])r.gain[j]=+e.target.value;paint()};
 el.oncontextmenu=e=>e.preventDefault();
 el.onwheel=e=>{
  const b=e.target.closest('.note');if(!b||!(e.altKey||e.shiftKey))return;
  prevent(e);cursor=+b.dataset.col;checkpoint();
  for(const j of selectedSteps.has(cursor)?target():[cursor]){
   const d=-Math.sign(e.deltaY);
   if(e.shiftKey||lane==='timing')nudge(j,d*(e.ctrlKey||e.shiftKey&&e.altKey ? .01:.05));else r.gain[j]=clamp(r.gain[j]+d*(e.ctrlKey ? .01:.05),0,1);
  }
  paint();
 };
 el.ondblclick=e=>{if(e.target.closest('.note')){$('rollGain').focus();$('rollGain').title='Velocidad del paso '+(cursor+1)}};
 el.onpointerdown=e=>{
  const b=e.target.closest('button');if(!b)return;
  if(e.button===1||e.button===2&&e.shiftKey)return panEditor(el,e);
  if(b.dataset.key)return previewSound(r.sound,+b.dataset.key);
  const j=cursor=+b.dataset.col,n=+b.dataset.note,on=r.steps[j]===n;
  if(e.button===2&&e.ctrlKey||mode==='z')return zoomRoll(width===1?undefined:1,on?[j]:target());
  if(e.button===2&&b.classList.contains('ghost')){
   const now=performance.now();
   if(now-lastGhost<400){index=rows.findIndex(a=>a!==r&&a.steps[j]===n);r=rows[index];select([]);paint()}
   lastGhost=now;return;
  }
  if(e.button===2&&held.has('AltRight')){checkpoint();r.timing[j]=0;return paint()}
  if(e.button===2&&e.altKey||mode==='y')return previewSound(r.sound,n);
  if(e.button===2||mode==='d'){if(on){checkpoint();put(j);selectedSteps.delete(j)}return paint()}
  if(e.ctrlKey||mode==='e'){
   if(!e.shiftKey)select([]);
   if(on)selectedSteps.has(j)?selectedSteps.delete(j):selectedSteps.add(j);
   return paint();
  }
  if(mode==='t'){if(on){checkpoint();r.quiet[j]=!r.quiet[j]}return paint()}
  const cell=b.getBoundingClientRect(),data=on?read(j):[n,0,1,false];
  checkpoint();select([j]);put(j,data);paint();previewSound(r.sound,n);
  pointerSession(el,e,m=>{
   const dx=(m.clientX-e.clientX)/cell.width,dy=Math.round((m.clientY-e.clientY)/cell.height);
   const v=clamp(j+dx+data[1],0,15.49),k=clamp(Math.round(v),0,15);
   if(mode!=='b'&&!(on&&e.shiftKey&&cursor===j))put(cursor);
   cursor=k;put(k,[clamp(n-dy,48,72),m.altKey||!snap?clamp(v-k,-.49,.49):0,data[2],data[3]]);
   select([k]);paint();
  });
 };
 window.addEventListener('keydown',handle,true);paint();
 const accept=await ok;window.removeEventListener('keydown',handle,true);
 if(accept){voiceIndex=index;editPattern(dest=>dest.splice(0,dest.length,...rows))}
}
