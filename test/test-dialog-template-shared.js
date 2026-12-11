'use strict';
// Real USER32 indirect dialog calls with authority-owned DLGTEMPLATE bytes.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { MiniPe } = require('./helpers/mini-pe');
const { bootRenderHarness } = require('./render-helper');
const { checkLoadPeEntry } = require('../lib/process-boot');

function template(ex) {
  const parts = [], word = x => { const b=Buffer.alloc(2); b.writeUInt16LE(x); parts.push(b); },
    dword = x => { const b=Buffer.alloc(4); b.writeUInt32LE(x>>>0); parts.push(b); },
    text = s => parts.push(Buffer.from(s+'\0','utf16le'));
  if(ex) { word(1); word(65535); dword(0); dword(0); dword(0x90c80040); }
  else { dword(0x90c80040); dword(0); }
  word(1); word(5); word(7); word(140); word(90);
  word(0); word(0); text('Authority dialog'); word(8);
  if(ex) { word(400); word(0); } // weight, italic/charset
  text('MS Sans Serif');
  while(Buffer.concat(parts).length%4) parts.push(Buffer.from([0]));
  if(ex) { dword(0x1111); dword(0); dword(0x50010000); }
  else { dword(0x50010000); dword(0); }
  word(10); word(12); word(60); word(16); if(ex)dword(42);else word(42);
  word(65535); word(0x80); text('Original button'); word(0);
  return Buffer.concat(parts);
}
async function main() {
  const h=await bootRenderHarness({ fonts:'none',
    prebuiltModule:new WebAssembly.Module(fs.readFileSync(process.argv[2]||'build/wine-assembly.wasm')),
    beforeInstantiate:ctx=>{ctx.sharedHeapOperation=require('../lib/shared-heap').systemOperation;},
  });
  const {exports:e,memory}=h;
  const p=new MiniPe({imports:{'KERNEL32.dll':['HeapCreate','HeapAlloc','HeapFree','HeapDestroy'],
    'USER32.dll':['CreateDialogIndirectParamA','CreateDialogIndirectParamW','GetDlgItem','GetWindowTextW','DestroyWindow']}});
  for(const name of ['heap','shared','input','hwnd','child','result'])p.data(name,4);
  p.data('text',128);
  p.label('entry');p.push(0);p.push(4096);p.push(0x04000000);p.callImport('HeapCreate');p.storeEax('heap');
  p.push(8192);p.push(8);p.pushMem('heap');p.callImport('HeapAlloc');p.storeEax('shared');p.ret();
  for(const suffix of ['A','W']){
    p.label('create'+suffix);p.push(0x12345678);p.pushLabel('proc');p.push(0);p.pushMem('input');p.push(0x400000);
    p.callImport('CreateDialogIndirectParam'+suffix);p.storeEax('hwnd');p.ret();
  }
  p.label('inspect');p.push(42);p.pushMem('hwnd');p.callImport('GetDlgItem');p.storeEax('child');
  p.push(64);p.pushData('text');p.pushMem('child');p.callImport('GetWindowTextW');p.storeEax('result');p.ret();
  p.label('destroy');p.pushMem('hwnd');p.callImport('DestroyWindow');p.ret();
  p.label('proc');p.movEax(0);p.ret(16);
  p.label('cleanup');p.pushMem('shared');p.push(0);p.pushMem('heap');p.callImport('HeapFree');
  p.pushMem('heap');p.callImport('HeapDestroy');p.ret();
  const pe=p.build('entry'),base=0x401000+((p.dataCursor+15)&~15);
  new Uint8Array(memory.buffer).set(pe,e.get_staging());checkLoadPeEntry(e.load_pe(pe.length));e.set_api_log(0);
  const get=(a,n)=>Buffer.from(Array.from({length:n},(_,i)=>e.guest_read8(a+i)));
  const put=(a,b)=>b.forEach((v,i)=>e.guest_write8(a+i,v));
  const run=name=>{const stack=0x740f000;e.set_esp(stack);e.guest_write32(stack,0);e.clear_yield();e.set_eip(base+p.labels.get(name));
    for(let i=0;i<256&&e.get_eip();i++)e.run(1000);
    assert.equal(e.get_eip(),0,name+' returned');assert.equal(e.get_esp()>>>0,stack+4,name+' stack');};
  let shared,linear;
  try{
    run('entry');shared=e.guest_read32(p.addr('shared'))>>>0;
    assert(shared>=0x80000000&&shared<0x81000000);
    linear=e.guest_alloc(8192)>>>0;assert(linear);
    for(const ex of [false,true])for(const suffix of ['A','W'])for(const dest of [linear,shared]){
      const b=template(ex),guard=Buffer.alloc(b.length+16,0x6d);b.copy(guard,8);put(dest,guard);
      e.guest_write32(p.addr('input'),dest+8);run('create'+suffix);
      assert(e.guest_read32(p.addr('hwnd')),'dialog created');run('inspect');
      assert(e.guest_read32(p.addr('child')),'declared button ID');
      assert.equal(e.guest_read32(p.addr('result')),15);
      assert.equal(get(p.addr('text'),32).toString('utf16le'),'Original button\0');
      assert.deepEqual(get(dest,guard.length),guard,'caller template/guards unchanged');
      assert.equal(e.guest_span_cursor_bytes(),0);run('destroy');assert.equal(e.get_eax(),1);
    }
    assert.throws(()=>e.guest_to_wasm(shared),/ESHAREDHEAP_LINEAR_ACCESS/);
    console.log('PASS 8 public indirect dialog cases: standard/extended A/W shared/private, real child/text, const guards');
  }finally{if(shared)run('cleanup');if(linear)e.guest_free(linear);if(h.hostCtx.stopAudio)h.hostCtx.stopAudio();}
}
main().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
