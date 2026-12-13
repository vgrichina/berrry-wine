'use strict';
// Counted input and the complete 36-byte placement header; authored PE only. No Windows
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
const option = n => process.argv.find(s=>s.startsWith('--'+n+'='))?.split('=')[1];
const stats = { cases: 0, checks: 0, tids: [], closed: false };

function eq(a,b,label) { stats.checks++; assert.deepEqual(a,b,label); }
const pe = new MiniPe({ imports: {
  'GDI32.dll': ['GetCharacterPlacementA','GetCharacterPlacementW',
    'CreateCompatibleDC','DeleteDC','CreateFontA','SelectObject','DeleteObject','GetCurrentObject','GetStockObject'],
  'KERNEL32.dll': ['GetCurrentThreadId','GetCurrentProcessId','SetLastError','GetLastError',
    'HeapCreate','HeapAlloc','HeapFree','HeapDestroy','HeapSize','HeapValidate','VirtualAlloc','VirtualFree','VirtualProtect'],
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
  const contexts=[],allocations=[],blocks=[],frames=new Map(),maps=[];
  let readOnly=null, rejectAt=null;const reads=[];
  function instrument(ctx,host) {
    ctx.sharedHeapOperation=(...a)=>{
      if(a[0]===10) {reads.push([a[1]>>>0,a[2]]);if(a[1]>>>0===rejectAt)throw Object.assign(Error('input byte refusal'),{code:'ESHAREDHEAP_ACCESS'});}
      if(a[0]===11&&readOnly&&a[1]>>>0>=readOnly[0]&&a[1]>>>0<readOnly[1])throw Error('write to read-only input');
      return systemOperation(...a);
    };contexts.push(ctx);
  }
  const f=await bootRenderHarness({prebuiltModule:module,fonts:'bitmap',
    beforeInstantiate(ctx,host) {instrument(ctx,host);} });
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
    catch(error) { terminal=true; stats.errorReads=reads.slice(-40); throw error; }
    eq(t.get_eip(),0,'bounded public return');eq(t.get_yield_reason(),0,'synchronous');eq(t.get_esp()>>>0,stack+3076,'stdcall');
    for(const [r,v]of Object.entries(saved))eq(t['get_'+r]()>>>0,v,'nonvolatile '+r);
    eq(read(t,pc,128),code,'code preserved');
    if(name.startsWith('GetCharacterPlacement'))eq(read(t,stack,4096),frame,'entire stack guards');
    eq(t.guest_span_cursor_bytes(),0,'spans released');return t.get_eax()>>>0;
  }
  const direct=alloc(8192),input=alloc(131072),fonts=[],regions=[];
  const heap=api(e,'HeapCreate',[0x04000000,4096,0]);assert(heap);
  for(let i=0;i<9;i++) {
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
    const ctx={getMemory:()=>memory.buffer,renderer,vfs:hostCtx.vfs,processId:pid,wasmMemory:memory,sharedHeapOperation:hostCtx.sharedHeapOperation};contexts.push(ctx);
    const imports=createHostImports(ctx);imports.host.memory=memory;
    const instance=new WebAssembly.Instance(module,imports),t=instance.exports;Object.assign(ctx,{exports:t,instance});
    t.init_thread(tid-1,e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),e.get_rsrc_rva());t.set_api_log(0);return t;
  }
  // Literal cmap expectations are pinned above; nothing queries production
  // glyph lookup to construct an expected result. Distinct second face and
  // high-WORD aliases distinguish code identity from real glyph indexes.
  function exercise(t,w,o={}) {
    const source=o.source??input,result=o.result??direct+256,codes=o.codes??(w?[65,0x4e46,66]:[65,66,67]);
    const count=o.count??codes.length,cap=o.cap??codes.length,size=o.size??36,font=o.font??0;
    const arrays=Array.from({length:6},(_,j)=>direct+512+j*128),widths=[w?2:1,4,4,4,1,2];
    const spans=[[direct,8192],[input,131072],...regions.map(p=>[p,128]),...(o.spans||[])];
    stats.current={pid,tid:api(t,'GetCurrentThreadId'),w,o};
    api(t,'SelectObject',[dc,fonts[font]]);
    spans.forEach(([p,n])=>put(t,p,Buffer.alloc(n,0xa7)));
    const text=Buffer.alloc(codes.length*(w?2:1));codes.forEach((v,i)=>w?text.writeUInt16LE(v,2*i):text.writeUInt8(v,i));
    if(source)put(t,source,text);
    if(o.alias)arrays[0]=source;
    const h=Buffer.alloc(36);h.writeUInt32LE(size);arrays.forEach((p,i)=>h.writeUInt32LE(o.mask===0?0:p,4+4*i));h.writeUInt32LE(cap>>>0,28);h.writeUInt32LE(0x77665544,32);
    if(result)put(t,result,h);
    const expected=spans.map(([p,n])=>read(t,p,n));
    function expect(p,b){for(let i=0;i<b.length;i++){const j=spans.findIndex(([s,n])=>p+i>=s&&p+i<s+n);assert(j>=0);expected[j][p+i-spans[j][0]]=b[i];}}
    const admitted=result&&count>=0&&count<=65536&&(!count||source),valid=admitted&&size>=36;
    const n=valid?Math.min(count,cap>>>0):0;
    if(valid&&o.mask!==0)for(let j=0;j<6;j++) {
      const out=Buffer.alloc(n*widths[j]);
      for(let i=0;i<n;i++) {
        const glyph=font===4?codes[i]:codes[i]===66?(font===1?4:3):codes[i]===67?(font===1?5:4):(font===1?3:2);
        const v=[codes[i],i,font===4?8:14,i*(font===4?8:14),1,glyph][j];
        if(widths[j]===1)out[i]=v;else if(widths[j]===2)out.writeUInt16LE(v,i*2);else out.writeUInt32LE(v,i*4);
      } expect(arrays[j],out);
    }
    if(admitted&&(valid||!w)) {const scalars=Buffer.alloc(8);scalars.writeUInt32LE(valid?n:cap>>>0);scalars.writeUInt32LE(valid?n:0x77665544,4);expect(result+28,scalars);}
    // Input is read-only for this operation. Shared authority writes to it
    // throw; VirtualProtect below independently covers ordinary sparse input.
    readOnly=o.alias||!source?null:[source,source+text.length];
    api(t,'SetLastError',[0x76543210]);reads.length=0;
    let answer;try {answer=api(t,w?'GetCharacterPlacementW':'GetCharacterPlacementA',[dc,source,count,1000,result,0]);}finally{readOnly=null;}
    eq(answer,valid?((font===4?15:24)<<16|n*(font===4?8:14)):0,'packed result');
    eq(api(t,'GetLastError'),0x76543210,'LastError');
    spans.forEach(([p,n],j)=>eq(read(t,p,n),expected[j],'all input/header/output/canary bytes '+j));
    stats.cases++;
  }
  function matrix(t=e,small=false,destination=regions) {
    for(const w of [false,true]) {
      exercise(t,w,{source:destination[7]+16,result:destination[8]+16});
      // All 35 internal header boundaries, including every byte of cbSize,
      // every optional pointer, capacity and nMaxFit; then both outer edges.
      for(const cut of small?[1,6,29]:Array.from({length:37},(_,i)=>i))
        exercise(t,w,{source:destination[7]+63,result:destination[8]+64-cut,font:1});
      for(const cut of small?[1]:[0,1,2,3,4,5,6])
        exercise(t,w,{source:destination[7]+64-cut,result:destination[8]+61});
      if(w&&!small)for(const cut of [1,5])exercise(t,w,{codes:[0x4e46,66,0x4e46],source:destination[7]+64-cut,result:destination[8]+63});
    }
  }
  function controls() {
    for(const w of [false,true]) {
      exercise(e,w);exercise(e,w,{font:4});
      for(const o of [{cap:0},{cap:1},{cap:5},{cap:0xffffffff},{count:0,source:0},
        {source:0},{count:-1},{count:65537},{count:0x40000000},{count:-2147483648},
        {result:0},{size:35,mask:0},{size:0,mask:0},{size:40},{size:65536},{size:0xffffffff},{count:65536,cap:0,mask:0}])exercise(e,w,o);
      exercise(e,w,{alias:true,source:regions[7]+63,result:regions[8]+61});
      // Header and input alias: source is cbSize's zero high byte. W reads a
      // WCHAR zero; A reads byte zero. Both stage before output publication.
      const p=regions[8]+61;exercise(e,w,{codes:[0],source:p+2,result:p,cap:1,mask:0,alias:true});
      exercise(e,w,{count:0,source:0,result:regions[8]+63});
      exercise(e,w,{count:0,codes:[],source:regions[8]+128,result:regions[8]+35});
      for(const count of [-1,65537,0x40000000,-2147483648]) {
        eq(api(e,w?'GetCharacterPlacementW':'GetCharacterPlacementA',[dc,regions[8]+128,count,1000,regions[8]+128,0]),0,'invalid count before pointer/size access');stats.cases++;
      }
    }
    exercise(e,true,{codes:[],count:1,source:regions[8]+128,size:35,mask:0});
  }
  function sparse() {
    for(const p of [0x30000000,0x30800000,0x30010000,0x31000000,0x31800000,0x31010000]) {eq(api(e,'VirtualAlloc',[p,65536,0x3000,4]),p,'sparse mapping');maps.push(p);}
    assert.notEqual(e.guest_to_wasm(maps[2])>>>0,(e.guest_to_wasm(maps[0])>>>0)+65536);
    const decoy=read(e,maps[1],65536);
    for(const w of [false,true])for(const cut of [1,2,3,5])
      exercise(e,w,{source:0x30010000-cut,result:regions[8]+63,spans:[[0x3000ffc0,128]]});
    for(const w of [false,true])for(const cut of [1,2,3,5,17,29,31,35])
      exercise(e,w,{source:regions[7]+63,result:0x30010000-cut,spans:[[0x3000ffc0,128]]});
    for(const w of [false,true])for(const cut of [1,3,5,29,35])
      exercise(e,w,{source:0x3000ffff,result:0x31010000-cut,spans:[[0x3000ffc0,128],[0x3100ffc0,128]]});
    // Protect both sparse input pages for the duration of a call; exercise
    // seeds them first via the public host writer, which enforces stores.
    const p=0x3000ffff,oldProtect=direct+8000;
    for(const w of [false,true]) {
      put(e,p,Buffer.from('ABC',w?'utf16le':'latin1'));
      const h=Buffer.alloc(36);h.writeUInt32LE(36);h.writeUInt32LE(3,28);put(e,direct+256,h);
      for(const page of [maps[0],maps[2]])eq(api(e,'VirtualProtect',[page,65536,2,oldProtect]),1,'read-only sparse allocation');
      eq(api(e,w?'GetCharacterPlacementW':'GetCharacterPlacementA',[dc,p,3,1000,direct+256,0]),24<<16|42,'read-only input return');
      eq(read(e,p,w?6:3),Buffer.from('ABC',w?'utf16le':'latin1'),'read-only bytes intact');
      for(const page of [maps[0],maps[2]])eq(api(e,'VirtualProtect',[page,65536,4,oldProtect]),1,'restore protection');stats.cases++;
    }
    eq(read(e,maps[1],65536),decoy,'discontinuous physical decoy preserved');
  }
  function fault(w,kind,prefix) {
    const tail=regions[8]+128,source=kind==='tail'?tail-prefix:regions[7]+63;
    const result=direct+256,h=Buffer.alloc(36);h.writeUInt32LE(36);h.writeUInt32LE(direct+512,4);h.writeUInt32LE(3,28);h.writeUInt32LE(0x77665544,32);
    put(e,result,h);put(e,direct+512,Buffer.alloc(128,0xa7));
    put(e,source,Buffer.from('ABC',w?'utf16le':'latin1').subarray(0,kind==='tail'?prefix:6));
    const t=thread(16);eq(api(t,'GetCurrentThreadId'),16,'terminal actual TID');
    const hp=e.guest_to_wasm(result)>>>0,op=e.guest_to_wasm(direct+512)>>>0;
    const beforeHeader=Buffer.from(new Uint8Array(memory.buffer,hp,36)),beforeOut=Buffer.from(new Uint8Array(memory.buffer,op,128));
    const authorityBefore=authority(source,kind==='tail'?prefix:w?6:3);
    rejectAt=kind==='inject'?source+prefix:null;reads.length=0;
    let error;try {api(t,w?'GetCharacterPlacementW':'GetCharacterPlacementA',[dc,source,3,1000,result,0]);}catch(e){error=e;}
    assert(terminal&&error,'input fault must be terminal');eq(error.code,'ESHAREDHEAP_ACCESS','input authority refusal');
    // Only host-side memory/authority inspection follows the trap. No guest
    // cleanup, getters or span queries are permitted on a terminal instance.
    eq(Buffer.from(new Uint8Array(memory.buffer,hp,36)),beforeHeader,'header unpublished');
    eq(Buffer.from(new Uint8Array(memory.buffer,op,128)),beforeOut,'outputs unpublished');
    eq(authority(source,authorityBefore.length),authorityBefore,'input prefix intact');
    eq(reads.filter(([p])=>p>=source&&p<=source+prefix),
      Array.from({length:prefix+1},(_,i)=>[source+i,1]),'finite counted input read prefix');
    stats.inputReads=reads;stats.terminal=true;stats.cases++;
  }
  function cleanup() {
    if(!terminal) {
      api(e,'SelectObject',[dc,old]);eq(api(e,'DeleteDC',[dc]),1,'delete DC');
      for(const font of fonts.slice(0,4))eq(api(e,'DeleteObject',[font]),1,'delete font');
      for(const p of maps)eq(api(e,'VirtualFree',[p,0,0x8000]),1,'free sparse');
      for(const p of blocks.reverse())eq(api(e,'HeapFree',[heap,0,p]),1,'free shared');eq(api(e,'HeapDestroy',[heap]),1,'destroy heap');
      for(const p of allocations.reverse())eq(e.guest_free(p),1,'free ordinary');
    }
    contexts.forEach(ctx=>{ctx.stopAudio?.();ctx.vfs?.closeAllDiskHandles();});
  }
  return {e,memory,thread,api,exercise,matrix,controls,sparse,fault,cleanup,regions};
}
async function main() {
  const file=process.argv.slice(2).find(a=>!a.startsWith('--'))||path.join(__dirname,'../build/wine-assembly.wasm');
  const bytes=fs.readFileSync(file),module=new WebAssembly.Module(bytes),variants=fontVariants();
  Object.assign(stats,{moduleSHA256:sha(bytes),fixtureSHA256:sha(image),fontSHA256:variants.map(sha)});
  const a=await actor(module,5196,variants);let b;
  try {
    const mode=option('mode');
    if(mode==='ansi') {
      for(let cut=0;cut<=36;cut++)a.exercise(a.e,false,{source:a.regions[7]+63,result:a.regions[8]+64-cut,font:1});
      for(const cut of [0,1,2,3])a.exercise(a.e,false,{source:a.regions[7]+64-cut});
    }
    else if(mode==='probe')a.exercise(a.e,option('wide')!=='0',{source:a.regions[7]+64-(+(option('input')||0)),result:a.regions[8]+64-(+(option('header')||0))});
    else if(mode==='fault')a.fault(option('wide')!=='0',option('fault')||'tail',+(option('prefix')||1));
    else {
      a.controls();a.matrix();a.sparse();
      if(!process.argv.includes('--quick')) {
        b=await actor(module,5197,variants);eq(a.memory.buffer.byteLength,512*1024*1024,'A512');eq(b.memory.buffer.byteLength,512*1024*1024,'B512');assert.notEqual(a.memory.buffer,b.memory.buffer);stats.processMemories=2;
        for(const c of [a,b]) {
          for(let tid=1;tid<=16;tid++) {const t=c.thread(tid);eq(c.api(t,'GetCurrentThreadId'),tid,'actual TID');eq(c.api(t,'GetCurrentProcessId'),c===a?5196:5197,'actual process');
            c.exercise(t,!!(tid%2),{source:c.regions[7]+63,result:c.regions[8]+64-((tid*7)%35+1),font:1});stats.tids.push([c===a?5196:5197,tid]);}
          const t=c.thread(16);c.matrix(t,true);stats.rejoins=(stats.rejoins||0)+1;
        }
        const owner=sha(new Uint8Array(a.memory.buffer));
        for(const w of [false,true])b.exercise(b.thread(16),w,{source:a.regions[7]+63,result:a.regions[8]+63,font:1,spans:a.regions.map(p=>[p,128])});
        eq(sha(new Uint8Array(a.memory.buffer)),owner,'cross-process owner private memory intact');stats.crossProcess=2;
      }
    }
  } finally {b?.cleanup();a.cleanup();stats.closed=true;}
}
async function suite() {
  if(option('mode')||process.argv.includes('--quick'))return main();
  const {spawnSync}=require('node:child_process');
  const file=process.argv.slice(2).find(a=>!a.startsWith('--'))||path.join(__dirname,'../build/wine-assembly.wasm');
  const modes=[['--mode=matrix']];
  for(const w of [0,1])for(const kind of ['tail','inject'])for(const prefix of w?[1,3,5]:[1,2])
    modes.push(['--mode=fault','--wide='+w,'--fault='+kind,'--prefix='+prefix]);
  for(const args of modes) {
    const r=spawnSync(process.execPath,[__filename,file,...args],{stdio:'inherit',timeout:90000});
    eq(r.error,undefined,'finite fresh process');eq(r.signal,null,'normal process closure');eq(r.status,0,args.join(' '));
  }
  stats.freshProcesses=modes.length;stats.closed=true;
}
if(require.main===module)suite().then(()=>console.log(JSON.stringify(stats))).catch(error=>{console.error(error.stack);console.log(JSON.stringify(stats));process.exitCode=1;});
