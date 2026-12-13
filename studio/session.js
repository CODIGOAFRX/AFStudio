'use strict';
const colors=['#637baf','#ae6667','#74a966','#bc815a','#b268a4','#568e97','#9682c4'];
const bank=new Map();
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
function storeBuffer(buffer){
 const id=crypto.randomUUID();bank.set(id,buffer);return id;
}
function track(name,type='mic',i=4){
 return {name,type,color:colors[i%colors.length],vol:.82,pan:0,fx:[],eq:[0,0,0],echo:0,cut:type==='mic',mute:false,solo:false,clips:[]};
}
function region(id,start,name,duration=bank.get(id).duration){
 return {id,start,name,duration,offset:0,uid:crypto.randomUUID()};
}
function demo(){
 const song={name:'Medianoche',master:.88,bpm:100,tracks:[
  track('Batería','drum',0),track('Bajo','bass',1),track('Piano eléctrico','keys',2),track('Melodía','wave',3),track('Voz principal')
 ]};
 const bar=2.4,beat=.6;
 function phrase(i,first,count,label,vol,sequence){
  const b=new AudioBuffer({numberOfChannels:1,sampleRate:rate,length:Math.round(rate*bar*count)});
  const a=b.getChannelData(0),notes=[];
  function put(id,t,n=60,len=.2,gain=1){
   notes.push([t*beat,n,len]);
   const data=synth(id,n,len),pos=Math.round(t*beat*rate);
   for(let j=0;j<data.length&&j+pos<a.length;j++)a[j+pos]+=data[j]*gain;
  }
  for(let m=0;m<count;m++)sequence(m*4,(first+m)%4,put);
  const channel=song.tracks[i];channel.vol=vol;
  channel.clips.push({...region(storeBuffer(b),first*bar,label),notes});
 }
 const roots=[33,29,36,31],chords=[[57,60,64,71],[53,57,60,64],[55,60,64,71],[55,59,62,69]];
 const drums=song.tracks[0];drums.vol=.63;
 drums.pattern=patternData(song.bpm,true);
 const id=renderBeat(drums.pattern);
 for(let first of [0,4])drums.clips.push({...region(id,first*bar,'Drums'),pattern:true});
 for(let first of [0,2,4,6]){
  phrase(1,first,2,'Bass line',.55,(t,m,p)=>{
   for(const [j,l,n] of [[0,1.33,0],[1.75,.48,12],[2.5,.7,0],[3.5,.36,7]])p(9,t+j,roots[m]+n,l*beat);
  });
 }
 for(const [first,count] of [[0,3],[3,2],[5,3]])phrase(2,first,count,'Acordes',.61,(t,m,p)=>{
  chords[m].forEach((n,j)=>{p(12,t+j*.034,n,1.39,.75);p(12,t+2.75+j*.018,n,.48,.54)});
 });
 for(let first of [1,5])phrase(3,first,3,'Lead',.49,(t,m,p)=>{
  const motif=[[0,2],[.75,1],[1.5,0],[2,1],[3.25,3]];
  for(let [j,n] of motif)p(15,t+j,chords[m][n]+12,j===2?.55:.29,.9-j*.06);
 });
 song.tracks[2].pan=-.16;song.tracks[3].pan=.21;song.tracks[3].echo=.26;
 return song;
}
function lengthOf(s){return Math.max(0,...s.tracks.flatMap(t=>t.clips.map(c=>c.start+c.duration)))}
function playClips(mix,s,from,when,until=Infinity){
 const ac=mix.ac;
 for(let [i,t] of s.tracks.entries()){
  const bounce=mix.strips[i].bounce;
  if(bounce){
   if(from<bounce.duration){
    const src=ac.createBufferSource();src.buffer=bounce;
    src.connect(mix.strips[i].input);src.start(when,from);
    mix.sources??=[];mix.sources.push(src);
   }
   continue;
  }
  for(let c of t.clips){
  if(c.muted)continue;
  const at=Math.max(c.start,from),dur=Math.min(c.start+c.duration,until)-at;
  if(dur<=.00001)continue;
  const src=ac.createBufferSource(),g=ac.createGain(),start=when+at-from;
  src.buffer=bank.get(c.id);
  const a=c.fadeIn??.004,b=c.fadeOut??.004,factor=Math.min(1,c.duration/Math.max(.000001,a+b));
  const attack=a*factor,release=b*factor,peak=c.level??1,offset=at-c.start;
  const level=t=>peak*Math.max(0,Math.min(1,attack?t/attack:1,release?(c.duration-t)/release:1));
  g.gain.setValueAtTime(level(offset),start);
  for(const t of [attack,c.duration-release])if(t>offset&&t<offset+dur)g.gain.linearRampToValueAtTime(peak,start+t-offset);
  g.gain.linearRampToValueAtTime(level(offset+dur),start+dur);
  src.connect(g).connect(mix.strips[i].input);
  src.start(start,c.offset+at-c.start,dur);
  mix.sources??=[];mix.sources.push(src);
  }
 }
}
async function renderAudio(s){
 const tail=s.tracks.some(t=>t.echo>0)?2:0;
 const ac=new OfflineAudioContext(2,Math.ceil((lengthOf(s)+tail)*rate),rate);
 playClips(await buildMix(ac,s),s,0,0);
 return wav(await ac.startRendering());
}
// Cabecera JSON seguida de canales PCM de 32 bits sin recodificar.
function pack(s){
 const ids=new Set(s.tracks.flatMap(t=>t.clips.map(c=>c.id)));
 const parts=[],buffers=[];
 for(let id of ids){
  const b=bank.get(id);
  buffers.push([id,b.sampleRate,b.length,b.numberOfChannels]);
  for(let i=0;i<b.numberOfChannels;i++)parts.push(b.getChannelData(i));
 }
 const header=new TextEncoder().encode(JSON.stringify({version:1,s,buffers}));
 return new Blob(['AFS1',new Uint32Array([header.length]),header,...parts],{type:'application/octet-stream'});
}
async function unpack(file){
 const fail=()=>{throw Error('Proyecto no válido o incompleto')};
 const size=new DataView(await file.slice(0,8).arrayBuffer()).getUint32(4,true);
 if(await file.slice(0,4).text()!=='AFS1'||size>1e7)fail();
 let pos=8+size;
 const {s,buffers,version}=JSON.parse(await file.slice(8,pos).text());
 if(version!==1||!s.tracks.length||s.tracks.length>64||typeof s.name!=='string')fail();
 const fresh=new Map(),num=(x,min,max)=>{if(!Number.isFinite(x)||x<min||x>max)fail()};
 num(s.bpm,40,240);num(s.master,0,2);
 for(const [id,sampleRate,length,channels] of buffers){
  num(sampleRate,8000,192000);num(channels,1,8);num(length,1,2**30);
  if(pos+length*channels*4>file.size)fail();
  const b=new AudioBuffer({sampleRate,length,numberOfChannels:channels});
  for(let j=0;j<channels;j++){
   b.copyToChannel(new Float32Array(await file.slice(pos,pos+length*4).arrayBuffer()),j);
   pos+=length*4;
  }
  fresh.set(id,b);
 }
 for(let t of s.tracks){
  if(typeof t.name!=='string'||!/^#[0-9a-f]{6}$/i.test(t.color)||!['drum','bass','keys','wave','mic'].includes(t.type)||t.eq.length!==3)fail();
  if(!Array.isArray(t.fx)||t.fx.length>59)fail();
  for(let f of t.fx){num(f.kind,5,11);num(f.amount,0,1);if(typeof f.label!=='string')fail()}
  if(t.pattern){
   num(t.pattern.bpm,40,240);
   if(!Array.isArray(t.pattern.rows)||!t.pattern.rows.length||t.pattern.rows.length>24||t.type!=='drum')fail();
   for(const r of t.pattern.rows){
    if(typeof r.name!=='string'||!Number.isInteger(r.sound)||r.steps.length!==16||!Array.isArray(r.steps))fail();
    num(r.sound,0,17);num(r.vol,0,1.5);num(r.pan,-1,1);
    r.steps.forEach(n=>num(n,0,96));
    for(const k of ['timing','gain','quiet'])if(r[k]!=null){
     if(!Array.isArray(r[k])||r[k].length!==16)fail();
     if(k==='quiet'){if(!r[k].every(v=>typeof v==='boolean'))fail()}
     else r[k].forEach(n=>num(n,k==='timing'?-.49:0,k==='timing' ? .49:1));
    }
   }
  }
  num(t.pan,-1,1);num(t.echo,0,1);num(t.vol,0,2);t.eq.forEach(x=>num(x,-12,12));
  for(let c of t.clips){
   if(!fresh.has(c.id)||typeof c.name!=='string')fail();
   if(c.notes){
    if(!Array.isArray(c.notes))fail();
    for(let n of c.notes){if(!Array.isArray(n))fail();num(n[0],0,86400);num(n[1],0,127);num(n[2],0,86400)}
   }
   c.uid=crypto.randomUUID();
   for(const name of ['fadeIn','fadeOut','level'])if(c[name]!=null)num(c[name],0,name==='level'?2:86400);
   num(c.start,0,86400);num(c.offset,0,86400);num(c.duration,.001,fresh.get(c.id).duration-c.offset+.001);
  }
 }
 if(s.markers!==undefined){
  if(!Array.isArray(s.markers))fail();
  for(let m of s.markers){num(m.time,0,86400);if(typeof m.name!=='string')fail()}
 }
 if(pos!==file.size)fail();
 bank.clear();fresh.forEach((v,k)=>bank.set(k,v));return s;
}
