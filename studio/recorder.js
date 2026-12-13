class Recorder extends AudioWorkletProcessor{
 constructor({processorOptions:{frames=2048}={}}={}){
  super();
  this.buf=new Float32Array(frames);this.n=0;
  this.port.onmessage=()=>{this.flush();this.port.postMessage(null);this.done=true};
 }
 flush(){
  if(this.n)this.port.postMessage(this.buf.slice(0,this.n));
  this.n=0;
 }
 process(inputs){
  if(this.done)return false;
  const data=inputs[0]?.[0];
  if(data)for(const sample of data){
   this.buf[this.n++]=sample;
   if(this.n===this.buf.length)this.flush();
  }
  return true;
 }
}
registerProcessor('af-recorder',Recorder);
