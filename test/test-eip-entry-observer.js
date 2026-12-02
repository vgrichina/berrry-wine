#!/usr/bin/env node
'use strict';
const assert = require('assert/strict');
const fs = require('fs');
const vm = require('vm');
const { createEntryObserver, setEntryRange } = require('../lib/eip-entry-observer');
const { ThreadManager } = require('../lib/thread-manager');
const { applyInheritedWasmGlobals } = require('../lib/worker-imports');
const source = fs.readFileSync(require.resolve('./run.js'), 'utf8');
function span(start, end) {
  const a = source.indexOf(start), b = source.indexOf(end, a);
  assert(a >= 0 && b > a && source.indexOf(start, a + 1) < 0, start);
  return source.slice(a, b);
}
const mainWire = span('  if (traceEipOn) {\n    h.log_eip', '  if (ESP_DELTA ||');
const coopWire = span('    if (traceEipOn) {\n      wh.log_eip', '    wh.exit =');
const armWire = span('    if (traceEipOn && batch === TRACE_EIP_FROM)', '    // Hit counters:');
const rearmWire = span('          if (traceEipOn && batch >= TRACE_EIP_FROM)', '\n        },\n      });');
function wires(observer, memory, main, coop, enabled = true) {
  const env = { traceEipOn: true, eipEntryObserver: observer, traceWindowOpen: () => enabled,
    h: {}, wh: {}, tid: 7, instance: { exports: main }, workerExports: () => coop,
    memory, TRACE_EIP_DETAIL: false, TRACE_EIP_STREAM: false, logs: [], hex: String };
  vm.runInNewContext(mainWire + coopWire, env);
  return env;
}
function manager(main, memory = { buffer: new ArrayBuffer(65536) }) {
  const exports = { get_sync_table: () => 0, ...main };
  return new ThreadManager({}, memory, { exports }, () => ({ host: {} }), {});
}
const BASE = 0x10000;
function bank(memory, bias, text) {
  const state = { ecx: BASE + bias + 1024, esp: BASE + bias + 512, range: [0, 0, 0], pc: 0 };
  const e = { get_ecx: () => state.ecx, get_esp: () => state.esp,
    guest_to_wasm: a => a - BASE,
    set_trace_eip_range: (...args) => { state.range = args; } };
  const dv = new DataView(memory.buffer), argument = BASE + bias + 2048;
  dv.setUint32(state.esp - BASE + 4, argument, true);
  dv.setUint32(state.ecx - BASE + 8, 41 + bias, true);
  function write(value) { for (let i = 0; i <= value.length; i++) dv.setUint16(argument - BASE + i * 2, value.charCodeAt(i) || 0, true); }
  write(text);
  return { e, state, write, argument };
}
let checks = 0;
function check(name, fn) { fn(); checks++; console.log('PASS ' + name); }
check('actual main/cooperative closures copy transient entries before batch-end mutation', () => {
  const memory = { buffer: new ArrayBuffer(16384) }, m = bank(memory, 0, 'main entry'), c = bank(memory, 4096, 'coop entry');
  const observer = createEntryObserver(8), w = wires(observer, memory, m.e, c.e);
  w.h.log_eip(100); w.wh.log_eip(100);
  m.write('later main'); c.write('later coop'); m.state.pc = c.state.pc = 200;
  const before = Buffer.from(memory.buffer);
  const r = observer.snapshot().records;
  assert.deepEqual(r.map(x => [x.instance, x.text, x.status]), [['main', 'main entry', 'nul'], ['coop:7', 'coop entry', 'nul']]);
  assert.deepEqual(r.map(x => [x.ecx, x.esp, x.argument, x.action.value]), [m, c].map(x => [x.state.ecx, x.state.esp, x.argument, 41 + x.state.ecx - BASE - 1024]));
  assert.deepEqual(Buffer.from(memory.buffer), before);
  assert(!r.some(x => x.text === 'later main')); // deferred reader would fail
});
check('omitted instances, missing instance and disabled window are meaningful negatives', () => {
  const memory = { buffer: new ArrayBuffer(16384) }, m = bank(memory, 0, 'M'), c = bank(memory, 4096, 'C');
  for (const omit of ['main', 'coop']) {
    const o = createEntryObserver(), w = wires(o, memory, m.e, c.e);
    if (omit !== 'main') w.h.log_eip(1);
    if (omit !== 'coop') w.wh.log_eip(1);
    assert.equal(o.snapshot().records.length, 1);
    assert(!o.snapshot().records.some(r => r.instance === (omit === 'main' ? 'main' : 'coop:7')));
  }
  const o = createEntryObserver(), w = wires(o, memory, null, null);
  w.h.log_eip(1); w.wh.log_eip(1);
  assert(o.snapshot().records.every(r => r.error === 'missing-instance'));
  const off = createEntryObserver(), disabled = wires(off, memory, m.e, c.e, false);
  disabled.h.log_eip(1); disabled.wh.log_eip(1); assert.equal(off.snapshot().records.length, 0);
});
check('four total records, exact suppression, independent returned copies', () => {
  const memory = { buffer: new ArrayBuffer(16384) }, b = bank(memory, 0, 'bounded'), o = createEntryObserver(8), w = wires(o, memory, b.e, b.e);
  for (let i = 0; i < 9; i++) (i % 2 ? w.h : w.wh).log_eip(i);
  assert.equal(o.snapshot().records.length, 4); assert.equal(o.snapshot().suppressed, 5);
  const snap = o.snapshot(); snap.records[0].text = 'changed'; snap.records[0].action.value = 0;
  assert.equal(o.snapshot().records[0].text, 'bounded'); assert.equal(o.snapshot().records[0].action.value, 41);
});
check('legacy callbacks remain unchanged without entry mode', () => {
  const memory = { buffer: new ArrayBuffer(16384) }, b = bank(memory, 0, 'unused');
  b.e.guest_to_wasm = () => { throw Error('legacy must not read pointed text'); };
  const w = wires(null, memory, b.e, b.e);
  w.h.log_eip(100); w.wh.log_eip(200);
  assert.deepEqual(Array.from(w.logs), ['[EIP] 100', '[EIP T7] 200']);
});
check('UTF16 code units and noncontiguous mapped byte backings', () => {
  const memory = { buffer: new ArrayBuffer(8192) }, bytes = new Uint8Array(memory.buffer), argument = BASE + 4095;
  const translation = new Map(), put = (address, value) => {
    const p = 300 + translation.size * 3; translation.set(address,p); bytes[p] = value;
  };
  [argument&255,argument>>>8&255,argument>>>16&255,argument>>>24&255].forEach((value,i)=>put(BASE+1028+i,value));
  const text = 'A\ud83d\ude00';
  for (let i=0;i<=text.length;i++) { const unit=text.charCodeAt(i)||0; put(argument+i*2,unit&255); put(argument+i*2+1,unit>>>8); }
  const e = { get_ecx:()=>BASE, get_esp:()=>BASE+1024, guest_to_wasm:a=>translation.get(a) ?? 0xf0 };
  const o = createEntryObserver(); o.capture('split-pages',1,e,memory);
  assert.equal(o.snapshot().records[0].text,text); assert.equal(o.snapshot().records[0].units,3); assert.equal(o.snapshot().records[0].status,'nul');
});
check('UTF16 NUL/truncation/partial text and translation/range/action failures', () => {
  const memory = { buffer: new ArrayBuffer(16384) }, b = bank(memory, 0, ''), o = createEntryObserver();
  o.capture('empty', 0, b.e, memory); assert.equal(o.snapshot().records[0].status, 'nul');
  b.write('x'.repeat(257)); o.capture('long', 0, b.e, memory);
  assert.equal(o.snapshot().records[1].units, 256); assert.equal(o.snapshot().records[1].status, 'truncated');
  const translate = b.e.guest_to_wasm;
  b.e.guest_to_wasm = a => a === b.argument + 3 ? 0xf0 : translate(a);
  o.capture('partial', 0, b.e, memory);
  assert.equal(o.snapshot().records[2].text, 'x'); assert.equal(o.snapshot().records[2].error, 'unmapped-read');
  b.e.guest_to_wasm = () => { throw Error('translation-failed'); };
  o.capture('throw', 0, b.e, memory); assert.equal(o.snapshot().records[3].error, 'translation-failed');
  for (const result of [0xf0, memory.buffer.byteLength]) {
    const p = createEntryObserver(); b.e.guest_to_wasm = () => result; p.capture('bad', 0, b.e, memory);
    assert.equal(p.snapshot().records[0].error, 'unmapped-read');
  }
  b.e.guest_to_wasm = translate; b.state.esp = 0xfffffffe;
  const p = createEntryObserver(8); p.capture('wrap', 0, b.e, memory); assert.equal(p.snapshot().records[0].error, 'guest-range');
  b.state.esp = BASE + 512; b.state.ecx = 0xfffffff0;
  const q = createEntryObserver(32); q.capture('action-error', 0, b.e, memory);
  assert.equal(q.snapshot().records[0].action.error, 'guest-range'); assert.equal(q.snapshot().records[0].status, 'truncated');
  delete b.e.guest_to_wasm; const missing = createEntryObserver(); missing.capture('missing-translator', 0, b.e, memory);
  assert.equal(missing.snapshot().records[0].error, 'missing-translation');
  assert.throws(() => createEntryObserver(0x10000));
});
check('production delayed arm, late module rearm, existing/future instances and disarm', () => {
  const memory = { buffer: new ArrayBuffer(16384) }, main = bank(memory, 0, 'M'), coop = bank(memory, 4096, 'C'), tm = manager(main.e);
  tm.threads.set(7, { state: 'running', instance: { exports: coop.e } });
  const env = { traceEipOn: true, traceEipArmed: false, batch: 3, TRACE_EIP_FROM: 3,
    TRACE_TO: 8, traceEipLo: 100, traceEipHi: 100, instance: { exports: main.e }, threadManager: tm, setEntryRange };
  vm.runInNewContext(armWire, env); assert.equal(main.state.range[0], 0); assert.equal(coop.state.range[0], 0);
  env.traceEipArmed = true; vm.runInNewContext(rearmWire, env);
  assert.deepEqual(main.state.range, [1,100,100]); assert.deepEqual(coop.state.range, [1,100,100]);
  const future = bank(memory, 8192, 'F'); applyInheritedWasmGlobals(future.e, tm._workerWasmGlobals(main.e));
  assert.deepEqual(future.state.range, [1,100,100]);
  tm.threads.set(8, { state: 'running', instance: { exports: future.e } });
  env.batch = 9; vm.runInNewContext(armWire, env);
  for (const b of [main, coop, future]) assert.equal(b.state.range[0], 0);
  const later = bank(memory, 0, 'L'); applyInheritedWasmGlobals(later.e, tm._workerWasmGlobals(main.e)); assert.equal(later.state.range[0], 0);
  vm.runInNewContext(rearmWire, env); assert.equal(main.state.range[0], 0);
});
check('unresolved bounds never become match-all or partially armed', () => {
  const code = span('function parseTraceEipRange(spec)', '\nif (TRACE_EIP_RANGE !== null)');
  for (const [spec, expected] of [['mod+10-mod+20',false], ['100-mod+20',false], ['100-100',true], ['',true]]) {
    const env = { resolveAddr: s => s.includes('+') ? 0 : parseInt(s,16), traceEipArmed: true };
    vm.runInNewContext(code + '\nparseTraceEipRange(spec);', Object.assign(env,{spec}));
    assert.equal(env.traceEipArmed, expected);
  }
});

