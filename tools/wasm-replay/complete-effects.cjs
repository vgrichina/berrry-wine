'use strict';

// A deliberately closed binary grammar, not a list of trusted export names or
// caller-supplied ranges. Each accepted function has a COMPLETE memory effect:
// scalar straight-line code, direct proved callees, and aligned i64 atomic add
// at a module-defined immutable i32 constant. Everything else is unproved.
// In particular no import, indirect call, bulk/SIMD op, grow, load/store, mutable
// address, general branch, recursion or unknown opcode can acquire authority.
// The compiler's export poison guard (if void; unreachable; end) is accepted:
// its taken arm traps without any memory effect, and its other arm falls through.
const { decodeWasm } = require('../wasm-abi-diff.js');
const { createHash } = require('crypto');

function reader(bytes) {
  let at = 0;
  return {
    byte() { if (at >= bytes.length) throw Error('truncated'); return bytes[at++]; },
    leb(signed = false, bits = 32) {
      let n = 0n, shift = 0n, b;
      do {
        if (shift >= BigInt(bits + 7)) throw Error('LEB overflow');
        b = this.byte(); n |= BigInt(b & 127) << shift; shift += 7n;
      } while (b & 128);
      if (signed && (b & 64)) n -= 1n << shift;
      if (signed ? n !== BigInt.asIntN(bits, n) : n !== BigInt.asUintN(bits, n)) throw Error('LEB range');
      return n;
    },
    u() { return Number(this.leb()); },
    take(n) { if (n < 0 || at + n > bytes.length) throw Error('truncated body'); const out = bytes.subarray(at, at + n); at += n; return out; },
    get end() { return at === bytes.length; },
  };
}

