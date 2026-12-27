'use strict';
// Authored NE fixture using the real loader and public USER imports.
// Checks declared storage, exact WORD width, shared LONG state and lifetime.
// No original game code, private runtime exports or window-state patches.
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const {createHash}=require('node:crypto');
const root=path.resolve(__dirname,'..');
const {modalImage}=require(path.join(root,'test/helpers/ne-modal-destroy-image'));
const hash=b=>createHash('sha256').update(b).digest('hex');
function image(){
  const b=Buffer.from(modalImage().b);b.fill(0,0x200,0x1800);b.fill(0,0x1800,0x1c00);
  const code=[],relocs=[],refs=[],labels={},checks=[];
  const emit=(...a)=>code.push(...a),word=v=>emit(v&255,v>>>8&255);
  const push=v=>{emit(0x68);word(v);};
  const mem=o=>{emit(0xff,0x36);word(o);};
  const ptr=o=>{emit(0x1e);push(o);};
  const store=(o,v)=>{emit(0xc7,6);word(o);word(v);};
  const save=o=>{emit(0xa3);word(o);};
  const api=ordinal=>{emit(0x9a);relocs.push({at:code.length,ordinal});word(0xffff);word(0);};
  store(0x102,0);refs.push({at:code.length-2,name:'proc'});
  emit(0x8c,0x0e);word(0x104); // actual CS for WNDCLASS.lpfnWndProc
  store(0x108,48);store(0x116,0x180);emit(0x8c,0x1e);word(0x118);
  ptr(0x100);api(57);save(2);
  const create=result=>{
    ptr(0x180);ptr(0x180);push(0);push(0);
    for(const n of [10,10,80,40,0,0,0,0,0])push(n);
    api(41);save(result);
  };
  emit(0x8b,0xc4);save(0x20);
  create(0);create(4);
  let out=0x200;
  const op=(handle,index,value,long=false,expected=null,label='')=>{
    mem(handle);push(index);
    if(value!==null){if(long)push(value>>>16);push(value&65535);}
    api(long?(value===null?135:136):(value===null?133:134));
    save(out);
    if(long){emit(0x89,0x16);word(out+2);}
    if(expected!==null)checks.push({offset:out,long,expected:expected>>>0,label});
    out+=4;
  };
  op(0,6,0xbeef);op(0,4,1);op(0,6,null,false,0xbeef,'word write leaves adjacent word intact');
  op(0,2,0x1357);op(0,0,0x2468);op(0,2,null,false,0x1357,'word zero does not overwrite word two');
  op(0,44,0xffff);op(0,44,null,false,0xffff,'48-byte class retains no-notice sentinel at44');
  op(0,46,0xbbbb);op(0,46,null,false,0xbbbb,'last valid WORD is readable');
  op(0,44,null,false,0xffff,'last WORD write leaves notice sentinel intact');
  op(0,40,0x1234abcd,true);op(0,40,null,false,0xabcd,'WORD reads low half of extended LONG');
  op(0,42,null,false,0x1234,'WORD reads high half of extended LONG');
  op(4,44,0x5555);op(0,44,null,false,0xffff,'second window has independent storage');
  op(4,44,null,false,0x5555,'second window retains own sentinel');
  op(0,47,0xcccc,false,0,'out-of-range WORD refuses partial write');
  op(0,46,null,false,0xbbbb,'rejected WORD leaves valid tail intact');
  op(0,48,null,false,0,'past-end WORD read returns zero');
  op(0,46,0xdeadbeef,true,0,'out-of-range LONG refuses partial write');
  op(0,46,null,false,0xbbbb,'rejected LONG leaves valid tail intact');
  op(0,40,null,true,0x1234abcd,'LONG and WORD share extra storage');
  mem(0);api(53);save(0x24);create(6);
  op(6,44,null,false,0,'new window starts with zero extra bytes');
  op(4,44,null,false,0x5555,'destruction does not clear other window');
  emit(0x8b,0xc4);save(0x22);store(0x7e,0x600d);emit(0xeb,0xfe);
  labels.proc=code.length;
  // WM_NCCREATE succeeds; all other ordinary messages return zero.
  emit(0x55,0x8b,0xec,0x33,0xc0,0x81,0x7e,12,0x81,0,0x75,1,0x40,0x33,0xd2,0x5d,0xca,10,0);
  for(const r of refs){code[r.at]=labels[r.name]&255;code[r.at+1]=labels[r.name]>>>8;}
  assert(code.length<0x1000);assert(out<0x400);
  b.set(code,0x200);b.write('WordExtraFixture\0',0x1980);
  b.writeUInt16LE(relocs.length,0x1200);
  relocs.forEach((r,i)=>{const p=0x1202+i*8;b[p]=3;b[p+1]=1;b.writeUInt16LE(r.at,p+2);b.writeUInt16LE(1,p+4);b.writeUInt16LE(r.ordinal,p+6);});
  assert(0x1202+relocs.length*8<0x1800);
  return {b,checks,relocs,codeBytes:code.length};
}
async function run(moduleFile){
  assert(moduleFile,'explicit module file required');
  const {bootRenderHarness}=require(path.join(root,'test/render-helper'));
  const bytes=fs.readFileSync(moduleFile),fixture=image();
  const h=await bootRenderHarness({prebuiltModule:new WebAssembly.Module(bytes),fonts:'none',width:100,height:80});
  try{
    const e=h.exports;new Uint8Array(h.memory.buffer).set(fixture.b,e.get_staging());
    assert(e.load_ne(fixture.b.length));
    const data=e.win16_seg_base(2),read=o=>e.guest_read8(data+o)|e.guest_read8(data+o+1)<<8;
    for(let n=0;n<100&&read(0x7e)!==0x600d;n++){e.clear_yield();e.run(10000);}
    assert.equal(read(0x7e),0x600d,'authored fixture reaches bounded rendezvous');
    assert(read(0)&&read(2)&&read(4)&&read(6),'public registration and window creation succeed');
    assert.equal(read(0x20),read(0x22),'public calls balance Pascal stack');
    const results=fixture.checks.map(c=>({...c,actual:c.long?(read(c.offset)|(read(c.offset+2)<<16))>>>0:read(c.offset)}));
    const failed=results.filter(c=>c.actual!==c.expected);
    const result={pass:failed.length===0,moduleFile,moduleSha256:hash(bytes),fixtureSha256:hash(fixture.b),results};
    console.log(JSON.stringify(result,null,2));
    assert.equal(failed.length,0,'public window extra-byte API contracts');
    return result;
  }finally{h.hostCtx.stopAudio?.();}
}
if(require.main===module){
  const p=process.argv.indexOf('--module');
  if(p<0) run(process.env.WINE_TEST_WASM||'build/wine-assembly.wasm').catch(e=>{console.error(e);process.exitCode=1;});
  else run(process.argv[p+1]).catch(e=>{console.error(e);process.exitCode=1;});
}
module.exports={image,run};
