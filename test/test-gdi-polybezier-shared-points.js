#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Test-only, one-shot allocator fault. All API calls still execute authored
// x86 through public DLL thunks. A supplied production module skips this probe.
function allocationFailureProbe(file, source) {
  if(file!=='10-helpers.wat')return source;
  const anchor='    (local $merged i32)\n    (if (i32.or (global.get $hx_control)';
  assert(source.includes(anchor),'exact heap_alloc probe anchor');
  return source.replace(anchor,
    '    (local $merged i32)\n    (if (global.get $polybezier_fail_alloc) (then (global.set $polybezier_fail_alloc (i32.const 0)) (return (i32.const 0))))\n    (if (i32.or (global.get $hx_control)')+
    '\n(global $polybezier_fail_alloc (mut i32) (i32.const 0))\n'+
    '(func (export "polybezier_alloc_failure") (param $v i32) (result i32) (local $old i32) (local.set $old (global.get $polybezier_fail_alloc)) (global.set $polybezier_fail_alloc (local.get $v)) (local.get $old))\n';
}

// Guest Win98 display compatibility: public x86 PolyBezier, literal POINTs, path types and DIB pixels.
async function main() {
  const moduleBytes = process.argv[2] ? fs.readFileSync(process.argv[2]) : require('./compile-src').compileSrcWasm(allocationFailureProbe);
  console.log('module sha256', crypto.createHash('sha256').update(moduleBytes).digest('hex'));
  const { exports: e, memory } = await bootRenderHarness({ fonts: 'none', prebuiltModule: new WebAssembly.Module(moduleBytes) });
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(require('../lib/process-boot').checkLoadPeEntry(e.load_pe(pe.length)));
  e.set_api_log(0);
  const owned = [], sharedOwned = [], bitmaps = new Set(), entries = new Map(), codeCache = new Map();
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); owned.push(p); return p; };
  const r32 = p => e.guest_read32(p) >>> 0;
  function put(p, b) {
    let i = 0;
    for (; i + 4 <= b.length; i += 4) e.guest_write32(p + i, b.readUInt32LE(i));
    for (; i < b.length; i++) e.guest_write8(p + i, b[i]);
  }
  function read(p, n) {
    const b = Buffer.alloc(n); let i = 0;
    for (; i + 4 <= n; i += 4) b.writeUInt32LE(r32(p + i), i);
    for (; i < n; i++) b[i] = e.guest_read8(p + i);
    return b;
  }
  const cstring = s => { const b = Buffer.from(s + '\0'); const p = alloc(b.length); put(p, b); return p; };
  const stackBase = alloc(256), stack = stackBase + 128;
  const sink = e.guest_to_wasm(0) >>> 0;
  let dll = 0, kernel = 0, heap = 0, queries = 0, calls = 0;
  function invoke(entry, args) {
    const key = entry + ':' + args.map(v => v >>> 0).join(',');
    let code = codeCache.get(key);
    if (!code) {
      const bytes = [], imm = n => { const b = Buffer.alloc(4); b.writeUInt32LE(n >>> 0); bytes.push(...b); };
      for (const arg of args.slice().reverse()) { bytes.push(0x68); imm(arg); }
      bytes.push(0xb8); imm(entry); bytes.push(0xff, 0xd0, 0xc3);
      code = alloc(bytes.length); put(code, Buffer.from(bytes)); codeCache.set(key, code);
    }
    const expected = Buffer.from(Array.from({ length: 256 }, (_, i) => (0x19 + i * 31) & 255));
    expected.writeUInt32LE(0, 128);
    args.forEach((v, i) => expected.writeUInt32LE(v >>> 0, 128 - args.length * 4 + i * 4));
    expected.writeUInt32LE(code + args.length * 5 + 7, 128 - args.length * 4 - 4);
    put(stackBase, expected);
    const saved = { ebx: 0x31245678, esi: 0x42356789, edi: 0x5346789a, ebp: 0x645789ab };
    for (const [reg, value] of Object.entries(saved)) e['set_' + reg](value);
    e.set_esp(stack); e.clear_yield(); e.set_eip(code);
    for (let i = 0; i < 128 && e.get_eip(); i++) {
      e.run(64);
      if (e.get_yield_reason()) {
        assert.equal(e.get_yield_reason(), 5, 'only expected DLL unload yield');
        assert(!require('../lib/dll-loader').serviceDllUnload({ exports: e, memoryBuffer: memory.buffer }).terminal);
      }
    }
    assert.equal(e.get_eip(), 0, 'bounded guest return');
    assert.equal(e.get_esp() >>> 0, stack + 4, 'public stdcall cleanup');
    assert.deepEqual(read(stackBase, 256), expected, 'whole stack, arguments and guards');
    for (const [reg, value] of Object.entries(saved)) assert.equal(e['get_' + reg]() >>> 0, value, reg);
    assert.equal(e.guest_span_cursor_bytes(), 0, 'all client spans released');
    assert.equal(e.guest_span_overflow_count(), 0);
    calls++; return e.get_eax() >>> 0;
  }
  function api(name, ...args) {
    if (!entries.has(name)) {
      const entry = invoke(r32(iat('GetProcAddress')), [/^(Heap|SetLastError|GetLastError)/.test(name) ? kernel : dll, cstring(name)]);
      assert(entry, name); entries.set(name, entry);
    }
    return invoke(entries.get(name), args);
  }
  function shared(n) {
    const p = api('HeapAlloc', heap, 8, n); assert(p); sharedOwned.push(p);
    assert(p >= 0x80000000 && p < 0x81000000, 'actual allocated HEAP_SHARED authority');
    assert.equal(api('HeapSize', heap, 0, p), n);
    assert.equal(api('HeapValidate', heap, 0, p), 1); return p;
  }

  const surfaces = [], pens = [];
  let region = 0;
  try {
    dll = invoke(r32(iat('LoadLibraryA')), [cstring('gdi32.dll')]); assert(dll);
    kernel = invoke(r32(iat('GetModuleHandleA')), [cstring('kernel32.dll')]); assert(kernel);
    heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
    const bmi = alloc(40), bitsOut = alloc(4), position = alloc(16);
    const pathPoints = alloc(32928), pathTypes = alloc(4176);
    put(bmi, Buffer.alloc(40)); e.guest_write32(bmi,40);
    e.guest_write32(bmi+4,8); e.guest_write32(bmi+8,-6);
    e.guest_write32(bmi+12,0x200001);
    for(let i=0;i<2;i++) {
      const dc=api('CreateCompatibleDC',0); assert(dc);
      const bm=api('CreateDIBSection',dc,bmi,0,bitsOut,0,0); assert(bm);
      const old=api('SelectObject',dc,bm); assert(old);
      surfaces.push({dc,bm,old,bits:r32(bitsOut)});
      const pen=api('CreatePen',0,1,i?0x00665544:0x003c2b1a); assert(pen);
      const oldPen=api('SelectObject',dc,pen); assert(oldPen);
      pens.push({dc,pen,oldPen});
      assert.equal(api('MoveToEx',dc,i?5:6,i?3:2,0),1);
    }
    const [a,b]=surfaces;
    region=api('CreateRectRgn',2,1,6,5); assert(region);
    const n=32920, buffers=[{p:alloc(n),n},{p:shared(n),n},{p:alloc(83),n:83},{p:shared(83),n:83}];
    const F=0x001a2b3c,B=0x00765432;
    const points=Buffer.from('feffffff01000000010000000100000004000000010000000700000001000000','hex');
    // Collinear cubic (-2,1),(1,1),(4,1),(7,1), final endpoint excluded.
    const literal=[
      B,B,B,B,B,B,B,B,
      F,F,F,F,F,F,F,B,
      B,B,B,B,B,B,B,B,
      B,B,B,B,B,B,B,B,
      B,B,B,B,B,B,B,B,
      B,B,B,B,B,B,B,B,
    ];
    const background=()=>{const out=Buffer.alloc(192);for(let i=0;i<48;i++)out.writeUInt32LE(B,i*4);return out;};
    const net=()=>e.heap_stat(0)-e.heap_stat(1)-BigInt(owned.length);
    function checkPosition() {
      for(const [i,s]of surfaces.entries()) {
        put(position,Buffer.alloc(16,0x53));
        assert.equal(api('GetCurrentPositionEx',s.dc,position+4),1);
        const expected=Buffer.alloc(16,0x53);
        expected.writeInt32LE(i?5:6,4); expected.writeInt32LE(i?3:2,8);
        assert.deepEqual(read(position,16),expected,'independent DC current positions and guards');
      }
    }
    function pixels(expected,clipped) {
      const raw=Buffer.alloc(192);
      expected.forEach((v,i)=>raw.writeUInt32LE(v,i*4));
      assert.deepEqual(read(a.bits,192),raw,'every DIB byte vs literal Bezier oracle');
      assert.deepEqual(read(b.bits,192),background(),'independent DC never draws');
      for(let y=0;y<6;y++)for(let x=0;x<8;x++) {
        const color=expected[y*8+x],rgb=((color&255)<<16)|(color&0xff00)|((color>>>16)&255);
        assert.equal(api('GetPixel',a.dc,x,y),clipped&&!(x>=2&&x<6&&y>=1&&y<5)?0xffffffff:rgb,'literal public GetPixel');
      }
    }
    function query(kind,alignment,{path=false,clipped=false,count=4,nullInput=false,invalidDC=false,large=false,fail=false,tail=false}={}) {
      buffers.forEach(({p,n},j)=>put(p,Buffer.from(Array.from({length:n},(_,i)=>(i*17+j*31+0x43)&255))));
      const base=buffers[kind==='linear'?0:1];
      const length=large?count*8:32,offset=tail?base.n-length:32+alignment;
      const p=base.p+offset;
      if(large) {const payload=Buffer.alloc(length);for(let i=0;i<count;i++)points.copy(payload,i*8,0,8);put(p,payload);}
      else put(p,points);
      const before=buffers.map(({p,n})=>read(p,n));
      for(const s of surfaces)put(s.bits,background());
      assert.equal(api('SelectClipRgn',a.dc,clipped?region:0),clipped?2:1);
      if(path)assert.equal(api('BeginPath',a.dc),1);
      checkPosition();
      api('SetLastError',0x13572468);
      const entry=entries.get('PolyBezier')||apiEntry('PolyBezier');
      const args=[invalidDC?0xdeadbeef:a.dc,nullInput?0:p,count];
      // Warm the authored call code before measuring client temporary balance.
      const key=entry+':'+args.map(v=>v>>>0).join(',');
      if(!codeCache.has(key)) {
        const body=[],imm=v=>{const b=Buffer.alloc(4);b.writeUInt32LE(v>>>0);body.push(...b);};
        for(const v of args.slice().reverse()){body.push(0x68);imm(v);}
        body.push(0xb8);imm(entry);body.push(0xff,0xd0,0xc3);
        const code=alloc(body.length);put(code,Buffer.from(body));codeCache.set(key,code);
      }
      const balance=net();
      const nullPoints=Buffer.from(new Uint8Array(memory.buffer,sink,32));
      if(fail)assert.equal(e.polybezier_alloc_failure(1),0);
      console.log(JSON.stringify({stage:'before',queries,kind,alignment,path,clipped,count,nullInput,invalidDC,large,fail,tail}));
      const returned=invoke(entry,args);
      const afterCallBalance=net();
      if(fail)assert.equal(e.polybezier_alloc_failure(0),0,'temporary allocation fault consumed exactly once');
      // Preserve each consumer's count shape and independent path count limit.
      // Preserve the observed ordinary
      // NULL sentinel behavior: native admission fails, path recording succeeds.
      const accepted=count>=4&&count*8<=0xffffffff&&(count-1)%3===0&&(!path||count<=4096)&&!invalidDC&&!fail&&(!nullInput||path);
      assert.equal(returned,accepted?1:0,'existing BOOL/count/DC semantics');
      assert.equal(api('GetLastError'),0x13572468,'LastError preserved');
      buffers.forEach(({p,n},i)=>assert.deepEqual(read(p,n),before[i],'entire input allocation/guards/decoys immutable'));
      checkPosition();
      if(path) {
        assert.equal(api('EndPath',a.dc),1);
        const pathCount=accepted?count:0;
        assert.equal(api('GetPath',a.dc,0,0,0),pathCount,'retained path count');
        put(pathPoints,Buffer.alloc(32928,0xc7));put(pathTypes,Buffer.alloc(4176,0xd8));
        assert.equal(api('GetPath',a.dc,pathPoints+16,pathTypes+16,4099),pathCount);
        const ep=Buffer.alloc(32928,0xc7),et=Buffer.alloc(4176,0xd8);
        if(accepted)for(let i=0;i<count;i++){
          (nullInput?nullPoints.subarray(i*8,i*8+8):large?points.subarray(0,8):points.subarray(i*8,i*8+8)).copy(ep,16+i*8);
          et[16+i]=i?4:6;
        }
        assert.deepEqual(read(pathPoints,32928),ep,'literal retained POINTs and complete guards');
        assert.deepEqual(read(pathTypes,4176),et,'literal MOVETO/LINETO types and complete guards');
        assert.equal(api('AbortPath',a.dc),1);
      }
      const expected=path||!accepted||nullInput||large?Array(48).fill(B):literal.map((v,i)=>clipped&&!(i%8>=2&&i%8<6&&Math.floor(i/8)>=1&&Math.floor(i/8)<5)?B:v);
      pixels(expected,clipped);
      assert.equal(afterCallBalance,balance,'PolyBezier temporary allocations balanced, including retained path growth');
      queries++; console.log(JSON.stringify({passed:true,queries}));
    }
    function apiEntry(name) {
      const entry=invoke(r32(iat('GetProcAddress')),[dll,cstring(name)]);assert(entry,name);entries.set(name,entry);return entry;
    }
    for(let alignment=0;alignment<4;alignment++)for(const path of [false,true])for(const clipped of [false,true])
      query('linear',alignment,{path,clipped});
    const kind=process.argv.includes('--linear-only')?'linear':'shared';
    for(let alignment=0;alignment<4;alignment++)for(const path of (process.argv.includes('--path-first')?[true,false]:[false,true]))for(const clipped of [false,true])
      query(kind,alignment,{path,clipped});
    for(const path of [false,true]) {
      for(const count of [-1,0,1,2,3,5,6,4097,2**29,2**30+1,0x7ffffffe])
        query(kind,0,{path,count});
      query(kind,0,{path,nullInput:true});
      query(kind,0,{path,invalidDC:true});
      query(kind,0,{path,large:true,count:4096});
      query(kind,0,{path,large:true,count:4099});
      query(kind,0,{path,tail:true});
    }
    if(e.polybezier_alloc_failure)for(const path of [false,true]){
      query('shared',0,{path,large:true,count:4096,fail:true});
      query('shared',0,{path});
    }
    console.log(JSON.stringify({passed:true,queries,calls,literalPixels:true,literalPath:true,fourAlignments:true,fullGuards:true}));
  } finally {
    const failures=[], close=fn=>{try{fn();}catch(error){failures.push(error);}};
    for(const {dc,pen,oldPen}of pens.reverse()) {
      close(()=>assert.equal(api('SelectObject',dc,oldPen),pen));
      close(()=>assert.equal(api('DeleteObject',pen),1));
    }
    for(const {dc,bm,old}of surfaces.reverse()){
      close(()=>api('AbortPath',dc));
      close(()=>assert.equal(api('SelectObject',dc,old),bm));
      close(()=>assert.equal(api('DeleteObject',bm),1));
      close(()=>assert.equal(api('DeleteDC',dc),1));
    }
    if(region)close(()=>assert.equal(api('DeleteObject',region),1));
    for(const p of sharedOwned.reverse())close(()=>assert.equal(api('HeapFree',heap,0,p),1));
    if(heap)close(()=>assert.equal(api('HeapDestroy',heap),1));
    if(dll)close(()=>assert.equal(invoke(r32(iat('FreeLibrary')),[dll]),1));
    for(const p of owned.reverse())close(()=>e.guest_free(p));
    close(()=>assert.equal(e.guest_span_cursor_bytes(),0));
    close(()=>assert.equal(e.guest_span_overflow_count(),0));
    if(failures.length)throw new AggregateError(failures,'resource cleanup');
    console.log(JSON.stringify({resourcesClosed:true,queries,calls}));
  }
}
main().catch(error=>{console.error(error.stack||error);process.exitCode=1;});

