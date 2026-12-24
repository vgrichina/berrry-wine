'use strict';
// Authored x86/public USER control: paid timer callbacks must leave CPU time
// for an empty query. Capacity never acknowledges a move or changes a deadline.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {createServiceClock} = require('../lib/batch-clock');
const {createHostImports} = require('../lib/host-imports');
const {Win98Renderer} = require('../lib/renderer');
const {createCanvas} = require('../lib/raster-canvas');
const regions = require('../lib/region-map.generated');
const apis = require('../src/api_table.json');
const {APPS} = require('../lib/apps');
const {defaultCpuBlocksPerSecond} = require('../lib/startup-clock');
const u32 = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24];

async function probe(rate) {
  const clock = createServiceClock(rate);
  const memory = new WebAssembly.Memory({initial:8192, maximum:8192, shared:true});
  const renderer = new Win98Renderer(createCanvas(640,480));
  let last;
  Object.assign(renderer, {windows:{}, inputQueue:[], _inputNowMs:()=>clock.getTicks(),
    _buttonHoldFloorMs:-1, _coordinatePressHoverMs:30,
    _publishInputQueueDepth(){}, _applyModifierSides(){}, _wakeMessageWait(){}});
  const ctx = {getMemory:()=>memory.buffer, renderer, guestNowMs:()=>clock.getTicks(),
    resourceJson:{menus:{},dialogs:{},strings:{},bitmaps:{}}};
  const imports = createHostImports(ctx);
  Object.assign(imports.host, {memory, log(){}, log_i32(){},
    check_input(){last=renderer.takeInput(); return last?(last.wParam<<16)|last.msg:0;},
    check_input_hwnd(){return last.hwnd;}, check_input_lparam(){return last.lParam;}});
  clock.wrapImports(imports.host);
  const raw = await WebAssembly.instantiate(fs.readFileSync('build/wine-assembly.wasm'), imports);
  const instance = clock.wrapInstance(raw.instance), e = ctx.exports = instance.exports;
  const thunk=0x7500000, stack=0x510000, msg=0x520000, proc=0x401000, work=0x402000, h=0x10001;
  const names=['PeekMessageA','SetTimer','KillTimer','DispatchMessageA'];
  e.init_thread(0,0x400000,0x400000,0x600000,thunk,thunk+names.length*8,names.length,0);
  e.set_current_thread_id(1);
  const dv = new DataView(memory.buffer), wa=p=>e.guest_to_wasm(p)>>>0;
  const put=(p,v)=>dv.setUint32(wa(p),v>>>0,true), read=p=>dv.getUint32(wa(p),true);
  names.forEach((name,i)=>dv.setUint32(regions.BASE.THUNK_BASE+i*8+4,apis.find(a=>a.name===name).id,true));
  const code=(p,b)=>new Uint8Array(memory.buffer).set(b,wa(p));
  code(proc,[0x8b,0x44,0x24,8,0xa3,...u32(0x530000),0x31,0xc0,0xc2,16,0]);
  // Real interpreted work, not a timer adjustment or host-clock increment.
  // The slow-CPU negative must fit BELOW the existing 250ms hover starvation
  // release. A 30000-iteration loop at 5000 blocks/s takes seconds, so DOWN
  // legitimately escapes before this fixture can observe a due timer.
  const slow = rate === 5000, attempts = slow ? 3 : 12;
  code(work,[0xb9,...u32(slow ? 300 : 30000),0x49,0x75,0xfd,0xc3]);
  e.set_hwnd_base(h+1); e.wnd_table_set(h,proc); e.wnd_set_style_export(h,0x10000000);
  const win={hwnd:h,visible:true,wasm:instance,wasmMemory:memory};
  renderer.windows[h]=win; renderer.wasm=instance; renderer.wasmMemory=memory;
  function run(p,args=[]) {
    [0,...args].forEach((v,i)=>put(stack+4*i,v));
    e.clear_yield(); e.set_esp(stack); e.set_eip(p); e.run(100000);
    assert.equal(e.get_eip(),0,'bounded authored x86 return');
    assert.equal(e.get_esp(),stack+4*(args.length+1),'stdcall balance');
    return e.get_eax();
  }
  const api=(name,args)=>run(thunk+names.indexOf(name)*8,args);
  const peek=()=>api('PeekMessageA',[msg,0,0,0,1]);
  for(let n=0;peek();n++) assert(n<32,'startup drain');
  assert(win._nativeInputPumpCompletion);
  api('SetTimer',[h,1,50,0]);
  const move={hwnd:h,msg:0x200,wParam:0,lParam:0x0014000a,mouseX:10,mouseY:20};
  const down={...move,msg:0x201,wParam:1};
  renderer.inputQueue.push(move,down);
  assert.equal(peek(),1); assert.equal(read(msg+4),0x200);
  api('DispatchMessageA',[msg]);
  const pending=renderer._pointerMoves[h];
  let timers=0, empty=false;
  for(let n=0;n<attempts;n++) {
    run(work);
    if(slow) assert(clock.getTicks()-pending.at<200,'negative stays below native starvation release');
    assert.equal(pending.polled,false,'paid work/time/callback return alone cannot acknowledge hover');
    assert.equal(renderer.inputQueue[0],down,'exact original DOWN retained');
    if(!peek()){empty=true;break;}
    assert.equal(read(msg+4),0x113); timers++;
    api('DispatchMessageA',[msg]);
  }
  const paid=clock.retiredBlocks();
  assert(paid>0n); assert.equal(clock.state.pausedMs,0);
  assert.equal(clock.getTicks(),Number(paid*1000n/BigInt(rate)),'all work charged');
  const before=clock.getTicks();
  for(let i=0;i<100;i++) assert.equal(clock.getTicks(),before,'reads never mint time');
  if(empty) {
    assert(pending.polled,'only real native empty query acknowledges');
    // At this capacity the 30ms floor can still hold DOWN after emptiness.
    api('KillTimer',[h,1]);
    for(let n=0;clock.getTicks()<pending.at+30;n++){assert(n<32);run(work);}
    assert.equal(peek(),1); assert.equal(read(msg+4),0x201);
    api('DispatchMessageA',[msg]);
    assert.equal(read(0x530000),0x201,'actual button callback executes');
    for(let n=0;peek();n++) {
      assert(n<16,'bounded native activation-message drain');
      assert.notEqual(read(msg+4),0x113,'cancelled timer cannot reappear');
      api('DispatchMessageA',[msg]);
    }
    api('SetTimer',[h,2,50,0]);
    const timerRow=regions.BASE.TIMER_TABLE;
    const deadline=dv.getUint32(timerRow+12,true)+50;
    let fired=false;
    for(let n=0;n<32;n++) {
      run(work);
      const due=clock.getTicks()>=deadline, got=peek();
      assert.equal(!!got,due,'unchanged 50ms timer deadline: neither early nor suppressed');
      if(got){
        assert.equal(read(msg+4),0x113); assert.equal(read(msg+8),2);
        api('DispatchMessageA',[msg]);
        assert.equal(read(0x530000),0x113,'actual timer callback executes');
        fired=true;break;
      }
    }
    assert(fired,'paid CPU work still delivers due timer');
  } else {
    assert.equal(timers,attempts); assert(!pending.polled); assert.equal(renderer.inputQueue[0],down);
    api('KillTimer',[h,1]); assert.equal(peek(),0,'real cancellation/exhaustion still works');
  }
  clearTimeout(renderer._buttonHoldTimer);
  return {empty,timers,paid:String(paid)};
}
(async()=>{
  assert.equal((await probe(5000)).empty,false,'old capacity keeps periodic timer permanently due');
  const rate=defaultCpuBlocksPerSecond({appCpuBlocksPerSecond:APPS.aoe2.cliCpuBlocksPerSecond});
  assert.equal((await probe(rate)).empty,true,'registered CPU must finish paid work within the unchanged timer budget');
  console.log('PASS AoE II authored x86 paid USER timer pump; original DOWN and hover floor preserved');
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
