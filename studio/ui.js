'use strict';
const $=id=>document.getElementById(id),all=sel=>document.querySelectorAll(sel);
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
let song=demo(),active=4,armed=4,selected='',pos=0,playing=false,recording=null,dirty=false,loop=false,busy=false;
let zoom=0,scale=50,span=20,tool='pointer',snap=true,undo=[],redo=[],rev=0;
const main=document.querySelector('main'),host=window.chrome?.webview;
const notify=m=>host?.postMessage(m);
const current=()=>song.tracks[active],pick=()=>current()?.clips.find(c=>c.uid===selected);
const db=v=>v<.001?'−∞':(20*Math.log10(v)).toFixed(1);
const time=t=>[Math.floor(t/60),Math.floor(t%60)].map(n=>String(n).padStart(2,'0')).join(':');
let toastTimer,clipboard=[],many=new Set(),mixerSelection=new Set();
function toast(message){
 $('toast').textContent=message;clearTimeout(toastTimer);
 toastTimer=setTimeout(()=>$('toast').textContent='',3800);
}
function states(){
 $('name').textContent=song.name+'.afstudio'+(dirty?' •':'');
 $('tempo').value=song.bpm;
 $('undo').disabled=!undo.length;$('redo').disabled=!redo.length;
 $('duplicate').disabled=$('delete').disabled=!pick();
 $('record').classList.toggle('recording',!!recording);
 $('play').innerHTML=icon(playing?'pause':'play');
 $('repeat').classList.toggle('on',loop);
 $('status').innerHTML=recording?'Grabando · '+esc(current().name):playing?'Reproduciendo':armed>=0?icon('mic')+'Lista para grabar · '+esc(song.tracks[armed].name):'En pausa';
 if(!recording&&prefs.metro)$('status').append('  ·  Metrónomo');
 $('status').classList.toggle('red',!!recording);
 $('mode').classList.toggle('pattern',patMode);
 $('play').classList.toggle('running',playing);
 $('mixTitle').textContent='Mixer - '+current().name;
 $('clipName').textContent=pick()?.name||current().name;
 $('device').textContent=ctx?Math.round(ctx.sampleRate/100)/10+' kHz · '+(ctx.renderQuantumSize||128)+' smp':'Audio settings';
}
function display(t){
 updateClock(t);
 $('head').style.visibility=t*scale<main.scrollLeft?'hidden':'visible';
 $('head').style.left=`calc(var(--left) + ${t*scale}px)`;
}
const button=(i,prop,label,title,on)=>`<button data-index="${i}" data-prop="${prop}" title="${title}" aria-pressed="${on}" class="${prop} ${on?'lit':''}">${label}</button>`;
function flags(t,i,arm=true){
 return button(i,'mute','M','Silenciar',t.mute)+button(i,'solo','S','Escuchar en solitario',t.solo)+(arm?button(i,'arm','R','Preparar para grabar',armed===i):'');
}
function waveform(canvas,c,t){
 const b=bank.get(c.id),data=b.getChannelData(0),dpr=window.devicePixelRatio||1;
 const w=canvas.width=clamp(Math.round(canvas.clientWidth*dpr),1,10000),h=canvas.height=Math.round(canvas.clientHeight*dpr);
 const g=canvas.getContext('2d');g.fillStyle=prefs.theme==='neon'?(t===current()||t===song.tracks[0]?(prefs.separateColors?prefs.waveColor:'color-mix(in srgb,'+prefs.accent+' 54%,white)'):'#ddd6e2'):'color-mix(in srgb,'+t.color+' 42%,white)';
 if(c.notes||c.pattern&&t.pattern){
  drawNotes(g,w,h,t,c);return;
 }
 const start=c.offset*b.sampleRate,step=c.duration*b.sampleRate/w,stride=Math.max(1,Math.floor(step/95));
 for(let x=0;x<w;x++){
  let peak=0;
  for(let j=Math.floor(start+step*x),end=Math.min(start+step*(x+1),data.length);j<end;j+=stride)peak=Math.max(peak,Math.abs(data[j]));
  const height=Math.max(1,Math.min(1,peak*1.14)*h);
  g.fillRect(x,(h-height)/2,1,height);
 }
}
function arrange(){
 if(!main.clientWidth&&$('head'))return;
 const left=parseFloat(getComputedStyle(document.body).getPropertyValue('--left'));
 const bar=240/song.bpm;
 span=Math.max(8,Math.ceil(lengthOf(song)/bar-.0001),recording?Math.ceil((pos+2)/bar):0)*bar;
 scale=Math.max(1,main.clientWidth-left-2)/span*2**(zoom/20);
 const width=span*scale;
 const timeline=$('timeline');
 timeline.style.setProperty('--width',width+'px');
 timeline.style.setProperty('--bar',bar*scale+'px');
 const step=2**Math.max(0,Math.ceil(Math.log2(30/(bar*scale))));
 const ticks=Array.from({length:Math.ceil(span/bar/step-.000001)},(_,i)=>`<span style="left:${i*step*bar*scale}px">${i*step+1}</span>`).join('');
 timeline.innerHTML=`<div id="ruler"><div class="legend"><button data-do="add" title="Nueva pista">${icon("plus")}</button><span class="spacer"></span>${icon("wave")}${icon("keys")}</div><div id="ticks">${ticks}${(song.markers||[]).map(m=>`<i class="marker" style="left:${m.time*scale}px">${esc(m.name)}</i>`).join('')}</div></div>`+
 song.tracks.map((t,i)=>`<div class="row ${active===i?'active':''}" style="--c:${t.color}" data-track="${i}">
 <div class="track"><span class="num">${String(i+1).padStart(2,'0')}</span><div class="symbol">${icon(t.type)}</div>
 <div class="meta"><strong title="${esc(t.name)}">${esc(t.name)}</strong><div>${flags(t,i)}</div></div>
 <button data-edit="${i}" title="Opciones de pista">${icon('more')}</button></div>
 <div class="lane ${t.mute||(song.tracks.some(a=>a.solo)&&!t.solo)?'muted':''}">
 ${t.clips.map(c=>`<div class="clip ${c.muted?'silent':''} ${many.has(c.uid)?'multi':''} ${selected===c.uid?'chosen':''}" data-clip="${c.uid}" style="left:${c.start*scale}px;width:${c.duration*scale}px" title="${esc(c.name)}"><label>${icon(c.pattern||c.notes?'piano':'wave')}${esc(c.name)}</label><canvas></canvas><i class="edge start"></i><i class="edge end"></i><b class="fade in" data-fade="fadeIn" title="Fundido de entrada" style="left:${Math.min(95,(c.fadeIn??.004)*100/c.duration)}%"></b><b class="fade out" data-fade="fadeOut" title="Fundido de salida" style="right:${Math.min(95,(c.fadeOut??.004)*100/c.duration)}%"></b><b class="fade gain" data-fade="level" title="Ganancia del clip"></b></div>`).join('')}
 ${!t.clips.length&&i===armed&&!recording?`<button id="take">${icon('record')}Grabar voz</button>`:''}
 ${recording&&i===active?`<canvas id="takeWave" style="left:${recording.start*scale}px"></canvas>`:''}
 </div></div>`).join('')+emptyRows()+'<div id="head"></div>';
 const map=new Map();
 song.tracks.forEach(t=>t.clips.forEach(c=>map.set(c.uid,[c,t])));
 all('.clip').forEach(el=>waveform(el.querySelector('canvas'),...map.get(el.dataset.clip)));
 display(pos);if(typeof showRange==='function')showRange();
}
function knob(label,prop,v,min,max,i,info){
 const angle=-140+(v-min)/(max-min)*280;
 return `<label class="dial"><div style="--rot:${angle}deg"><input type="range" min="${min}" max="${max}" step="${max>1?1:.01}" value="${v}" data-index="${i}" data-control="${prop}" aria-label="${label}" title="${info}"></div>${label}</label>`;
}
function mixer(){
 $('strips').innerHTML=[...song.tracks,null].map((t,i)=>{
  const v=t?t.vol:song.master;
  return `<div class="strip ${!t?'master':i===active?'active':''}" data-channel="${i}" style="--c:${t?.color||'#687883'}">
  <div class="insertNum">${t?i+1:'M'}</div><strong>${icon(t?t.type:'speaker')}${esc(t?t.name:'Máster')}</strong>
  <div class="strip-tools">${t?knob('Panorama','pan',t.pan,-1,1,i,Math.round(t.pan*100)+'%')+flags(t,i,false):'<span title="Máster">ST</span>'}</div>
  <div class="levels"><input aria-label="Volumen de ${esc(t?.name||'máster')}" type="range" min="0" max="1.5" value="${v}" step=".01" data-control="vol" data-index="${i}">
  <div class="marks">${['+3','+2','0','−2','−6','−12','−∞'].map(n=>'<span>'+n+'</span>').join('')}</div>
  <div class="meter"><div></div></div></div>
  <output>${db(v)} dB</output><div class="sends">${t?button(i,'arm','R','Preparar para grabar',armed===i):icon('speaker')}<i></i></div></div>`;
 }).join('')+emptyInserts();
}
const fxNames={5:'Saturación',6:'Compresor',7:'Puerta de ruido',9:'Paso bajo',10:'Atenuador'};
function inspector(){
 const t=current();
 const ice=!!getFreeze(t,song.bpm);
 $('inspector').style.setProperty('--c',t.color);
 $('inspector').innerHTML=`<div class="section">${icon(t.type)}<strong>${esc(t.name)}</strong><span class="spacer"></span><button id="freeze" class="${ice?'on':''}" ${t.clips.length?'':'disabled'} title="Procesar los efectos una vez para reducir la carga de CPU">${ice?'Descongelar':'Congelar'}</button><button id="edit" title="Opciones de pista">${icon('more')}</button></div>
 <div class="scroll"><div class="group"><b>Equalizer</b><button id="cut" aria-pressed="${t.cut}" class="${t.cut?'on':''}" title="Filtro de graves a 85 Hz">${icon('power')}85 Hz</button></div>
 <div class="tone">${['Graves','Medios','Agudos','Eco'].map((l,j)=>j===3?knob(l,'echo',t.echo,0,1,active,Math.round(100*t.echo)+'%'):knob(l,'eq'+j,t.eq[j],-12,12,active,t.eq[j]+' dB')).join('')}</div>
 <div class="group"><b>FX</b><button id="fxadd" title="Añadir efecto">${icon('plus')}Añadir</button></div>
 ${t.fx.map((f,j)=>`<div class="fx"><button data-bypass="${j}" class="${f.off?'':'on'}" title="Activar o desactivar">${icon('power')}</button><span>${esc(f.label)}${f.hash&&!modules.has(f.hash)?' (ausente)':''}</span><input aria-label="Intensidad" type="range" min="0" max="1" step=".01" value="${f.amount}" data-control="fx${j}" data-index="${active}"><button data-remove="${j}" title="Quitar efecto">${icon('close')}</button></div>`).join('')}
 ${fxSlots(t)}</div>`;
}
function draw(){
 const scroll=$('strips').scrollLeft;
 drawDesk();states();arrange();mixer();inspector();
 $('strips').scrollLeft=scroll;
}
main.onscroll=()=>{if($('head'))$('head').style.visibility=pos*scale<main.scrollLeft?'hidden':'visible'};

