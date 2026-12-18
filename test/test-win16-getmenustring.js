'use strict';
// Public Win16 USER.161 compatibility: authored NE instructions, real loader
// relocations and production menu storage. No retained run or game input.
// Win3 SDK GetMenuString: HMENU, WORD, LPSTR, signed int, WORD; 12-byte Pascal.
// https://bitsavers.trailing-edge.com/pdf/microsoft/windows_3.0/Windows_Programmers_Reference_1990.pdf#page=356
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {bootRenderHarness}=require('./render-helper');
const {modalImage}=require('./helpers/ne-modal-destroy-image');
function image(){
  const b=Buffer.from(modalImage().b),code=[],relocs=[],checks=[];
  b.fill(0,0x200,0x1c00);
  const emit=(...v)=>code.push(...v),word=v=>emit(v&255,v>>>8&255);
  const push=v=>{emit(0x68);word(v);},mem=o=>{emit(0xff,0x36);word(o);};
  const save=o=>{emit(0xa3);word(o);},api=(o,m=1)=>{emit(0x9a);relocs.push({at:code.length,o,m});word(0xffff);word(0);};
  api(151);save(0); // actual CreateMenu and its narrow HMENU
  for(const [id,off]of [[731,0x100],[732,0x140],[733,0x180]]){
    mem(0);push(0);push(id);emit(0x1e);push(off);api(411);
  }
  // Use a distinct real selector for output; labels remain in DGROUP.
  push(0);push(0);push(256);api(15,2);save(2);emit(0x8e,0xc0);
  let out=0x200;
  function get(label,id,flags,count,expected,text,off=0x20,nullable=false){
    const o=out;out+=24;checks.push({label,o,expected,text,off,count,nullable});
    emit(0x8b,0xc4);save(o+2);emit(0x8c,0xd8);save(o+6);emit(0x8c,0xd0);save(o+8);
    emit(0xbb,0x5a,0x5a,0xbe,0x6b,0x6b,0xbf,0x7c,0x7c,0xbd,0x4d,0x4d);
    // Reset distinct output bytes and adjacent canaries with guest instructions.
    emit(0x57,0x51,0x50,0xbf,0x10,0,0xb9,0x21,0,0xb0,0xa5,0xf3,0xaa,0x58,0x59,0x5f);
    mem(0);push(id);if(nullable)push(0);else mem(2);push(nullable?0:off);push(count);push(flags);api(161);save(o);
    emit(0x8b,0xc4);save(o+4);emit(0x8c,0xd8);save(o+10);emit(0x8c,0xd0);save(o+12);
    for(const [mod,delta]of [[0x1e,14],[0x36,16],[0x3e,18],[0x2e,20]]){emit(0x89,mod);word(o+delta);}emit(0x8c,0x06);word(o+22);
    // Keep a per-call copy of the output/canaries in the authored data image.
    for(let i=0;i<18;i++){emit(0x26,0xa0,0x1f+i,0,0xa2);word(o+0x400+i);}
  }
  get('command full',731,0,16,5,'Alpha');
  get('position full',1,0x400,16,4,'Beta');
  get('truncation includes NUL',731,0,4,3,'Alp');
  get('one byte capacity',731,0,1,0,'');
  get('zero capacity length only',731,0,0,5,null);
  get('NULL pointer length only',731,0,16,5,null,0,true);
  get('signed negative capacity writes nothing',731,0,0xffff,5,null);
  get('missing command',999,0,16,0,null);
  get('missing position',99,0x400,16,0,null);
  get('empty label',733,0,16,0,'');
  mem(0);api(152); // related DestroyMenu
  emit(0xc7,6,0x7e,0,0x0d,0x60,0xeb,0xfe);
  assert(code.length<0x1000);b.set(code,0x200);b.writeUInt16LE(relocs.length,0x1200);
  relocs.forEach((r,i)=>{const p=0x1202+8*i;b[p]=3;b[p+1]=1;b.writeUInt16LE(r.at,p+2);b.writeUInt16LE(r.m,p+4);b.writeUInt16LE(r.o,p+6);});
  for(const [o,s]of [[0x100,'Alpha'],[0x140,'Beta'],[0x180,'']])b.write(s+'\0',0x1800+o);
  return {b,checks};
}
async function run(){
  const module=new WebAssembly.Module(fs.readFileSync(process.env.WINE_TEST_WASM||__dirname+'/../build/wine-assembly.wasm'));
  const diagnostics=[];const f=await bootRenderHarness({fonts:'none',prebuiltModule:module,beforeInstantiate(ctx,host){const log=host.log_i32;host.log_i32=v=>{diagnostics.push(v>>>0);return log(v);};}});
  const e=f.exports,t=image();try{
    new Uint8Array(f.memory.buffer).set(t.b,e.get_staging());assert(e.load_ne(t.b.length));
    const data=e.win16_seg_base_of(3),get=o=>e.guest_read8(data+o)|(e.guest_read8(data+o+1)<<8);
    try{for(let i=0;i<100&&get(0x7e)!==0x600d;i++){e.clear_yield();e.run(500);}}
    catch(error){console.error(JSON.stringify({diagnostics,eip:e.get_eip(),error:String(error)}));throw error;}
    assert.equal(get(0x7e),0x600d,'authored NE completes');assert(get(2)>=7,'distinct output selector allocated');
    for(const c of t.checks){assert.equal(get(c.o),c.expected,c.label+' AX');assert.equal(get(c.o+2),get(c.o+4),c.label+' Pascal SP');assert.equal(get(c.o+6),get(c.o+10),c.label+' DS');assert.equal(get(c.o+8),get(c.o+12),c.label+' SS');
      assert.deepEqual([14,16,18,20].map(v=>get(c.o+v)),[0x5a5a,0x6b6b,0x7c7c,0x4d4d],c.label+' nonvolatile registers');assert.equal(get(c.o+22),get(2),c.label+' ES output selector');
      const bytes=Array.from({length:18},(_,i)=>e.guest_read8(data+c.o+0x400+i));assert.equal(bytes[0],0xa5,c.label+' left canary');
      if(c.text!==null){assert.deepEqual(bytes.slice(1,2+c.text.length),[...Buffer.from(c.text),0],c.label+' bytes');assert(bytes.slice(2+c.text.length).every(x=>x===0xa5),c.label+' right canary');}
      else assert(bytes.every(x=>x===0xa5),c.label+' no writes');
    }
    assert.deepEqual(diagnostics,[]);console.log('PASS Win16 GetMenuString: '+t.checks.length+' public ordinal cases, independent far output, exact bytes/canaries/Pascal SP/DS/SS');
  }finally{f.hostCtx.stopAudio?.();}
}
if(require.main===module)run().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
module.exports={image,run};
