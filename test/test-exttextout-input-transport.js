'use strict';
// Authored public Win98 GDI compatibility only. CC0 raster geometry below;
// retained CC0 sfnt has a literal rectangle at 20ppem, not a helper oracle.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { MiniPe } = require('./helpers/mini-pe');
const { bootRenderHarness } = require('./render-helper');
const { createHostImports } = require('../lib/host-imports');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { systemOperation } = require('../lib/shared-heap');
const stats = { cases: 0, calls: 0, transportComparisons: 0, tids: [], rejoins: 0, crossAuthority: 0 };
const eq = (a, b, label) => assert.deepEqual(a, b, label);
const hash = b => crypto.createHash('sha256').update(b).digest('hex');
const rows = [0x18, 0x24, 0x42, 0x7e, 0x42, 0x42, 0x42, 0];
function raster() {
  const b = Buffer.alloc(143);
  b.writeUInt16LE(0x200); b.writeUInt32LE(b.length, 2);
  for (const [p, v] of [[74,8],[83,400],[88,8],[91,8],[93,8],[118,8],[120,126],[124,134]]) b.writeUInt16LE(v,p);
  b[95] = b[96] = 65; b.writeUInt32LE(134,105); b.set(rows,126); b.write('Fixedsys\0',134);
  return b;
}
const font = fs.readFileSync(path.join(__dirname, 'fixtures/ttc-ebdt/bitmap.ttf'));
eq(hash(font), 'd3592211c34594d3bb37e72c987dd05cd01f2c47210f508639ad43d4f1ebc81d', 'CC0 font prerequisite');
const pe = new MiniPe({ imports: {
  'GDI32.dll': ['CreateCompatibleDC','DeleteDC','CreateDIBSection','CreateFontA','SelectObject','DeleteObject','SetBkMode','SetBkColor','SetTextColor','GetCurrentObject','GetTextFaceA','GetTextMetricsA','ExtTextOutA','ExtTextOutW'],
  'KERNEL32.dll': ['HeapCreate','HeapAlloc','HeapFree','HeapDestroy','HeapSize','HeapValidate','VirtualAlloc','VirtualFree','GetCurrentThreadId','GetCurrentProcessId','SetLastError','GetLastError'],
} });
pe.label('entry'); pe.ret(); const image = pe.build('entry');
const word = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24];
const WIDTH = 48, HEIGHT = 32, SIZE = WIDTH * HEIGHT * 4;
const CANARY = 0x7b395173, INK = 0x00123456, BACK = 0x00654321;
const authority = (p,n) => Buffer.from(Array.from({length:n}, (_,i) => systemOperation(10,p+i,1,0,0).value));

