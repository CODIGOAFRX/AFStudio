// Ejemplo de plugin estéreo de AF Studio. Sin dependencias ni importaciones.
static mut BUFFER:[f32;256]=[0.;256];
#[no_mangle]pub extern "C" fn audio()->*mut f32{std::ptr::addr_of_mut!(BUFFER).cast()}
#[no_mangle]pub extern "C" fn process(amount:f32,_sample_rate:f32){
 let samples=unsafe{&mut *std::ptr::addr_of_mut!(BUFFER)};
 for i in 0..128{
  let side=(samples[i]-samples[i+128])*amount*0.5;
  samples[i]+=side;samples[i+128]-=side;
 }
}
