#!/usr/bin/env node
'use strict';

// Ordered actual guest API calls: identical SwapBuffers and Flip work, cap
// settings, vblank grid and logical ownership remain separately observable.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('assert/strict');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { bootRenderHarness } = require('./render-helper');
const regions = require('../lib/region-map.generated');
const apis = require('../src/api_table.json');

(async () => {
  const modulePath = process.argv[2] || path.join(__dirname, '../build/wine-assembly.wasm');
  const wasm = fs.readFileSync(modulePath);
  console.log('module sha256', crypto.createHash('sha256').update(wasm).digest('hex'));
  let now=1000;
  const {exports:e,memory,renderer}=await bootRenderHarness({
    prebuiltModule:new WebAssembly.Module(wasm),fonts:'none',
    extraHostOverrides:{get_ticks:()=>now}});
  renderer.scheduleRepaint=()=>{}; // Synchronous API/clock proof; no display claim.
  const pe = fs.readFileSync(path.join(__dirname, 'binaries/calc.exe'));
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length)));
  e.init_dx_com_thunks();
  const read = p => e.guest_read32(p) >>> 0;
  const write = (p, n) => e.guest_write32(p, n >>> 0);
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); return p; };
  const fill = (p, n, value) => { for (let i = 0; i < n; i++) e.guest_write8(p + i, value); };
  const stack = alloc(8192) + 4096;
  let calls = 0; const events=[]; let arm='', operation='';
  const takeYield=()=>{
    const reason=e.get_yield_reason(), sleep=e.get_sleep_yielded()?e.get_sleep_timeout()>>>0:0;
    if(reason===13){const due=e.get_vblank_deadline_ms()>>>0;
      events.push({arm,operation,type:'vblank',at:now,due,tid:e.get_current_thread_id()});
      assert(due>=now);now=due;
    } else if(sleep){events.push({arm,operation,type:'sleep',at:now,ms:sleep,tid:e.get_current_thread_id()});now+=sleep;}
    e.clear_yield();e.set_handler_set_eip(0);
  };
  function invoke(args, object, slot, target) {
    const code = [], word = n => code.push(n & 255, (n >>> 8) & 255, (n >>> 16) & 255, n >>> 24);
    for (const arg of args.slice().reverse()) { code.push(0x68); word(arg); }
    if (object) {
      const method = read(read(object) + slot * 4);
      assert(method, 'published COM method');
      const wa = (method - e.get_image_base() + e.get_guest_base()) >>> 0;
      const view = new DataView(memory.buffer);
      assert.equal(view.getUint32(wa, true), 0xcaca0010, 'public COM dispatch thunk');
      const names = {0:'QueryInterface', 2:'Release', 5:'Blt', 6:'CreateSurface',
        11:'Flip', 12:'GetAttachedSurface', 19:'RestoreDisplayMode', 20:'SetCooperativeLevel',
        21:'SetDisplayMode', 22:'GetSurfaceDesc', 25:'Lock', 32:'Unlock'};
      assert.equal(apis[view.getUint32(wa + 4, true)].name.split('_').pop(), names[slot], 'published slot identity');
      code.push(0xb8); word(object);
      code.push(0x8b, 0x00, 0xff, 0x90); word(slot * 4);
    } else { code.push(0xb8); word(target); code.push(0xff, 0xd0); }
    const result = alloc(8);
    code.push(0xa3); word(result);
    code.push(0x89, 0x25); word(result + 4); code.push(0xc3);
    const pc = alloc(code.length);
    code.forEach((b, i) => e.guest_write8(pc + i, b));
    e.set_esp(stack); e.call_func(pc, 0, 0, 0, 0);
    for (let n = 0; n < 100 && e.get_eip(); n++) {
      e.run(10000); takeYield();
    }
    assert.equal(e.get_eip(), 0, 'bounded guest return');
    assert.equal(read(result + 4), stack - 20, 'exact API stdcall cleanup');
    assert.equal(e.get_esp() >>> 0, stack - 16, 'caller RET');
    calls++;
    return read(result);
  }
  const com = (obj, slot, ...args) => invoke([obj, ...args], obj, slot);
  const ok = hr => assert.equal(hr, 0);
  const guid = words => { const p = alloc(16); words.forEach((n, i) => write(p + i * 4, n)); return p; };
  const iid7 = guid([0x15e65ec0, 0x11d23b9c, 0x60002fb9, 0x5bea9797]);
  const out = alloc(4), dv = new DataView(memory.buffer);
  const thunkWa = regions.BASE.THUNK_BASE;
  const thunk = (thunkWa - e.get_guest_base() + e.get_image_base()) >>> 0;
  const saved = dv.getUint32(thunkWa + 4, true);
  try {
    dv.setUint32(thunkWa + 4, apis.find(a => a.name === 'DirectDrawCreateEx').id, true);
    ok(invoke([0, out, iid7, 0], 0, 0, thunk));
  } finally { dv.setUint32(thunkWa + 4, saved, true); }
  const dd=read(out); assert(dd);
  const api=(name,args)=>{const saved=dv.getUint32(thunkWa+4,true);
    try{dv.setUint32(thunkWa+4,apis.find(a=>a.name===name).id,true);
      return invoke(args,0,0,thunk);
    }finally{dv.setUint32(thunkWa+4,saved,true);}};
  const str=s=>{const p=alloc(s.length+1);Buffer.from(s+'\0').forEach((v,i)=>e.guest_write8(p+i,v));return p;};
  // Ordinary advertised mode, real guest-created top-level cooperative window.
  const hwnd=api('CreateWindowExA',[0,str('STATIC'),str('DirectDraw flip pixels'),
    0x90000000,0,0,640,480,0,0,0,0]);assert(hwnd);
  ok(com(dd,20,hwnd,0x11)); // EXCLUSIVE | FULLSCREEN
  ok(com(dd,21,640,480,32,0,0));
  const desc=alloc(124);fill(desc,124,0);
  [[0,124],[4,0x21],[20,1],[104,0x218]].forEach(([o,v])=>write(desc+o,v));
  ok(com(dd,6,desc,out,0));const front=read(out);assert(front);
  const caps=alloc(16);fill(caps,16,0);write(caps,4);
  const attached=()=>{ok(com(front,12,caps,out));return read(out);};
  const back=attached();assert(back);assert.notEqual(front,back);
  const describe=obj=>{fill(desc,124,0);write(desc,124);ok(com(obj,22,desc));
    assert.deepEqual([read(desc+12),read(desc+8),read(desc+16),read(desc+84)],
      [640,480,2560,32]);return read(desc+104);};
  const roles=[describe(front),describe(back)];
  assert.equal(roles[0]&0x224,0x220);assert.equal(roles[1]&0x224,4);

  const dc=api('GetDC',[hwnd]);assert(dc);
  const context=api('wglCreateContext',[dc]);assert(context);
  assert.equal(api('wglMakeCurrent',[dc,context]),1);
  const step=alloc(1);e.guest_write8(step,0xc3);
  const stepCall=()=>{e.set_esp(stack);e.call_func(step,0,0,0,0);
    for(let n=0;n<100&&e.get_eip();n++){e.run(10000);takeYield();}
    assert.equal(e.get_eip(),0);};
  const rows=[];
  for(const mode of [0,1]) for(const cap of [0,30,60]) for(const logical of [0,1]) {
    const series={};
    for(const kind of ['swap','flip','flip-vsync','flip-novsync']) {
      arm=`mode${mode}-cap${cap}-logical${logical}-${kind}`;
      now=1000;e.test_vblank_reset();e.test_present_frame_reset();
      e.set_present_pace_mode(mode);e.set_present_cap(cap);
      e.set_flip_vsync(kind==='flip-vsync'||kind==='flip-novsync'?1:0);
      e.set_flip_caps(kind==='flip-novsync'?0x400000:0);
      // Separate logical counters from prior arms; set_logical_frame does not reset them.
      e.set_logical_frame(step,logical);
      const p0=e.get_present_paced_count(),f0=e.get_present_frame_ends();
      const l0=e.get_logical_frame_count(),lp0=e.get_logical_frame_paced();
      const first=events.length, times=[];
      for(let i=0;i<80;i++) {
        operation='step';stepCall();
        assert.equal(e.get_logical_frame_owns(),logical);
        for(let repeat=0;repeat<3;repeat++) {
          operation=kind;
          const before=now,ends=e.get_present_frame_ends();
          if(kind==='swap')assert.equal(api('SwapBuffers',[dc]),1);
          else ok(com(front,11,0,kind==='flip-novsync'?9:1));
          assert.equal(e.get_present_frame_ends()-ends,1,'one actual completed API frame end');
          times.push({before,after:now,tid:e.get_current_thread_id(),owns:e.get_logical_frame_owns()});
          now+=2; // Identical fixed guest work in every arm; no clock reads advance time.
        }
      }
      const ev=events.slice(first),sleeps=ev.filter(x=>x.type==='sleep'),blanks=ev.filter(x=>x.type==='vblank');
      const row={arm,mode,cap,logical,kind,frames:e.get_present_frame_ends()-f0,
        steps:e.get_logical_frame_count()-l0,stepSleeps:e.get_logical_frame_paced()-lp0,
        paced:e.get_present_paced_count()-p0,sleeps:sleeps.length,blankParks:blanks.length,
        sleptMs:sleeps.reduce((a,x)=>a+x.ms,0),times,events:ev};
      assert.equal(row.frames,240);assert.equal(row.steps,80);
      if(!cap)assert.equal(row.sleeps,0);
      if(kind!=='flip-vsync')assert.equal(blanks.length,0);
      if(logical&&cap)assert.equal(row.paced,row.stepSleeps,'only the owning step paces');
      if(kind==='flip-vsync'&&cap===60&&!logical)assert.equal(row.paced,0,'display owns 60Hz Flip pacing');
      for(const b of blanks) {
        assert.equal(b.due,e.test_vblank_next_boundary(b.at),'actual park uses virtual refresh grid');
        assert.equal(b.due,Math.ceil((Math.floor(b.at*60/1000)+1)*1000/60),'independent 60 Hz grid');
      }
      if(mode===0&&!logical&&kind!=='flip-vsync'&&cap)times.forEach((t,i)=>
        assert.equal(t.after,1000+Math.ceil(i*1000/cap),'independent rational cap deadline'));
      assert(sleeps.every(x=>x.tid===1));assert(row.times.every(x=>x.tid===1));
      series[kind]=row;rows.push(row);
    }
    for(const kind of ['flip','flip-novsync']) {
      assert.deepEqual(series[kind].times,series.swap.times,'cap parity through actual API paths');
      assert.deepEqual(series[kind].events.map(({operation,arm,...x})=>x),
        series.swap.events.map(({operation,arm,...x})=>x),'ordered sleeps match exactly');
    }
  }
  e.set_logical_frame(0,0);e.set_flip_vsync(0);
  console.log('PASS actual SwapBuffers/Flip cap parity: 48 arms, 11520 repeated frame ends; vsync parks and step sleeps retained');
  if(process.env.PRESENT_PARITY_OUTPUT)fs.writeFileSync(process.env.PRESENT_PARITY_OUTPUT,JSON.stringify({rows,calls},null,2));
})().catch(error=>{console.error(error);process.exitCode=1;});
