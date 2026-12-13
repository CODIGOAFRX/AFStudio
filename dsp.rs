// Procesador estéreo. La memoria se reserva al crear la instancia, nunca por bloque.
const N: usize=128;
const MAX: usize=64;
const RING:usize=131072;
#[derive(Clone,Copy)]
struct Fx {kind:u32, amount:f32, z:[[f32;3];2]}
const EMPTY:Fx=Fx{kind:0,amount:0.,z:[[0.;3];2]};
struct Rack{
 audio:[[f32;N];2], slots:[Fx;MAX], ring:[[f32;RING];2],pos:usize, count:usize
}
static mut RACK:Rack=Rack{audio:[[0.;N];2],slots:[EMPTY;MAX],ring:[[0.;RING];2],pos:0,count:0};
#[no_mangle] pub extern "C" fn audio()->*mut f32{unsafe{std::ptr::addr_of_mut!(RACK.audio).cast()}}
#[no_mangle] pub extern "C" fn set(i:usize,k:u32,value:f32){
 if i>=MAX{return}
 unsafe{let f=&mut RACK.slots[i];if f.kind!=k{*f=EMPTY} f.kind=k; f.amount=value;}
}
#[no_mangle] pub extern "C" fn process(n:usize,sr:f32,delay:usize){
 let rack=unsafe{&mut *std::ptr::addr_of_mut!(RACK)};
 rack.count=n.min(MAX);
 for f in &mut rack.slots[..rack.count]{
  let a=f.amount;
  if a==0. || f.kind==0{continue}
  let alpha=|hz:f32| {let w=6.2831853*hz/sr;w/(1.+w)};
  let low=alpha(210.);let high=alpha(3800.);let hp=alpha(85.);
  let release=35./sr;
  for (ch,buf) in rack.audio.iter_mut().enumerate(){
   let s=&mut f.z[ch];
   match f.kind{
    1=>for x in buf{s[0]+=hp*(*x-s[0]);*x-=s[0]},
    2=>for x in buf{s[0]+=low*(*x-s[0]);*x+=a*s[0]},
    3=>for x in buf{s[0]+=low*(*x-s[0]);s[1]+=high*(*x-s[1]);*x+=a*(s[1]-s[0])},
    4=>for x in buf{s[1]+=high*(*x-s[1]);*x+=a*(*x-s[1])},
    5=>for x in buf{let v=*x*(1.+a*5.);*x=v/(1.+v.abs())},
    6=>for x in buf{let p=x.abs();s[0]+=(p-s[0])*if p>s[0]{0.08}else{release};
      let th=1.-a*0.94;if s[0]>th{*x*=0.2+0.8*th/s[0]}},
    7=>for x in buf{s[0]=x.abs().max(s[0]*(1.-release));s[1]+=0.02*((if s[0]>a*a*0.10{1.}else{0.})-s[1]);*x*=s[1]},
    8=>for (i,x) in buf.iter_mut().enumerate(){
     let pos=(rack.pos+i)%RING;let wet=rack.ring[ch][(pos+RING-delay.min(RING-1))%RING];
     rack.ring[ch][pos]=*x+wet*0.32;*x+=a*wet;
    },
    9=>for x in buf{let k=alpha(180.+(1.-a)*14000.);s[0]+=k*(*x-s[0]);*x=s[0]},
    10=>for x in buf{*x*=1.-a},
    _=>()
   }
  }
 }
 rack.pos=(rack.pos+N)%RING;
}
#[cfg(test)] mod tests{
 use super::*;
 #[test]fn chain(){
  unsafe{*audio()=0.25}
  set(0,5,0.);process(1,48000.,18000);assert_eq!(unsafe{*audio()},0.25);
  set(0,5,0.5);process(1,48000.,18000);assert!(unsafe{*audio()}>0.25);
  set(0,10,1.);process(1,48000.,18000);assert_eq!(unsafe{*audio()},0.);
 }
}