// Whole-target literal geometry includes empty pixels, clipping, opaque fill,
// spacing origins and all canaries. BI_RGB glyph alpha is unspecified.
function literal({ scalable=false, count=3, flags=0, spacing='none', rect=[6,5,28,21] }={}) {
  const b = Buffer.alloc(SIZE), ink = new Set();
  for (let i=0;i<WIDTH*HEIGHT;i++) b.writeUInt32LE(CANARY,i*4);
  if (flags & 2) for(let y=rect[1];y<rect[3];y++) for(let x=rect[0];x<rect[2];x++)
    if(x>=0&&x<WIDTH&&y>=0&&y<HEIGHT) b.writeUInt32LE(BACK,(y*WIDTH+x)*4);
  let ox=3, oy=3;
  for(let i=0;i<count;i++) {
    if(ox>=WIDTH)break; // all authored advances are positive
    for(let y=0;y<(scalable?14:8);y++) for(let x=0;x<(scalable?6:8);x++) {
      const xx=ox+x+(scalable?2:0), yy=oy+y+(scalable?2:0);
      if(!scalable && !(rows[y] & (128>>x))) continue;
      if(xx<0||xx>=WIDTH||yy<0||yy>=HEIGHT) continue;
      if((flags&4) && !(xx>=rect[0]&&xx<rect[2]&&yy>=rect[1]&&yy<rect[3])) continue;
      const at=(yy*WIDTH+xx)*4; b.writeUInt32LE(INK,at); ink.add(at+3);
    }
    ox += spacing==='none' ? (scalable?12:8) : [11,14,9][i%3];
    if(spacing==='pdy') oy += [2,-1,3][i%3];
  }
  return { b, ink };
}
async function actor(module,pid) {
  const contexts=[], allocs=[], maps=[], blocks=[], frames=new Map();
  let terminal=false, active=false, deny=null, trace=[], protectedSpans=[], faultInputs=[];
  function service(...a) {
    const address=a[1]>>>0;
    if(active && [10,11,12].includes(a[0])) {
      trace.push([a[0],address,a[2]]);
      if(a[0]===11 && protectedSpans.some(([p,n]) => address<p+n && address+a[2]>p)) throw Error('INPUT write attempted');
      if(deny && a[0]===10 && address<=deny && address+a[2]>deny)
        throw Object.assign(Error('authored denied authority'),{code:'ESHAREDHEAP_ACCESS'});
    }
    return systemOperation(...a);
  }
  const f=await bootRenderHarness({prebuiltModule:module,fonts:'none',width:1,height:1,beforeInstantiate(ctx){ctx.sharedHeapOperation=service;}});
  const {exports:e,memory,hostCtx,renderer}=f; contexts.push(hostCtx);
  Object.assign(hostCtx,{instance:f.instance,wasmMemory:memory,processId:pid});
  for(const [name,b] of [['fixedsys.fon',raster()],['arial.ttf',font]]) hostCtx.vfs.files.set('c:\\windows\\fonts\\'+name,{data:new Uint8Array(b),attrs:0x20});
  new Uint8Array(memory.buffer).set(image,e.get_staging()); assert(checkLoadPeEntry(e.load_pe(image.length))); e.set_api_log(0); e.set_process_id(pid);
  const put=(t,p,b) => b.forEach((v,i)=>t.guest_write8(p+i,v));
  function inspect(p,n) {
    if(p>=0x80000000&&p<0x81000000) return authority(p,n);
    const b=Buffer.alloc(n);
    for(let i=0;i<n;) {const k=Math.min(n-i,4096-((p+i)&4095)); b.set(new Uint8Array(memory.buffer,e.guest_to_wasm(p+i)>>>0,k),i);i+=k;}
    return b;
  }
  const alloc=n=>{const p=e.guest_alloc(n)>>>0;assert(p);allocs.push(p);return p;};
  function api(t,name,args=[]) {
    assert(!terminal,'no exports after failed guest');
    if(!frames.has(t)) frames.set(t,[alloc(128),alloc(4096)]);
    const [pc,sp]=frames.get(t),body=[];
    for(const a of [...args].reverse()) body.push(0x68,...word(a));
    body.push(0xff,0x15,...word(pe.iat.get(name)),0xc3);
    const code=Buffer.alloc(128,0xcc); Buffer.from(body).copy(code); put(t,pc,code); t.invalidate_code_range(pc,128);
    const stack=Buffer.alloc(4096,0xa5);stack.writeUInt32LE(0,3072);put(t,sp,stack);
    args.forEach((v,i)=>stack.writeUInt32LE(v>>>0,3072-4*args.length+4*i)); stack.writeUInt32LE(pc+body.length-1,3068-4*args.length);
    const saved={ebx:0x12345678,ebp:0x3456789a,esi:0x456789ab,edi:0x56789abc};for(const [r,v]of Object.entries(saved))t['set_'+r](v);
    t.clear_yield(); t.set_esp(sp+3072);t.set_eip(pc);
    try {for(let i=0;i<128&&t.get_eip()&&!t.get_yield_reason();i++)t.run(256);} catch(error){terminal=true;throw error;}
    const returned=t.get_eip(),yielded=t.get_yield_reason();
    if(returned||yielded)terminal=true;
    eq(returned,0,'bounded public return');eq(yielded,0,'synchronous');eq(t.get_esp()>>>0,sp+3076,'stdcall');
    for(const [r,v]of Object.entries(saved))eq(t['get_'+r]()>>>0,v,'nonvolatile '+r);
    if(name.startsWith('ExtTextOut')) {eq(inspect(sp,4096),stack,'entire stack');eq(inspect(pc,128),code,'call code');}
    eq(t.guest_span_cursor_bytes(),0,'released span');eq(t.guest_span_overflow_count(),0,'bounded span');stats.calls++;return t.get_eax()>>>0;
  }
  const direct=[alloc(256),alloc(256),alloc(256)];
  const heap=api(e,'HeapCreate',[0x04000000,4096,0]);assert(heap);
  const grants=[];
  for(let i=0;i<3;i++) {
    const p=api(e,'HeapAlloc',[heap,8,128]),q=api(e,'HeapAlloc',[heap,8,128]);assert(p&&q);blocks.push(p,q);grants.push(p);
    eq(q,p+128,'actual adjacent allocations');eq(api(e,'HeapSize',[heap,0,p]),128,'grant size');eq(api(e,'HeapValidate',[heap,0,q]),1,'live grant');
  }
  // Three nonaffine runs, each with a separate interleaved backing allocation.
  const sparse=[];
  for(let i=0;i<3;i++) {
    const base=0x30000000+i*0x01000000;
    for(const p of [base,base+0x800000,base+65536]) {eq(api(e,'VirtualAlloc',[p,65536,0x3000,4]),p,'sparse allocation');maps.push(p);}
    assert.notEqual(e.guest_to_wasm(base+65536)>>>0,(e.guest_to_wasm(base)>>>0)+65536);
    sparse.push(base+65536-128);
  }
  const affine=[];
  for(let i=0;i<3;i++) {const p=0x38000000+i*0x01000000;eq(api(e,'VirtualAlloc',[p,65536,0x3000,4]),p,'affine sparse');maps.push(p);affine.push(p+4096-128);}
  const str=s=>{const p=alloc(64);put(e,p,Buffer.from(s+'\0'));return p;};
  const fonts=[['Fixedsys',8],['Arial',-20]].map(([s,h])=>api(e,'CreateFontA',[h,0,0,0,400,0,0,0,0,0,0,0,0,str(s)]));fonts.forEach(h=>assert(h));
  const dc=api(e,'CreateCompatibleDC',[0]),bmi=alloc(40),out=alloc(4);assert(dc);
  const info=Buffer.alloc(40);info.writeUInt32LE(40);info.writeInt32LE(WIDTH,4);info.writeInt32LE(-HEIGHT,8);info.writeUInt16LE(1,12);info.writeUInt16LE(32,14);put(e,bmi,info);
  const bitmap=api(e,'CreateDIBSection',[dc,bmi,0,out,0,0]);assert(bitmap);
  const oldBitmap=api(e,'SelectObject',[dc,bitmap]),oldFont=api(e,'SelectObject',[dc,fonts[0]]);
  const bits=e.guest_read32(out)>>>0,physical=e.guest_to_wasm(bits)>>>0;
  const pixels=new Uint8Array(memory.buffer,physical,SIZE);
  api(e,'SetBkMode',[dc,1]);api(e,'SetTextColor',[dc,0x00563412]);api(e,'SetBkColor',[dc,0x00214365]);
  function thread(tid) {
    if(tid===1)return e;
    const ctx={getMemory:()=>memory.buffer,renderer,vfs:hostCtx.vfs,processId:pid,wasmMemory:memory,sharedHeapOperation:service};contexts.push(ctx);
    const imports=createHostImports(ctx);imports.host.memory=memory;const instance=new WebAssembly.Instance(module,imports),t=instance.exports;Object.assign(ctx,{exports:t,instance});
    t.init_thread(tid-1,e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),e.get_rsrc_rva());t.set_api_log(0);return t;
  }
  function query(t=e,options={}) {
    const {w=false,index=false,scalable=index,spacing='none',flags=0,count=3,layout='direct',field='all',cut=1,alias=false,foreign=null,nullText=false,nullDx=false,unusedRect=false}=options;
    const label=JSON.stringify({pid,...options});
    const areas=layout==='shared'?(foreign||grants):layout==='nonaffine'?sparse:layout==='sparse'?affine:direct;
    const spans=areas.map(p=>[p,256]);
    // Include all local backing decoys, even when only one input is transported.
    const all=[...new Map([...direct,...grants,...sparse,...affine,...areas].map(p=>[p,[p,256]])).values()];
    all.forEach(([p,n],i)=>put(t,p,Buffer.alloc(n,0xa0+i)));
    const ptr=direct.map(p=>p+17);
    for(let i=0;i<3;i++)if(field==='all'||field===['text','dx','rect'][i])ptr[i]=areas[i]+(layout==='direct'?17:128-cut);
    if(alias) {ptr[1]=ptr[0];ptr[2]=ptr[0];}
    // The literal cmap maps both U+0041 and U+4E46 to the same rectangle.
    // A nonzero high WCHAR byte makes accidental ANSI transport observable.
    const text=Buffer.alloc(index||w?6:3);for(let i=0;i<3;i++)if(index||w)text.writeUInt16LE(index?2:w&&scalable&&i===1?0x4e46:65,i*2);else text[i]=65;
    const dx=Buffer.alloc(spacing==='pdy'?24:12);[11,14,9].forEach((v,i)=>{dx.writeInt32LE(v,i*(spacing==='pdy'?8:4));if(spacing==='pdy')dx.writeInt32LE([2,-1,3][i],i*8+4);});
    const rc=Buffer.alloc(16);[6,5,28,21].forEach((v,i)=>rc.writeInt32LE(v,i*4));
    put(t,ptr[0],text);if(spacing!=='none')put(t,ptr[1],dx);if(flags&6)put(t,ptr[2],rc);
    // Legal alias case uses a shared byte string/RECT/dx view. Expectations
    // are decoded from authored overlapping bytes, then checked geometrically.
    let expectedOptions={scalable,count:count>=0&&count<=65536&&!nullText?count:0,flags,spacing:nullDx?'none':spacing};
    if(alias) {
      // One glyph index (=2) overlays left=2 and dx[0]=2; top=5 etc.
      assert(index&&count===1&&spacing==='long'&&(flags&6));
      const overlap=Buffer.alloc(16);[2,5,28,21].forEach((v,i)=>overlap.writeInt32LE(v,i*4));put(t,ptr[0],overlap);
      expectedOptions.rect=[2,5,28,21];
    }
    const saved=all.map(([p,n])=>inspect(p,n));
    // Capture physical views before execution, so a trapped scope can be
    // checked without translating through any export afterward.
    faultInputs=all.map(([p,n],i)=>({p,n,before:saved[i],view:p>=0x80000000&&p<0x81000000?null:
      Array.from({length:2},(_,j)=>new Uint8Array(memory.buffer,e.guest_to_wasm(p+j*128)>>>0,128))}));
    api(t,'SelectObject',[dc,fonts[scalable?1:0]]);eq(api(t,'GetCurrentObject',[dc,6]),fonts[scalable?1:0],'selected font');
    const expected=literal(expectedOptions),before=literal({count:0}).b;
    pixels.set(before);const pre=Buffer.from(new Uint8Array(memory.buffer,physical-16,16)),post=Buffer.from(new Uint8Array(memory.buffer,physical+SIZE,16));
    api(t,'SetLastError',[0x76543210]);
    protectedSpans=all;trace=[];active=true;
    let result;
    try {result=api(t,'ExtTextOut'+(w?'W':'A'),[dc,3,3,flags|(index?16:0)|(spacing==='pdy'?0x2000:0),unusedRect?0x800fffff:ptr[2],nullText?0:ptr[0],count,nullDx||spacing==='none'?0:ptr[1]]);}finally{active=false;}
    eq(result,count<0||count>65536||(nullText&&count>0)?0:1,'BOOL '+label);
    eq(api(t,'GetLastError'),0x76543210,'LastError');
    const actual=Buffer.from(pixels);
    for(const p of expected.ink) actual[p]=expected.b[p];
    eq(actual,expected.b,'literal whole DIB '+label);
    eq(Buffer.from(new Uint8Array(memory.buffer,physical-16,16)),pre,'target prefix');eq(Buffer.from(new Uint8Array(memory.buffer,physical+SIZE,16)),post,'target suffix');
    all.forEach(([p,n],i)=>eq(inspect(p,n),saved[i],'immutable input+guards+decoys '+i+' '+label));
    const wanted=[];
    for(const [p,n]of [[nullText?0:ptr[0],count>0&&count<=65536?text.length:0],[ptr[1],!nullDx&&spacing!=='none'&&count>0&&count<=65536?count*(spacing==='pdy'?8:4):0],[ptr[2],flags&6?16:0]])
      for(let i=0;i<n;i++)if(p+i>=0x80000000&&p+i<0x81000000)wanted.push([10,p+i,1]);
    if(count===3&&!alias)eq(trace,wanted,'ordered byte gather/read-only authority '+label);
    stats.cases++;return actual;
  }
  function matrix(t=e,small=false) {
    for(const w of [false,true])for(const mode of ['raster','scalable','index'])for(const spacing of ['none','long','pdy'])for(const flags of [0,2,4,6]) {
      const index=mode==='index',scalable=mode!=='raster';
      const ordinary=query(t,{w,index,scalable,spacing,flags});
      for(const layout of small?['shared']:['sparse','nonaffine','shared']) {
        for(const field of ['text','dx','rect','all']) {
          if(field==='dx'&&spacing==='none'||field==='rect'&&!(flags&6))continue;
          const n=field==='text'?(w||index?6:3):field==='dx'?(spacing==='pdy'?24:12):field==='rect'?16:24;
          for(const cut of small?[1,n]:Array.from({length:n+1},(_,i)=>i)) {
            eq(query(t,{w,index,scalable,spacing,flags,layout,field,cut}),ordinary,'separate transport backing comparison');
            stats.transportComparisons++;
          }
        }
      }
    }
  }
  function fault(spec) {
    const [wText,fieldText,prefixText]=spec.split(':'); const w=wText==='W',prefix=+prefixText;
    const combined=fieldText.startsWith('all-'),field=fieldText.replace('all-','');
    // Independent fault scope. Only host inspection is legal after rejection.
    const t=thread(16);eq(api(t,'GetCurrentThreadId'),16,'fault actual TID');
    const p=grants[['text','dx','rect'].indexOf(field)]+127;deny=p+prefix;
    let error;try{query(t,{w,index:true,spacing:'pdy',flags:6,layout:'shared',field:combined?'all':field,cut:1});}catch(e){error=e;}
    assert(terminal&&error,'fault closed guest');eq(error.code,'ESHAREDHEAP_ACCESS','authority refusal');
    const preceding=[];
    if(combined)for(let f=0;f<['text','dx','rect'].indexOf(field);f++)for(let i=0;i<[6,24,16][f];i++)preceding.push([10,grants[f]+127+i,1]);
    eq(trace,[...preceding,...Array.from({length:prefix+1},(_,i)=>[10,p+i,1])],'exact ordered read prefix');
    eq(Buffer.from(pixels),literal({count:0}).b,'no raster publication before completed input gather');
    for(const s of faultInputs)eq(s.view?Buffer.concat(s.view.map(v=>Buffer.from(v))):authority(s.p,s.n),s.before,'failed scope input immutability');
    console.log(JSON.stringify({fault:spec,terminal,trace,pixelSHA256:hash(pixels)}));stats.cases++;
  }
  function longCases() {
    for(const w of [false,true])for(const index of [false,true])for(const n of [8193,65536])for(const shared of [false,true]) {
      const textLength=n*(w||index?2:1),dxStart=(textLength+3)&~3,total=dxStart+n*8+32;
      const p=shared?api(e,'HeapAlloc',[heap,8,total]):alloc(total);assert(p);if(shared)blocks.push(p);
      const data=Buffer.alloc(total,0xa7);
      for(let i=0;i<n;i++) {
        if(w||index)data.writeUInt16LE(index?2:65,i*2);else data[i]=65;
        data.writeInt32LE([11,14,9][i%3],dxStart+i*8);data.writeInt32LE([2,-1,3][i%3],dxStart+i*8+4);
      }
      put(e,p,data);api(e,'SelectObject',[dc,fonts[index?1:0]]);pixels.set(literal({count:0}).b);
      protectedSpans=[[p,total]];trace=[];active=true;
      let result;try{result=api(e,'ExtTextOut'+(w?'W':'A'),[dc,3,3,0x2000|(index?16:0),0,p,n,p+dxStart]);}finally{active=false;}
      eq(result,1,'long BOOL');const want=literal({scalable:index,count:n,spacing:'pdy'}),actual=Buffer.from(pixels);
      for(const i of want.ink)actual[i]=want.b[i];eq(actual,want.b,'long literal pixels');eq(inspect(p,total),data,'whole long input immutable');
      if(shared)eq(trace.length,textLength+n*8,'all counted shared bytes consumed');stats.cases++;
    }
    console.log('PASS long counted A/W/WORD/PDY 8193+65536 literal controls');
  }
  function cleanup() {
    if(!terminal) {
      api(e,'SelectObject',[dc,oldFont]);api(e,'SelectObject',[dc,oldBitmap]);eq(api(e,'DeleteObject',[bitmap]),1,'bitmap closed');eq(api(e,'DeleteDC',[dc]),1,'DC closed');
      for(const h of fonts)eq(api(e,'DeleteObject',[h]),1,'font closed');
      for(const p of maps)eq(api(e,'VirtualFree',[p,0,0x8000]),1,'map closed');
      for(const p of blocks.reverse())eq(api(e,'HeapFree',[heap,0,p]),1,'shared closed');eq(api(e,'HeapDestroy',[heap]),1,'heap closed');
      for(const p of allocs.reverse())eq(e.guest_free(p),1,'allocation closed');
    }
    for(const ctx of contexts){ctx.stopAudio?.();ctx.vfs?.closeAllDiskHandles();}
  }
  return {e,memory,thread,api,query,matrix,fault,longCases,cleanup,grants};
}
async function main() {
  const bytes=fs.readFileSync(process.argv[2]||path.join(__dirname,'../build/wine-assembly.wasm')),module=new WebAssembly.Module(bytes);
  Object.assign(stats,{moduleSHA256:hash(bytes),peSHA256:hash(image),fontSHA256:hash(font)});
  const a=await actor(module,5248);let b;
  try {
    const fault=process.argv.find(s=>s.startsWith('--fault='));if(fault){a.fault(fault.slice(8));return;}
    const probe=process.argv.find(s=>s.startsWith('--probe='));if(probe){const [w,field]=probe.slice(8).split(':');console.log('VALID_AUTHORITY_PROBE '+w+' '+field);a.query(a.e,{w:w==='W',index:true,spacing:'pdy',flags:6,layout:'shared',field});return;}
    for(const w of [false,true])for(const scalable of [false,true])for(const spacing of ['none','long','pdy'])for(const flags of [0,2,4,6])a.query(a.e,{w,scalable,spacing,flags});
    console.log('PASS independent literal raster+scalable whole-target controls');
    if(process.argv.includes('--controls'))return;
    a.longCases();if(process.argv.includes('--long'))return;
    a.matrix();b=await actor(module,5249);eq(a.memory.buffer.byteLength,512*1024*1024,'A512');eq(b.memory.buffer.byteLength,512*1024*1024,'B512');assert.notEqual(a.memory.buffer,b.memory.buffer);
    for(const c of [a,b]) {
      for(let tid=1;tid<=16;tid++) {const t=c.thread(tid);eq(c.api(t,'GetCurrentThreadId'),tid,'real TID');eq(c.api(t,'GetCurrentProcessId'),c===a?5248:5249,'real PID');
        for(const w of [false,true])for(const index of [false,true])c.query(t,{w,index,spacing:'pdy',flags:6,layout:'shared',cut:tid});stats.tids.push([c===a?5248:5249,tid]);
        if(process.argv.includes('--all-tids')&&!(c===a&&tid===1))c.matrix(t);
        console.log(JSON.stringify({process:c===a?5248:5249,tid,cases:stats.cases}));}
      c.matrix(c.thread(16),true);stats.rejoins++;
      for(const w of [false,true]) {c.query(c.e,{w,index:true,count:1,spacing:'long',flags:6,layout:'shared',alias:true});
        for(const layout of ['direct','shared']) {
          for(const count of [0,-1,65537])for(const nullText of [false,true])c.query(c.e,{w,count,nullText,layout,unusedRect:true});
          c.query(c.e,{w,count:0,flags:2,layout});
          c.query(c.e,{w,count:0,spacing:'pdy',layout});
          c.query(c.e,{w,spacing:'pdy',nullDx:true,layout});
        }}
    }
    const before=hash(new Uint8Array(a.memory.buffer));
    for(const w of [false,true])for(const index of [false,true])b.query(b.thread(16),{w,index,spacing:'pdy',flags:6,layout:'shared',foreign:a.grants,cut:3});
    eq(hash(new Uint8Array(a.memory.buffer)),before,'cross-authority leaves owner private memory intact');stats.crossAuthority=4;
    const otherBefore=hash(new Uint8Array(b.memory.buffer));
    for(const w of [false,true])for(const index of [false,true])a.query(a.thread(16),{w,index,spacing:'pdy',flags:6,layout:'shared',foreign:b.grants,cut:3});
    eq(hash(new Uint8Array(b.memory.buffer)),otherBefore,'reverse cross-authority leaves owner private memory intact');stats.crossAuthority+=4;
    // Warm providers above; repeated gathers must leave no heap allocation held.
    const net=a.e.heap_stat(0)-a.e.heap_stat(1);
    for(let i=0;i<32;i++)a.query(a.e,{w:!!(i&1),index:true,spacing:'pdy',flags:6,layout:'shared',cut:1+i%24});
    eq(Number(a.e.heap_stat(0)-a.e.heap_stat(1)-net),0,'gather allocation/free balance');
  }finally{b?.cleanup();a.cleanup();stats.closed=true;}
}
if(require.main===module)main().then(()=>console.log(JSON.stringify(stats))).catch(error=>{console.error(error.stack);console.log(JSON.stringify(stats));process.exitCode=1;});