function analyze(bytes, memoryBytes) {
  const m = decodeWasm(bytes);
  const report = { moduleSHA256: createHash('sha256').update(bytes).digest('hex'),
    memoryBytes, functions: [], exports: [], refusal: null };
  const effects = new Map();
  try {
    if (!Number.isSafeInteger(memoryBytes) || memoryBytes <= 0 || !WebAssembly.validate(bytes)) throw Error('invalid module/memory');
    if (m.importedGlobals.length || m.importedMemories.length !== 1 || m.memories.length) throw Error('unsupported memory/global authority');
    if (m.importedMemories[0].limits.flags & ~3) throw Error('unsupported memory addressing');
    const bodies = new Map(), sections = reader(bytes.subarray(8));
    while (!sections.end) {
      const id = sections.byte(), section = reader(sections.take(sections.u()));
      if (id !== 10) continue;
      const count = section.u();
      for (let i = 0; i < count; i++) bodies.set(m.importedFuncCount + i, section.take(section.u()));
      if (!section.end) throw Error('code section end');
    }
    const signature = index => m.types[index < m.importedFuncCount ? m.importedFuncTypes[index] : m.funcTypeIndices[index - m.importedFuncCount]];
    const active = new Set(), memo = new Map();
    const immutable = index => {
      const g = m.globals[index];
      if (!g || g.mutable || g.valType !== 'i32') return null;
      const r = reader(Buffer.from(g.init, 'hex'));
      if (r.byte() !== 0x41) return null;
      const n = Number(BigInt.asUintN(32, r.leb(true)));
      return r.end ? n : null;
    };
    function prove(index) {
      if (memo.has(index)) return memo.get(index);
      if (!bodies.has(index) || active.has(index) || active.size >= 64) throw Error('import/recursive/unbounded closure');
      active.add(index);
      let result;
      try {
        const sig = signature(index), r = reader(bodies.get(index));
        if (!sig || [...sig.params, ...sig.results].some(t => !['i32', 'i64'].includes(t))) throw Error('noninteger signature');
        const locals = sig.params.map(() => null), stack = [], ranges = [], callees = [];
        const globalReads = new Map(), globalWrites = new Set(), atomics = [], opcodes = [];
        for (let groups = r.u(); groups; groups--) {
          const count = r.u(), type = r.byte();
          if (![0x7f, 0x7e].includes(type) || count > 10000 || locals.length + count > 10000) throw Error('locals');
          for (let i = 0; i < count; i++) locals.push(null);
        }
        const pop = () => { if (!stack.length) throw Error('stack'); return stack.pop(); };
        let ended = false;
        while (!r.end) {
          const op = r.byte();
          opcodes.push(op);
          if (op === 0x0b) { if (!r.end || stack.length !== sig.results.length) throw Error('end'); ended = true; break; }
          if (op === 0x01) continue;
          if (op === 0x04) {
            pop();
            if (r.byte() !== 0x40 || r.byte() !== 0x00 || r.byte() !== 0x0b)
              throw Error('unsupported conditional (only compiler trap guard is proved)');
            opcodes.push(0x00, 0x0b); continue;
          }
          if (op === 0x1a) { pop(); continue; }
          if (op >= 0x20 && op <= 0x22) {
            const i = r.u(); if (i >= locals.length) throw Error('local index');
            if (op === 0x20) stack.push(locals[i]);
            else { locals[i] = pop(); if (op === 0x22) stack.push(locals[i]); }
            continue;
          }
          if (op === 0x23) {
            const i = r.u(); if (!m.globals[i]) throw Error('global index');
            globalReads.set(i, { index: i, ...m.globals[i], constantAddress: immutable(i) });
            stack.push(immutable(i)); continue;
          }
          if (op === 0x24) {
            const i = r.u(); if (!m.globals[i]?.mutable) throw Error('global set');
            globalWrites.add(i); pop(); continue;
          }
          if (op === 0x41) { stack.push(Number(BigInt.asUintN(32, r.leb(true)))); continue; }
          if (op === 0x42) { r.leb(true, 64); stack.push(null); continue; }
          if (op === 0x6a || op === 0x6b) { pop(); pop(); stack.push(null); continue; }
          if (op === 0xad) { pop(); stack.push(null); continue; }
          if (op === 0x10) {
            const callee = r.u(), cs = signature(callee);
            if (!cs) throw Error('callee signature');
            const p = prove(callee); if (!p.ok) throw Error('unproved callee ' + callee);
            for (const _ of cs.params) pop();
            for (const _ of cs.results) stack.push(null);
            ranges.push(...p.ranges); callees.push(callee); continue;
          }
          if (op === 0xfe && r.u() === 0x1f) {
            const align = r.u(), offset = r.u(); pop(); const base = pop();
            if (base === null || align !== 3 || (base + offset) % 8 || base + offset + 8 > memoryBytes) throw Error('unproved atomic address/alignment/bounds');
            atomics.push({ opcode: 'i64.atomic.rmw.add', prefix: 0xfe, subopcode: 0x1f,
              base, offset, address: base + offset, width: 8, alignment: 8, read: true, write: true, memoryBytes });
            ranges.push([base + offset, base + offset + 8]); stack.push(null); continue;
          }
          throw Error('unsupported opcode ' + op.toString(16));
        }
        if (!ended) throw Error('missing end');
        result = { index, ok: true, callees, opcodes, globalReads: [...globalReads.values()], globalWrites: [...globalWrites], atomics,
          ranges: [...new Map(ranges.map(x => [x.join(':'), x])).values()] };
      } catch (e) { result = { index, ok: false, reason: e.message }; }
      finally { active.delete(index); }
      memo.set(index, result); return result;
    }
    for (const ex of m.exports.filter(e => e.kind === 'func')) {
      let p;
      try { p = prove(ex.index); } catch (e) { p = { ok: false, reason: e.message }; }
      const row = { name: ex.name, index: ex.index, ...p };
      report.exports.push(row);
      if (p.ok) effects.set(ex.name, [...new Set(p.ranges.flatMap(([lo, hi]) => {
        const chunks = []; for (let c = Math.floor(lo / 65536); c * 65536 < hi; c++) chunks.push(c); return chunks;
      }))].sort((a, b) => a - b));
    }
    report.functions = [...memo.values()];
  } catch (e) { report.refusal = e.message; effects.clear(); }
  return { report, effects, memoryImport: m.imports.find(i => i.kind === 'memory') };
}

