'use strict';

// Initial cursor/status are observations, NOT a native Windows oracle.
// Microsoft documents shared samples and independent controls, but does not
// explicitly specify initial cursor/status in either DuplicateSoundBuffer page.
// https://learn.microsoft.com/en-us/previous-versions/windows/desktop/mt708944(v=vs.85)
// https://learn.microsoft.com/en-us/previous-versions/windows/desktop/ee418041(v=vs.85)
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs'), crypto = require('node:crypto');
const {bootRenderHarness} = require('./render-helper');
const regions = require('../lib/region-map.generated');
const apis = require('../src/api_table.json');

(async () => {
  const bytes = process.argv[2] ? fs.readFileSync(process.argv[2]) : require('./compile-src').compileSrcWasm();
  console.log('module SHA256=' + crypto.createHash('sha256').update(bytes).digest('hex'));
  let now = 1000, calls = 0;
  const chunks = [], pumps = [], observations = [];
  const h = await bootRenderHarness({prebuiltModule:await WebAssembly.compile(bytes),fonts:'none',
    beforeInstantiate(ctx,host) {
      ctx.audioClockMs = () => now;
      ctx.audioTap = () => ({active:true,pcm:c=>chunks.push(c)});
      ctx.registerAudioTapPump = p => pumps.push(p);
      const real = require('../lib/host-imports').createHostImports(ctx).host;
      for (const name of Object.keys(real).filter(n=>n.startsWith('voice_'))) host[name] = real[name];
    }});
  const {exports:e,memory,hostCtx} = h;
  try {
    const pe = fs.readFileSync(require('node:path').join(__dirname,'binaries/calc.exe'));
    new Uint8Array(memory.buffer).set(pe,e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(pe.length)),'process initialization only; no application run');
    e.init_dx_com_thunks();
    const alloc = n => {const p=e.guest_alloc(n)>>>0;assert(p);return p;};
    const wr=(p,v)=>e.guest_write32(p,v>>>0), rd=p=>e.guest_read32(p)>>>0;
    const stack=alloc(8192)+4096, out=alloc(48)+16, desc=alloc(20), fmt=alloc(20);
    const raw=(p,n)=>new Uint8Array(memory.buffer,e.guest_to_wasm(p)>>>0,n);
    raw(out-16,48).fill(0xa5);
    function invoke(args,obj,slot,target) {
      calls++;
      const code=[], word=v=>code.push(v&255,v>>>8&255,v>>>16&255,v>>>24);
      for(const a of args.slice().reverse()){code.push(0x68);word(a);}
      if(obj){assert(rd(rd(obj)+slot*4));code.push(0xb8);word(obj);code.push(0x8b,0,0xff,0x90);word(slot*4);}
      else {code.push(0xb8);word(target);code.push(0xff,0xd0);}
      const result=alloc(8);code.push(0xa3);word(result);code.push(0x89,0x25);word(result+4);code.push(0xc3);
      const pc=alloc(code.length);code.forEach((v,i)=>e.guest_write8(pc+i,v));
      e.set_esp(stack);e.call_func(pc,0,0,0,0);
      for(let i=0;i<100&&e.get_eip();i++)e.run(10000);
      assert.equal(e.get_eip(),0,'finite x86 return');
      assert.equal(rd(result+4),stack-20,'stdcall cleanup');
      assert.equal(e.get_esp()>>>0,stack-16,'caller RET');
      assert.equal(rd(result),0,'public HRESULT / final Release');
      assert.deepEqual([...raw(out-16,16),...raw(out+16,16)],Array(32).fill(0xa5),'output guards');
    }
    const com=(obj,slot,...args)=>invoke([obj,...args],obj,slot);
    const view=new DataView(memory.buffer), wa=regions.BASE.THUNK_BASE, old=view.getUint32(wa+4,true);
    try {
      view.setUint32(wa+4,apis.find(a=>a.name==='DirectSoundCreate').id,true);
      invoke([0,out,0],0,0,(wa-e.get_guest_base()+e.get_image_base())>>>0);
    } finally {view.setUint32(wa+4,old,true);}
    const root=rd(out);
    [0x00010001,1000,1000,0x00080001,0].forEach((v,i)=>wr(fmt+4*i,v));
    [20,0,16,0,fmt].forEach((v,i)=>wr(desc+4*i,v));
    com(root,3,desc,out,0);const source=rd(out);
    function lock(b) {
      com(b,11,0,16,out,out+4,out+8,out+12,0);
      assert.deepEqual([rd(out+4),rd(out+8),rd(out+12)],[16,0,0]);return rd(out);
    }
    function state(b) {
      com(b,4,out,out+4);const cursor=rd(out);
      com(b,9,out);return {cursor,status:rd(out)};
    }
    for (const playing of [false,true]) {
      const p=lock(source), samples=Array.from({length:16},(_,i)=>128+i);
      raw(p,16).set(samples);com(source,19,p,16,0,0);
      com(source,13,4);
      if(playing)com(source,12,0,0,0); // finite, non-looping
      const before=state(source);assert.deepEqual(before,{cursor:4,status:playing?1:0});
      com(root,5,source,out);const duplicate=rd(out);
      const initial=state(duplicate); // Deliberately no native initial-value assertion.
      assert.deepEqual(state(source),before,'creation leaves source state intact');
      observations.push({sourcePlaying:playing,source:before,duplicateInitial:initial});
      const q=lock(duplicate);
      assert.deepEqual(Array.from(raw(q,16)),samples,'known samples shared at creation');
      e.guest_write8(q+8,201);com(duplicate,19,q,16,0,0);
      const shared=lock(source);
      assert.deepEqual(Array.from(raw(shared,16)),[128,129,130,131,132,133,134,135,201,137,138,139,140,141,142,143],
        'duplicate edits visible through original public Lock');
      com(source,19,shared,16,0,0);
      com(duplicate,18);assert.deepEqual(state(source),before,'duplicate Stop independent');
      com(duplicate,13,8);assert.deepEqual(state(source),before,'duplicate seek independent');
      assert.deepEqual(state(duplicate),{cursor:8,status:0},'explicit duplicate seek');
      chunks.length=0;com(duplicate,12,0,0,0);now+=2;pumps.forEach(p=>p());
      assert.deepEqual(chunks.map(c=>Array.from(c.bytes)).sort((a,b)=>a[0]-b[0]),
        playing?[[132,133],[201,137]]:[[201,137]],'literal finite PCM from independent explicit cursors');
      assert.deepEqual(state(duplicate),{cursor:10,status:1});
      assert.deepEqual(state(source),{cursor:playing?6:4,status:playing?1:0});
      com(duplicate,18);com(duplicate,2);com(source,18);
    }
    com(source,2);com(root,2);
    assert.equal(Object.keys(hostCtx._voices._map).length,0,'all voices closed');
    console.log(JSON.stringify({calls,observations,nativeInitialOracle:'unresolved; not asserted'}));
    console.log('PASS public x86 documented sample sharing and independent explicit playback; initial state observed only');
  } finally {hostCtx.stopAudio();}
})().catch(error=>{console.error(error.stack);process.exitCode=1;});
