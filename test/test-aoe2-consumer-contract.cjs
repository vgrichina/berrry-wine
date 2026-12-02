'use strict';
// Contract limitation, not a readiness repair. Authored x86 and fixture-private
// authoritative/staging writes only; no game bytes or private game predicates.
// Uses the native callback/hover units' maintained host imports and USER ABI.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const {createHostImports} = require('../lib/host-imports');
const {Win98Renderer} = require('../lib/renderer');
const {createCanvas} = require('../lib/raster-canvas');
const regions = require('../lib/region-map.generated');
const apis = require('../src/api_table.json');
const CALLBACKS = 5, INSTRUCTION_CAP = 1000;
const thunk = 0x7500000, stack = 0x510000, msg = 0x520000;
const proc = 0x401000, caller = 0x402000, consumer = 0x403000;
const helper = 0x404000, rec = 0x530000, h = 0x10001;
// rec: depth, inner continuations, outer continuations; +24 POINT;
// +32 authoritative value/count; +40 staging value/count.
const names = ['PeekMessageA', 'DispatchMessageA', 'GetCursorPos', 'SetTimer', 'KillTimer'];
const u32 = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24];
const push = n => [0x68, ...u32(n)];
const call = n => [0xb8, ...u32(n), 0xff, 0xd0];

