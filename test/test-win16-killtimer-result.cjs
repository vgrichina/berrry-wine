'use strict';

// Microsoft Windows 3.0 SDK Reference vol. 1, KillTimer: zero for an absent
// timer, nonzero when killed. Vol. 2 §7.1: BOOL is 16 bits.
// https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#killtimer
// https://www.pcjs.org/documents/books/mspl13/win/w3sdkr2/#71-data-types
// Only these verbatim functions are compiled; never the current main module.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { sourceFunction } = require('./wat-source-function');
const { compile } = require('../tools/watx');
const root = path.resolve(__dirname, '..');
const R = 256, TABLE = 4096, SHARED = 8192, HANDLES = 12288;
const STACK = 0x14120, SCRATCH = 0x20000, CS = 0x370000;
const groups = {
  '09e-win16-api.wat': ['win16_KillTimer', 'win16_arg16', 'win16_api_key',
    'win16_h32', 'win16_call32_begin', 'win16_call32_end',
    'win16_call32_waited', 'win16_api_return'],
  '09a-handlers1-user.wat': ['handle_KillTimer', 'timer_next_auto_id'],
  '09a-handlers.wat': ['timer_kill', 'timer_set_id'],
};

function fixture(abiResult) {
  const extracted = Object.entries(groups).flatMap(([file, names]) => {
    const source = fs.readFileSync(path.join(root, 'src', file), 'utf8');
    return names.filter(n => abiResult === undefined || n !== 'timer_kill')
      .map(n => sourceFunction(source, n));
  });
  // Host seams: guest memory translation is identity inside this tiny arena;
  // selector restoration supplies a fixed CS base. Scratch allocation, handle
  // table storage, clock, window ownership, locks and cs_pop are instrumented.
  // Argument decoding, bridge, real handler, timer matching/removal and Pascal
  // epilogue run in Wasm. There is no x86 dispatch loop or actual guest EXE.
  // Secondary ABI-only fixtures replace timer_kill with arbitrary BOOL values;
  // they still execute the actual adapter, handler and bridge unchanged.
  const wat = `(memory 3 3 shared) (export "memory" (memory 0))
    (import "seam" "gl16" (func $gl16 (param i32) (result i32)))
    (import "seam" "gs32" (func $gs32 (param i32 i32)))
    (import "seam" "scratch" (func $win16_bridge_scratch_top (param i32) (result i32)))
    (import "seam" "sreg" (func $win16_set_sreg (param i32 i32)))
    (import "seam" "pop" (func $cs_pop))
    (import "seam" "log" (func $host_log_i32 (param i32)))
    (import "seam" "clock" (func $host_get_ticks (result i32)))
    (import "seam" "owner" (func $wnd_get_thread (param i32) (result i32)))
    (import "seam" "acquire" (func $lock_wnd_acquire))
    (import "seam" "release" (func $lock_wnd_release))
    ${abiResult === undefined ? '' : '(import "seam" "bool" (func $timer_kill (param i32 i32) (result i32)))'}
    (global $reg_base i32 (i32.const ${R}))
    (global $TIMER_TABLE i32 (i32.const ${TABLE}))
    (global $TIMER_SHARED i32 (i32.const ${SHARED}))
    (global $TIMER_MAX i32 (i32.const 16))
    (global $TIMER_ENTRY_SIZE i32 (i32.const 20))
    (global $WIN16_HANDLE_BASE i32 (i32.const 256))
    (global $win16_last_module i32 (i32.const 2))
    (global $win16_last_ordinal i32 (i32.const 12))
    (global $seg_base_cs (mut i32) (i32.const ${CS}))
    ${['win16_in_call32', 'win16_esp_save', 'win16_eip_save', 'yield_reason',
      'eip', 'tick_count'].map(n => `(global $${n} (mut i32) (i32.const 0))`).join('\n')}
    (global $current_thread_id (mut i32) (i32.const 1))
    (export "thread" (global $current_thread_id))
    (export "inBridge" (global $win16_in_call32))
    (export "ip" (global $eip))
    (func $win16_handle_next_get (result i32) (i32.const 2))
    (func $win16_handle_table (result i32) (i32.const ${HANDLES}))
    ${extracted.join('\n')}
    (export "adapter" (func $win16_KillTimer))
    (export "handler" (func $handle_KillTimer))
    (export "set" (func $timer_set_id))`;
  const compiled = compile(wat, new Map(), {mode:'production'});
  assert.ok(compiled.success, compiled.error || compiled.message);
  const bytes = compiled.wasmBinary;
  let e, lock = 0, acquires = 0, releases = 0, pops = 0;
  const reads = [], bridgeFrames = [], returns = [], boolArgs = [];
  const read = p => new DataView(e.memory.buffer).getUint32(p, true);
  const write = (p,v) => new DataView(e.memory.buffer).setUint32(p,v,true);
  const word = (p,v) => new DataView(e.memory.buffer).setUint16(p,v,true);
  e = new WebAssembly.Instance(new WebAssembly.Module(bytes), {seam:{
    gl16: p => { reads.push(p); return new DataView(e.memory.buffer).getUint16(p,true); },
    gs32: (p,v) => { assert.equal(e.inBridge.value,1); write(p,v); },
    scratch: argc => { assert.equal(argc,2); assert.equal(e.inBridge.value,0);
      bridgeFrames.push({argc,esp:read(R+16)}); return SCRATCH; },
    sreg: (which,sel) => { assert.equal(which,1); assert.equal(sel,0x27);
      assert.equal(e.inBridge.value,0); returns.push({eax:read(R),esp:read(R+16)}); },
    pop: () => { pops++; },
    log: v => { assert.fail(`unexpected production diagnostic ${v>>>0}`); },
    clock: () => { assert.equal(lock,0); return 123; },
    owner: h => h ? 1 : 0,
    acquire: () => { assert.equal(lock,0); lock=1; acquires++; },
    release: () => { assert.equal(lock,1); lock=0; releases++; },
    bool: (h,id) => { boolArgs.push([h>>>0,id>>>0]); return abiResult; },
  }}).exports;
  write(HANDLES,0x10001); write(HANDLES+4,0x20002); write(HANDLES+8,0x30003);
  const set = (h,id) => { const before=read(SHARED);
    const result=e.set(h,id,55,0x170123);
    // timer_set_id returns the stored ID, including zero for an HWND timer;
    // the public SetTimer handler separately converts window success to BOOL.
    assert.equal(result>>>0,(h||id)?id:0x1001);
    assert.equal(read(SHARED),before+1,'registration was actually published');
    assert.equal(lock,0); return result; };
  const adapter = (h,id) => {
    const seeds=Array.from({length:8},(_,i)=>(0xa5178000+i)>>>0);
    seeds.forEach((v,i)=>write(R+i*4,v));
    write(R+16,STACK); word(STACK,0x9876); word(STACK+2,0x27);
    word(STACK+4,id); word(STACK+6,h);
    const before=Buffer.from(e.memory.buffer,STACK-8,24).toString('hex');
    const oldPops=pops, start=reads.length, frames=bridgeFrames.length;
    e.adapter();
    assert.equal(read(R+16),STACK+8,'Pascal far frame and 4 argument bytes popped');
    assert.equal(e.ip.value,CS+0x9876,'segmented far return');
    assert.equal(e.inBridge.value,0); assert.equal(pops,oldPops+1);
    assert.deepEqual(reads.slice(start),[STACK+6,STACK+4,STACK,STACK+2], 'Pascal argument order');
    assert.deepEqual(bridgeFrames[frames],{argc:2,esp:STACK});
    assert.equal(read(SCRATCH-12),0,'real bridge wrote scratch return word');
    assert.equal(Buffer.from(e.memory.buffer,STACK-8,24).toString('hex'),before,'guest frame untouched');
    for (const i of [1,2,3,5,6,7]) assert.equal(read(R+i*4),seeds[i],`register ${i} preserved`);
    assert.equal(lock,0); assert.equal(acquires,releases);
    assert.deepEqual(returns.at(-1),{eax:read(R),esp:STACK+8});
    return read(R); // Assert all 32 EAX bits, not just AX.
  };
  const handler = (h,id) => { write(R,0xa5a50000); write(R+16,SCRATCH-12);
    e.handler(h,id,0,0,0,0); assert.equal(read(R+16),SCRATCH,'actual stdcall cleanup +12');
    assert.equal(lock,0); return read(R); };
  const records = () => Buffer.concat([Buffer.from(e.memory.buffer,TABLE,320),
    Buffer.from(e.memory.buffer,SHARED,80)]).toString('hex');
  return {e,wat,bytes,set,adapter,handler,read,records,boolArgs,count:()=>read(SHARED)};
}

