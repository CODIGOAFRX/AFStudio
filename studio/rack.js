class Rack extends AudioWorkletProcessor{
 constructor({processorOptions:{module,slots,plugins,delay}}){
  super();
  this.dsp=new WebAssembly.Instance(module).exports;
  const {memory,audio}=this.dsp;
  this.bus=new Float32Array(memory.buffer,audio(),256);
  this.left=this.bus.subarray(0,128);this.right=this.bus.subarray(128);
  this.delay=delay;this.plugins=plugins.map(m=>{
   const e=new WebAssembly.Instance(m).exports;
   return {e,data:new Float32Array(e.memory.buffer,e.audio(),256)};
  });
  this.update(slots);
  this.port.onmessage=e=>{if(e.data)this.update(e.data);else this.done=true};
 }
 update(slots){
  this.n=slots.length;
  for(let i=0;i<slots.length;i++)this.dsp.set(i,slots[i][0],slots[i][1]);
  let p=0;
  for(const [kind,value] of slots)if(kind===11)this.plugins[p++].amount=value;
 }
 process(inputs,outputs){
  if(this.done)return false;
  const input=inputs[0],out=outputs[0];
  if(out[0].length!==128){
   for(let p=0;p<out[0].length;p+=128){
    if(input.length){
     const l=input[0],r=input[1]||l;
     for(let j=0;j<128;j++){this.left[j]=l[p+j];this.right[j]=r[p+j]}
    }else this.bus.fill(0);
    this.run();
    for(let j=0;j<128;j++){out[0][p+j]=this.left[j];out[1][p+j]=this.right[j]}
   }
   return true;
  }
  if(input.length){this.left.set(input[0]);this.right.set(input[1]||input[0])}
  else this.bus.fill(0);
  this.run();
  out[0].set(this.left);out[1].set(this.right);
  return true;
 }
 run(){
  this.dsp.process(this.n,sampleRate,this.delay);
  for(let i=0;i<this.plugins.length;i++){
   const plug=this.plugins[i],amt=plug.amount;
   if(amt){plug.data.set(this.bus);plug.e.process(amt,sampleRate);this.bus.set(plug.data)}
  }
 }
}
registerProcessor('af-rack',Rack);
