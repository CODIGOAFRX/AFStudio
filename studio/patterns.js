'use strict';
const kit=['Kick','Deep Kick','Sub Kick','Snare','Rim','Clap','Hat','Open Hat','Shaker','Bass','Sub','Acid','Piano','Keys','Pad','Lead','Pluck','Bell'];
function drumRow(sound,steps=[],vol=.65){
 return {sound,name:kit[sound],mute:false,pan:0,vol,steps:Array.from({length:16},(_,i)=>steps.includes(i)?60:0)};
}
function patternData(bpm,demo=false){
 const rows=[drumRow(0,[0,7,10,14],.87),drumRow(5,[4,12],.4),drumRow(6,[0,2,4,6,8,10,12,14],.48),drumRow(3,[4,12],.8),drumRow(7,[15],.29),drumRow(8,[3,5,7,11,13],.22)];
 if(!demo)for(let r of rows)r.steps.fill(0);
 else rows.push(drumRow(4),drumRow(2),drumRow(16));
 return {bpm,rows};
}
function renderBeat(pat){
 const step=15/pat.bpm;
 const out=new AudioBuffer({numberOfChannels:2,length:Math.round(64*step*rate),sampleRate:rate});
 for(let r of pat.rows){
  if(r.mute)continue;
  for(let ch=0;ch<2;ch++){
   const data=out.getChannelData(ch),gain=r.vol*Math.sqrt(1+(ch?1:-1)*r.pan);
   for(let j=0;j<64;j++){
    const note=r.steps[j%16];if(!note||r.quiet?.[j%16])continue;
    const a=synth(r.sound,note,.88*step),at=Math.max(0,Math.round((j+(r.timing?.[j%16]||0))*step*rate));
    for(let i=0;i<a.length&&i+at<data.length;i++)data[i+at]+=a[i]*gain*(r.gain?.[j%16]??1);
   }
  }
 }
 return storeBuffer(out);
}
function rebuildPattern(t){
 const id=renderBeat(t.pattern);
 const parts=t.clips.filter(c=>c.pattern);
 if(!parts.length)t.clips.push({...region(id,0,t.name),pattern:true});
 for(const c of parts)c.id=id;
}
function drawNotes(g,w,h,t,c){
 const lines=[];
 if(c.pattern&&t.pattern){
  const step=15/t.pattern.bpm;
  t.pattern.rows.forEach((r,k)=>{
   if(!r.mute)for(let i=0;i<64;i++)if(r.steps[i%16]&&!r.quiet?.[i%16])lines.push([(i+(r.timing?.[i%16]||0))*step,60-k,.7*step]);
  });
 }else lines.push(...c.notes);
 const high=Math.max(...lines.map(n=>n[1])),low=Math.min(...lines.map(n=>n[1]));
 for(let [at,n,len] of lines){
  const x=(at-c.offset)*w/c.duration,y=h*(.12+.74*(high-n)/Math.max(1,high-low));
  g.fillRect(x,y,Math.max(1,len*w/c.duration-1),Math.max(1.6,h*.06));
 }
}
