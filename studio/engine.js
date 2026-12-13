'use strict';
// Síntesis determinista a 44,1 kHz. La escucha, las formas de onda y el WAV comparten las muestras.
const rate = 44100, tau = 2*Math.PI;

const waves=new Map();
function synth(id,note=60,seconds=.36){

 const k=Math.floor(id/3),v=id%3, drum=k<3;
 const key=drum?id:[id,note,seconds.toFixed(3)].join('/');
 if(waves.has(key))return waves.get(key);
 const tail=[.62,.35,v===1?.44:.12,.055,v===2?.55:.23,.28][k];
 const a=new Float32Array(Math.ceil(rate*(drum?tail:seconds+tail)));
 const f=440*2**((note-69)/12);
 let seed=737,prev=0;
 for(let i=0;i<a.length;i++){
  const t=i/rate, p=t*f*tau, sin=Math.sin, exp=Math.exp;
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  let noise=seed/2147483648-1,h=noise-prev; prev=noise;
  let x=0;
  if(k===0){
   const phase=tau*([49,57,43][v]*t+2.6*(1-exp(-54*t))+.37*(1-exp(-530*t)));
   x=.94*Math.tanh(1.7*sin(phase)*exp(-[9,15,7][v]*t))+.12*noise*exp(-230*t);
  }else if(k===1){
   const clap=v===2&&t<.033?t%.011:t-(v===2?.033:0);
   x=(v===2?.06:.52)*sin(tau*(185*t+.54*(1-exp(-80*t))))*exp(-32*t)
     +(.52*noise+.20*h)*exp(-(v===1?15:21)*clap);
  }else if(k===2){
   x=.29*h*exp(-(v===1?12:54)*t)*(v===2?Math.min(t*160,1):1);
  }else{
   const env=Math.min(t/(id===14?.09:.006),1)*exp(-5*Math.max(0,t-seconds)/tail);
   if(k===3)x=.76*Math.tanh(sin(p)+[.36,.06,.65][v]*sin(2*p)*exp(-5*t)+(v===2?.38:.12)*sin(3*p)*exp(-8*t));
   if(k===4)x=.28*(sin(p+.52*sin(p*(v===1?3.01:2))*exp(-5*t))+ .39*sin(p*1.005)+.24*sin(2*p))*exp(-(v===2?.21:1.75)*t);
   if(k===5)x=.43*(sin(p+1.4*sin((v===2?3.47:2)*p)*exp(-9*t))+.22*sin(2.007*p))*exp(-(v===1?6:2.5)*t);
   x*=env;
  }
  a[i]=x*Math.min(1,(a.length-i)/120);
 }
 if(waves.size>230)waves.clear();
 waves.set(key,a);return a;
}
let ctx,live;
async function unlock(){
 if(!ctx||ctx.state==='closed'){
  try{ctx=await audioContextFor(prefs)}
  catch(e){ctx=new AudioContext({latencyHint:'interactive'});toast('Se usará el dispositivo de Windows. '+e.message)}
 }
 if(ctx.state!=='running')await ctx.resume();
 return ctx;
}
const modules=new Map(), ready=new WeakMap();
const core=WebAssembly.compile(Uint8Array.from(atob(binary),c=>c.charCodeAt(0)));
async function init(ac){
 if(!ready.has(ac))ready.set(ac,Promise.all([ac.audioWorklet.addModule(workletURL),core]));
 return (await ready.get(ac))[1];
}
function slots(t){
 return [[1,+t.cut],...t.eq.map((v,i)=>[i+2,10**(v/20)-1]),[8,t.echo],
 ...t.fx.map(f=>[f.kind===11&&!modules.has(f.hash)?0:f.kind,f.off?0:f.amount])];
}
async function loadPlugin(file){
 if(file.size>4194304)throw Error('El plugin supera 4 MB');
 const data=await file.arrayBuffer(),hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data))).join('.');
 const module=await WebAssembly.compile(data);
 if(WebAssembly.Module.imports(module).length)throw Error('El plugin necesita importaciones externas');
 const e=new WebAssembly.Instance(module).exports;
 new Float32Array(e.memory.buffer,e.audio(),256);e.process(.5,48000);
 modules.set(hash,module);return hash;
}
const frozen=new WeakMap();
function signature(t,bpm){
 return JSON.stringify([bpm,t.clips,slots(t),t.fx]);
}
function getFreeze(t,bpm){
 const entry=frozen.get(t);
 if(!entry)return;
 if(entry.key===signature(t,bpm))return entry.audio;
 frozen.delete(t);
}
function createRack(ac,module,t,bpm){
 const plugins=t.fx.filter(f=>f.kind===11&&modules.has(f.hash)).map(f=>modules.get(f.hash));
 const processorOptions={module,slots:slots(t),plugins,delay:Math.round(45*ac.sampleRate/bpm)};
 const node=new AudioWorkletNode(ac,'af-rack',{outputChannelCount:[2],processorOptions});
 node.onprocessorerror=()=>toast('Error de audio. Revisa los plugins de la pista.');
 return node;
}
async function freezeTrack(t,bpm){
 const duration=Math.max(...t.clips.map(c=>c.start+c.duration))+(t.echo?2:0);
 const ac=new OfflineAudioContext(2,Math.ceil(duration*rate),rate);
 const rack=createRack(ac,await init(ac),t,bpm);
 let failed=false;
 rack.onprocessorerror=()=>{failed=true};
 rack.connect(ac.destination);
 playClips({ac,strips:[{input:rack}]},{tracks:[t]},0,0);
 const audio=await ac.startRendering();
 if(failed)throw Error('Error en un plugin');
 frozen.set(t,{key:signature(t,bpm),audio});
}
async function buildMix(ac,song,monitor=false){
 const module=await init(ac);
 const master=ac.createGain(), limiter=ac.createDynamicsCompressor();
 limiter.threshold.value=prefs.limiter?-6:0;limiter.ratio.value=prefs.limiter?8:1;limiter.attack.value=.002;limiter.release.value=.14;limiter.knee.value=6;
 master.connect(limiter);
 if(!prefs.limiter)master.connect(ac.destination);else limiter.connect(ac.destination);
 function meter(node){
  if(!monitor)return;
  const analyser=ac.createAnalyser();analyser.fftSize=1024;node.connect(analyser);
  const a=new Float32Array(1024);
  const level=()=>{analyser.getFloatTimeDomainData(a);let m=0;for(let x of a)m=Math.max(m,Math.abs(x));return m};
  level.wave=a;return level;
 }
 const strips=song.tracks.map(t=>{
  const list=slots(t);
  const bounce=getFreeze(t,song.bpm);
  const rack=bounce?ac.createGain():createRack(ac,module,t,song.bpm);
  const pan=ac.createStereoPanner(),gain=ac.createGain();
  rack.connect(pan).connect(gain).connect(master);
  return {bounce,input:rack,pan,gain,params:JSON.stringify(list),level:meter(gain)};
 });
 let initial=true;
 function update(s){
  const solo=s.tracks.some(t=>t.solo);
  const set=(param,value)=>{if(initial)param.value=value;else param.setTargetAtTime(value,ac.currentTime,.008)};
  set(master.gain,s.master);
  s.tracks.forEach((t,i)=>{
   const ch=strips[i];if(!ch)return;
   set(ch.gain.gain,t.mute||(solo&&!t.solo)?0:t.vol);
   set(ch.pan.pan,t.pan);
   const list=slots(t),params=JSON.stringify(list);
   if(ch.params!==params){ch.input.port?.postMessage(list);ch.params=params}
  });
  initial=false;
 }
 update(song);
 return {ac,master,limiter,strips,update,level:meter(prefs.limiter?limiter:master),close(){
  this.sources?.forEach(n=>n.stop());limiter.disconnect();master.disconnect();
  for(let ch of strips){ch.input.port?.postMessage(null);ch.input.disconnect();ch.gain.disconnect()}
 }};
}
function wav(buffer){
 const size=buffer.length*4, out=new ArrayBuffer(size+44),view=new DataView(out);
 function str(i,x){for(const c of x)view.setUint8(i++,c.charCodeAt(0))}
 function int(i,x){view.setUint32(i,x,true)}
 function short(i,x){view.setInt16(i,x,true)}
 str(0,'RIFF');int(4,size+36);str(8,'WAVEfmt ');int(16,16);short(20,1);short(22,2);
 int(24,rate);int(28,rate*4);short(32,4);short(34,16);str(36,'data');int(40,size);
 for(let c=0;c<2;c++){
  const data=buffer.getChannelData(Math.min(c,buffer.numberOfChannels-1));
  for(let i=0;i<data.length;i++){
   const ramp=Math.min(1,(data.length-i)/350);
   short(44+i*4+c*2,Math.round(32767*Math.min(1,Math.max(-1,data[i]*ramp))));
  }
 }
 return new Blob([out],{type:'audio/wav'});
}

