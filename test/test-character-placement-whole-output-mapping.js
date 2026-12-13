'use strict';
// Authored public PE: implemented GetCharacterPlacementA/W output mapping.
// No real input, original game, fabricated allocator records or private state.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { MiniPe } = require('./helpers/mini-pe');
const { bootRenderHarness } = require('./render-helper');
const { createHostImports } = require('../lib/host-imports');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { systemOperation } = require('../lib/shared-heap');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const word = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24];
const option = name => process.argv.find(s => s.startsWith('--' + name + '='))?.split('=')[1];
const stats = { cases: 0, checks: 0, tids: [], closed: false };
function eq(a, b, label) { stats.checks++; const message=label+' '+JSON.stringify(stats.current);
  if(Buffer.isBuffer(a)&&Buffer.isBuffer(b)&&Math.max(a.length,b.length)>4096)assert.equal(a.equals(b),true,message+' buffer SHA256 '+sha(a)+' / '+sha(b));
  else assert.deepEqual(a,b,message); }
const pe = new MiniPe({ imports: {
  'GDI32.dll': ['GetCharacterPlacementA','GetCharacterPlacementW','CreateCompatibleDC','DeleteDC','CreateFontA','SelectObject','DeleteObject','GetCurrentObject'],
  'KERNEL32.dll': ['GetCurrentThreadId', 'GetCurrentProcessId', 'SetLastError', 'GetLastError',
    'HeapCreate', 'HeapAlloc', 'HeapFree', 'HeapDestroy', 'HeapSize', 'HeapValidate',
    'VirtualAlloc', 'VirtualFree'],
} });
pe.label('entry'); pe.ret(); const image = pe.build('entry');

