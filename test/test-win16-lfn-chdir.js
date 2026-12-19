'use strict';
// Public authored NE calls: guest Win98 filesystem compatibility only.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {modalImage}=require('./helpers/ne-modal-destroy-image');
const {bootRenderHarness}=require('./render-helper');
function image(far,row={}){
 const {b}=modalImage();b.fill(0,0x200);const c=[],emit=(...v)=>c.push(...v),word=v=>emit(v&255,v>>>8&255);
 const mov=(r,v)=>{emit(0x66,0xb8+r);word(v);word(v>>>16);};
 const snap=off=>{for(let r=0;r<8;r++){emit(0x66,0x89,0x06|r<<3);word(off+r*4);}emit(0x9c,0x8f,0x06);word(off+32);for(let r=0;r<4;r++){emit(0x8c,0x06|r<<3);word(off+34+r*2);}};
 for(const [r,v]of [[0,0xabcd0000|(row.op??0x713b)],[1,0x11220001],[2,0x33440000|(row.input??0xff8)],[3,0x55660042],[5,0x77880100],[6,0x99aa0300],[7,0xbbcc0104]])mov(r,v);
 emit(0x68);word(0xcd7);emit(0x9d);snap(0x100);let relocation;
 if(far){emit(0x9a);relocation=c.length;word(0xffff);word(0);}else emit(0xcd,0x21);
 snap(0x140);
 // Observe the changed cwd through the ordinary relative DOS open/read API.
 emit(0xb8);word(0x3d00);emit(0xba);word(0x400);emit(0xcd,0x21,0xa3);word(0x180);emit(0x72);const branch=c.length;emit(0);
 emit(0x89,0xc3,0xb8);word(0x3f00);emit(0xb9);word(4);emit(0xba);word(0x410);emit(0xcd,0x21,0xa3);word(0x182);emit(0xb8);word(0x3e00);emit(0xcd,0x21);c[branch]=c.length-branch-1;
 emit(0xb8);word(0x4300);emit(0xba);word(0x400);emit(0xcd,0x21,0x89,0x0e);word(0x184);
 emit(0xc7,0x06);word(0xf0);word(0x600d);emit(0xeb,0xfe);
 b.set(c,0x200);b.writeUInt16LE(far?1:0,0x1200);if(far){b[0x1202]=3;b[0x1203]=1;b.writeUInt16LE(relocation,0x1204);b.writeUInt16LE(2,0x1206);b.writeUInt16LE(102,0x1208);}return {b,relocation,length:c.length};
}
async function main(wasm=fs.readFileSync(process.env.WINE_TEST_WASM||'build/wine-assembly.wasm')){
 const {exports:e,memory,hostCtx:{vfs}}=await bootRenderHarness({prebuiltModule:new WebAssembly.Module(wasm),fonts:'none'});
 const first=image(true),put=(p,b)=>b.forEach((v,i)=>e.guest_write8(p+i,v)),bytes=(p,n)=>Buffer.from(Array.from({length:n},(_,i)=>e.guest_read8(p+i)));
 new Uint8Array(memory.buffer).set(first.b,e.get_staging());assert(e.load_ne(first.b.length));const code=e.win16_seg_base_of(1),data=e.win16_seg_base_of(3),cs=e.win16_sreg(1),ds=e.win16_sreg(3),sp=e.get_esp(),farCall=bytes(code+first.relocation,4);
 const hostCwd=process.cwd();let count=0;
 for(const [p,value]of [['C:\\','ROOT'],['C:\\Long Directory','LONG'],['C:\\Long Directory\\Child Folder','KIDS'],['R:\\Mounted Folder','READ']]){vfs.createDirectory(p);vfs.files.set(vfs._resolvePath(p+'\\marker.dat'),{data:Buffer.from(value),attrs:0x20});}
 vfs.driveTypes=new Map([['r',5]]);vfs.dirs.add('r:\\');vfs.setDriveReadOnly('r');vfs.files.set('c:\\collision',{data:Buffer.from('KEEP'),attrs:0x20});
 function call(far,row={}){
  const f=image(far,row);if(far)farCall.copy(f.b,0x200+f.relocation);put(code,f.b.subarray(0x200,0x200+f.length));e.win16_set_sreg(1,cs);e.win16_set_sreg(3,ds);e.win16_set_sreg(0,cs);e.set_eip(code);e.set_esp(sp);e.clear_yield();
  put(data+0xf0,Buffer.alloc(2));put(data+0x100,Buffer.alloc(0x90));put(data+0x400,Buffer.from('marker.dat\0'));put(data+0x410,Buffer.alloc(4,0xa5));const source=Buffer.from((row.path??'C:\\Long Directory')+'\0');put(data+(row.input??0xff8),source);
  const cwd=vfs.cwd,files=[...vfs.files].map(([p,f])=>[p,Buffer.from(f.data),f.attrs]),dirs=[...vfs.dirs];let trapped;
  try{for(let i=0;i<10&&bytes(data+0xf0,2).readUInt16LE()!==0x600d;i++){e.clear_yield();e.run(1000);}}catch(error){trapped=error;}
  const label=(far?'DOS3Call ':'INT21 ')+JSON.stringify(row);count++;
  if(row.trap){assert(trapped instanceof WebAssembly.RuntimeError,label);assert.equal(vfs.cwd,cwd);return;}
  if(trapped)throw trapped;assert.equal(bytes(data+0xf0,2).readUInt16LE(),0x600d,label);const pre=bytes(data+0x100,42),post=bytes(data+0x140,42);
  assert.equal(post.readUInt16LE(),row.error||0,label+' AX');assert.equal(post.readUInt16LE(32),(pre.readUInt16LE(32)&~1)|(row.error?1:0),label+' flags');assert.deepEqual(post.subarray(2,32),pre.subarray(2,32),label+' registers/stack');assert.deepEqual(post.subarray(34),pre.subarray(34),label+' segments');
  assert.equal(vfs.cwd,row.error?cwd:row.cwd,label+' real cwd');assert.equal(bytes(data+0x182,2).readUInt16LE(),4,label+' relative read length');assert.equal(bytes(data+0x410,4).toString(),row.value||'LONG',label+' relative bytes');assert.equal(bytes(data+0x184,2).readUInt16LE(),0x20,label+' relative attrs');assert.deepEqual([...vfs.files].map(([p,f])=>[p,Buffer.from(f.data),f.attrs]),files);assert.deepEqual([...vfs.dirs],dirs);assert.deepEqual(bytes(data+(row.input??0xff8),source.length),source);assert.equal(process.cwd(),hostCwd);
 }
 for(const far of [false,true])for(const op of [0x713b,0x3b00]){
  vfs.setCurrentDirectory('C:\\');call(far,{op,cwd:'c:\\long directory\\'});
  call(far,{op,path:'child folder',cwd:'c:\\long directory\\child folder\\',value:'KIDS'});
  call(far,{op,path:'..',cwd:'c:\\long directory\\'});call(far,{op,path:'.',cwd:'c:\\long directory\\'});
  call(far,{op,path:'\\',cwd:'c:\\',value:'ROOT'});call(far,{op,path:'..',cwd:'c:\\',value:'ROOT'});
  call(far,{op,path:'c:/LONG directory/',cwd:'c:\\long directory\\'});call(far,{op,path:'C:',cwd:'c:\\long directory\\'});
  for(const path of ['', 'C:\\missing','C:\\missing\\child','C:\\collision','C:\\collision\\child','Q:\\absent','C:\\bad*','C:\\bad?','C:\\'+'x'.repeat(256)])call(far,{op,path,error:3});
  call(far,{op,path:'D:\\No Media',error:21});call(far,{op,path:'R:\\Mounted Folder',trap:true});call(far,{op,input:0xffff,trap:true});call(far,{op,path:'\\\\server\\share',trap:true});
 }
 console.log('PASS '+count+' authored public LFN/legacy chdir calls, relative reads and attributes');
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});module.exports={main};
