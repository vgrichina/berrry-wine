'use strict';
// Authored public DOS calls for Win98 guest filesystem compatibility.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {modalImage}=require('./helpers/ne-modal-destroy-image');
const {bootRenderHarness}=require('./render-helper');
function image(far,row={}){
  const {b}=modalImage();b.fill(0,0x200);const c=[],emit=(...v)=>c.push(...v),word=v=>emit(v&255,v>>>8&255);
  const mov=(r,v)=>{emit(0x66,0xb8+r);word(v);word(v>>>16);};
  const snap=off=>{for(let r=0;r<8;r++){emit(0x66,0x89,0x06|r<<3);word(off+r*4);}emit(0x9c,0x8f,0x06);word(off+32);for(let r=0;r<4;r++){emit(0x8c,0x06|r<<3);word(off+34+r*2);}};
  for(const [r,v]of [[0,0xabcd716c],[1,0x11220000|(row.attrs||0)],[2,0x33440000|(row.action??0x12)],[3,0x55660000|(row.mode??0x42)],[5,0x77880100],[6,0x99aa0000|(row.input??0xff8)],[7,0xbbcc0104]])mov(r,v);
  emit(0x68);word(0xcd7);emit(0x9d);snap(0x100);let relocation;
  if(far){emit(0x9a);relocation=c.length;word(0xffff);word(0);}else emit(0xcd,0x21);
  snap(0x140);emit(0x72);const branch=c.length;emit(0);
  if(!row.hold){
    emit(0x89,0xc3,0xb8);word(0x4000);emit(0xb9);word(4);emit(0xba);word(0x400);emit(0xcd,0x21,0xa3);word(0x180);
    emit(0xb8);word(0x4200);emit(0x31,0xc9,0x31,0xd2,0xcd,0x21);
    emit(0xb8);word(0x3f00);emit(0xb9);word(4);emit(0xba);word(0x410);emit(0xcd,0x21,0xa3);word(0x182);
    emit(0xb8);word(0x3e00);emit(0xcd,0x21);
  }
  c[branch]=c.length-branch-1;
  emit(0xb8);word(0x5900);emit(0xcd,0x21,0xa3);word(0x184);
  emit(0xc7,0x06);word(0xf0);word(0x600d);emit(0xeb,0xfe);
  b.set(c,0x200);b.writeUInt16LE(far?1:0,0x1200);
  if(far){b[0x1202]=3;b[0x1203]=1;b.writeUInt16LE(relocation,0x1204);b.writeUInt16LE(2,0x1206);b.writeUInt16LE(102,0x1208);}
  return {b,relocation,length:c.length};
}
async function main(wasm=fs.readFileSync(process.env.WINE_TEST_WASM||'build/wine-assembly.wasm')){
  const {exports:e,memory,hostCtx:{vfs}}=await bootRenderHarness({prebuiltModule:new WebAssembly.Module(wasm),fonts:'none'});
  const first=image(true),put=(p,b)=>b.forEach((v,i)=>e.guest_write8(p+i,v)),bytes=(p,n)=>Buffer.from(Array.from({length:n},(_,i)=>e.guest_read8(p+i)));
  new Uint8Array(memory.buffer).set(first.b,e.get_staging());assert(e.load_ne(first.b.length));
  const code=e.win16_seg_base_of(1),data=e.win16_seg_base_of(3),cs=e.win16_sreg(1),ds=e.win16_sreg(3),sp=e.get_esp(),farCall=bytes(code+first.relocation,4);
  vfs.createDirectory('C:\\Long Directory');vfs.files.set('c:\\decoy.dat',{data:Uint8Array.of(9),attrs:0x20});let count=0;
  vfs.driveTypes=new Map([['r',5]]);vfs.dirs.add('r:\\');vfs.setDriveReadOnly('r');
  const active=()=>[...vfs.handles.values()].filter(r=>!r.closed).length;
  function call(far,row={}){
    const f=image(far,row);if(far)farCall.copy(f.b,0x200+f.relocation);put(code,f.b.subarray(0x200,0x200+f.length));
    e.win16_set_sreg(1,cs);e.win16_set_sreg(3,ds);e.win16_set_sreg(0,cs);e.set_eip(code);e.set_esp(sp);e.clear_yield();
    put(data+0xf0,Buffer.alloc(2));put(data+0x100,Buffer.alloc(0x90));put(data+0x400,Buffer.from('WXYZ'));put(data+0x410,Buffer.alloc(4,0xa5));
    const source=Buffer.from((row.path??'C:\\Long Directory\\payload.bin')+'\0');put(data+(row.input??0xff8),source);put(data+0x12,Buffer.from('C:\\decoy.dat\0'));
    const handles=active(),beforeFiles=[...vfs.files].map(([p,f])=>[p,Buffer.from(f.data),f.attrs]),beforeDirs=[...vfs.dirs];let trapped;
    try{for(let i=0;i<10&&bytes(data+0xf0,2).readUInt16LE()!==0x600d;i++){e.clear_yield();e.run(1000);}}catch(error){trapped=error;}
    const label=(far?'DOS3Call ':'INT21 ')+JSON.stringify(row);count++;
    if(row.trap){assert(trapped instanceof WebAssembly.RuntimeError,label);assert.equal(active(),handles);assert.deepEqual([...vfs.files].map(([p,f])=>[p,Buffer.from(f.data),f.attrs]),beforeFiles);return;}
    if(trapped)throw trapped;assert.equal(bytes(data+0xf0,2).readUInt16LE(),0x600d,label);
    const pre=bytes(data+0x100,42),post=bytes(data+0x140,42),ax=post.readUInt16LE();
    assert.equal(post.readUInt16LE(32),(pre.readUInt16LE(32)&~1)|(row.error?1:0),label+' flags');
    assert.deepEqual(post.subarray(2,4),pre.subarray(2,4),label+' high AX');assert.deepEqual(post.subarray(6,32),pre.subarray(6,32),label+' registers/stack');assert.deepEqual(post.subarray(34),pre.subarray(34),label+' segments');
    if(row.error){assert.equal(ax,row.error,label+' error');assert.equal(bytes(data+0x184,2).readUInt16LE(),row.error,label+' AH59');assert.equal(post.readUInt16LE(4),pre.readUInt16LE(4));assert.deepEqual([...vfs.files].map(([p,f])=>[p,Buffer.from(f.data),f.attrs]),beforeFiles);assert.deepEqual([...vfs.dirs],beforeDirs);}
    else{assert(ax>=5&&ax<256,label+' mapped handle');assert.equal(post.readUInt16LE(4),row.replaced?3:2,label+' action');if(!row.hold){assert.equal(bytes(data+0x180,2).readUInt16LE(),4,label+' write');assert.equal(bytes(data+0x182,2).readUInt16LE(),4,label+' read');assert.equal(bytes(data+0x410,4).toString(),'WXYZ',label+' readback');assert.equal(Buffer.from(vfs.files.get(vfs._resolvePath(row.path??'C:\\Long Directory\\payload.bin')).data).toString(),'WXYZ',label+' actual bytes/truncation');}}
    assert.equal(active(),handles+(row.hold&&!row.error?1:0),label+' lifetime');assert.deepEqual(bytes(data+(row.input??0xff8),source.length),source,label+' input preserved');assert.deepEqual(Buffer.from(vfs.files.get('c:\\decoy.dat').data),Buffer.from([9]));return ax;
  }
  for(const far of [false,true]){
    vfs.files.delete('c:\\long directory\\payload.bin');call(far);call(far,{replaced:true});
    for(const attrs of [1,2,4,0x21]){vfs.files.set('c:\\long directory\\payload.bin',{data:Buffer.from('DO NOT TRUNCATE'),attrs});call(far,{error:5});}vfs.files.delete('c:\\long directory\\payload.bin');
    for(const path of ['C:\\absent\\payload.bin','Q:\\payload.bin','C:\\bad*'])call(far,{path,error:3});
    call(far,{path:'C:\\Long Directory',error:5});
    call(far,{path:'D:\\No Media',error:21});call(far,{path:'R:\\Read Only',error:19});
    call(far,{path:'C:\\'+'x'.repeat(256),error:3});
    for(const row of [{mode:0x41},{mode:0x442},{action:0x11},{attrs:1}])call(far,{...row,trap:true});
    call(far,{input:0xffff,trap:true});
  }
  // Exhaust the real reusable DOS map using public calls; no fixture handles.
  const held=[];for(let i=0;i<251;i++)held.push(call(true,{hold:true,replaced:i>0}));
  vfs.files.get('c:\\long directory\\payload.bin').data=Buffer.from('KEEP');
  call(true,{error:4,replaced:true});assert.equal(Buffer.from(vfs.files.get('c:\\long directory\\payload.bin').data).toString(),'KEEP');
  // Closing the actual backing handles is harness teardown; guest close was
  // exercised above on every read/write route.
  for(const h of vfs.handles.keys())vfs.closeHandle(h);
  console.log('PASS '+count+' authored public LFN create/replace calls');
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});module.exports={main};