// A Module cannot be serialized or byte-compared by JS. Only modules compiled
// here from our private byte copy carry authority. ABI/name equality and caller
// labels cannot bind a different module or instance to this proof.
function create(bytes, memory, { readonlyReturns = false, zeroAtomicReturns = false } = {}) {
  const nativeBuffer = Object.getOwnPropertyDescriptor(WebAssembly.Memory.prototype, 'buffer').get;
  const getBuffer = () => nativeBuffer.call(memory);
  const source = Buffer.from(bytes), size = getBuffer().byteLength;
  let proof;
  try { proof = analyze(source, size); }
  catch (e) { proof = { report: { refusal: e.message }, effects: new Map() }; }

  const zeroDiagnostic=require('./zero-atomic-identity.cjs');
  const zeroSigs=zeroAtomicReturns&&readonlyReturns?require('./wasm-sigs.js').parse(source):null,zeroAnalyses=new Map(),zeroInstances=new WeakMap();
  const zeroGlobalValue=Object.getOwnPropertyDescriptor(WebAssembly.Global.prototype,'value').get;
  const zeroInstanceExports=Object.getOwnPropertyDescriptor(WebAssembly.Instance.prototype,'exports').get;
  const zeroCells=zeroSigs?zeroSigs.globals.map(g=>{const es=zeroSigs.exports.filter(e=>e.kind==='global'&&e.index===g.index);return(es.find(e=>e.name==='__wrg'+g.index)||es.find(e=>e.name==='__wro'+g.index)||es[0])?.name;}):[];
   const modules = new WeakSet();
  const captured = new WeakSet();
  // Separate read-only proof: unlike the bounded footprint grammar above it
  // includes scalar/atomic loads, but refuses every imported/reentrant call,
  // store and unknown instruction. Bind to the SAME private compiled bytes.
  const readonly = readonlyReturns ? require('../perf-readonly-endpoint.cjs').create(WebAssembly) : null;
  return {

    instantiateActual(module,imports) {
      const instance=new WebAssembly.Instance(module,imports),exports=zeroInstanceExports.call(instance),imp=proof.memoryImport;
      if(modules.has(module)&&captured.has(imports)&&imp&&imports[imp.module]?.[imp.name]===memory&&getBuffer().byteLength===size)zeroInstances.set(exports,{module,imports});
      return instance;
    },
    bindIdentity(module,imports,exports) {
      const binding=zeroInstances.get(exports);
      if(!zeroAtomicReturns||!readonlyReturns||!binding||binding.module!==module||binding.imports!==imports)return()=>false;
      return name=>{
        if(getBuffer().byteLength!==size)return false;
        const ex=zeroSigs.exports.find(e=>e.kind==='func'&&e.name===name);if(!ex||ex.params.length)return false;
        if(!zeroAnalyses.has(name))zeroAnalyses.set(name,zeroDiagnostic.describe(source,name));const row=zeroAnalyses.get(name);if(!row.pass)return false;
        try{const values=new Map();for(const index of row.globalReads){const cell=zeroCells[index]&&Object.getOwnPropertyDescriptor(exports,zeroCells[index]);if(!cell||!Object.hasOwn(cell,'value'))return false;values.set(index,zeroGlobalValue.call(cell.value));}return zeroDiagnostic.zeroCondition(row,values).zeroForSuppliedDiagnosticInputs;}catch(_){return false;}
      };
    },
     compileModule() { const module = readonly ? readonly.compile(source) : new WebAssembly.Module(source); modules.add(module); return module; },
    captureImports(module, imports) {
      const descriptors = WebAssembly.Module.imports(module), names = new Set();
      // Repeated import names can be backed by effectful getters yielding
      // different values on each engine lookup. WARP cannot name that binding.
      for (const i of descriptors) {
        const key = JSON.stringify([i.module, i.name]);
        if (names.has(key)) throw Error('wasm-replay: duplicate instance import binding');
        names.add(key);
      }
      const stable = Object.create(null);
      for (const i of descriptors) {
        // Match the engine's resolution order and read each caller namespace
        // and import value once. Inherited accessors and Proxies are allowed;
        // their resolved values, not their later behavior, reach the engine.
        const value = imports[i.module][i.name];
        // WARP describes one shared linear memory. A foreign Memory cannot
        // be represented by scanning the recorder's memory; refuse before
        // instantiation (and thus before a start function can consume it).
        if (i.kind === 'memory' && value !== memory) throw Error('wasm-replay: foreign instance memory');
        if (!Object.hasOwn(stable, i.module))
          Object.defineProperty(stable, i.module, { value: Object.create(null), enumerable: true });
        Object.defineProperty(stable[i.module], i.name, { value, enumerable: true,
          writable: i.kind === 'function', configurable: false });
      }
      captured.add(stable);
      return stable;
    },
    bind(module, imports) {
      const imp = proof.memoryImport;
      return captured.has(imports) && modules.has(module) && imp && imports[imp.module]?.[imp.name] === memory && getBuffer().byteLength === size
        ? name => getBuffer().byteLength === size ? proof.effects.get(name) : undefined
        : () => undefined;
    },
    bindReadonly(module, imports) {
      const imp = proof.memoryImport;
      const bound = readonly && captured.has(imports) && modules.has(module) && imp &&
        imports[imp.module]?.[imp.name] === memory && getBuffer().byteLength === size;
      return name => !!bound && getBuffer().byteLength === size && readonly.eligible(module, name, []);
    },
    report: proof.report,
  };
}
module.exports = { create, analyze };
