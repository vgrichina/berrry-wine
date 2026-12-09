'use strict';

// Public factory/x86 COM, deterministic PCM tap. Completion must preserve the
// same cursor regardless of query order; replay uses that stopped cursor.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const {bootRenderHarness} = require('./render-helper');
const regions = require('../lib/region-map.generated');
const apis = require('../src/api_table.json');
let checks = 0, failures = 0, cases = 0, calls = 0;
const examples = [];
function equal(actual, expected, name) {
  checks++;
  try { assert.deepEqual(actual, expected, name); }
  catch { failures++; if (examples.length < 30) examples.push({name, actual, expected}); }
}
(async () => {
  const input = process.argv[2] ? fs.readFileSync(process.argv[2]) : require('./compile-src').compileSrcWasm();
  const bytes = input[0] === 31 ? zlib.gunzipSync(input) : input[0] === 0 ? input : zlib.brotliDecompressSync(input);
  console.log('module SHA256=' + crypto.createHash('sha256').update(bytes).digest('hex'));
  let clock = 1000;
  const chunks = [], pumps = [], effects = [];
  const h = await bootRenderHarness({prebuiltModule: await WebAssembly.compile(bytes), fonts:'none',
    beforeInstantiate(ctx, host) {
      ctx.audioClockMs = () => clock;
      ctx.audioTap = () => ({active:true, pcm:c => chunks.push(...c.bytes)});
      ctx.registerAudioTapPump = p => pumps.push(p);
      const real = require('../lib/host-imports').createHostImports(ctx).host;
      for (const name of ['voice_open','voice_play_ring','voice_stop','voice_close']) {
        host[name] = (...args) => { effects.push(name); return real[name](...args); };
      }
    }});
  const {exports:e, memory, hostCtx} = h;
  const pe = fs.readFileSync(require('node:path').join(__dirname,'binaries/calc.exe'));
  new Uint8Array(memory.buffer).set(pe,e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length)), 'fixture initializes process only');
  e.init_dx_com_thunks();
  const alloc = n => { const p=e.guest_alloc(n)>>>0; assert(p); return p; };
  const wr=(p,v)=>e.guest_write32(p,v>>>0), rd=p=>e.guest_read32(p)>>>0;
  const stack=alloc(8192)+4096;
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
    equal(rd(result+4),stack-20,'stdcall cleanup');equal(e.get_esp()>>>0,stack-16,'caller RET');
    return rd(result);
  }
  const com=(obj,slot,...args)=>invoke([obj,...args],obj,slot);
  const out=alloc(8),desc=alloc(20),fmt=alloc(20),cells=Array.from({length:4},()=>alloc(4));
  const view=new DataView(memory.buffer),wa=regions.BASE.THUNK_BASE,saved=view.getUint32(wa+4,true);
  try {
    view.setUint32(wa+4,apis.find(a=>a.name==='DirectSoundCreate').id,true);
    equal(invoke([0,out,0],0,0,(wa-e.get_guest_base()+e.get_image_base())>>>0),0,'factory');
  } finally {view.setUint32(wa+4,saved,true);}
  const root=rd(out);
  [0x00010001,1000,1000,0x00080001,0].forEach((v,i)=>wr(fmt+4*i,v));
  function create() {
    [20,0,64,0,fmt].forEach((v,i)=>wr(desc+4*i,v));
    equal(com(root,3,desc,out,0),0,'create small PCM');
    const b=rd(out);
    equal(com(b,11,0,64,...cells,0),0,'Lock');
    equal(cells.slice(1).map(rd),[64,0,0],'contiguous lock');
    const p=rd(cells[0]);
    for(let i=0;i<64;i++) e.guest_write8(p+i,128+i);
    equal(com(b,19,p,64,0,0),0,'Unlock');
    return b;
  }
  const pump=()=>pumps.forEach(p=>p());
  const advance=n=>{chunks.length=0;clock+=n;pump();return chunks.slice();};
  const status=b=>{equal(com(b,9,out),0,'status result');return rd(out);};
  function position(b,n,label) {
    equal(com(b,4,out,out+4),0,label+' result');
    equal(rd(out),n,label+' play');
    equal(rd(out+4),(n+15)%64,label+' write');
  }

  for (const origin of [0,8,56]) for (const order of ['position-first','status-first','null-status-first']) {
    cases++;
    const b=create(), label=origin+'/'+order;
    equal(com(b,13,origin),0,'seek');equal(com(b,12,0,0,0),0,'one-shot');
    equal(advance(80),Array.from({length:64-origin},(_,i)=>128+origin+i),label+' finite tail PCM');
    if(order==='position-first')position(b,0,label+' before status');
    if(order==='null-status-first')equal(com(b,9,0),0,'null status');
    equal(status(b),0,label+' completed status');
    position(b,0,label+' after status');equal(status(b),0,'repeat completed status');position(b,0,'repeat completed cursor');
    equal(advance(16),[],'completed silence');
    equal(com(b,18),0,'completed Stop');position(b,0,'completed Stop cursor');
    equal(com(b,12,0,0,0),0,'completed replay');
    equal(advance(8),[128,129,130,131,132,133,134,135],'replay from completed cursor');
    equal(com(b,18),0,'live Stop');position(b,8,'live Stop freezes cursor');
    equal(advance(8),[],'Stop silence');
    equal(com(b,13,32),0,'stopped seek');position(b,32,'stopped seek cursor');
    equal(status(b),0,'stopped status');position(b,32,'stopped query preserves seek');
    equal(com(b,12,0,0,1),0,'loop Play');
    equal(advance(40),Array.from({length:40},(_,i)=>128+(32+i)%64),'loop PCM wrap');
    equal(status(b),5,'loop remains live');position(b,8,'loop cursor');
    equal(com(b,13,56),0,'live loop seek');
    equal(advance(8),[184,185,186,187,188,189,190,191],'live seek PCM');
    equal(status(b),5,'loop wrap status');position(b,0,'loop wraps without completion');
    equal(com(b,18),0,'stop loop');equal(com(b,2),0,'release');
  }
  equal(com(root,2),0,'root release');equal(Object.keys(hostCtx._voices._map).length,0,'voices closed');
  console.log(JSON.stringify({cases,calls,checks,failures,examples}));
  assert.equal(failures,0,'completed cursor observation order and lifecycle controls');
  console.log('PASS public completed one-shot cursor order, replay/Stop/seek/loop');
})().catch(error=>{console.error(error.stack);process.exitCode=1;});
