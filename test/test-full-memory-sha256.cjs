'use strict';
// Small, self-contained Node crypto oracle checks. --emit=DIR also writes a
// static shell fixture for actual d8/SpiderMonkey checks on a quiet test box.
// No retained-run inputs or dependencies are used by this test.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { build } = require('../tools/full-memory-sha256-build.cjs');
const api = require('../tools/full-memory-sha256.js');
const { compile } = require('../tools/watx.js');
const sigs = require('../tools/wasm-replay/wasm-sigs.js');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');

// Audit ACTUAL emitted instructions, including any compiler-added helpers.
// Only scalar loads, locals, private output globals and the two SHA helpers
// are admitted. A store, memory.grow, indirect call, extra import or unknown
// instruction fails closed, independently of the source-level check.
function auditModule(bytes) {
  const parsed=sigs.parse(bytes);
  assert.equal(parsed.imports.length,1);
  assert.equal(parsed.imports[0].kind,'memory');
  assert.equal(parsed.globals.length,8);
  assert.ok(parsed.sections.every(s=>[1,2,3,6,7,10].includes(s.id)));
  const section=parsed.sections.find(s=>s.id===10);
  let at=section.bodyStart;
  function leb(){let n=0,shift=0,b;do{assert.ok(at<section.end);b=bytes[at++];n+=(b&127)*2**shift;shift+=7;}while(b&128);return n;}
  assert.equal(leb(),3);
  for(let f=0;f<3;f++) {
    const length=leb(),end=at+length,locals=leb();
    for(let i=0;i<locals;i++){leb();assert.ok([0x7f,0x7e].includes(bytes[at++]));}
    while(at<end) {
      const op=bytes[at++];
      if([0x02,0x03,0x04].includes(op)){assert.ok([0x40,0x7f,0x7e].includes(bytes[at++]));}
      else if([0x0c,0x0d,0x20,0x21,0x22,0x41,0x42].includes(op))leb();
      else if(op===0x10)assert.ok(leb()<2,'calls only load_be/tail_byte');
      else if(op===0x24)assert.ok(leb()<8,'write only private output globals');
      else if([0x28,0x2d].includes(op)){leb();leb();}
      else if(op===0x3f)assert.equal(leb(),0);
      else assert.ok([0x00,0x05,0x0b,0x0f,0x1a,0x1b,0xa7,0xad].includes(op)||
        (op>=0x45&&op<=0x5a)||(op>=0x67&&op<=0x8a),'unexpected Wasm opcode '+op.toString(16));
    }
    assert.equal(at,end);
  }
  assert.equal(at,section.end);
}

