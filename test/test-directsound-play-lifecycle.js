'use strict';

// Public factory/x86 COM and actual host PCM consumption. Existing transition,
// cursor, seek, refresh, notify and frequency suites cover valid operations;
// this regression checks undefined Play flag bits BEFORE any playback effect.
// Defined DSBPLAY bits are 0x01..0x20 (including Buffer8 voice management):
// https://learn.microsoft.com/en-us/previous-versions/windows/desktop/ee418074(v=vs.85)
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
  // Each undefined bit is tested with and without LOOPING, on a stopped,
  // one-shot and looping buffer. Rejection must precede even lazy voice open.
  for(let bit=6;bit<32;bit++) for(const low of [0,1]) for(const mode of [-1,0,1]) {
    cases++;
    const b=create(), label=`bit${bit}/low${low}/mode${mode}`;
    equal(com(b,13,8),0,'seek');
    if(mode>=0) {
      equal(com(b,12,0,0,mode),0,'valid Play');
      equal(advance(8),[136,137,138,139,140,141,142,143],'initial audible PCM');
    }
    const pos=mode<0?8:16, before=effects.length;
    equal(com(b,12,0,0,((2**bit)|low)>>>0),0x80070057,label+' invalid flags');
    equal(effects.length,before,label+' no playback effects');
    position(b,pos,label+' rejection preserves cursor');
    equal(status(b),mode<0?0:mode?5:1,label+' rejection preserves status');
    equal(advance(56), mode<0?[]:mode===0?
      Array.from({length:48},(_,i)=>144+i):
      [...Array.from({length:48},(_,i)=>144+i),128,129,130,131,132,133,134,135],
      label+' continued PCM including end/wrap');
    equal(status(b),mode===1?5:0,label+' end status');
    equal(com(b,18),0,'Stop');
    equal(com(b,2),0,'release');
  }
  // Valid lifecycle controls: Stop is idempotent, resume starts at the frozen
  // cursor, looping wraps, and a completed one-shot reports stopped at byte 0.
  for(const loop of [0,1]) {
    const b=create();cases++;
    equal(com(b,12,0,0,loop),0,'control Play');
    equal(advance(16),Array.from({length:16},(_,i)=>128+i),'control PCM');
    equal(com(b,18),0,'control Stop');equal(com(b,18),0,'repeat Stop');
    equal(advance(9),[],'stopped silence');position(b,16,'stopped');
    equal(status(b),0,'stopped status');equal(com(b,12,0,0,loop),0,'resume');
    equal(advance(48),Array.from({length:48},(_,i)=>144+i),'resume through end');
    position(b,0,'end cursor before status poll');equal(status(b),loop?5:0,'end status');
    equal(advance(8),loop?[128,129,130,131,132,133,134,135]:[],'loop versus one-shot');
    equal(com(b,18),0,'final Stop');equal(com(b,2),0,'control release');
  }
  equal(com(root,2),0,'root release');
  equal(Object.keys(hostCtx._voices._map).length,0,'voices closed');
  console.log(JSON.stringify({cases,calls,checks,failures,examples}));
  assert.equal(failures,0,'public Play lifecycle failures');
  console.log('PASS public Play undefined flags preserve audible PCM and lifecycle');
})().catch(error=>{console.error(error.stack);process.exitCode=1;});
