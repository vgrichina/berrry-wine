#!/usr/bin/env node
'use strict';

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Emulator game shader compatibility: public compiled-x86 COM output and lifetime.
async function main() {
  const wasm = fs.readFileSync(process.argv[2] || require('node:path').join(__dirname, '../build/wine-assembly.wasm'));
  console.log('module sha256', crypto.createHash('sha256').update(wasm).digest('hex'));
  const { exports: e, memory } = await bootRenderHarness({
    fonts: 'none', width: 16, height: 16, prebuiltModule: new WebAssembly.Module(wasm),
    beforeInstantiate(ctx) {
      ctx.d3d9GpsBackend = 'software'; ctx.d3d9Programmable = true;
      ctx.createCanvas = (w, h) => require('../lib/canvas-compat').createCanvas(w, h);
    },
  });
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0); e.init_dx_com_thunks();
  const allocations = [];
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const w = (p, v) => e.guest_write32(p, v), r = p => e.guest_read32(p) >>> 0;
  const string = s => {
    const b = Buffer.from(s + '\0', 'latin1'), p = alloc(b.length);
    b.forEach((v, i) => e.guest_write8(p + i, v)); return p;
  };
  const stack = alloc(4096) + 2048, entries = {};
  let calls = 0;
  function call(entry, args, object = 0, slot = 0) {
    const body = [], dword = v => {
      const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b);
    };
    for (const arg of args.slice().reverse()) { body.push(0x68); dword(arg); }
    if (object) {
      assert.equal(r(entry), 0xcaca0010, 'published COM thunk');
      body.push(0xb8); dword(object);
      body.push(0x8b, 0x00, 0xff, 0x90); dword(slot * 4);
    } else { body.push(0xb8); dword(entry); body.push(0xff, 0xd0); }
    body.push(0xc3);
    const code = alloc(body.length);
    body.forEach((v, i) => e.guest_write8(code + i, v));
    const argBase = stack - args.length * 4, lowGuard = argBase - 8;
    w(lowGuard, 0x1234abcd); w(stack, 0); w(stack + 4, 0xabcd1234);
    const saved = { ebx: 0x12345678, esi: 0x23456789, edi: 0x3456789a, ebp: 0x456789ab };
    for (const [reg, value] of Object.entries(saved)) e[`set_${reg}`](value);
    e.set_esp(stack); e.clear_yield(); e.set_eip(code);
    for (let i = 0; i < 64 && e.get_eip(); i++) {
      e.run(64);
      if (e.get_yield_reason()) {
        assert.equal(e.get_yield_reason(), 5, 'only expected DLL unload yield');
        const outcome = require('../lib/dll-loader').serviceDllUnload({ exports: e, memoryBuffer: memory.buffer });
        assert(outcome && !outcome.terminal, 'public DLL unload completed');
      }
    }
    assert.equal(e.get_eip(), 0, 'bounded guest return');
    assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall stack cleanup');
    assert.equal(r(lowGuard), 0x1234abcd); assert.equal(r(stack + 4), 0xabcd1234);
    assert.deepEqual(args.map((_, i) => r(argBase + i * 4)), args.map(v => v >>> 0));
    for (const [reg, value] of Object.entries(saved)) assert.equal(e[`get_${reg}`]() >>> 0, value, reg);
    assert.equal(e.guest_span_cursor_bytes(), 0, 'every public return releases spans');
    calls++; return e.get_eax() >>> 0;
  }
  const dll = call(r(iat('LoadLibraryA')), [string('d3d9.dll')]); assert(dll);
  const user = call(r(iat('LoadLibraryA')), [string('user32.dll')]); assert(user);
  const kernel = call(r(iat('GetModuleHandleA')), [string('kernel32.dll')]); assert(kernel);
  function api(name, ...args) {
    if (!entries[name]) {
      const module = /^Heap/.test(name) ? kernel : /Window/.test(name) ? user : dll;
      entries[name] = call(r(iat('GetProcAddress')), [module, string(name)]); assert(entries[name], name);
    }
    return call(entries[name], args);
  }
  const com=(object,slot,...args)=>call(r(r(object)+slot*4),[object,...args],object,slot);
  let hwnd=0,parent=0,device=0,heap=0,shared=0,shader=0,external=0,bound=false;
  const capacity=36,words=[0xfffe0101,1,0xc00f0000,0x90e40000,0xffff]; // vs_1_1: mov oPos, v0; end.
  try {
    hwnd=api('CreateWindowExA',0,string('STATIC'),string('D3D9 vertex shader output'),0x10000000,0,0,16,16,0,0,0,0); assert(hwnd);
    parent=api('Direct3DCreate9',32); assert(parent);
    const pp=alloc(56),out=alloc(4);
    for(let i=0;i<56;i+=4)w(pp+i,0);
    [16,16,22,1,0,0,1,hwnd,1].forEach((v,i)=>w(pp+i*4,v));
    assert.equal(com(parent,16,0,1,hwnd,0x40,pp,out),0);device=r(out);assert(device);
    const apis=require('../src/api_table.json');
    for(const [slot,name]of [[91,'CreateVertexShader'],[92,'SetVertexShader'],[93,'GetVertexShader']])
      assert.equal(r(r(r(device)+slot*4)+4),apis.find(a=>a.name==='IDirect3DDevice9_'+name).id,'published '+name);
    heap=api('HeapCreate',0x04000000,4096,0);assert(heap);
    shared=api('HeapAlloc',heap,8,capacity);assert(shared);
    assert(shared>=0x80000000&&shared<0x81000000,'allocated shared authority');
    assert.equal(api('HeapSize',heap,0,shared),capacity);
    assert.equal(api('HeapValidate',heap,0,shared),1);
    const linear=alloc(capacity),all=[linear,shared];
    assert.notEqual(linear,shared);assert(linear<0x80000000);
    const bytes=p=>Buffer.from(Array.from({length:capacity},(_,i)=>e.guest_read8(p+i)));
    function get(p,expected,label,keep=false){
      for(const [k,q]of all.entries())for(let i=0;i<capacity;i++)e.guest_write8(q+i,(0x53+i*17+k*71)&255);
      const before=all.map(bytes),index=all.indexOf(p);
      assert.equal(com(device,93,p+16),0,label+' HRESULT');
      if(expected)external++;
      assert.equal(r(p+16),expected,label+' COM pointer');
      const after=bytes(p);
      assert.deepEqual(after.subarray(0,16),before[index].subarray(0,16),label+' prefix guards');
      assert.deepEqual(after.subarray(20),before[index].subarray(20),label+' suffix guards');
      assert.deepEqual(bytes(all[1-index]),before[1-index],label+' unrelated allocation');
      if(expected&&!keep){assert.equal(com(r(p+16),2),--external,label+' returned reference Release');}
      console.log(label+' PASS pointer, HRESULT, 32 guard bytes, unrelated allocation, ABI and span cleanup');
    }
    get(linear,0,'default linear');get(shared,0,'default allocated shared');
    assert.equal(com(device,93,0),0x8876086c,'NULL output invalid call');
    const code=alloc(words.length*4);words.forEach((v,i)=>w(code+i*4,v));
    w(out,0);assert.equal(com(device,91,code,out),0,'authored valid vs_1_1 creation');
    shader=r(out);assert(shader);external=1;
    assert.equal(com(device,92,shader),0,'bind');bound=true;
    assert.equal(com(shader,2),0,'release creator; binding keeps shader internally alive');external=0;
    get(linear,shader,'bound linear');
    get(shared,shader,'bound allocated shared');
    get(shared,shader,'retained allocated shared',true);
    assert.equal(com(device,92,0),0,'unbind while returned external reference survives');bound=false;
    const size=alloc(4),copy=alloc(words.length*4);
    w(size,words.length*4);
    assert.equal(com(shader,4,copy,size),0,'returned shader remains callable after unbind');
    assert.equal(r(size),words.length*4);
    assert.deepEqual(words.map((_,i)=>r(copy+i*4)),words,'authored bytecode retained');
    assert.equal(com(shader,1),2,'returned reference supports AddRef');external++;
    assert.equal(com(shader,2),1);external--;
    assert.equal(com(shader,2),0,'last returned reference retires object');external=0;shader=0;
    get(linear,0,'unbound linear');get(shared,0,'unbound allocated shared');
    assert.equal(api('HeapValidate',heap,0,shared),1);
  } finally {
    const errors=[],clean=fn=>{try{fn();}catch(error){errors.push(error);}};
    if(bound)clean(()=>{assert.equal(com(device,92,0),0);bound=false;});
    while(external>0){external--;clean(()=>com(shader,2));}
    if(device)clean(()=>assert.equal(com(device,2),0,'final device Release'));
    if(parent)clean(()=>assert.equal(com(parent,2),0,'final parent Release'));
    if(hwnd)clean(()=>assert.equal(api('DestroyWindow',hwnd),1));
    if(shared)clean(()=>assert.equal(api('HeapFree',heap,0,shared),1));
    if(heap)clean(()=>assert.equal(api('HeapDestroy',heap),1));
    clean(()=>assert.equal(call(r(iat('FreeLibrary')),[user]),1));
    clean(()=>assert.equal(call(r(iat('FreeLibrary')),[dll]),1));
    for(const p of allocations.reverse())clean(()=>e.guest_free(p));
    if(errors.length)throw new AggregateError(errors,'fixture cleanup');
    console.log('cleanup PASS shader references/binding, device, parent, window, heap allocation, heap, DLLs and guest allocations');
  }
  console.log(JSON.stringify({passed:true,calls,readbacks:7,moduleSHA256:crypto.createHash('sha256').update(wasm).digest('hex'),
    loaderPESHA256:crypto.createHash('sha256').update(pe).digest('hex'),guards:32,resourcesClosed:true}));
}
main().catch(error=>{console.error(error);process.exitCode=1;});