if (process.argv.includes('--real-wasm')) realWasm();
console.log(`PASS ${checks} groups; actual WASM ${process.argv.includes('--real-wasm') ? 'executed' : 'not requested'}`);

// Optional actual emulator entry emission: tiny authored x86 callable, no game,
// guest input, forced original call, browser, replay, or timing measurement.
function realWasm() {
  const bytes = fs.readFileSync(require.resolve('../build/wine-assembly.wasm'));
  const mod = new WebAssembly.Module(bytes), memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  let main, coop;
  const emissions = [];
  const observer = createEntryObserver(8), w = wires(observer, memory, null, null);
  function instantiate(callback) {
    const imports = {};
    for (const item of WebAssembly.Module.imports(mod)) (imports[item.module] ||= {})[item.name] = item.kind === 'memory' ? memory : item.name === 'log_eip' ? callback : () => 0;
    return new WebAssembly.Instance(mod, imports).exports;
  }
  main = instantiate(eip => { emissions.push('main'); w.instance.exports = main; w.h.log_eip(eip); });
  coop = instantiate(eip => { emissions.push('coop:7'); w.workerExports = () => coop; w.wh.log_eip(eip); });
  // Minimal PE headers for the maintained load_pe path.
  const pe = Buffer.alloc(1024), p = 128, opt = p + 24, section = opt + 224;
  pe.writeUInt16LE(0x5a4d); pe.writeUInt32LE(p,60); pe.writeUInt32LE(0x4550,p); pe.writeUInt16LE(0x14c,p+4); pe.writeUInt16LE(1,p+6); pe.writeUInt16LE(224,p+20); pe.writeUInt16LE(0x102,p+22); pe.writeUInt16LE(0x10b,opt);
  for (const [off,value] of [[16,4096],[28,0x400000],[32,4096],[36,512],[56,8192],[60,512],[72,0x100000],[76,4096],[92,16]]) pe.writeUInt32LE(value,opt+off);
  pe.write('.text',section); for (const [off,value] of [[8,4096],[12,4096],[16,512],[20,512],[36,0xe0000020]]) pe.writeUInt32LE(value,section+off); pe[512]=0xc3;
  const mem = new Uint8Array(memory.buffer), dv = new DataView(memory.buffer);
  mem.set(pe,main.get_staging()); assert(main.load_pe(pe.length) >= 0);
  coop.init_thread(1,main.get_image_base(),main.get_code_start(),main.get_code_end(),main.get_thunk_base(),main.get_thunk_end(),main.get_num_thunks(),main.get_rsrc_rva());
  const tm = manager(main,memory); tm.threads.set(7,{state:'running',instance:{exports:coop}});
  let target = 0x401080, start = 0x401000;
  const le = n => [n&255,n>>>8&255,n>>>16&255,n>>>24&255];
  // CALL target; target RET; overwrite pointed text after return; JMP self.
  mem.set([0xe8,...le(target-start-5),0x66,0xc7,0x06,0x58,0x00,0xeb,0xfe],main.guest_to_wasm(start));
  mem[main.guest_to_wasm(target)] = 0xc3;
  setEntryRange(main,tm,true,target,target);
  for (const e of [main,coop]) { e.set_uop(0); e.set_block_exec(0); }
  function run(e, id, warm = null) {
    const stack = 0x900000 + id*4096, text = 0xa00000 + id*4096, self = text + 1024;
    const g = a => e.guest_to_wasm(a) >>> 0;
    dv.setUint16(g(text), 65+id,true); dv.setUint16(g(text+2),0,true); dv.setUint32(g(stack),text,true); dv.setUint32(g(self+8),70+id,true);
    e.set_ecx(self); e.set_esp(stack); e.set_esi(text); e.set_eip(start); e.clear_yield();
    const hits = e.get_page_hits(), stores = e.get_cache_stores();
    e.run(4);
    if (warm === true) assert(e.get_page_hits() > hits, 'warm path must actually reuse cached code');
    console.log(JSON.stringify({fixture:'authored-entry',instance:id,warm,hits:e.get_page_hits()-hits,stores:e.get_cache_stores()-stores}));
    if (warm === false) assert(e.get_cache_stores() > stores);
    assert.notEqual(e.get_eip() >>> 0,target); assert.equal(dv.getUint16(g(text),true),88);
  }
  // Ordinary consecutive cold/warm main and cooperative runs.
  run(main,0,false); run(main,0,true); run(coop,1,false); run(coop,1,true);
  assert.deepEqual(observer.snapshot().records.map(r=>[r.instance,r.text,r.status]),[['main','A','nul'],['main','A','nul'],['coop:7','B','nul'],['coop:7','B','nul']]);
  // A new authored callable gives each instance a genuinely cold path again.
  start += 256; target += 256;
  mem.set([0xe8,...le(target-start-5),0x66,0xc7,0x06,0x58,0x00,0xeb,0xfe],main.guest_to_wasm(start));
  mem[main.guest_to_wasm(target)] = 0xc3;
  setEntryRange(main,tm,true,target,target);
  w.eipEntryObserver = createEntryObserver(8);
  run(main,0,false); run(coop,1,false); run(main,0,true); run(coop,1,true);
  const records = w.eipEntryObserver.snapshot();
  assert.deepEqual(records.records.map(r=>[r.instance,r.text,r.status]),[['main','A','nul'],['coop:7','B','nul'],['main','A','nul'],['coop:7','B','nul']]);
  for (const r of records.records) assert.equal(r.action.value,r.instance === 'main' ? 70 : 71);
  run(main,0); assert.equal(w.eipEntryObserver.snapshot().suppressed,1);
  // Independently disabled main/coop ranges must remove just that emitter.
  for (const disableMain of [true,false]) {
    const before = w.eipEntryObserver.snapshot().suppressed;
    const emissionStart = emissions.length;
    main.set_trace_eip_range(disableMain?0:1,target,target); coop.set_trace_eip_range(disableMain?1:0,target,target);
    run(main,0); run(coop,1); assert.equal(w.eipEntryObserver.snapshot().suppressed,before+1);
    assert.deepEqual(emissions.slice(emissionStart),[disableMain ? 'coop:7' : 'main']);
  }
  setEntryRange(main,tm,false,target,target); const before = w.eipEntryObserver.snapshot().suppressed;
  run(main,0); run(coop,1); assert.equal(w.eipEntryObserver.snapshot().suppressed,before);
  console.log('PASS real module authored CALL/RET, cold/warm ordinary/interleaved, synchronous text before same-batch mutation, disabled-instance controls');
}