function run(artifacts) {
  const cases=[];
  const check=(name,fn)=>{try {fn(); cases.push({name,pass:true});}
    catch(error){cases.push({name,pass:false,error:error.stack});}};
  check('missing timer preserves zero handler result in full EAX',()=>{
    const f=fixture(); assert.equal(f.adapter(0x100,73),0); assert.equal(f.count(),0);
  });
  check('existing then repeated cancellation, actual production adapter and handler',()=>{
    const f=fixture(); f.set(0x10001,73); assert.equal(f.adapter(0x100,73),1);
    assert.equal(f.count(),0); assert.equal(f.adapter(0x100,73),0); assert.equal(f.count(),0);
  });
  check('wrong ID does not mutate live timer or count',()=>{
    const f=fixture(); f.set(0x10001,73); const before=f.records();
    const result=f.adapter(0x100,74); assert.equal(f.records(),before); assert.equal(result,0);
    assert.equal(f.adapter(0x100,73),1);
  });
  check('wrong HWND with equal ID leaves both identity and owner intact',()=>{
    const f=fixture(); f.set(0x10001,73); const before=f.records();
    const result=f.adapter(0x101,73); assert.equal(f.records(),before); assert.equal(result,0);
  });
  check('HWND ID zero is occupied and cancellable exactly once',()=>{
    const f=fixture(); f.set(0x10001,0); f.set(0x20002,0);
    assert.equal(f.adapter(0x100,0),1); assert.equal(f.count(),1);
    assert.equal(f.adapter(0x100,0),0); assert.equal(f.count(),1);
    assert.equal(f.adapter(0x101,0),1); assert.equal(f.count(),0);
  });
  check('NULL thread timer same-ID isolation; never a window wildcard',()=>{
    const f=fixture(); f.set(0x10001,73); f.set(0,73);
    f.e.thread.value=2; f.set(0,73); assert.equal(f.count(),3);
    assert.equal(f.adapter(0,73),1); assert.equal(f.count(),2);
    assert.equal(f.adapter(0,73),0); assert.equal(f.count(),2);
    f.e.thread.value=1; assert.equal(f.adapter(0,73),1); assert.equal(f.count(),1);
    assert.equal(f.adapter(0x100,73),1); assert.equal(f.count(),0);
  });
  check('NULL wrong ID and empty zero/zero pair never match',()=>{
    const f=fixture(); f.set(0,73); const before=f.records();
    const a=f.adapter(0,0), b=f.adapter(0,74);
    assert.equal(f.records(),before); assert.equal(a,0); assert.equal(b,0);
  });
  check('automatic NULL timer ID travels through 16-bit guest frame',()=>{
    const f=fixture(); const id=f.set(0,0); assert.equal(id,0x1001);
    assert.equal(f.adapter(0,id),1); assert.equal(f.adapter(0,id),0);
  });
  check('unsigned high timer ID preserves low word and argument order',()=>{
    const f=fixture(); f.set(0x10001,0xfffe); assert.equal(f.adapter(0x100,0xfffe),1);
    assert.equal(f.adapter(0x100,0xfffd),0);
  });
  check('direct real handler full EAX zero/one and stdcall frame cleanup',()=>{
    const f=fixture(); f.set(0x10001,73);
    assert.equal(f.handler(0x10001,73),1); assert.equal(f.handler(0x10001,73),0);
  });
  for (const value of [0,1,2,0x8000,0xffff,0x10000,0x80000000,0x80000001,0xffffffff]) {
    check(`secondary BOOL seam 0x${value.toString(16)} normalizes full handler EAX before Win16 narrowing`,()=>{
      const f=fixture(value); assert.equal(f.handler(0x10001,73),value>>>0);
      assert.equal(f.adapter(0x100,73),Number(value!==0));
      assert.deepEqual(f.boolArgs,[[0x10001,73],[0x10001,73]]);
    });
  }
  if(artifacts){fs.mkdirSync(artifacts,{recursive:true});
    for(const [name,f] of [['production',fixture()],['bool-seam',fixture(0x10000)]]){
      fs.writeFileSync(path.join(artifacts,`${name}.wat`),f.wat);
      fs.writeFileSync(path.join(artifacts,`${name}.wasm`),f.bytes);
    }
    fs.writeFileSync(path.join(artifacts,'cases.json'),JSON.stringify(cases,null,2)+'\n');
  }
  console.log(JSON.stringify(cases,null,2));
  assert.equal(cases.filter(c=>!c.pass).length,0,'production Win16 KillTimer result cases');
}
if(require.main===module)run(process.argv[2]);
module.exports={fixture,run};
