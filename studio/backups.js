'use strict';
let lastBackupRev=-1,lastBackup=Date.now(),backingUp=false,archive;
function backupDB(){
 if(!archive)archive=new Promise((resolve,reject)=>{
  const req=indexedDB.open('AF-recovery',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('projects',{keyPath:'id',autoIncrement:true});
  req.onsuccess=()=>resolve(req.result);
  req.onerror=()=>reject(req.error);
 });
 return archive;
}
async function snapshots(){
 const db=await backupDB();
 return new Promise((resolve,reject)=>{
  const rows=[],tx=db.transaction('projects'),req=tx.objectStore('projects').openCursor(null,'prev');
  req.onsuccess=()=>{const cursor=req.result;if(cursor){rows.push(cursor.value);cursor.continue()}};
  tx.oncomplete=()=>resolve(rows);
  tx.onabort=()=>reject(tx.error);
 });
}
async function backupNow(limit=prefs.copies){
 if(backingUp||recording||busy||playing||dragging)return false;
 backingUp=true;
 try{
  const at=rev,entry={name:song.name,time:Date.now(),data:pack(song)},db=await backupDB();
  await new Promise((resolve,reject)=>{
   const tx=db.transaction('projects','readwrite'),store=tx.objectStore('projects');
   store.add(entry);
   const request=store.getAllKeys();
   request.onsuccess=()=>{for(const key of request.result.slice(0,-limit))store.delete(key)};
   tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);
  });
  lastBackupRev=at;return true;
 }finally{lastBackup=Date.now();backingUp=false}
}
async function recover(index){
 if(!available())return;
 try{
  const row=(await snapshots())[index];
  if(!row)return toast('No hay copia en esa posición');
  if(!await confirmReplace())return;
  halt(true);busy=true;
  try{replaceProject(await unpack(row.data));mark();toast('Recuperado · '+row.name)}finally{busy=false}
 }catch{toast('No se pudo recuperar el proyecto')}
}
async function showBackups(){
 const host=$('backups');if(!host)return;
 try{
  const list=await snapshots();
  host.replaceChildren();
  if(!list.length)host.textContent='Todavía no hay copias en este equipo.';
  for(const [i,row] of list.entries()){
   const button=document.createElement('button');button.type='button';
   button.textContent='Alt+'+((i+1)%10)+'   ·   '+row.name+'   ·   '+new Date(row.time).toLocaleString('es-ES')+'   ·   '+(row.data.size/1048576).toFixed(1)+' MB';
   button.onclick=()=>{$('dialog').close('cancel');$('dialog').addEventListener('close',()=>setTimeout(()=>recover(i),10),{once:true})};
   host.append(button);
  }
 }catch{host.textContent='El almacenamiento local no está disponible.'}
}
setInterval(()=>{
 if(!prefs.autoSave||!dirty||lastBackupRev===rev||$('dialog').open||Date.now()-lastBackup<prefs.autoSave*60000)return;
 backupNow().catch(()=>toast('Error de copia local. Guarda el proyecto con Ctrl+S.'));
},10000);
if(prefs.startup==='blank')$('new').click();

