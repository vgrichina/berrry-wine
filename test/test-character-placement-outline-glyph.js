'use strict';
// Authored public PE, CC0 font bytes, literal cmap expectations. No Windows
// reference or original game. All dependencies are tracked in this repository.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { MiniPe } = require('./helpers/mini-pe');
const { bootRenderHarness } = require('./render-helper');
const { createHostImports } = require('../lib/host-imports');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { systemOperation } = require('../lib/shared-heap');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const stats = { cases: 0, checks: 0, glyphFailures: [], tids: [], closed: false };
function eq(a,b,label) { stats.checks++; assert.deepEqual(a,b,label); }
const pe = new MiniPe({ imports: {
  'GDI32.dll': ['GetCharacterPlacementA','GetCharacterPlacementW',
    'CreateCompatibleDC','DeleteDC','CreateFontA','SelectObject','DeleteObject','GetCurrentObject','GetStockObject'],
  'KERNEL32.dll': ['GetCurrentThreadId','GetCurrentProcessId','SetLastError','GetLastError',
    'HeapCreate','HeapAlloc','HeapFree','HeapDestroy','HeapSize','HeapValidate'],
} });
pe.label('entry'); pe.ret(); const image=pe.build('entry');
const word = n => [n&255,n>>>8&255,n>>>16&255,n>>>24];

function fontVariants() {
  const original=fs.readFileSync(path.join(__dirname,'fixtures/ttc-ebdt/bitmap.ttf'));
  eq(sha(original),'d3592211c34594d3bb37e72c987dd05cd01f2c47210f508639ad43d4f1ebc81d','CC0 fixture identity');
  const records=new Map();
  for(let i=0;i<original.readUInt16BE(4);i++) {
    const p=12+16*i;records.set(original.toString('ascii',p,p+4),{p,off:original.readUInt32BE(p+8),len:original.readUInt32BE(p+12)});
  }
  const c=records.get('cmap'),head=records.get('head');
  // Exact independent format4 bytes: space->1, A..G->2..8,
  // U+4E46->2; the final sentinel maps to zero. Not a production lookup.
  eq(original.subarray(c.off,c.off+c.len).toString('hex'),
    '00000002000000030000001400030001000000140004003000000008000800020000002000474e46ffff0000002000414e46ffffffe1ffc1b1bc00010000000000000000','literal cmap oracle');
  eq(original.readUInt16BE(head.off+18),1000,'units per em');
  const hm=records.get('hmtx');eq(original.readUInt16BE(hm.off),600,'outline advance');
  function checksum(b) { let s=0;for(let i=0;i<b.length;i+=4)for(let k=0;k<4;k++)s=(s+(b[i+k]||0)*2**(24-8*k))>>>0;return s; }
  function finish(b) {
    b.writeUInt32BE(0,head.off+8);
    for(const {p,off,len} of records.values())b.writeUInt32BE(checksum(b.subarray(off,off+len)),p+4);
    b.writeUInt32BE((0xb1b0afba-checksum(b))>>>0,head.off+8);
    eq(checksum(b),0xb1b0afba,'valid sfnt checksum');return b;
  }
  const second=Buffer.from(original),symbol=Buffer.from(original),sub=c.off+20;
  // Independently author another cmap using the same CC0 geometry: A->3,
  // B->4, alias->3. The second face must differ from the first selected face.
  second.writeUInt16BE(0xffc2,sub+34);second.writeUInt16BE(0xb1bd,sub+36);
  // Symbol-only Microsoft record, byte A and full-WORD F041 both ->2.
  symbol.writeUInt16BE(0,c.off+14);
  for(const at of [sub+14,sub+16,sub+24,sub+26])symbol.writeUInt16BE(symbol.readUInt16BE(at)+0xf000,at);
  symbol.writeUInt16BE(0x0fe1,sub+32);symbol.writeUInt16BE(0x0fc1,sub+34);
  return [original,finish(second),finish(symbol)];
}