async function witness(bytes, deferred) {
  const memory = new WebAssembly.Memory({initial:8192, maximum:8192, shared:true});
  const dv = new DataView(memory.buffer), r = new Win98Renderer(createCanvas(640, 480));
  let last = null, ticks = 0, importsSeen = null;
  const delivered = [];
  // Disable only the elapsed floor, keeping the native exhaustion gate active.
  // Guest ticks below schedule real periodic timers; they never admit DOWN.
  Object.assign(r, {windows:{}, inputQueue:[], _inputNowMs:()=>0,
    _buttonHoldFloorMs:-1, _coordinatePressHoverMs:0,
    _publishInputQueueDepth(){}, _applyModifierSides(){}, _wakeMessageWait(){}});
  const ctx = {getMemory:()=>memory.buffer, renderer:r, guestNowMs:()=>ticks,
    resourceJson:{menus:{}, dialogs:{}, strings:{}, bitmaps:{}}};
  const imports = createHostImports(ctx);
  Object.assign(imports.host, {memory, log(){}, log_i32(){},
    check_input(){
      last = r.takeInput(); if (last) delivered.push(last);
      return last ? (last.wParam << 16) | last.msg : 0;
    },
    check_input_hwnd(){return last.hwnd;}, check_input_lparam(){return last.lParam;}});
  // Observe every host function without substituting a result or notification.
  for (const [name, original] of Object.entries(imports.host)) {
    if (typeof original !== 'function') continue;
    imports.host[name] = function(...args) {
      const result = original.apply(this, args);
      importsSeen?.push({name, args, result});
      return result;
    };
  }
  const {instance} = await WebAssembly.instantiate(bytes, imports);
  const e = ctx.exports = instance.exports;
  e.init_thread(0, 0x400000, 0x400000, 0x600000, thunk, thunk + names.length * 8, names.length, 0);
  const wa = p => e.guest_to_wasm(p) >>> 0;
  const read = p => dv.getUint32(wa(p), true);
  const write = (p, n) => dv.setUint32(wa(p), n, true);
  const code = (p, a) => new Uint8Array(memory.buffer).set(a, wa(p));
  names.forEach((name, i) => dv.setUint32(regions.BASE.THUNK_BASE + i * 8 + 4,
    apis.find(a => a.name === name).id, true));
  e.set_hwnd_base(h + 1); e.wnd_table_set(h, proc); e.wnd_set_style_export(h, 0x10000000);
  const win = {hwnd:h, visible:true, wasm:instance, wasmMemory:memory};
  r.windows[h] = win; r.wasm = instance; r.wasmMemory = memory;
  // Outer and inner WNDPROCs both execute an actual nested filtered Peek.
  // Only depth one dispatches the inner callback. RET 16 restores its caller.
  code(proc, [0xff,0x05,...u32(rec),
    ...[1,0x400,0x400,0,msg+128].flatMap(push), ...call(thunk),
    0x83,0x3d,...u32(rec),1,0x75,18,
    ...push(msg+64), ...call(thunk+8), 0xff,0x05,...u32(rec+4),
    0xff,0x0d,...u32(rec), 0xb8,...u32(42),0xc2,16,0]);
  code(caller, [...push(msg), ...call(thunk+8),
    0xff,0x05,...u32(rec+8), ...call(consumer), 0xc3]);
  code(consumer, [...push(rec+24), ...call(thunk+16), ...call(helper), 0xc3]);
  // Same shape and returns, different destination of the private commit.
  const target = deferred ? rec+40 : rec+32;
  code(helper, [0xa1,...u32(rec+24),0x03,0x05,...u32(rec+28),
    0xa3,...u32(target),0xff,0x05,...u32(target+4),0xc3]);
  for (const [off, value] of [[0,h],[4,0x20],[8,0],[12,0]]) write(msg+64+off, value);

  function api(name, args) {
    [0,...args].forEach((v,i)=>write(stack+4*i,v));
    e.clear_yield(); e.set_esp(stack); e.set_eip(thunk+names.indexOf(name)*8);
    e.run(INSTRUCTION_CAP);
    assert.equal(e.get_eip(),0, `${name} instruction cap`);
    assert.equal(e.get_esp(),stack+4*(args.length+1), `${name} stdcall balance`);
    return e.get_eax();
  }
  const peek = () => api('PeekMessageA',[msg,0,0,0,1]);
  for (let n=0; peek(); n++) assert(n<32,'bounded startup drain');
  assert(win._nativeInputPumpCompletion);
  const move = {hwnd:h,msg:0x200,wParam:0,lParam:0x0014000a,mouseX:10,mouseY:20};
  const down = {...move,msg:0x201,wParam:1};
  // Public cursor import reads the renderer's ordinary cursor state.
  r._mouseX = 10; r._mouseY = 20;
  r.inputQueue.push(move,down);
  const history = [], entries = [], returns = [], active = [];
  importsSeen = history;
  assert.equal(api('SetTimer',[h,17,10,0]),17);
  assert.equal(peek(),1); assert.equal(read(msg+4),0x200);
  const pending = r._pointerMoves[h], generation = e.wnd_lookup_generation(h);
  const associated = () => pending.event===move && r._pointerMoves[h]===pending &&
    pending.window===win && r.windows[h]===win && win.wasmMemory===memory && win.visible &&
    !win._lookupProcess?.exited && e.get_current_thread_id()===1 &&
    e.get_window_thread(h)===1 && e.wnd_lookup_generation(h)===generation;
  const held = () => {
    assert(associated(),'exact originating move and native lifetime');
    assert.equal(r.inputQueue[0],down,'exact original DOWN retained');
    assert.equal(pending.nativePump,true); assert.equal(pending.pending,true);
    assert.equal(pending.polled,false);
  };
  for (let n=0;n<CALLBACKS;n++) {
    if (n) {
      ticks = n*20;
      assert.equal(peek(),1); assert.equal(read(msg+4),0x113);
      assert.equal(read(msg+8),17); assert.equal(read(msg+12),0);
    }
    held(); write(stack,0); e.clear_yield(); e.set_esp(stack); e.set_eip(caller);
    let sawInner = false, maxDepth = 0;
    for (let steps=0;;steps++) {
      assert(steps<INSTRUCTION_CAP,'bounded actual x86 execution');
      const pc=e.get_eip(), sp=e.get_esp();
      if (active.length && pc===active.at(-1).returnPC) {
        const frame=active.pop();
        assert.equal(sp,frame.expectedESP); assert(associated());
        returns.push({...frame,pc,sp,eax:e.get_eax()});
        if (frame.kind==='inner') {
          sawInner=true; assert.equal(read(rec+8),n,'inner return cannot finish outer');
          assert.equal(active.at(-1).kind,'outer');
        }
      }
      if (pc===proc || pc===helper) {
        const kind=pc===helper?'helper':active.length?'inner':'outer';
        const frame={id:entries.length+1,kind,parent:active.at(-1)?.id??null,
          entryPC:pc,entryESP:sp,returnPC:read(sp),expectedESP:sp+(pc===proc?20:4)};
        assert(associated()); entries.push(frame); active.push(frame);
      }
      maxDepth=Math.max(maxDepth,read(rec)); held();
      if (!pc) break;
      e.run(1);
    }
    assert.equal(active.length,0); assert(sawInner); assert.equal(maxDepth,2);
    assert.equal(read(rec),0); assert.equal(read(rec+4),n+1); assert.equal(read(rec+8),n+1);
    assert.equal(e.get_esp(),stack+4); held();
    assert.deepEqual([read(rec+24),read(rec+28)],[10,20]);
    assert.equal(read(target),30); assert.equal(read(target+4),n+1);
    assert.equal(read(deferred?rec+36:rec+44),0,'other destination never commits');
  }
  assert.equal(entries.length,CALLBACKS*3); assert.equal(returns.length,entries.length);
  ticks = CALLBACKS*20; // The next periodic tick is due when KillTimer removes it.
  assert.equal(api('KillTimer',[h,17]),1); held();
  assert.equal(peek(),0,'real unfiltered owner exhaustion'); assert(pending.polled);
  assert.equal(r.inputQueue[0],down,'empty query itself does not dequeue DOWN');
  assert.equal(peek(),1); assert.equal(read(msg+4),0x201);
  assert.deepEqual(delivered,[move,down]);
  assert.equal(delivered[1],down); assert.equal(r.inputQueue.length,0);
  assert.equal(pending.pending,false);
  importsSeen = null;

  // Returned frames cannot transfer completion to a replacement/retired owner
  // or a destroyed/reused native generation. These controls observe refusal.
  for (const mode of ['wrongmemory','wrongthread','replacement','hidden','retired']) {
    const saved={...pending,pending:true,polled:false}; r._pointerMoves[h]=saved;
    win.visible=mode!=='hidden'; win._lookupProcess={exited:mode==='retired'};
    if(mode==='replacement') saved.window={...win};
    r.nativeInputPumpIdle(mode==='wrongmemory'?new ArrayBuffer(8):memory.buffer,mode==='wrongthread'?4:1);
    assert.equal(saved.polled,false,mode);
  }
  win.visible=true; delete win._lookupProcess;
  const old={...pending,pending:true,polled:false}; r._pointerMoves[h]=old;
  e.destroy_dialog_frame(h); e.set_current_thread_id(4);
  e.wnd_table_set(h,proc); e.wnd_set_style_export(h,0x10000000); r.windows[h]=win;
  assert.notEqual(e.wnd_lookup_generation(h),generation); assert.equal(e.get_window_thread(h),4);
  r.nativeInputPumpIdle(memory.buffer,1); assert.equal(old.polled,false);
  r.nativeInputPumpIdle(memory.buffer,4); assert.equal(old.polled,false);
  const fresh={...old,generation:e.wnd_lookup_generation(h)}; r._pointerMoves[h]=fresh;
  r.nativeInputPumpIdle(memory.buffer,4); assert(fresh.polled,'fresh lifetime control');
  clearTimeout(r._buttonHoldTimer);
  return {history,entries,returns,authoritative:read(rec+36),staged:read(rec+44)};
}

