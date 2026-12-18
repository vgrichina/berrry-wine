'use strict';
// Group1 immediate ALU address-size forms, including the live FS:[0x23] CMP.
const fs = require('fs');
const assert = require('assert/strict');
const le = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24];
const gp = ['eax', 'ecx', 'edx', 'ebx', 'esp', 'ebp', 'esi', 'edi'];
function pe() {
  const b = Buffer.alloc(1024), p = 128, o = p + 24, s = o + 224;
  b.writeUInt16LE(0x5a4d); b.writeUInt32LE(p, 60); b.writeUInt32LE(0x4550, p);
  b.writeUInt16LE(0x14c, p + 4); b.writeUInt16LE(1, p + 6);
  b.writeUInt16LE(224, p + 20); b.writeUInt16LE(0x102, p + 22); b.writeUInt16LE(0x10b, o);
  for (const [k, v] of [[16,4096],[28,0x400000],[32,4096],[36,512],[56,8192],[60,512],[72,0x100000],[76,4096],[92,16]]) b.writeUInt32LE(v, o + k);
  b.write('.text', s);
  for (const [k, v] of [[8,4096],[12,4096],[16,512],[20,512],[36,0xe0000020]]) b.writeUInt32LE(v, s + k);
  b[512] = 0xc3; return b;
}
async function main() {
  const mod = await WebAssembly.compile(fs.readFileSync(process.argv[2] || 'build/wine-assembly.wasm'));
  const memory = new WebAssembly.Memory({initial:8192, maximum:8192, shared:true}), imports = {};
  let logs = [];
  for (const i of WebAssembly.Module.imports(mod)) (imports[i.module] ||= {})[i.name] = i.kind === 'memory' ? memory : (...args) => { if (i.name === 'log_i32') logs.push(args[0] >>> 0); return 0; };
  const e = new WebAssembly.Instance(mod, imports).exports, mem = new Uint8Array(memory.buffer), dv = new DataView(memory.buffer);
  const input = pe(); mem.set(input, e.get_staging()); assert(e.load_pe(input.length) >= 0);
  e.set_uop(0); e.set_block_exec(0); e.set_fault_unmapped(2);
  e.test_virtual_map_commit(0, 0x20000);
  const g = a => e.guest_to_wasm(a) >>> 0, stack = 0x1108000, fsBase = 0x1200000, out = 0xc07000;
  e.set_fs_base(fsBase); let pc = 0x2000000, cases = 0;
  function program(bytes) { const at = pc; pc += 64; mem.set([...bytes, 0xeb, 0], g(at)); return at; }
  function run(at) { e.clear_yield(); e.set_eip(at); e.run(1); }
  const seed = program([0x68, ...le(0x603), 0x9d]); // CF=1, DF=1
  const flags = program([0x9c, 0x8f, 0x05, ...le(out)]);
  function result(at) {
    e.set_esp(stack);
    const hits = e.get_page_hits(), stores = e.get_cache_stores(); run(at);
    const regs = gp.map(r => e['get_' + r]() >>> 0), end = e.get_eip() >>> 0;
    const cache = {hits:e.get_page_hits()-hits, stores:e.get_cache_stores()-stores};
    run(flags); return {regs, end, cache, flags:dv.getUint32(g(out), true)};
  }
  // Exact live instruction, including the high byte register and offset.
  const literal = program([0x64, 0x67, 0x80, 0x3e, 0x23, 0, 0]);
  mem[g(fsBase + 0x23)] = 0; e.set_edx(0x12347f56); e.set_esp(stack); run(seed);
  try { run(literal); } catch (error) { console.error(JSON.stringify({literal:'64 67 80 3e 23 00 00', logs, error:String(error)})); throw error; }
  assert.equal(e.get_edx() >>> 0, 0x12347f56, 'CMP preserves registers');
  run(flags); assert.equal(dv.getUint32(g(out), true) & 0x8d5, 0x44, 'CMP zero sets ZF/PF and clears CF/SF/OF/AF'); cases++;

  // Compare with equivalent ordinary disp32 instructions. The reference
  // encodings use established EA paths, and changed operands exercise cache hits.
  for (let alu = 0; alu < 8; alu++) for (const width of [8,16,32]) for (const shortImm of (width === 8 ? [false] : [false,true])) for (const fsPrefix of [false,true]) for (const direct of [false,true]) {
    const rm = width === 8 ? 6 : 3, op = width === 8 ? 0x80 : shortImm ? 0x83 : 0x81;
    const imm = op === 0x81 ? le(0x83a3b7c9).slice(0,width/8) : [0x91];
    const prefix = [...(width === 16 ? [0x66] : []), ...(fsPrefix ? [0x64] : [])], disp = 0x8023;
    const target = (fsPrefix ? fsBase : 0) + disp;
    const short = [...prefix, 0x67, op, (direct ? 0xc0 | rm : 6) | alu << 3, ...(direct ? [] : le(disp).slice(0,2)), ...imm];
    const ordinary = [...prefix, op, (direct ? 0xc0 | rm : 5) | alu << 3, ...(direct ? [] : le(disp)), ...imm];
    const a = program(short), b = program(ordinary);
    for (let cached = 0; cached < 2; cached++) {
      function execute(at, length) {
        gp.forEach((r, i) => e['set_' + r]((0x8f7e6d5c + i * 0x01020304 + cached * 0x713) >>> 0));
        e.set_esp(stack); run(seed);
        mem.fill(0x5a, g(target) - 8, g(target) + 12);
        dv.setUint32(g(target), cached ? 0x7fffffff : 0x80fffeff, true);
        const value = result(at); value.memory = Buffer.from(mem.subarray(g(target)-8,g(target)+12)).toString('hex');
        assert.equal(value.end, at + length + 2, 'complete instruction consumed');
        assert.deepEqual(value.cache, cached ? {hits:1,stores:0} : {hits:0,stores:1}, 'actual cold/cache path');
        delete value.end; return value;
      }
      assert.deepEqual(execute(a, short.length), execute(b, ordinary.length), JSON.stringify({alu,width,shortImm,fsPrefix,direct,cached})); cases++;
    }
  }
  // Address-register forms still need 16-bit wrapping support and must reject;
  // unrelated address-size opcodes retain their existing fail-fast behavior.
  for (const bytes of [[0x64,0x67,0x80,0x38,0],[0x67,0x81,0x38,1,0,0,0],[0x67,0xd7]]) {
    const at = program(bytes); logs = []; e.set_esp(stack);
    assert.throws(() => run(at), WebAssembly.RuntimeError);
    assert(logs.includes(bytes[bytes.length-1] === 0xd7 ? 0xca5e0067 : 0xca5e1667)); cases++;
  }
  console.log(`PASS addr16 immediate ALU: ${cases} literal, differential, cached and refusal cases`);
}
main().catch(error => { console.error(error); process.exitCode = 1; });
