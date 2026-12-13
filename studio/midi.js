'use strict';
// Archivo MIDI estándar, formato 0. Solo se escriben los eventos de nota conocidos.
function midiSong(row=null){
 const ppq=480,tempo=Math.round(60000000/song.bpm),ticks=ppq*song.bpm/60;
 const events=[],drums=[36,35,36,38,37,39,42,46,70];
 function note(at,n,duration,velocity,ch){
  if(velocity<=0||duration<=0)return;
  const start=Math.round(at*ticks),end=Math.max(start+1,Math.round((at+duration)*ticks));
  events.push([start,144+ch,n,clamp(Math.round(velocity*127),1,127)],[end,128+ch,n,0]);
 }
 function patternNotes(r,c,ch,count){
  if(r.mute&&!row)return;
  const step=15/song.bpm;
  for(let i=0;i<count;i++){
   const j=i%16,n=r.steps[j],t=Math.max(0,(i+(r.timing?.[j]||0))*step)-c.offset;
   if(!n||r.quiet?.[j]||t<0||t>=c.duration)continue;
   note(c.start+t,row?n:drums[r.sound]??n,Math.min(.88*step,c.duration-t),r.gain?.[j]??1,!row&&r.sound<9?9:ch);
  }
 }
 if(row)patternNotes(row,{offset:0,start:0,duration:240/song.bpm},0,16);
 else song.tracks.forEach((track,i)=>{
  const channel=i%15+(i%15>=9?1:0);
  for(const c of track.clips){
   if(c.muted)continue;
   if(c.pattern&&track.pattern)track.pattern.rows.forEach(r=>patternNotes(r,c,channel,64));
   else for(const [t,n,d] of c.notes||[])if(t>=c.offset&&t<c.offset+c.duration)note(c.start+t-c.offset,n,Math.min(d,c.duration+c.offset-t),.8,channel);
  }
 });
 if(!events.length)throw Error('No hay notas MIDI para exportar');
 events.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
 const data=[0,255,81,3,tempo>>16,tempo>>8&255,tempo&255];let cursor=0;
 for(const [at,command,n,v] of events){
  let dt=at-cursor;cursor=at;
  const delta=[dt&127];while((dt>>>=7)>0)delta.unshift(128|(dt&127));
  data.push(...delta,command,n,v);
 }
 data.push(0,255,47,0);
 const len=data.length;
 return new Blob(['MThd',new Uint8Array([0,0,0,6,0,0,0,1,ppq>>8,ppq&255]),'MTrk',new Uint8Array([len>>>24,len>>>16,len>>>8,len]),new Uint8Array(data)],{type:'audio/midi'});
}
function downloadMidi(row=null){
 try{download(midiSong(row),'mid')}catch(e){toast(e.message)}
}
async function readMidiBar(file){
 const fail=()=>{throw Error('Se necesita un MIDI de tipo 0 o 1 con notas en el primer compás')};
 if(!file||file.size>8*1024*1024||file.size<22)fail();
 const a=new DataView(await file.arrayBuffer()),ppq=a.getUint16(12);
 if(a.getUint32(0)!==0x4d546864||a.getUint16(8)>1||!ppq||ppq>=32768)fail();
 let pos=8+a.getUint32(4),end=pos;
 const byte=()=>{if(pos>=end)fail();return a.getUint8(pos++)};
 function variable(){
  let value=0;
  for(let i=0;i<4;i++){const b=byte();value=value*128+(b&127);if(b<128)return value}
  fail();
 }
 const notes=[];
 for(let k=0;k<a.getUint16(10);k++){
  if(pos+8>a.byteLength||a.getUint32(pos)!==0x4d54726b)fail();
  end=pos+8+a.getUint32(pos+4);if(end>a.byteLength)fail();pos+=8;
  let time=0,status=0;
  while(pos<end){
   time+=variable();if(time>=ppq*4)break;
   let b=byte();if(b<128){if(!status)fail();pos--;b=status}
   if(b===255||b===240||b===247){
    status=0;if(b===255)byte();
    const length=variable();pos+=length;if(pos>end)fail();continue;
   }
   if(b>=240)fail();status=b;
   const type=b&240,n=byte(),v=type===192||type===208?0:byte();if(n>127||v>127)fail();
   if(type!==144||!v)continue;
   const x=time*4/ppq,j=Math.min(15,Math.round(x));
   if(!notes[j]||notes[j][2]<v/127)notes[j]=[clamp(n,48,72),clamp(x-j,-.49,.49),v/127,false];
  }
  pos=end;
 }
 if(!notes.length)fail();return notes;
}
