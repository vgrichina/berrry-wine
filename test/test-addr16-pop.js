'use strict';
// Authored PE32: address size selects the EA, operand size selects the POP
// width. No game inputs or retained-run dependencies.
const fs = require('fs');
const assert = require('assert/strict');
const le = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24];
const gp = ['eax', 'ecx', 'edx', 'ebx', 'esp', 'ebp', 'esi', 'edi'];
function pe() {
  const b = Buffer.alloc(1024), p = 128, o = p + 24, s = o + 224;
  b.writeUInt16LE(0x5a4d); b.writeUInt32LE(p, 60); b.writeUInt32LE(0x4550, p);
  b.writeUInt16LE(0x14c, p + 4); b.writeUInt16LE(1, p + 6);
  b.writeUInt16LE(224, p + 20); b.writeUInt16LE(0x102, p + 22); b.writeUInt16LE(0x10b, o);
  for (const [k,v] of [[16,4096],[28,0x400000],[32,4096],[36,512],[56,8192],[60,512],[72,0x100000],[76,4096],[92,16]]) b.writeUInt32LE(v, o+k);
  b.write('.text', s);
  for (const [k,v] of [[8,4096],[12,4096],[16,512],[20,512],[36,0xe0000020]]) b.writeUInt32LE(v, s+k);
  b[512] = 0xc3; return b;
}
async function main() {
  const mod = await WebAssembly.compile(fs.readFileSync(process.argv[2] || 'build/wine-assembly.wasm'));
  const memory = new WebAssembly.Memory({initial:8192, maximum:8192, shared:true}), imports = {};
  let logs = [], events = [];
  for (const i of WebAssembly.Module.imports(mod)) (imports[i.module] ||= {})[i.name] = i.kind === 'memory' ? memory : (...args) => {
    events.push([i.name, args]); if (i.name === 'log_i32') logs.push(args[0] >>> 0); return 0;
  };
  const e = new WebAssembly.Instance(mod, imports).exports, mem = new Uint8Array(memory.buffer), dv = new DataView(memory.buffer);
  const g = a => e.guest_to_wasm(a >>> 0) >>> 0, input = pe();
  mem.set(input, e.get_staging()); assert(e.load_pe(input.length) >= 0);
  // This helper returns the guest base; a successful base-zero map returns 0.
  e.test_virtual_map_commit(0, 0x20000); assert(g(0) > 255);
  e.set_fault_unmapped(2); e.set_block_exec(0); e.set_uop(0);
  const fsBase = 0x1200000, stack = 0x110fffe, helperStack = 0x1308000, flagOut = 0x1400000;
  e.set_fs_base(fsBase);
  let pc = 0x2000000, count = 0;
  function program(bytes) { const at = pc; pc += 64; mem.set([...bytes, 0xeb, 0], g(at)); return {at, length:bytes.length+2}; }
  function run(p) { e.clear_yield(); e.set_eip(p.at); e.run(1); }
  const flagProgram = program([0x9c, 0x8f, 5, ...le(flagOut)]);
  function flags() { const sp = e.get_esp(); e.set_esp(helperStack); run(flagProgram); e.set_esp(sp); return dv.getUint32(g(flagOut), true); }
  function state() { return {gp:gp.map(r => e['get_'+r]() >>> 0), lazy:[e.get_flag_op(),e.get_flag_a(),e.get_flag_b(),e.get_flag_res(),e.get_flag_sign_shift()], fs:e.get_fs_base(), segments:Array.from({length:6}, (_,i) => [e.win16_sreg(i),e.win16_seg_base_of(i)])}; }

  // Exact original literal first: baseline must fail here, before any effects.
  const literal = program([0x64,0x67,0x8f,0x06,0,0]);
  e.set_esp(stack); dv.setUint32(g(stack), 0x89abcdef, true); dv.setUint32(g(fsBase), 0x76543210, true);
  try { run(literal); } catch (error) {
    assert(logs.includes(0xca5e0067)); assert(logs.includes(0x8f));
    assert.equal(e.get_esp() >>> 0, stack); assert.equal(dv.getUint32(g(fsBase),true), 0x76543210);
    console.error(JSON.stringify({literal:'64 67 8f 06 00 00',logs,error:String(error),stackAndDestinationPreserved:true})); throw error;
  }
  assert.equal(e.get_esp() >>> 0, stack+4); assert.equal(dv.getUint32(g(fsBase),true),0x89abcdef); count++;

  for (const uop of [0,1]) for (const width of [16,32]) for (const seg of [[],[0x3e],[0x64]])
    for (const disp of [0,0x23,0x8023,0xffff]) for (const reverse of [false,true]) for (const reg of [-1,0,4,7]) {
      e.set_uop(uop);
      const prefixes = [...(width === 16 ? [0x66] : []),...seg,0x67]; if (reverse) prefixes.reverse();
      const ordinary = [...(width === 16 ? [0x66] : []),...seg];
      const short = program([...prefixes,0x8f,reg < 0 ? 6 : 0xc0|reg,...(reg < 0 ? le(disp).slice(0,2) : [])]);
      const long = program([...ordinary,0x8f,reg < 0 ? 5 : 0xc0|reg,...(reg < 0 ? le(disp) : [])]);
      for (const cached of [0,1]) {
        function execute(p) {
          const n = width/8, sp = stack + cached*16, target = (seg[0] === 0x64 ? fsBase : 0)+disp;
          const regs = [0xa1b2c3d4,0xb2c3d4e5,0xc3d4e5f6,0xd4e5f607,sp,0xe5f60718,0xf6071829,0x8798a9ba];
          const seed = program([0x68,...le(cached ? 0xa97 : 0x246),0x9d,0xb8,...le(cached ? 0x7fffffff : 0xffffffff),0x83,0xc0,1]);
          e.set_esp(helperStack); run(seed);
          gp.forEach((r,i) => e['set_'+r](regs[i]));
          const expected = new Map();
          for (const a of [sp,target,disp,fsBase+disp]) for (let j=-8;j<12;j++) if (a+j >= 0) expected.set(a+j,0xa5);
          const value = sp+96;
          for (let j=0;j<4;j++) expected.set(sp+j,le(value)[j]);
          for (const [a,v] of expected) mem[g(a)] = v;
          const beforeFlags = flags(), before = state();
          const want = [...regs]; want[4] = sp+n;
          if (reg < 0) for (let j=0;j<n;j++) expected.set(target+j,le(value)[j]);
          else want[reg] = n === 4 ? value : ((want[reg]&0xffff0000)|(value&65535)) >>> 0;
          const hits = e.get_page_hits(), stores = e.get_cache_stores(), eventCount = events.length;
          run(p);
          const after = state(), label = JSON.stringify({uop,width,seg,disp,reverse,reg,cached});
          assert.deepEqual(after.gp,want,label);
          for (const key of ['lazy','fs','segments']) assert.deepEqual(after[key],before[key],key+label);
          for (const [a,v] of expected) assert.equal(mem[g(a)],v,'memory '+a.toString(16)+label);
          assert.equal(e.get_eip() >>> 0,p.at+p.length,label);
          assert.equal(e.get_yield_reason(),0,label); assert.equal(events.length,eventCount,label);
          assert.equal(e.get_page_hits()-hits,cached,label); assert.equal(e.get_cache_stores()-stores,1-cached,label);
          assert.equal(flags(),beforeFlags,label);
          return after;
        }
        assert.deepEqual(execute(short),execute(long)); count++;
      }
    }
  // Fail closed on every unsupported addr16 memory shape and non-/0 group.
  e.set_uop(0);
  for (const width of [16,32]) for (const modrm of [0,1,2,3,4,5,7,...Array.from({length:128},(_,i)=>64+i),...Array.from({length:7},(_,i)=>14+i*8),0xc8,0xf8]) {
    const p = program([...(width === 16 ? [0x66] : []),0x67,0x8f,modrm,0,0,0,0]);
    e.set_esp(stack); logs=[]; const before=state(), bytes=Buffer.from(mem.subarray(g(stack)-8,g(stack)+12));
    assert.throws(()=>run(p),WebAssembly.RuntimeError); assert.deepEqual(state(),before);
    assert.deepEqual(Buffer.from(mem.subarray(g(stack)-8,g(stack)+12)),bytes);
    assert(logs.includes((modrm&0x38) ? 0xca5e0067 : 0xca5e1667)); count++;
  }
  for (const prefix of [[0x65,0x67],[0x67,0x65],[0x66,0x65,0x67],[0x67,0x66,0x65]]) {
    const p=program([...prefix,0x8f,6,0x23,0]); e.set_esp(stack); logs=[]; const before=state();
    assert.throws(()=>run(p),WebAssembly.RuntimeError); assert(logs.includes(0xca5e9006)); assert.deepEqual(state(),before); count++;
  }
  // Both source-read and destination-write faults retain existing POP behavior:
  // no completed store or stack increment, identical to the disp32 path.
  for (const width of [16,32]) for (const sourceFault of [false,true]) {
    const prefix=[...(width === 16 ? [0x66] : []),0x64], bad=0x48000000;
    for (const addr16 of [false,true]) {
      e.set_fs_base(sourceFault ? fsBase : bad); e.set_esp(sourceFault ? bad : stack);
      dv.setUint32(g(fsBase+0x23),0x12345678,true); dv.setUint32(g(stack),0x89abcdef,true);
      const p=program([...prefix,...(addr16 ? [0x67] : []),0x8f,addr16 ? 6 : 5,...le(0x23).slice(0,addr16 ? 2 : 4)]);
      const before=state(); events=[];
      assert.throws(()=>run(p),WebAssembly.RuntimeError); assert.deepEqual(state(),before);
      assert.equal(dv.getUint32(g(fsBase+0x23),true),0x12345678); assert.equal(dv.getUint32(g(stack),true),0x89abcdef);
      assert(events.some(([name,args])=>name==='unmapped_trace' && (args[0]>>>0)===(sourceFault ? bad : bad+0x23))); count++;
    }
  }
  console.log(`PASS addr16 POP: ${count} literal, DS/FS, displacement, prefix, width, register/ESP, flags, cache, canary and refusal/fault cases`);
}
main().catch(error=>{console.error(error);process.exitCode=1;});