async function actor(module,pid,variants) {
  const contexts=[],allocations=[],blocks=[],frames=new Map();
  const f=await bootRenderHarness({prebuiltModule:module,fonts:'bitmap',
    beforeInstantiate(ctx) {ctx.sharedHeapOperation=systemOperation;contexts.push(ctx);} });
  const {exports:e,memory,hostCtx,renderer}=f;
  Object.assign(hostCtx,{instance:f.instance,wasmMemory:memory,processId:pid});
  for(const [i,name] of ['arial','times','symbol'].entries())hostCtx.vfs.files.set('c:\\windows\\fonts\\'+name+'.ttf',{data:new Uint8Array(variants[i]),attrs:0x20});
  new Uint8Array(memory.buffer).set(image,e.get_staging());assert(checkLoadPeEntry(e.load_pe(image.length)));e.set_api_log(0);e.set_process_id(pid);
  const put=(t,p,b)=>b.forEach((v,i)=>t.guest_write8(p+i,v));
  const read=(t,p,n)=>Buffer.from(Array.from({length:n},(_,i)=>t.guest_read8(p+i)));
  const authority=(p,n)=>Buffer.from(Array.from({length:n},(_,i)=>systemOperation(10,p+i,1,0,0).value));
  const alloc=n=>{const p=e.guest_alloc(n)>>>0;assert(p);allocations.push(p);return p;};
  let terminal=false;
  function api(t,name,args=[]) {
    assert(!terminal,"closed runtime");
    if(!frames.has(t))frames.set(t,[alloc(128),alloc(4096)]);
    const [pc,stack]=frames.get(t),body=[];
    for(const arg of [...args].reverse())body.push(0x68,...word(arg));
    body.push(0xff,0x15,...word(pe.iat.get(name)),0xc3);
    const code=Buffer.alloc(128,0xcc);Buffer.from(body).copy(code);put(t,pc,code);t.invalidate_code_range(pc,128);
    const frame=Buffer.alloc(4096,0xa5);frame.writeUInt32LE(0,3072);put(t,stack,frame);
    args.forEach((v,i)=>frame.writeUInt32LE(v>>>0,3072-args.length*4+i*4));frame.writeUInt32LE(pc+body.length-1,3068-args.length*4);
    const saved={ebx:0x12345678,ebp:0x3456789a,esi:0x456789ab,edi:0x56789abc};
    for(const [r,v]of Object.entries(saved))t['set_'+r](v);
    t.clear_yield();t.set_esp(stack+3072);t.set_eip(pc);
    try {for(let i=0;i<128&&t.get_eip()&&!t.get_yield_reason();i++)t.run(256);}
    catch(error) { terminal=true; throw error; }
    eq(t.get_eip(),0,'bounded public return');eq(t.get_yield_reason(),0,'synchronous');eq(t.get_esp()>>>0,stack+3076,'stdcall');
    for(const [r,v]of Object.entries(saved))eq(t['get_'+r]()>>>0,v,'nonvolatile '+r);
    eq(read(t,pc,128),code,'code preserved');
    if(name.startsWith('GetCharacterPlacement'))eq(read(t,stack,4096),frame,'entire stack guards');
    eq(t.guest_span_cursor_bytes(),0,'spans released');return t.get_eax()>>>0;
  }
  const direct=alloc(2048),input=alloc(64),fonts=[],regions=[];
  const heap=api(e,'HeapCreate',[0x04000000,4096,0]);assert(heap);
  for(let i=0;i<7;i++) {
    const p=api(e,'HeapAlloc',[heap,8,64]),q=api(e,'HeapAlloc',[heap,8,64]);assert(p);assert(q);blocks.push(p,q);regions.push(p);
    eq(q,p+64,'valid adjacent allocations');eq(api(e,'HeapSize',[heap,0,p]),64,'size');eq(api(e,'HeapValidate',[heap,0,p]),1,'live');
  }
  for(const [name,height,charset]of [['Arial',-24,0],['Times New Roman',-24,0],['Symbol',-24,2],['Arial',-12,0]]) {
    const p=alloc(64);put(e,p,Buffer.from(name+'\0'));const h=api(e,'CreateFontA',[height,0,0,0,400,0,0,0,charset,0,0,0,0,p]);assert(h);fonts.push(h);
  }
  fonts.push(api(e,'GetStockObject',[16]));assert(fonts[4]);
  const dc=api(e,'CreateCompatibleDC',[0]);assert(dc);const old=api(e,'SelectObject',[dc,fonts[0]]);assert(old);
  function thread(tid) {
    if(tid===1)return e;
    const ctx={getMemory:()=>memory.buffer,renderer,vfs:hostCtx.vfs,processId:pid,wasmMemory:memory,sharedHeapOperation:systemOperation};contexts.push(ctx);
    const imports=createHostImports(ctx);imports.host.memory=memory;
    const instance=new WebAssembly.Instance(module,imports),t=instance.exports;Object.assign(ctx,{exports:t,instance});
    t.init_thread(tid-1,e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),e.get_rsrc_rva());t.set_api_log(0);return t;
  }
  function exercise(t,w,font,codes,gids,layout='split',destination=regions,flags=0,cap=codes.length) {
    const label=JSON.stringify({pid,tid:api(t,'GetCurrentThreadId'),w,font,codes,layout,flags,cap});
    api(t,'SelectObject',[dc,fonts[font]]);eq(api(t,'GetCurrentObject',[dc,6]),fonts[font],'selected face');
    const spans=layout==='ordinary'?Array.from({length:7},(_,i)=>[direct+i*256,128]):destination.map(p=>[p,128]);
    spans.forEach(([p,n])=>put(t,p,Buffer.alloc(n,0xa7)));
    const arrays=spans.slice(0,6).map(([p])=>p+(layout==='split'?63:16)),result=spans[6][0]+(layout==='split'?31:16);
    const text=Buffer.alloc(codes.length*(w?2:1));codes.forEach((v,i)=>w?text.writeUInt16LE(v,2*i):text.writeUInt8(v,i));put(t,input,text);
    const h=Buffer.alloc(36);h.writeUInt32LE(36);arrays.forEach((p,i)=>h.writeUInt32LE(p,4+4*i));h.writeUInt32LE(cap,28);h.writeUInt32LE(0x77665544,32);put(t,result,h);
    const expected=spans.map(([p,n])=>read(t,p,n)),n=Math.min(cap,codes.length),advance=font===4?8:font===3?9:14,height=font===4?15:font===3?12:24;
    const advances=codes.slice(0,n).map(c=>font===3&&c===90?7:advance),carets=[];
    let extent=0;for(const dx of advances){carets.push(extent);extent+=dx;}
    const finalExtent=(flags&0x110000)===0x110000?1000:extent;
    const widths=[w?2:1,4,4,4,1,2],values=[codes,Array.from({length:n},(_,i)=>i),advances,carets,Array(n).fill(flags&0x80000?0xa7:1),gids];
    if(finalExtent!==extent)values[2]=values[2].map((v,i)=>v+Math.floor((1000-extent)/n)+(i<(1000-extent)%n?1:0));
    for(let j=0;j<6;j++)for(let i=0;i<n;i++) {
      const at=arrays[j]-spans[j][0]+i*widths[j],v=values[j][i];
      if(widths[j]===1)expected[j][at]=v;else if(widths[j]===2)expected[j].writeUInt16LE(v,at);else expected[j].writeUInt32LE(v,at);
    }
    expected[6].writeUInt32LE(n,result-spans[6][0]+28);expected[6].writeUInt32LE(n,result-spans[6][0]+32);
    api(t,'SetLastError',[0x76543210]);const answer=api(t,w?'GetCharacterPlacementW':'GetCharacterPlacementA',[dc,input,codes.length,1000,result,flags]);
    eq(answer,(height<<16)|finalExtent,'packed extent '+label);eq(api(t,'GetLastError'),0x76543210,'LastError');eq(read(t,input,text.length),text,'input preserved');
    for(let j=0;j<7;j++) {
      const actual=read(t,...spans[j]);
      if(j===5&&!actual.equals(expected[j])) {
        // Continue baseline controls, but isolate glyph values from canaries.
        stats.glyphFailures.push({label,actual:Array.from({length:n},(_,i)=>actual.readUInt16LE(arrays[5]-spans[5][0]+i*2)),expected:gids.slice(0,n)});
        expected[j].copy(actual,arrays[5]-spans[5][0],arrays[5]-spans[5][0],arrays[5]-spans[5][0]+2*n);
      }
      eq(actual,expected[j],'all arrays/header/guards '+j+' '+label);
    }
    stats.cases++;
  }
  function cleanup() {
    if(terminal) {contexts.forEach(ctx=>{ctx.stopAudio?.();ctx.vfs?.closeAllDiskHandles();});return;}
    api(e,'SelectObject',[dc,old]);eq(api(e,'DeleteDC',[dc]),1,'delete DC');
    for(const font of fonts.slice(0,4))eq(api(e,'DeleteObject',[font]),1,'delete font');
    for(const p of blocks.reverse())eq(api(e,'HeapFree',[heap,0,p]),1,'free shared');eq(api(e,'HeapDestroy',[heap]),1,'destroy heap');
    for(const p of allocations.reverse())eq(e.guest_free(p),1,'free ordinary');
    contexts.forEach(ctx=>{ctx.stopAudio?.();ctx.vfs?.closeAllDiskHandles();});
  }
  return {e,memory,thread,exercise,api,cleanup,regions,authority};
}

