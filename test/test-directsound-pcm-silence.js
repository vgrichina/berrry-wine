'use strict';

// Public DirectSound PCM initialization and depth changes, TIDs 1..16.
// Authored PCM only; production host bridge and worklet with finite manual quanta.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { createHostImports } = require('../lib/host-imports');
const { WineVoiceProcessor } = require('../lib/audio-voice-worklet');
const apis = require('../src/api_table.json');
const {systemOperation} = require('../lib/shared-heap');
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

class AudioNode {
  connect(node) { this.target = node; return node; }
  disconnect() { this.target = null; }
}
class Context {
  constructor() {
    this.currentTime = 0; this.state = 'running'; this.sampleRate = 8000;
    this.destination = new AudioNode();
    this.audioWorklet = { addModule: async () => {} };
  }
  createGain() { const n = new AudioNode(); n.gain = { value: 1 }; return n; }
  createStereoPanner() { const n = new AudioNode(); n.pan = { value: 0 }; return n; }
  resume() {}
  close() { this.state = 'closed'; }
}

(async () => {
  const saved = [globalThis.AudioContext, globalThis.AudioWorkletNode], nodes = [];
  globalThis.AudioContext = Context;
  globalThis.AudioWorkletNode = class extends AudioNode {
    constructor(ac, name, options) {
      super(); assert.equal(name, 'wine-voice');
      this.processor = new WineVoiceProcessor({ processorOptions: {
        ...options.processorOptions, contextRate: ac.sampleRate,
      } });
      nodes.push(this);
    }
  };
  let ctx, e, root = 0, buffer = 0, locked = false, pcm = 0, calls = 0;
  const allocations = [], peers = [], sharedAudio = {};
  const contexts = []; let cases = 0;
  try {
    const wasm = fs.readFileSync(process.argv[2] || path.join(__dirname, '../build/wine-assembly.wasm'));
    console.log('module SHA256=' + sha(wasm));
    const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
    ctx = { getMemory: () => memory.buffer, renderer: null, resourceJson: {}, audioClockMs: () => 0 };
    ctx.sharedAudio=sharedAudio;ctx.sharedHeapOperation=systemOperation;contexts.push(ctx);
    const imports = createHostImports(ctx);
    Object.assign(imports.host, { memory, create_thread: () => 0, exit_thread: () => 0,
      terminate_thread: () => 0, create_event: () => 0, set_event: () => 0,
      reset_event: () => 0, wait_single: () => 0, wait_multiple: () => 0,
      com_create_instance: () => 0x80004002 });
    const compiled=await WebAssembly.compile(wasm);
    ({ exports: e } = await WebAssembly.instantiate(compiled, imports)); ctx.exports = e;
    const main=e,mainCtx=ctx;
    const pe = fs.readFileSync(path.join(__dirname, 'binaries/calc.exe'));
    new Uint8Array(memory.buffer).set(pe, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(pe.length)), 'fixture initializes process only; no calculator execution');
    e.init_dx_com_thunks();
    const alloc = n => { const p = main.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
    const read = p => e.guest_read32(p) >>> 0, write = (p, n) => e.guest_write32(p, n >>> 0);
    const raw = (p, n) => new Uint8Array(memory.buffer, e.guest_to_wasm(p) >>> 0, n);
    const guarded = n => { const p = alloc(n + 32) + 16; raw(p - 16, n + 32).fill(0xa5); return p; };
    function check(p, n, values) {
      const expected = new Uint8Array(n + 32).fill(0xa5), view = new DataView(expected.buffer);
      values.forEach((v, i) => view.setUint32(16 + i * 4, v, true));
      assert.deepEqual([...raw(p - 16, n + 32)], [...expected], 'full output and perimeter');
    }
    const stackBase = alloc(8192), stack = stackBase + 4096;
    const result = guarded(8), out = guarded(20), desc = guarded(20), fmt = guarded(20);
    function invoke(args, obj, slot, target) {
      const pc = guarded(256), code = [];
      const word = v => code.push(v & 255, v >>> 8 & 255, v >>> 16 & 255, v >>> 24);
      raw(stackBase, 8192).fill(0xa5); raw(result - 16, 40).fill(0xa5);
      for (const a of args.slice().reverse()) { code.push(0x68); word(a); }
      if (obj) {
        assert.equal(read(read(read(obj) + slot * 4)), 0xcaca0010, 'public COM thunk');
        code.push(0xb8); word(obj); code.push(0x8b, 0, 0xff, 0x90); word(slot * 4);
      } else { code.push(0xb8); word(target); code.push(0xff, 0xd0); }
      code.push(0xa3); word(result); code.push(0x89, 0x25); word(result + 4); code.push(0xc3);
      raw(pc, 256).fill(0x90); raw(pc, code.length).set(code);
      const before = [...raw(pc - 16, 288)];
      const registers = { ebx: 0x13572468, ebp: 0x24681357, esi: 0x35792468, edi: 0x46813579 };
      for (const [r, v] of Object.entries(registers)) e['set_' + r](v);
      e.set_esp(stack); e.call_func(pc, 0, 0, 0, 0);
      for (let n = 0; n < 100 && e.get_eip(); n++) e.run(10000);
      assert.equal(e.get_eip(), 0, 'bounded guest return');
      assert.equal(read(result + 4), stack - 20, 'stdcall cleanup');
      assert.equal(e.get_esp() >>> 0, stack - 16, 'caller RET');
      for (const [r, v] of Object.entries(registers)) assert.equal(e['get_' + r]() >>> 0, v, r);
      assert(raw(stackBase, 3840).every(v => v === 0xa5), 'lower stack guard');
      assert(raw(stack, 4096).every(v => v === 0xa5), 'upper stack guard');
      assert.deepEqual([...raw(pc - 16, 288)], before, 'code and guards unchanged');
      assert.equal(e.guest_span_cursor_bytes(), 0, 'no borrowed guest span');
      assert.equal(e.guest_span_overflow_count(), 0);
      const value = read(result); check(result, 8, [value, stack - 20]);
      calls++; return value;
    }
    const com = (obj, slot, ...args) => invoke([obj, ...args], obj, slot);
    const ok = (obj, slot, ...args) => assert.equal(com(obj, slot, ...args), 0, 'COM slot ' + slot);
    const api = (name, args) => {
      const thunk = e.get_thunk_base() >>> 0, original = read(thunk + 4);
      try { write(thunk + 4, apis.find(a => a.name === name).id); return invoke(args, 0, 0, thunk); }
      finally { write(thunk + 4, original); }
    };

    const snapshot=(p,n)=>Array.from({length:n},(_,i)=>e.guest_read8(p+i));
    const sharedHeap=api('HeapCreate',[0x04000000,4096,0]);assert(sharedHeap);
    const sharedOut=api('HeapAlloc',[sharedHeap,8,64]);assert(sharedOut>=0x80000000&&sharedOut<0x81000000);
    assert.throws(()=>e.guest_to_wasm(sharedOut),/ESHAREDHEAP_LINEAR_ACCESS/);
    const output=()=>{for(let i=0;i<64;i++)e.guest_write8(sharedOut+i,0xa5);return sharedOut+16;};
    const checkOutput=(values)=>{const wanted=new Uint8Array(64).fill(0xa5),dv=new DataView(wanted.buffer);values.forEach((v,i)=>dv.setUint32(16+4*i,v,true));assert.deepEqual(snapshot(sharedOut,64),[...wanted]);};
    const str=guarded(16);raw(str,7).set(Buffer.from('STATIC\0'));
    const hwnd=api('CreateWindowExA',[0,str,0,0,0,0,16,16,0,0,0,0]);assert(hwnd);
    const threadInit=t=>t.init_thread(peers.length,main.get_image_base(),main.get_code_start(),main.get_code_end(),main.get_thunk_base(),main.get_thunk_end(),main.get_num_thunks(),main.get_rsrc_rva());
    const threadImports=c=>{const h=createHostImports(c);Object.assign(h.host,{memory,create_thread:()=>0,exit_thread:()=>0,terminate_thread:()=>0,create_event:()=>0,set_event:()=>0,reset_event:()=>0,wait_single:()=>0,wait_multiple:()=>0,com_create_instance:()=>0x80004002});return h;};
    for(let tid=1;tid<=16;tid++){
      if(tid===1){e=main;ctx=mainCtx;}else{ctx={getMemory:()=>memory.buffer,renderer:null,resourceJson:{},audioClockMs:()=>0,sharedAudio,sharedHeapOperation:systemOperation,threadId:tid};contexts.push(ctx);e=new WebAssembly.Instance(compiled,threadImports(ctx)).exports;ctx.exports=e;threadInit(e);}
      peers.push(e);assert.equal(api('GetCurrentThreadId',[]),tid,'real thread identity');
      assert.equal(api('DirectSoundCreate',[0,output(),0]),0);root=read(sharedOut+16);assert(root);checkOutput([root]);ok(root,6,hwnd,2);
      for(const primary of [true,false])for(const channels of [1,2])for(const bits of [8,16]){
        const block=channels*bits/8,length=primary?65536:32;
        [1|(channels<<16),8000,8000*block,block|(bits<<16),0].forEach((v,i)=>write(fmt+4*i,v));
        [20,primary?1:0x60,primary?0:length,0,primary?0:fmt].forEach((v,i)=>write(desc+4*i,v));
        const beforeFmt=[...raw(fmt-16,52)],beforeDesc=[...raw(desc-16,52)];
        ok(root,3,desc,output(),0);buffer=read(sharedOut+16);assert(buffer);checkOutput([buffer]);
        if(primary)ok(buffer,14,fmt);
        ok(buffer,11,0,length,output(),sharedOut+20,sharedOut+24,sharedOut+28,0);
        pcm=read(sharedOut+16);locked=true;checkOutput([pcm,length,0,0]);
        const edge=[...raw(pcm-8,8),...raw(pcm+length,8)];
        assert(raw(pcm,length).every(v=>v===(bits===8?128:0)), 'T'+tid+' '+(primary?'primary':'secondary')+' '+bits+'bit canonical silence');
        ok(buffer,19,pcm,length,0,0);locked=false;
        const router=sharedAudio.voiceWorkletRouter,ac=ctx._voices._ensureCtx(8000);router.ensureModule(ac);await Promise.resolve();await Promise.resolve();
        ok(buffer,12,0,0,1);let voice=Object.values(ctx._voices._map).find(v=>v.snapshotPlaying),old=voice.workletNode;assert(old,'public Play reaches real processor');
        const quantum=(node,expected,active=true)=>{const l=new Float32Array(expected.length),r=new Float32Array(expected.length);assert.equal(node.processor.process([],[[l,r]]),active);assert.deepEqual([...l],expected);assert.deepEqual([...r],expected);};
        quantum(old,Array(8).fill(0));assert.equal(router.progressOf(voice).bytes,8*block,'actual consumption');
        ok(buffer,18);quantum(old,[0,0],false);assert.equal(router.activeSlots(),0);
        // Same-depth rate/channel reapplication preserves caller PCM. An actual
        // depth change reinitializes device-owned primary storage to silence.
        ok(buffer,11,0,length,output(),sharedOut+20,sharedOut+24,sharedOut+28,0);locked=true;
        const writeOffset=primary?8*block:0,values=[0,.125,-.125,.25];for(let frame=0;frame<4;frame++)for(let ch=0;ch<channels;ch++){
          const at=pcm+writeOffset+(frame*channels+ch)*bits/8,n=bits===8?128+values[frame]*128:values[frame]*32768;e.guest_write8(at,n&255);if(bits===16)e.guest_write8(at+1,(n>>8)&255);
        }
        const authored=[...raw(pcm+writeOffset,4*block)];ok(buffer,19,pcm,length,0,0);locked=false;
        if(primary)ok(buffer,14,fmt);
        assert.deepEqual([...raw(pcm+writeOffset,4*block)],authored,'same encoding preserves PCM');
        if(!primary)ok(buffer,13,0);ok(buffer,12,0,0,1);voice=Object.values(ctx._voices._map).find(v=>v.snapshotPlaying);const live=voice.workletNode;assert.notEqual(live,old);quantum(live,values);
        const beforeProgress=router.progressOf(voice);quantum(old,[0,0],false);assert.deepEqual(router.progressOf(voice),beforeProgress,'retired endpoint cannot advance replacement');
        // Invalid format is rejected without clearing caller PCM or replacing playback.
        if(primary){write(fmt,3|(channels<<16));assert.equal(com(buffer,14,fmt),0x88780064);write(fmt,1|(channels<<16));assert.equal(voice.workletNode,live);assert.deepEqual([...raw(pcm+writeOffset,4*block)],authored);}
        let current = live;
        if (primary) {
          const otherBits = bits === 8 ? 16 : 8, otherBlock = channels * otherBits / 8;
          [1 | (channels << 16), 8000, 8000 * otherBlock, otherBlock | (otherBits << 16), 0]
            .forEach((v, i) => write(fmt + 4 * i, v));
          ok(buffer, 14, fmt); // PRIORITY performs a live stop/change/restart.
          assert(raw(pcm, length).every(v => v === (otherBits === 8 ? 128 : 0)),
            'live depth transition resets primary silence');
          voice = Object.values(ctx._voices._map).find(v => v.snapshotPlaying);
          current = voice.workletNode;
          assert.notEqual(current, live, 'depth change replaces processor');
          const progress = router.progressOf(voice);
          quantum(live, [0, 0], false);
          assert.deepEqual(router.progressOf(voice), progress, 'old format endpoint retired');
          quantum(current, Array(8).fill(0));
          raw(fmt, 20).set(beforeFmt.slice(16, 36));
        }
        ok(buffer, 18); quantum(current, [0, 0], false);
        assert.deepEqual([...raw(pcm-8,8),...raw(pcm+length,8)],edge,'PCM allocation neighbors');
        assert.deepEqual([...raw(fmt-16,52)],beforeFmt,'format and guards');assert.deepEqual([...raw(desc-16,52)],beforeDesc,'descriptor and guards');
        assert.equal(com(buffer,2),0);buffer=0;assert.equal(Object.keys(ctx._voices._map).length,0);cases++;
      }
      assert.equal(com(root,2),0);root=0;
    }
    e=main;ctx=mainCtx;assert.equal(api('HeapFree',[sharedHeap,0,sharedOut]),1);assert.equal(api('HeapDestroy',[sharedHeap]),1);assert.equal(api('DestroyWindow',[hwnd]),1);
    for(const c of contexts)c.stopAudio?.();
    assert.equal(sharedAudio.voiceWorkletRouter.activeSlots(),0);assert(nodes.every(n=>n.target===null),'all endpoints disconnected');
    for(const p of allocations.reverse())main.guest_free(p);
    console.log(JSON.stringify({cases,calls,threads:16,moduleSHA256:sha(wasm),loaderPESHA256:sha(pe),pcm:'literal silence and [0,.125,-.125,.25]',realBrowser:false}));
    console.log('PASS public PCM initialization, depth transition, shared authority, caller guards and retired DSP');
  } finally {
    for(const c of contexts)c.stopAudio?.();
    globalThis.AudioContext=saved[0];globalThis.AudioWorkletNode=saved[1];
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