function vectors() {
  const rows = [];
  function add(name, bytes) { rows.push({name, hex:Buffer.from(bytes).toString('hex'), digest:sha(bytes)}); }
  add('empty', Buffer.alloc(0));
  add('abc', Buffer.from('abc'));
  add('FIPS-two-block', Buffer.from('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq'));
  for (const n of [1,2,3,7,31,54,55,56,57,62,63,64,65,66,119,120,127,128,129,255,256,257,1023,4096]) {
    add('zero-'+n, Buffer.alloc(n));
    add('ones-'+n, Buffer.alloc(n,255));
    add('random-'+n, crypto.randomBytes(n));
  }
  // IEEE subnormal, signed zero, infinity and NaN payload BYTES are data.
  add('floating-bit-patterns', Buffer.from('0100000001000080000000000000008000008000ffffffff01000000000000000100000000000080000000000000f07f010000000000f87f', 'hex'));
  assert.equal(rows[0].digest,'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  assert.equal(rows[1].digest,'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal(rows[2].digest,'248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1');
  return rows;
}
function guestSource(shared) {
  return `(import "input" "memory" (memory 0 65536${shared?' shared':''}))
    (global $i (mut i32) (i32.const 0x87654321)) (export "i" (global $i))
    (global $j (mut i64) (i64.const -9223372036854775807)) (export "j" (global $j))
    (global $f (mut f32) (f32.const 0x1p-149)) (export "f" (global $f))
    (global $d (mut f64) (f64.const -0)) (export "d" (global $d))`;
}
function runSmall(rows, modules, fixtureBytes) {
  let checks = 0;
  for (const shared of [false,true]) {
    const memory = new WebAssembly.Memory({initial:1, maximum:4, shared});
    const guest = new WebAssembly.Instance(new WebAssembly.Module(fixtureBytes[shared?'shared':'unshared']), {input:{memory}});
    const globals = ()=>Object.values(guest.exports).map(g=>g.value);
    const beforeGlobals = globals();
    const bytes = modules[shared?'shared':'unshared'].bytes;
    auditModule(bytes);
    assert.equal(sha(bytes),api.moduleSha256[shared?'shared':'unshared']);
    if (shared) assert.throws(()=>api.create(memory,{moduleBytes:bytes}), /quiescent/);
    const fast = api.create(memory,{moduleBytes:bytes,quiescent:true});
    const fallback = api.create(memory,{quiescent:true});
    const view = new Uint8Array(memory.buffer);
    for (const row of rows) for (const ptr of [0,1,3,63,view.length-row.hex.length/2]) {
      view.fill(0xa7);
      view.set(Buffer.from(row.hex,'hex'),ptr);
      const before = Buffer.from(view);
      assert.equal(fast.hex(ptr,row.hex.length/2),row.digest,row.name+' at '+ptr);
      assert.equal(fallback.hex(ptr,row.hex.length/2),row.digest);
      assert.equal(Buffer.from(fast.digest(ptr,row.hex.length/2)).toString('hex'),row.digest);
      assert.deepEqual(Buffer.from(view),before);
      assert.deepEqual(globals(),beforeGlobals);
      checks++;
    }
    for (const [ptr,len] of [[-1,1],[0,-1],[0,65537],[65536,1],[65537,0],[1.5,1],[0,NaN],[Infinity,0],[0,2**53],[2**32,0]])
      assert.throws(()=>fast.hex(ptr,len),/slice out of bounds/);
    const raw = new WebAssembly.Instance(new WebAssembly.Module(bytes),{input:{memory}}).exports;
    for (const [ptr,len] of [[-1n,0n],[0n,-1n],[65536n,1n],[1n,2n**63n],[2n**63n,1n]])
      assert.throws(()=>raw.sha256(ptr,len),WebAssembly.RuntimeError);
    const corrupted = Buffer.from(bytes); corrupted[corrupted.length-1]^=1;
    assert.throws(()=>api.create(memory,{moduleBytes:corrupted,quiescent:true}),/module identity mismatch/);
    assert.equal(fast.hex(65536,0),rows[0].digest);
    assert.equal(fast.fullHex(),sha(view));
    memory.grow(1);
    assert.equal(fast.fullHex(),sha(new Uint8Array(memory.buffer)));
    assert.deepEqual(globals(),beforeGlobals);
  }
  return checks;
}

// This function is written as static fixture source; never eval'd/injected into
// any emulator, recorder, transport or qualifier. All expected hashes are from
// independent Node crypto, not the implementation under test.
function nativeFixture() {
  load('full-memory-sha256.js');
  const spec = JSON.parse(read('oracle.json'));
  const binary = p=>typeof readbuffer==='function'?new Uint8Array(readbuffer(p)):os.file.readFile(p,'binary');
  const check = (v,m)=>{if(!v)throw Error(m);};
  let checks=0;
  function globals(ex) { return [ex.i.value,ex.j.value.toString(),ex.f.value,Object.is(ex.d.value,-0)]; }
  for (const shared of [false,true]) {
    const memory = new WebAssembly.Memory({initial:1,maximum:4,shared});
    const kind = shared?'shared':'unshared';
    const code = binary('full-memory-sha256.'+kind+'.wasm');
    const fast = FullMemorySha256.create(memory,{moduleBytes:code,quiescent:true});
    const slow = FullMemorySha256.create(memory,{quiescent:true});
    const ex = new WebAssembly.Instance(new WebAssembly.Module(binary('guest.'+kind+'.wasm')),{input:{memory}}).exports;
    const beforeGlobals = JSON.stringify(globals(ex)), view = new Uint8Array(memory.buffer);
    for (const row of spec.vectors) for (const ptr of [0,1,3,63,view.length-row.hex.length/2]) {
      view.fill(167);
      for(let i=0;i<row.hex.length/2;i++)view[ptr+i]=parseInt(row.hex.slice(i*2,i*2+2),16);
      const before = view.slice();
      check(fast.hex(ptr,row.hex.length/2)===row.digest,'native SHA '+row.name);
      check(slow.hex(ptr,row.hex.length/2)===row.digest,'native fallback '+row.name);
      const digest32=fast.digest(ptr,row.hex.length/2);
      check(digest32.length===32&&Array.from(digest32,b=>b.toString(16).padStart(2,'0')).join('')===row.digest,'native standard 32-byte output');
      for(let i=0;i<view.length;i++)check(view[i]===before[i],'memory mutated');
      check(JSON.stringify(globals(ex))===beforeGlobals,'guest global mutated');checks++;
    }
    for(const [ptr,len] of [[-1,1],[0,-1],[0,65537],[65536,1],[65537,0],[1.5,1],[0,NaN],[Infinity,0],[0,2**53],[2**32,0]]) {
      let refused=false;try{fast.hex(ptr,len);}catch(e){refused=/slice out of bounds/.test(e.message);}
      check(refused,'JS bounds refusal');checks++;
    }
    const raw = new WebAssembly.Instance(new WebAssembly.Module(code),{input:{memory}}).exports;
    for(const [ptr,len] of [[-1n,0n],[0n,-1n],[65536n,1n],[1n,2n**63n],[2n**63n,1n]]) {
      let refused=false;try{raw.sha256(ptr,len);}catch(e){refused=e instanceof WebAssembly.RuntimeError;}
      check(refused,'raw bounds refusal');checks++;
    }
    let refused=false;
    const bad=code.slice();bad[bad.length-1]^=1;
    try{FullMemorySha256.create(memory,{moduleBytes:bad,quiescent:true});}catch(e){refused=/module identity mismatch/.test(e.message);}
    check(refused,'module pin refusal');checks++;
    if(shared){refused=false;try{FullMemorySha256.create(memory,{moduleBytes:code});}catch(e){refused=/quiescent/.test(e.message);}check(refused,'shared writer refusal');checks++;}
    memory.grow(1);
    check(fast.fullHex()===slow.fullHex(),'grown memory complete coverage');
    check(JSON.stringify(globals(ex))===beforeGlobals,'globals after grow');
  }
  print(JSON.stringify({kind:'small-native-SHA',passed:true,checks,exactDigestErrorBytes:0,guestMemoryUnchanged:true,guestGlobalsUnchanged:true}));
}

function main() {
  const source=fs.readFileSync(path.join(__dirname,'../tools/full-memory-sha256.watx'),'utf8').replace(/;;[^\n]*/g,'');
  assert.doesNotMatch(source,/\b(?:i32|i64|f32|f64|v128)\.store|memory\.(?:grow|fill|copy|init)|\((?:data|start|table|elem)\b|\(import[^\n]*\(global/,
    'standalone SHA cannot write guest memory or acquire extra capabilities');
  const result=build(), rows=vectors(), fixtures={};
  for(const shared of [false,true]) fixtures[shared?'shared':'unshared']=Buffer.from(compile(guestSource(shared),new Map(),{mode:'production',runtimeBuiltins:false,standardWat:true,tailCalls:false}).wasmBinary);
  const checks=runSmall(rows,result.modules,fixtures);
  const emit=process.argv.find(a=>a.startsWith('--emit='));
  if(emit) {
    const dir=path.resolve(emit.slice(7));fs.mkdirSync(dir,{recursive:true});
    for(const [kind,m] of Object.entries(result.modules)) {
      fs.writeFileSync(path.join(dir,'full-memory-sha256.'+kind+'.wasm'),m.bytes,{flag:'wx'});
      fs.writeFileSync(path.join(dir,'guest.'+kind+'.wasm'),fixtures[kind],{flag:'wx'});
    }
    fs.copyFileSync(require.resolve('../tools/full-memory-sha256.js'),path.join(dir,'full-memory-sha256.js'),fs.constants.COPYFILE_EXCL);
    fs.writeFileSync(path.join(dir,'oracle.json'),JSON.stringify({vectors:rows}),{flag:'wx'});
    fs.writeFileSync(path.join(dir,'native-test.js'),'('+nativeFixture.toString()+')();\n',{flag:'wx'});
  }
  console.log(JSON.stringify({passed:true,checks,exactDigestErrorBytes:0,sourceSha256:result.sourceSha256,moduleSha256:api.moduleSha256}));
}
module.exports={vectors,guestSource,runSmall,nativeFixture,auditModule};
if(require.main===module)main();