async function units() {
  const bytes=fs.readFileSync('build/wine-assembly.wasm');
  const positive=await witness(bytes,false), deferred=await witness(bytes,true);
  for(const field of ['history','entries','returns']) assert.deepEqual(positive[field],deferred[field],field);
  assert.equal(positive.authoritative,CALLBACKS); assert.equal(positive.staged,0);
  assert.equal(deferred.authoritative,0); assert.equal(deferred.staged,CALLBACKS);
  const digest = value => crypto.createHash('sha256')
    .update(JSON.stringify(value,(_,v)=>typeof v==='bigint'?String(v):v)).digest('hex');
  return {pass:true,limitation:'Public sample/return histories do not acknowledge authoritative consumer completion',
    moduleSHA256:crypto.createHash('sha256').update(bytes).digest('hex'),callbacksPerCase:CALLBACKS,
    hostImports:positive.history.length,invocations:positive.entries.length,actualReturns:positive.returns.length,
    equalHistorySHA256:digest(positive.history),equalFramesSHA256:digest(positive.entries),
    equalReturnsSHA256:digest(positive.returns),
    authoritative:[positive.authoritative,deferred.authoritative],staged:[positive.staged,deferred.staged],
    exactDownRetained:true,realPeriodicTimers:true,killThenOwnerExhaustion:true,nestedAndLifetimeGuards:true};
}
module.exports={units};
if(require.main===module) units().then(v=>console.log(JSON.stringify(v,null,2)))
  .catch(e=>{console.error(e.stack);process.exitCode=1;});
