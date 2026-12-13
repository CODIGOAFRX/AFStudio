// Ejecuta el mismo process() y los mismos módulos de la sesión, sin dispositivo.
const fs=require('node:fs'),vm=require('node:vm');
let Rack;
const sampleRate=48000,frames=128,budget=1000*frames/sampleRate;
const compile=path=>new WebAssembly.Module(fs.readFileSync(path));
const core=compile('studio/dsp.wasm'),plugin=compile('AFStudio/Amplitud.wasm');
vm.runInNewContext(fs.readFileSync('studio/rack.js','utf8'),{
 registerProcessor:(name,cls)=>Rack=cls,AudioWorkletProcessor:class{port={}},sampleRate,WebAssembly,Float32Array
});
function run(tracks,count,externals){
 const slots=Array.from({length:count},(_,j)=>[j<count-externals?[5,6,7,9,2,3,4][j%7]:11,.2]);
 const plugins=Array(externals).fill(plugin);
 const racks=Array.from({length:tracks},()=>new Rack({processorOptions:{module:core,plugins,slots,delay:18000}}));
 const a=Float32Array.from({length:frames},(_,j)=>Math.sin(j*.14)*.45);
 const input=[[a,a]],output=[[new Float32Array(frames),new Float32Array(frames)]];
 const times=[];
 for(let b=-300;b<3000;b++){
  const start=performance.now();
  for(let i=0;i<racks.length;i++)racks[i].process(input,output);
  const elapsed=performance.now()-start;
  if(b>=0)times.push(elapsed);
 }
 times.sort((a,b)=>a-b);
 console.log(JSON.stringify({tracks,slots:count,external:externals,total:tracks*count,blocks:times.length,budget_ms:+budget.toFixed(3),median_ms:+times[1500].toFixed(3),p99_ms:+times[2970].toFixed(3),max_ms:+times.at(-1).toFixed(3),over_budget:times.filter(x=>x>budget).length}));
}
for(const n of [8,16,32,64])run(n,8,1);
run(32,8,8);