async function main() {
  const bytes=fs.readFileSync(process.argv[2]||path.join(__dirname,'../build/wine-assembly.wasm')),module=new WebAssembly.Module(bytes),variants=fontVariants();
  Object.assign(stats,{moduleSHA256:sha(bytes),fixtureSHA256:sha(image),fontSHA256:variants.map(sha)});
  const a=await actor(module,5156,variants);let b;
  try {
    for(const layout of ['ordinary','contained','split'])for(const w of [false,true]) {
      for(const font of [0,1,2,3,4]) {
        const codes=w&&font!==4?[65,font===2?0xf041:0x4e46,66,90]:[65,66,90];
        const gids=font===4?codes:codes.map(c=>c===90?0:c===66?(font===1?4:3):(font===1?3:2));
        // Stock bitmap uses character addressing, including ASCII W.
        a.exercise(a.e,w,font,codes,gids,layout);
      }
    }
    for(const flags of [0x10,0x80000,8,0x110000])a.exercise(a.e,true,0,[65,66],[2,3],'split',a.regions,flags);
    for(const cap of [0,1,5])a.exercise(a.e,false,0,[65,66],[2,3],'split',a.regions,0,cap);
    if(!process.argv.includes('--quick')) {
      b=await actor(module,5157,variants);eq(a.memory.buffer.byteLength,512*1024*1024,'A512');eq(b.memory.buffer.byteLength,512*1024*1024,'B512');assert.notEqual(a.memory.buffer,b.memory.buffer);
      for(const c of [a,b]) {
        for(let tid=1;tid<=16;tid++) {
          const t=c.thread(tid);eq(c.e.get_process_id(),c===a?5156:5157,'PID');eq(c.api(t,'GetCurrentThreadId'),tid,'actual TID');eq(c.api(t,'GetCurrentProcessId'),c===a?5156:5157,'actual process');
          c.exercise(t,!!(tid%2),tid%3,[65,66],tid%3===1?[3,4]:[2,3]);stats.tids.push([c.e.get_process_id(),tid]);
        }
        c.exercise(c.thread(16),true,1,[0x4e46,66],[3,4]);stats.rejoins=(stats.rejoins||0)+1;
      }
      const owner=sha(new Uint8Array(a.memory.buffer));
      for(const w of [false,true])b.exercise(b.thread(16),w,1,[65,66],[3,4],'split',a.regions);
      eq(sha(new Uint8Array(a.memory.buffer)),owner,'cross-process owner private memory unchanged');stats.crossProcess=2;
    }
  } finally {b?.cleanup();a.cleanup();stats.closed=true;}
  eq(stats.glyphFailures,[],'glyph indices must match authored cmap');
}
main().then(()=>console.log(JSON.stringify(stats))).catch(error=>{console.error(error.stack);console.log(JSON.stringify(stats));process.exitCode=1;});