async function actor(module, pid) {
  let rejectAt = null, rejectOp = 10, rejectAfterWrites = false;
  const trace = [], contexts = [], allocations = [], blocks = [], maps = [];
  function instrument(ctx, host) {
    contexts.push(ctx);
    const original = host.shared_heap;
    host.shared_heap = (...args) => { trace.push(args.map(v => v >>> 0));
      if (rejectAt !== null && args[0] === rejectOp && args[1] >>> 0 === rejectAt &&
          (!rejectAfterWrites || trace.some(r=>r[0]===11))) {
        const error = new Error('injected output preflight refusal'); error.code = 'ESHAREDHEAP_ACCESS'; throw error;
      }
      return original(...args);
    };
  }
  const f = await bootRenderHarness({ prebuiltModule: module,
    beforeInstantiate(ctx, host) { ctx.sharedHeapOperation = systemOperation; instrument(ctx, host); } });
  const { memory, exports: e, hostCtx, renderer } = f;
  Object.assign(hostCtx, { instance: f.instance, wasmMemory: memory, processId: pid });
  const mem = new Uint8Array(memory.buffer);
  mem.set(image, e.get_staging()); assert(checkLoadPeEntry(e.load_pe(image.length)));
  e.set_api_log(0); e.set_process_id(pid);
  let terminal = false, heap, shared;
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const put = (t, p, b) => b.forEach((v, i) => t.guest_write8(p + i, v));
  const read = (t, p, n) => Buffer.from(Array.from({ length: n }, (_, i) => t.guest_read8(p + i)));
  const authorityRead = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => systemOperation(10, p + i, 1, 0, 0).value));
  const direct = alloc(8192), frames = new Map();
  function api(t, name, args = [], expectedError = false) {
    assert(pe.iat.has(name),'declared public import '+name);
    assert(!terminal, 'terminal scopes are never recontacted');
    if (!frames.has(t)) frames.set(t, [alloc(128), alloc(2048)]);
    const [pc, stack] = frames.get(t), body = [];
    for (const arg of [...args].reverse()) body.push(0x68, ...word(arg));
    body.push(0xff, 0x15, ...word(pe.iat.get(name)), 0xc3);
    const code = Buffer.alloc(128, 0xcc); Buffer.from(body).copy(code); put(t, pc, code); t.invalidate_code_range(pc, 128);
    const frame = Buffer.alloc(2048, 0x6d); frame.writeUInt32LE(0, 1536); put(t, stack, frame);
    args.forEach((v, i) => frame.writeUInt32LE(v >>> 0, 1536 - args.length * 4 + i * 4));
    frame.writeUInt32LE(pc + body.length - 1, 1532 - args.length * 4);
    const saved = { ebx: 0x12345678, ebp: 0x3456789a, esi: 0x456789ab, edi: 0x56789abc };
    for (const [r, value] of Object.entries(saved)) t['set_' + r](value);
    t.clear_yield(); t.set_eax(0x81234567); t.set_esp(stack + 1536); t.set_eip(pc);
    let error;
    try { for (let n = 0; n < 128 && t.get_eip() && !t.get_yield_reason(); n++) t.run(256); }
    catch (err) { terminal = true; stats.terminal = true; error = err; }
    if (error || expectedError) {
      // Capture raw memory only, without invoking any terminal receiver export.
      terminal = true;
      eq(Buffer.from(mem.slice(eCode(pc), eCode(pc) + 128)), code, 'terminal code intact');
      eq(Buffer.from(mem.slice(eCode(stack), eCode(stack) + 2048)), frame, 'terminal frame intact');
      if (!expectedError) throw error;
      assert(error, 'expected existing terminal authority fault');
      eq(error.code, 'ESHAREDHEAP_ACCESS', 'shared authority fault'); return null;
    }
    eq(read(t, pc, 128), code, 'whole code unchanged');
    if (name.startsWith('GetCharacterPlacement')) eq(read(t, stack, 2048), frame, 'whole placement call stack');
    for (const [r, value] of Object.entries(saved)) eq(t['get_' + r]() >>> 0, value, 'nonvolatile ' + r);
    eq(t.get_eip(), 0, 'bounded guest RET'); eq(t.get_yield_reason(), 0, 'synchronous return');
    eq(t.get_esp() >>> 0, stack + 1540, 'exact stdcall cleanup');
    eq(t.guest_span_cursor_bytes(), 0, 'no pending spans');
    return t.get_eax() >>> 0;
  }
  // Physical addresses are captured before an API can close its receiver.
  const physical = new Map();
  function eCode(p) { assert(physical.has(p)); return physical.get(p); }
  function init(t, tid) {
    t.init_thread(tid - 1, e.get_image_base(), e.get_code_start(), e.get_code_end(),
      e.get_thunk_base(), e.get_thunk_end(), e.get_num_thunks(), e.get_rsrc_rva()); t.set_api_log(0);
  }
  function thread(tid, fresh = false) {
    if (tid === 1 && !fresh) return e;
    const ctx = { getMemory: () => memory.buffer, renderer, processId: pid, wasmMemory: memory, sharedHeapOperation: systemOperation };
    const imports = createHostImports(ctx); imports.host.memory = memory; instrument(ctx, imports.host);
    const instance = new WebAssembly.Instance(module, imports), t = instance.exports;
    Object.assign(ctx, { exports: t, instance }); init(t, tid); return t;
  }
  function prepare(t) {
    api(t, 'GetCurrentThreadId');
    for (const p of frames.get(t)) physical.set(p, e.guest_to_wasm(p) >>> 0);
  }

  const fonts=[],dcs=[],regions=[];
  const input=alloc(32),header=direct+256;
  const widths=[2,4,4,4,1,2]; // outString/order/advance/caret/class/glyph
  function sa(n){const p=api(e,'HeapAlloc',[heap,8,n]);assert(p);blocks.push(p);return p;}
  function setup(){
    heap=api(e,'HeapCreate',[0x04000000,4096,0]);assert(heap);
    for(let i=0;i<7;i++){
      const p=sa(64);eq(sa(64),p+64,'independent adjacent allocations');regions.push(p);
      eq(api(e,'HeapSize',[heap,0,p]),64,'actual size');eq(api(e,'HeapValidate',[heap,0,p]),1,'authority live');
    }
    shared=regions[0];
    for(const [name,height]of [['Fixedsys',15],['Terminal',12],['Fixture Bitmap',-12]]){
      const p=alloc(64);put(e,p,Buffer.from(name+'\0'));
      const h=api(e,'CreateFontA',[height,0,0,0,400,0,0,0,name==='Terminal'?255:0,0,0,0,0,p]);assert(h);fonts.push(h);
    }
    const bytes=fs.readFileSync(require('node:path').join(__dirname,'fixtures/ttc-ebdt/bitmap.ttf'));
    eq(sha(bytes),'d3592211c34594d3bb37e72c987dd05cd01f2c47210f508639ad43d4f1ebc81d','authored font identity');
    hostCtx.vfs.files.set('c:\\windows\\fonts\\placement-fixture.ttf',{data:new Uint8Array(bytes),attrs:0x20});
    for(let i=0;i<2;i++){const dc=api(e,'CreateCompatibleDC',[0]);assert(dc);dcs.push(dc);api(e,'SelectObject',[dc,fonts[0]]);}
    prepare(e);
  }
  // Current Latin backend oracle: fixed advances, logical order, unadjusted
  // carets, class1, no terminator. This does not assert Windows shaping.
  function exercise(t,w=true,o={}){
    const codes=o.codes||[65,66,67],count=o.count??codes.length,cap=o.cap??codes.length,
      mask=o.mask??63,flags=o.flags||0,max=o.max??1000,font=o.font||0;
    const arrays=o.arrays||regions.slice(0,6).map(p=>p+16),result=o.result??header;
    const data=o.input===0?0:input,size=o.size??36;
    api(t,'SelectObject',[dcs[0],fonts[font]]);
    const spans=o.spans||[...regions.map(p=>[p,128]),[direct,8192]];
    for(const [p,n]of spans)put(t,p,Buffer.alloc(n,0xa7));
    const text=Buffer.alloc(codes.length*(w?2:1));codes.forEach((v,i)=>w?text.writeUInt16LE(v,i*2):text.writeUInt8(v&255,i));put(t,input,text);
    const h=Buffer.alloc(36);h.writeUInt32LE(size);arrays.forEach((p,j)=>h.writeUInt32LE(mask>>j&1?p:0,4+4*j));h.writeUInt32LE(cap,28);h.writeUInt32LE(0x77665544,32);if(result)put(t,result,h);
    if(mask&16)put(t,arrays[4],Buffer.from(codes.map((_,i)=>i===1?0:7)));
    const before=spans.map(([p,n])=>read(t,p,n)),expected=before.map(b=>Buffer.from(b));
    const expect=(p,b)=>{for(let i=0;i<b.length;i++){const j=spans.findIndex(([s,n])=>p+i>=s&&p+i<s+n);assert(j>=0);expected[j][p+i-spans[j][0]]=b[i];}};
    const valid=result&&count>=0&&count<=65536&&(!count||data)&&size>=36;
    let n=valid?Math.min(count,cap):0,advance=font===2?9:8;
    if(flags&0x100000)n=Math.min(n,Math.max(0,Math.floor(max/advance)));
    const dx=Array(n).fill(advance);let extent=n*advance;
    if((flags&0x110000)===0x110000&&(mask&4)&&n&&max>extent){const extra=max-extent;dx.forEach((_,i)=>dx[i]+=Math.floor(extra/n)+(i<extra%n?1:0));extent=max;}
    const outputs=widths.map((v,j)=>{const unit=j===0&&!w?1:v,b=Buffer.alloc(unit*n);for(let i=0;i<n;i++){
      const value=[codes[i],i,dx[i],i*advance,(flags&0x80000)&&i!==1?7:1,codes[i]][j];
      if(unit===1)b[i]=value;else if(unit===2)b.writeUInt16LE(value,i*unit);else b.writeUInt32LE(value,i*unit);
    }return b;});
    if(valid){for(let j=0;j<6;j++)if(mask>>j&1)expect(arrays[j],outputs[j]);const b=Buffer.alloc(8);b.writeUInt32LE(n);b.writeUInt32LE(n,4);expect(result+28,b);}
    stats.current={pid,tid:t.get_current_thread_id(),w,o:{...o,spans:undefined},arrays,result};stats.cases++;
    api(t,'SetLastError',[0x76543210]);trace.length=0;
    let answer;try{answer=api(t,w?'GetCharacterPlacementW':'GetCharacterPlacementA',[dcs[0],data,count,max,result,flags]);}
    catch(error){stats.validRWFailure={authority:trace.map(r=>r.slice(0,3))};throw error;}
    const effects=trace.map(r=>r.slice(0,3));
    eq(answer,valid?((font===0?15:12)<<16|extent):0,'packed result');eq(api(t,'GetLastError'),0x76543210,'LastError');
    spans.forEach(([p,n],j)=>eq(read(t,p,n),expected[j],'all bytes/canaries '+j));eq(read(t,input,text.length),text,'input preserved');
    eq(api(t,'GetCurrentObject',[dcs[0],6]),fonts[font],'selection preserved');
    return {effects,arrays,result,n,outputs};
  }
  function cuts(t=e){
    if(!option('header'))for(const w of [false,true])for(let j=0;j<6;j++){
      const unit=j===0&&!w?1:widths[j];
      for(const cut of [...new Set([1,unit,unit+1,unit*3-1])]){
        const arrays=regions.slice(0,6).map(p=>p+16);arrays[j]=regions[j]+64-cut;
        if(option('array')!==undefined&&+option('array')!==j)continue;
        if(option('cut')!==undefined&&+option('cut')!==cut)continue;
        if(option('wide')!==undefined&&+option('wide')!==+w)continue;
        exercise(t,w,{arrays});
      }
    }
    if(option('array')!==undefined)return;
    for(const w of [false,true])for(const cut of [1,2,3,4,5,6,7,8]){
      if(option('cut')!==undefined&&+option('cut')!==cut)continue;
      if(option('wide')!==undefined&&+option('wide')!==+w)continue;
      exercise(t,w,{result:regions[6]+64-36+cut});
    }
    if(option('header'))return;
    for(const w of [false,true])exercise(t,w,{arrays:regions.slice(0,6).map((p,j)=>p+63-(j%3)),result:regions[6]+31});
  }
  function controls(){
    for(const w of [false,true]){
      exercise(e,w,{arrays:widths.map((_,i)=>direct+512+i*64)});
      for(const mask of [0,1,2,4,8,16,32,63])exercise(e,w,{mask});
      for(const o of [{cap:0},{cap:1},{cap:2},{cap:6},{count:0,input:0},{input:0},{count:-1},{count:65537},{result:0},{size:35,cap:0},
        {flags:0x80000},{flags:0x100000,max:17},{flags:0x110000,max:29},{flags:8},{font:1},{font:2,mask:31}])exercise(e,w,o);
      exercise(e,w,{codes:[0,0x80,0xe9],flags:0x80000});
      for(const flags of [0x80000,0x100000,0x110000])exercise(e,w,{flags,max:29,arrays:regions.slice(0,6).map(p=>p+63)});
      // Entire six arrays alias: order is outString/order/dx/caret/class/glyph
      // per character. A's string copy follows its two final result scalars.
      const p=shared+16,r=regions[6]+16;
      const arrays=Array(6).fill(p),h=Buffer.alloc(36);h.writeUInt32LE(36);arrays.forEach((v,i)=>h.writeUInt32LE(v,4+4*i));h.writeUInt32LE(3,28);
      put(e,shared,Buffer.alloc(128,0xa7));put(e,regions[6],Buffer.alloc(128,0xa7));put(e,r,h);put(e,input,w?Buffer.from('ABC','utf16le'):Buffer.from('ABC'));
      api(e,'SelectObject',[dcs[0],fonts[0]]);trace.length=0;
      eq(api(e,w?'GetCharacterPlacementW':'GetCharacterPlacementA',[dcs[0],input,3,1000,r,0]),15<<16|24,'alias return');
      const expected=Buffer.alloc(128,0xa7),dv=expected.subarray(16);
      for(let i=0;i<3;i++){if(w)dv.writeUInt16LE(65+i,2*i);dv.writeUInt32LE(i,4*i);dv.writeUInt32LE(8,4*i);dv.writeUInt32LE(i*8,4*i);dv[i]=1;dv.writeUInt16LE(65+i,2*i);}
      if(!w)Buffer.from('ABC').copy(dv);
      eq(read(e,shared,128),expected,'literal aliased array writes');stats.cases++;
      // OutString aliases the returned scalars. W finalizes after its string;
      // A publishes both scalars before copying its converted byte string.
      const single=Buffer.alloc(36);single.writeUInt32LE(36);single.writeUInt32LE(r+28,4);single.writeUInt32LE(3,28);single.writeUInt32LE(0x77665544,32);
      put(e,r,single);eq(api(e,w?'GetCharacterPlacementW':'GetCharacterPlacementA',[dcs[0],input,3,1000,r,0]),15<<16|24,'final scalar alias return');
      single.writeUInt32LE(3,28);single.writeUInt32LE(3,32);if(!w)Buffer.from('ABC').copy(single,28);
      eq(read(e,r,36),single,'adapter final scalar/output order');stats.cases++;
    }
  }
  function sparse(){
    for(const p of [0x30000000,0x30800000,0x30010000]){eq(api(e,'VirtualAlloc',[p,65536,0x3000,4]),p,'sparse live');maps.push(p);}
    assert.notEqual(e.guest_to_wasm(maps[2])>>>0,(e.guest_to_wasm(maps[0])>>>0)+65536);
    const decoy=read(e,maps[1],65536);
    for(const w of [false,true])for(let j=0;j<6;j++)for(const cut of [1,widths[j]]){
      const arrays=regions.slice(0,6).map(p=>p+16);arrays[j]=0x30010000-cut;
      exercise(e,w,{arrays,spans:[...regions.map(p=>[p,128]),[direct,8192],[0x3000ffc0,128]]});
      eq(read(e,maps[1],65536),decoy,'physical decoy');
    }
  }
  function fault(){
    const w=option('wide')!=='0',j=+(option('array')||0),kind=option('fault')||'tail',unit=j===0&&!w?1:widths[j],cut=+(option('cut')||1),
      injected=kind==='inject'||kind==='writefault',pool=kind==='pool';
    const end=pool?0x81000000:regions[6]+128;
    if(pool){const p=sa(end-(regions[6]+128));eq(p,regions[6]+128,'actual allocation through authority pool end');}
    const p=injected?regions[j]+59:end-cut,base=injected?regions[j]:p-8,nbytes=injected?128:end-base;
    put(e,base,Buffer.alloc(nbytes,0xa7));const expected=authorityRead(base,nbytes);
    const result=header,h=Buffer.alloc(36);h.writeUInt32LE(36);h.writeUInt32LE(p,4+4*j);h.writeUInt32LE(3,28);h.writeUInt32LE(0x77665544,32);put(e,result,h);
    put(e,input,Buffer.from('ABC',w?'utf16le':'latin1'));
    const values=[65,66,67].map((c,i)=>[c,i,8,i*8,1,c][j]),out=Buffer.alloc(unit*3);values.forEach((v,i)=>unit===1?out[i]=v:unit===2?out.writeUInt16LE(v,i*unit):out.writeUInt32LE(v,i*unit));
    const t=thread(16);prepare(t);eq(api(t,'GetCurrentThreadId'),16,'terminal actual TID');
    if(injected){rejectAt=p+cut;rejectOp=kind==='writefault'||unit===1&&j!==4?11:10;}
    const completed=kind==='writefault'?cut:Math.floor(cut/unit)*unit;out.copy(expected,p-base,0,Math.min(completed,out.length));
    const sink=Buffer.from(mem.slice(0,256)),headerPhysical=e.guest_to_wasm(result)>>>0;trace.length=0;
    stats.current={fault:kind,w,j,cut,p};stats.cases++;
    eq(api(t,w?'GetCharacterPlacementW':'GetCharacterPlacementA',[dcs[0],input,3,1000,result,0],true),null,'first authority fault');
    eq(authorityRead(base,nbytes),expected,'completed output prefix including last entry');
    eq(Buffer.from(mem.slice(0,256)),sink,'shared scalar cannot spill into unmapped sink');
    const final=Buffer.from(h);if(!w&&j===0){final.writeUInt32LE(3,28);final.writeUInt32LE(3,32);}
    eq(Buffer.from(mem.slice(headerPhysical,headerPhysical+36)),final,'final result publication order on fault');
    const expectedEffects=[];
    for(let i=0;i<3;i++){
      const at=p+i*unit;
      if(unit>1){for(let k=0;k<unit;k++){expectedEffects.push([10,at+k,1]);if(kind!=='writefault'&&i*unit+k===cut)break;}
        if(kind!=='writefault'&&cut<(i+1)*unit)break;
      }else if(j===4){expectedEffects.push([10,at,1]);if(i===cut)break;}
      for(let k=0;k<unit;k++){expectedEffects.push([11,at+k,1]);if((kind==='writefault'||unit===1&&j!==4)&&i*unit+k===cut)break;}
      if(cut<(i+1)*unit)break;
    }
    eq(trace.map(r=>r.slice(0,3)),expectedEffects,'ordered preflight/write first failure');
    stats.fault={kind,w,j,cut,completed,effects:expectedEffects};
  }
  function finalFault(){
    const r=regions[6]+31,h=Buffer.alloc(36);h.writeUInt32LE(36);h.writeUInt32LE(shared+16,4);h.writeUInt32LE(3,28);h.writeUInt32LE(0x77665544,32);
    put(e,regions[6],Buffer.alloc(128,0xa7));put(e,shared,Buffer.alloc(128,0xa7));put(e,r,h);put(e,input,Buffer.from('ABC'));
    const t=thread(16);prepare(t);rejectAt=r+33;rejectOp=10;rejectAfterWrites=true;trace.length=0;
    const expected=authorityRead(regions[6],128);expected.writeUInt32LE(3,r+28-regions[6]);
    api(t,'GetCharacterPlacementA',[dcs[0],input,3,1000,r,0],true);
    eq(authorityRead(regions[6],128),expected,'nGlyphs survives nMaxFit failure');eq(authorityRead(shared,128),Buffer.alloc(128,0xa7),'A copy follows final fields');stats.cases++;
  }
  function combinedFault(){
    const w=option('wide')!=='0',arrays=regions.slice(0,6).map(p=>p+16),end=regions[6]+128;
    arrays[3]=end-7;regions.forEach(p=>put(e,p,Buffer.alloc(128,0xa7)));
    const h=Buffer.alloc(36);h.writeUInt32LE(36);arrays.forEach((p,j)=>h.writeUInt32LE(p,4+4*j));h.writeUInt32LE(3,28);h.writeUInt32LE(0x77665544,32);put(e,header,h);put(e,input,Buffer.from('ABC',w?'utf16le':'latin1'));
    const expected=regions.map(p=>authorityRead(p,128)),hp=e.guest_to_wasm(header)>>>0;
    const write=(j,b)=>{const index=j===3?6:j;b.copy(expected[index],arrays[j]-regions[index]);};
    if(w)write(0,Buffer.from('AB','utf16le'));const order=Buffer.alloc(8);order.writeUInt32LE(1,4);write(1,order);
    const dx=Buffer.alloc(8);dx.writeUInt32LE(8);dx.writeUInt32LE(8,4);write(2,dx);write(3,Buffer.alloc(4));write(4,Buffer.from([1]));write(5,Buffer.from([65,0]));
    const t=thread(16);prepare(t);trace.length=0;api(t,w?'GetCharacterPlacementW':'GetCharacterPlacementA',[dcs[0],input,3,1000,header,0],true);
    regions.forEach((p,j)=>eq(authorityRead(p,128),expected[j],'earlier arrays/current character prefix '+j));
    eq(Buffer.from(mem.slice(hp,hp+36)),h,'fault precedes result finalization');stats.cases++;
  }
  function unmapped(){
    const g=0x30000000;eq(api(e,'VirtualAlloc',[g,65536,0x3000,4]),g,'ordinary mapped page');maps.push(g);
    const w=option('wide')!=='0',j=+(option('array')||0),unit=j===0&&!w?1:widths[j],p=g+65533,
      arrays=regions.slice(0,6).map(q=>q+16),wa=e.guest_to_wasm(g)>>>0,sink=e.guest_to_wasm(0)>>>0;
    arrays[j]=p;put(e,g,Buffer.alloc(65536,0xa7));put(e,input,Buffer.from('ABC',w?'utf16le':'latin1'));
    const h=Buffer.alloc(36);h.writeUInt32LE(36);h.writeUInt32LE(p,4+4*j);h.writeUInt32LE(3,28);put(e,header,h);
    const expected=Buffer.alloc(65536,0xa7),zero=Buffer.from(mem.slice(0,256));
    for(let i=0;i<3;i++){const at=p+i*unit,value=[65+i,i,8,i*8,1,65+i][j],cross=(at&4095)+unit>4096;
      for(let k=0;k<unit;k++){const a=at+k,v=value>>>(8*k)&255;if(a<g+65536)expected[a-g]=v;else zero[sink+(cross?0:k)]=v;}}
    eq(api(e,w?'GetCharacterPlacementW':'GetCharacterPlacementA',[dcs[0],input,3,1000,header,0]),15<<16|24,'ordinary unmapped suffix return');
    eq(Buffer.from(mem.slice(wa,wa+65536)),expected,'ordinary valid prefix');eq(Buffer.from(mem.slice(0,256)),zero,'ordinary sentinel behavior');stats.cases++;
  }
  function cleanup(abandon=false){
    if(!terminal&&!abandon){for(const dc of dcs)eq(api(e,'DeleteDC',[dc]),1,'delete DC');for(const h of fonts)eq(api(e,'DeleteObject',[h]),1,'delete font');
      for(const p of maps.reverse())eq(api(e,'VirtualFree',[p,0,0x8000]),1,'unmap');for(const p of blocks.reverse())eq(api(e,'HeapFree',[heap,0,p]),1,'free shared');
      eq(api(e,'HeapDestroy',[heap]),1,'destroy heap');for(const p of allocations.reverse())eq(e.guest_free(p),1,'free ordinary');}
    contexts.forEach(ctx=>{ctx.stopAudio?.();ctx.vfs?.closeAllDiskHandles();});
  }
  return {e,memory,setup,api,thread,prepare,exercise,cuts,controls,sparse,fault,finalFault,combinedFault,unmapped,cleanup,regions,shared:()=>shared,direct,put,read,authorityRead,dcs};
}
async function main(){
  const bytes=fs.readFileSync(process.argv.slice(2).find(a=>!a.startsWith('--'))||'build/wine-assembly.wasm'),module=new WebAssembly.Module(bytes);
  Object.assign(stats,{moduleSHA256:sha(bytes),fixtureSHA256:sha(image),testSHA256:sha(fs.readFileSync(__filename))});
  const a=await actor(module,5144);let b,failed=true;
  try{
    a.setup();const kind=option('kind');
    if(kind){a[kind]();failed=false;return;}
    a.cuts();a.controls();a.sparse();b=await actor(module,5145);b.setup();
    eq(a.memory.buffer.byteLength,512*1024*1024,'A512MiB');eq(b.memory.buffer.byteLength,512*1024*1024,'B512MiB');assert.notEqual(a.memory.buffer,b.memory.buffer);stats.processMemories=2;
    for(const c of [a,b]){
      for(let tid=1;tid<=16;tid++){const t=c.thread(tid);c.prepare(t);eq(c.api(t,'GetCurrentThreadId'),tid,'actual TID');eq(c.api(t,'GetCurrentProcessId'),c.e.get_process_id(),'actual PID');stats.tids.push([c.e.get_process_id(),tid]);
        c.exercise(t,!!(tid%2),{arrays:c.regions.slice(0,6).map((p,j)=>p+64-[1,2,3,4,5,7][(tid+j)%6])});}
      const t=c.thread(16,true);c.prepare(t);c.exercise(t,true,{result:c.regions[6]+31});stats.rejoins=(stats.rejoins||0)+1;
    }
    const t=b.thread(16,true);b.prepare(t);const owner=sha(new Uint8Array(a.memory.buffer));
    // Independent memory B writes all A-owned authority arrays and final fields.
    for(const w of [false,true]){
      const regions=a.regions,arrays=regions.slice(0,6).map(p=>p+63),r=regions[6]+31;
      regions.forEach(p=>a.put(a.e,p,Buffer.alloc(128,0xa7)));
      const h=Buffer.alloc(36);h.writeUInt32LE(36);arrays.forEach((p,i)=>h.writeUInt32LE(p,4+4*i));h.writeUInt32LE(3,28);a.put(a.e,r,h);
      const inp=b.direct+512;b.put(t,inp,Buffer.from('ABC',w?'utf16le':'latin1'));
      eq(b.api(t,w?'GetCharacterPlacementW':'GetCharacterPlacementA',[b.dcs[0],inp,3,1000,r,0]),15<<16|24,'cross-process return');
      for(let j=0;j<6;j++){const unit=j===0&&!w?1:[2,4,4,4,1,2][j],out=Buffer.alloc(3*unit);for(let i=0;i<3;i++){const v=[65+i,i,8,i*8,1,65+i][j];unit===1?out[i]=v:unit===2?out.writeUInt16LE(v,i*unit):out.writeUInt32LE(v,i*unit);}const expected=Buffer.alloc(128,0xa7);out.copy(expected,63);eq(a.authorityRead(regions[j],128),expected,'cross-process array '+j);}
      const expected=Buffer.alloc(128,0xa7);h.writeUInt32LE(3,28);h.writeUInt32LE(3,32);h.copy(expected,31);eq(a.authorityRead(regions[6],128),expected,'cross-process result guards');stats.cases++;
    }
    eq(sha(new Uint8Array(a.memory.buffer)),owner,'owner private memory untouched');stats.crossProcess=2;failed=false;
  }finally{b?.cleanup(failed);a.cleanup(failed);stats.closed=true;}
}
async function suite(){
  if(process.argv.some(a=>a==='--whole'||a.startsWith('--kind=')))return main();
  const {spawnSync}=require('node:child_process'),file=process.argv.slice(2).find(a=>!a.startsWith('--'))||'build/wine-assembly.wasm';
  const modes=[['--whole'],
    ...[[0,1,1],[0,1,5],[0,0,2],[1,1,11],[2,0,3],[3,1,7],[4,0,2],[5,1,5]].map(([j,w,c])=>['--kind=fault','--array='+j,'--wide='+w,'--cut='+c]),
    ...['pool','inject','writefault'].map(f=>['--kind=fault','--fault='+f,'--array=2','--wide=0','--cut=3']),['--kind=finalFault'],
    ...[0,1].map(w=>['--kind=combinedFault','--wide='+w]),
    ...[[0,0],[0,1],[1,0],[5,1]].map(([j,w])=>['--kind=unmapped','--array='+j,'--wide='+w])];
  for(const args of modes){const c=spawnSync(process.execPath,[__filename,file,...args],{stdio:'inherit',timeout:90000});eq(c.error,undefined,'finite fresh process');eq(c.signal,null,'normal process closure');eq(c.status,0,args.join(' '));}
  stats.freshProcesses=modes.length;stats.closed=true;
}
if(require.main===module)suite().then(()=>console.log(JSON.stringify(stats))).catch(error=>{console.error(error.code||'',error.stack||error);console.log(JSON.stringify(stats));process.exitCode=1;});

