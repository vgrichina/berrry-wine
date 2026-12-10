#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Guest Win98 display API compatibility only. Authored x86 public InvertRect,
// actual allocated HEAP_SHARED RECT, literal DIB/GetPixel inversion oracle.
async function main() {
  const moduleBytes = process.argv[2] ? fs.readFileSync(process.argv[2]) : require('./compile-src').compileSrcWasm();
  console.log('module sha256', crypto.createHash('sha256').update(moduleBytes).digest('hex'));
  const { exports: e, memory, hostCtx } = await bootRenderHarness({ fonts: 'none', prebuiltModule: new WebAssembly.Module(moduleBytes) });
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(require('../lib/process-boot').checkLoadPeEntry(e.load_pe(pe.length)));
  e.set_api_log(0);
  const owned = [], sharedOwned = [], dlls = [], entries = new Map(), codeCache = new Map();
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
  let dll = 0, user = 0, kernel = 0, heap = 0, queries = 0, calls = 0;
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
      const entry = invoke(r32(iat('GetProcAddress')), [/^(Heap|SetLastError|GetLastError)/.test(name) ? kernel : name === 'InvertRect' ? user : dll, cstring(name)]);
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
  const surfaces = [], objects = [];
  try {
    kernel = invoke(r32(iat('GetModuleHandleA')), [cstring('kernel32.dll')]); assert(kernel);
    for (const name of ['gdi32.dll', 'user32.dll']) {
      const handle = invoke(r32(iat('LoadLibraryA')), [cstring(name)]); assert(handle); dlls.push(handle);
    }
    [dll, user] = dlls;
    heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
    const W = 6, H = 5, n = 67;
    const input = {linear: alloc(n), shared: shared(n)}, decoy = shared(73);
    const bmi = alloc(40), out = alloc(4), stateOut = alloc(16);
    const dib = () => {
      const dc = api('CreateCompatibleDC', 0); assert(dc);
      const d = {dc, bitmap:0, old:0}; surfaces.push(d);
      const header = Buffer.alloc(40); header.writeUInt32LE(40); header.writeInt32LE(W,4);
      header.writeInt32LE(-H,8); header.writeUInt16LE(1,12); header.writeUInt16LE(32,14); put(bmi,header);
      d.bitmap = api('CreateDIBSection',dc,bmi,0,out,0,0); assert(d.bitmap);
      d.bits = r32(out); assert(d.bits);
      d.old = api('SelectObject',dc,d.bitmap); assert(d.old); return d;
    };
    const dst = dib(), independent = dib();
    const clip = api('CreateRectRgn',2,1,5,4); assert(clip); objects.push(clip);
    const empty = api('CreateRectRgn',0,0,0,0); assert(empty); objects.push(empty);
    // These are literal COLORREF values; no production ROP/geometry helper
    // participates in the oracle. Every row is distinguishable.
    const colors = [0x123456,0xabcdef,0x102030,0x998877,0x010203,0xfedcba,
      0x112233,0x445566,0x778899,0xaabbcc,0xddeeff,0x13579b,
      0x2468ac,0x3579bd,0x468ace,0x579bdf,0x68ace0,0x79bdf1,
      0x8ace02,0x9bdf13,0xace024,0xbdf135,0xce0246,0xdf1357,
      0xe02468,0xf13579,0x02468a,0x246802,0x680246,0x802468];
    const flipped = colors.map(c => c ^ 0xffffff);
    const rawPixels = values => {
      const b = Buffer.alloc(W*H*4);
      values.forEach((c,i) => {b[i*4]=(c>>>16)&255;b[i*4+1]=(c>>>8)&255;b[i*4+2]=c&255;});
      return b;
    };
    const original = rawPixels(colors), other = rawPixels(colors.slice().reverse());
    // Deliberately nondefault DC state, preserved by every inversion.
    api('SetTextColor',dst.dc,0x13579b); api('SetBkColor',dst.dc,0x2468ac);
    api('SetBkMode',dst.dc,1); api('SetROP2',dst.dc,7); api('SetTextAlign',dst.dc,6);
    assert(api('MoveToEx',dst.dc,3,2,0));
    const state = dc => {
      const values = ['GetMapMode','GetROP2','GetBkMode','GetBkColor','GetTextColor','GetTextAlign'].map(name=>api(name,dc));
      for(const name of ['GetCurrentPositionEx','GetViewportOrgEx','GetWindowOrgEx','GetViewportExtEx','GetWindowExtEx']) {
        put(stateOut,Buffer.alloc(16,0xcd)); assert.equal(api(name,dc,stateOut+4),1);
        assert.deepEqual(read(stateOut,4),Buffer.alloc(4,0xcd));
        assert.deepEqual(read(stateOut+12,4),Buffer.alloc(4,0xcd)); values.push(...read(stateOut+4,8));
      }
      return values;
    };
    const rows = [
      {name:'rectangle',rect:[1,1,5,4],box:[1,1,5,4],ret:1},
      {name:'app clipping',rect:[0,0,6,5],box:[2,1,5,4],clip:true,ret:1},
      {name:'negative clipped by surface',rect:[-2,-1,3,2],box:[0,0,3,2],ret:1},
      {name:'outside',rect:[8,9,10,11],box:[0,0,0,0],ret:1},
      {name:'zero width',rect:[2,1,2,4],box:[0,0,0,0],ret:0},
      {name:'zero height',rect:[1,2,5,2],box:[0,0,0,0],ret:0},
      {name:'negative width',rect:[5,1,1,4],box:[0,0,0,0],ret:0},
      {name:'negative height',rect:[1,4,5,1],box:[0,0,0,0],ret:0},
      {name:'empty clip',rect:[0,0,6,5],box:[0,0,0,0],empty:true,ret:1},
      {name:'invalid DC',rect:[1,1,5,4],box:[0,0,0,0],dc:0x7fff1234,ret:0},
      {name:'null DC',rect:[1,1,5,4],box:[0,0,0,0],dc:0,ret:0},
      {name:'NULL RECT sentinel',rect:[0,0,0,0],box:[0,0,0,0],pointer:0,ret:0},
      {name:'unmapped RECT sentinel',rect:[0,0,0,0],box:[0,0,0,0],pointer:0x70001000,ret:0},
    ];
    const kinds = process.argv.includes('--linear-only') ? ['linear','linear'] : ['linear','shared'];
    for(const kind of kinds) for(const offset of [16,17,18,19,51]) for(const row of rows) {
      put(dst.bits,original); put(independent.bits,other);
      assert(api('SelectClipRgn',dst.dc,row.empty?empty:row.clip?clip:0));
      const inputs = [input.linear,input.shared,decoy].map((p,j)=>{
        const b=Buffer.from(Array.from({length:j===2?73:n},(_,i)=>(i*17+j*31+queries*3)&255)); put(p,b);return b;
      });
      const rect = Buffer.alloc(16); row.rect.forEach((v,i)=>rect.writeInt32LE(v,i*4));
      rect.copy(inputs[kind==='linear'?0:1],offset); put(input[kind]+offset,rect);
      // NULL/unmapped pointers retain the existing zero sentinel behavior.
      // Observe all 16 bytes without adding validation to the API handler.
      const sentinel=Buffer.alloc(16); new Uint8Array(memory.buffer,sink,16).set(sentinel);
      const beforeState = state(dst.dc), otherState = state(independent.dc);
      console.log(JSON.stringify({begin:row.name,kind,offset,queries}));
      for(let pass=0;pass<2;pass++) {
        api('SetLastError',0x13572468);
        assert.equal(api('InvertRect',row.dc??dst.dc,row.pointer??input[kind]+offset),row.ret,row.name+' BOOL');
        assert.equal(api('GetLastError'),0x13572468,'LastError preserved');
        [input.linear,input.shared,decoy].forEach((p,j)=>assert.deepEqual(read(p,inputs[j].length),inputs[j],'full allocation guards/input immutability'));
        assert.deepEqual(Buffer.from(new Uint8Array(memory.buffer,sink,16)),sentinel,'sentinel unchanged');
        assert.deepEqual(state(dst.dc),beforeState,'DC state preserved');
        assert.deepEqual(state(independent.dc),otherState,'independent DC state preserved');
        const [l,t,r,b]=row.box;
        const expected=colors.map((c,i)=>pass===0 && i%W>=l && i%W<r && Math.floor(i/W)>=t && Math.floor(i/W)<b?flipped[i]:c);
        assert.deepEqual(read(dst.bits,original.length),rawPixels(expected),'literal selected DIB pixels; second invert restores');
        assert.deepEqual(read(independent.bits,other.length),other,'independent DIB unchanged');
        for(let y=0;y<H;y++) for(let x=0;x<W;x++) {
          const visible=!row.empty && (!row.clip || (x>=2 && x<5 && y>=1 && y<4));
          assert.equal(api('GetPixel',dst.dc,x,y),visible?expected[y*W+x]:0xffffffff,'literal public GetPixel/clip');
          assert.equal(api('GetPixel',independent.dc,x,y),colors[W*H-1-y*W-x],'independent public GetPixel');
        }
      }
      queries++;
    }
    for(const p of sharedOwned) assert.equal(api('HeapValidate',heap,0,p),1);
    console.log(JSON.stringify({passed:true,queries,calls,allAlignments:true,exactTail:true,fullGuards:true,literalPixels:true,invertTwice:true}));
  } finally {
    const failures=[], close=fn=>{try{fn();}catch(error){failures.push(error);}};
    for(const d of surfaces.reverse()) {
      if(d.old) close(()=>assert.equal(api('SelectObject',d.dc,d.old),d.bitmap));
      if(d.dc) close(()=>assert.equal(api('DeleteDC',d.dc),1));
      if(d.bitmap) close(()=>assert.equal(api('DeleteObject',d.bitmap),1));
    }
    for(const o of objects) close(()=>assert.equal(api('DeleteObject',o),1));
    for(const p of sharedOwned.reverse()) close(()=>assert.equal(api('HeapFree',heap,0,p),1));
    if(heap) close(()=>assert.equal(api('HeapDestroy',heap),1));
    for(const handle of dlls.reverse()) close(()=>assert.equal(invoke(r32(iat('FreeLibrary')),[handle]),1));
    for(const p of owned.reverse()) close(()=>e.guest_free(p));
    close(()=>assert.equal(e.guest_span_cursor_bytes(),0));close(()=>assert.equal(e.guest_span_overflow_count(),0));
    if(hostCtx.stopAudio) hostCtx.stopAudio();
    if(failures.length) throw new AggregateError(failures,'resource cleanup');
    console.log(JSON.stringify({resourcesClosed:true,queries,calls}));
  }
}
main().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
