'use strict';
// Authored subprocesses only: exercise the public synchronous extraction API
// from an arbitrary cwd, including bytes printed before a real child failure.
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const {extract,extractV8} = require('../tools/wasm-native.js');
const {command,moduleFunctionFacts} = require('../tools/wasm-replay-native.cjs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'native-paths-5684-'));
const cwd = process.cwd();
const failures = [];
try {
  fs.writeFileSync(path.join(dir, 'input.wasm'), Buffer.from('0061736d01000000010401600000030201000a040102000b', 'hex'));
  const shell = path.join(dir, 'engine');
  fs.writeFileSync(shell, `#!${process.execPath}
const fs = require('node:fs');
const script = fs.readFileSync(process.argv.at(-1), 'utf8');
const input = JSON.parse(script.match(/readbuffer\\(("(?:[^"\\\\]|\\\\.)*")/)[1]);
console.log('child-stdout-before-read'); console.error('child-stderr-before-read');
try { fs.readFileSync(input); } catch { process.exit(7); }
if (process.env.NATIVE_REMOVE_5692) fs.unlinkSync(process.env.NATIVE_REMOVE_5692);
if (process.env.NATIVE_REMOVE_CONSUMED_5704) fs.unlinkSync(input);
if (process.env.NATIVE_FAIL_5684) process.exit(9);
if (process.env.NATIVE_NO_DUMP_5684) process.exit(0);
if (process.env.NATIVE_MUTATE_5684) fs.appendFileSync(process.env.NATIVE_MUTATE_5684, Buffer.from([0]));
const h = Buffer.alloc(40); h.writeUInt32LE(0x4a695444); h.writeUInt32LE(40,8);
const index = Number(process.env.NATIVE_INDEX_5692 || 0);
const name = Buffer.from('JS:wasm-function['+index+']-'+index+'-turbofan\\0'), code = Buffer.from([0x90,0xc3]);
const r = Buffer.alloc(56); r.writeUInt32LE(56+name.length+code.length,4); r.writeBigUInt64LE(2n,40);
fs.writeFileSync('jit-'+process.pid+'.dump', Buffer.concat([h,r,name,code]));
`, {mode:0o755});
  process.chdir(dir);
  try {
    assert.deepEqual(extractV8(shell, 'input.wasm', 'native.bin'), [[0,0,2]]);
    assert.deepEqual(fs.readFileSync('native.bin'), Buffer.from([0x90,0xc3]));
    console.log('PASS relative input/output from arbitrary caller cwd');
  } catch(e) { failures.push('relative paths: '+e.message); }
  process.env.NATIVE_FAIL_5684 = '1';
  try {
    assert.throws(() => extractV8(shell, path.join(dir,'input.wasm'), 'failed.bin'), e => {
      assert.equal(e.capture.child.exit, 9);
      assert.equal(Buffer.from(e.capture.child.stdout.base64,'base64').toString(), 'child-stdout-before-read\n');
      assert.equal(Buffer.from(e.capture.child.stderr.base64,'base64').toString(), 'child-stderr-before-read\n');
      assert.equal(e.capture.child.stdout.eof, true);
      assert.equal(e.capture.child.stderr.eof, true);
      assert.equal(e.capture.child.exitObserved, true);
      assert.equal(e.capture.child.closeObserved, true);
      console.log(JSON.stringify({label:'public API engine failure',capture:e.capture}));
      return true;
    });
    console.log('PASS separate raw stdout/stderr survive actual nonzero exit');
  } catch(e) { failures.push('raw diagnostics: '+e.message); }
  delete process.env.NATIVE_FAIL_5684;
  assert.deepEqual(failures, [], 'relative path and raw diagnostics causal checks');
  const hash = require('node:crypto').createHash('sha256').update(fs.readFileSync('input.wasm')).digest('hex');
  const success = extractV8(shell,'input.wasm','second.bin',{expectedModuleSHA256:hash});
  assert.equal(success.capture.moduleSHA256,hash);
  assert.equal(success.capture.consumedModuleSHA256,hash);
  assert.equal(success.capture.consumedModulePostSHA256,hash);
  assert.equal(success.capture.inputPostSHA256,hash);
  assert.equal(success.capture.tier,'turbofan');
  assert.equal(Object.keys(success).includes('capture'),false);
  console.log(JSON.stringify({label:'public API V8 success',capture:success.capture}));
  for (const [label,input,opts,pattern] of [
    ['missing input','absent.wasm',{},/ENOENT/],
    ['wrong module','input.wasm',{expectedModuleSHA256:'0'.repeat(64)},/SHA-256 mismatch/],
  ]) {
    assert.throws(()=>extractV8(shell,input,'unused.bin',opts),e=>{
      assert.match(e.message,pattern); assert.equal(e.capture.child,null); return true;
    });
    console.log('PASS '+label+' fails before engine spawn');
  }
  fs.writeFileSync('warning.bin','old output must not become native proof');
  process.env.NATIVE_NO_DUMP_5684 = '1';
  assert.throws(()=>extractV8(shell,'input.wasm','warning.bin',{stageJournalPath:'warning.stage.json'}),e=>{
    assert.match(e.message,/jitdump/); assert.equal(e.capture.child.exit,0);
    assert.equal(e.capture.child.stdout.eof,true); assert.equal(e.capture.child.stderr.eof,true);
    assert.equal(e.capture.moduleSHA256,e.capture.inputPostSHA256); return true;
  });
  delete process.env.NATIVE_NO_DUMP_5684;
  const warningStage=JSON.parse(fs.readFileSync('warning.stage.json'));
  assert.match(warningStage.error,/jitdump/);assert.equal(warningStage.qualified,false);
  assert.equal(warningStage.capture.child.exit,0);assert.equal(warningStage.capture.segments,undefined);
  assert.equal(fs.readFileSync('warning.bin','utf8'),'old output must not become native proof');
  console.log('PASS zero exit and warnings without artifact reject; existing output untouched');
  const sm = path.join(dir,'sm');
  fs.writeFileSync(sm, `#!${process.execPath}
const fs=require('node:fs');
const script=fs.readFileSync(process.argv.at(-1),'utf8');
const input=JSON.parse(script.match(/readFile\\(("(?:[^"\\\\]|\\\\.)*")/)[1]); fs.readFileSync(input);
const out=JSON.parse(script.match(/writeTypedArrayToFile\\(("(?:[^"\\\\]|\\\\.)*")/)[1]);
console.log('sm-warning'); console.error('sm-stderr');
if (!process.env.NATIVE_NO_CODE_5684) fs.writeFileSync(out,Buffer.from([0x90,0xc3]));
console.log('JSON'+(process.env.NATIVE_SEGMENTS_5684 || '[[0,0,2]]'));
`,{mode:0o755});
  for (const tier of ['ion','baseline']) {
    const segs = extract(sm,'input.wasm',tier,'sm.bin');
    assert.deepEqual(segs,[[0,0,2]]); assert.equal(segs.capture.tier,tier);
    console.log(JSON.stringify({label:'public API SM '+tier+' success',capture:segs.capture}));
  }
  for (const segments of ['[]','[[0,0,3]]','[[0,0,0]]','[[0,0,1],[0,1,2]]','[[1,0,2]]','{']) {
    process.env.NATIVE_SEGMENTS_5684 = segments;
    assert.throws(()=>extract(sm,'input.wasm','ion','bad.bin'),e=>{
      assert.equal(e.capture.child.exit,0); assert.equal(e.capture.child.stderr.eof,true);
      assert.equal(e.capture.child.stdout.eof,true); return true;
    });
  }
  delete process.env.NATIVE_SEGMENTS_5684;
  process.env.NATIVE_NO_CODE_5684 = '1';
  assert.throws(()=>extract(sm,'input.wasm','ion','missing-code.bin',{stageJournalPath:'missing-code.stage.json'}),/ENOENT/);
  assert.match(JSON.parse(fs.readFileSync('missing-code.stage.json')).error,/ENOENT/);
  delete process.env.NATIVE_NO_CODE_5684;
  console.log('PASS SM relative paths/both tiers and six malformed/invalid module segment controls; missing artifact rejects');
  const original = fs.readFileSync('input.wasm');
  process.env.NATIVE_REMOVE_5692 = path.join(dir,'input.wasm');
  for (const failing of [false,true]) {
    if (failing) process.env.NATIVE_FAIL_5684 = '1';
    assert.throws(()=>extractV8(shell,'input.wasm','removed.bin'),e=>{
      assert.equal(e.capture.inputPostError.code,'ENOENT');
      assert.equal(e.capture.consumedModulePostSHA256,hash);
      assert.equal(e.capture.child.exit,failing ? 9 : 0);
      assert.match(e.message,failing ? /native child failed/ : /post-input check failed/);
      assert.equal(e.capture.child.stdout.eof,true);
      assert.equal(e.capture.child.stderr.eof,true);
      return true;
    });
    assert.equal(fs.existsSync('removed.bin'),false);
    fs.writeFileSync('input.wasm',original);
    delete process.env.NATIVE_FAIL_5684;
  }
  delete process.env.NATIVE_REMOVE_5692;
  console.log('PASS deleted input rejects publication, preserves child failure and independently checks consumed module');
  process.env.NATIVE_REMOVE_5692 = path.join(dir,'input.wasm');
  process.env.NATIVE_REMOVE_CONSUMED_5704 = '1';
  process.env.NATIVE_FAIL_5684 = '1';
  assert.throws(()=>extractV8(shell,'input.wasm','both-removed.bin',{stageJournalPath:'both-removed.stage.json'}),e=>{
    assert.match(e.message,/native child failed/);assert.equal(e.capture.child.exit,9);
    assert.equal(e.capture.inputPostError.code,'ENOENT');
    assert.equal(e.capture.consumedModulePostError.code,'ENOENT');return true;
  });
  const removedStage=JSON.parse(fs.readFileSync('both-removed.stage.json'));
  assert.match(removedStage.error,/native child failed/);assert.equal(removedStage.qualified,false);
  assert.equal(removedStage.capture.child.exit,9);assert.equal(removedStage.capture.consumedModuleSHA256,hash);
  assert.equal(removedStage.capture.inputPostError,undefined);
  delete process.env.NATIVE_REMOVE_5692;delete process.env.NATIVE_REMOVE_CONSUMED_5704;delete process.env.NATIVE_FAIL_5684;
  fs.writeFileSync('input.wasm',original);
  console.log('PASS early failure stage persists before two independent post-read failures without masking primary error');
  // The actual WATX compiler emits builtin functions before declarations.
  // Resolve the exported declaration in the compiled module, never assume 0.
  const compiled = Buffer.from(require('../tools/watx.js').compile(
    '(func $hot (export "hot") (param $n i32) (result i32) (local.get $n))',
    new Map(),{mode:'production'}).wasmBinary);
  assert.ok(WebAssembly.validate(compiled));
  const facts = moduleFunctionFacts(compiled), index = facts.exports.get('hot');
  assert.ok(index > 0 && index < facts.imports+facts.defined);
  fs.writeFileSync('compiled.wasm',compiled);
  fs.symlinkSync('compiled.wasm','caller-link.wasm');
  process.env.NATIVE_INDEX_5692 = String(index);
  const mapped = extractV8(shell,'caller-link.wasm','compiled.bin');
  assert.deepEqual(mapped,[[index,0,2]]);
  assert.equal(mapped.capture.input,fs.realpathSync('compiled.wasm'));
  process.env.NATIVE_INDEX_5692 = String(facts.imports+facts.defined);
  assert.throws(()=>extractV8(shell,'compiled.wasm','out-of-module.bin',{stageJournalPath:'bad-index.stage.json'}),/native function index outside module/);
  const badIndex=JSON.parse(fs.readFileSync('bad-index.stage.json'));
  assert.match(badIndex.error,/index outside module/);assert.equal(badIndex.qualified,false);
  assert.deepEqual(badIndex.capture.segments,[[facts.imports+facts.defined,0,2]]);
  assert.equal(badIndex.capture.codeBytes,2);
  assert.equal(fs.existsSync('out-of-module.bin'),false);
  delete process.env.NATIVE_INDEX_5692;
  console.log('PASS actual WATX builtin/declaration index mapping, canonical caller symlink and out-of-module rejection');
  process.env.NATIVE_MUTATE_5684 = path.join(dir,'input.wasm');
  assert.throws(()=>extractV8(shell,'input.wasm','mutated.bin'),e=>{
    assert.match(e.message,/module changed/);
    assert.notEqual(e.capture.moduleSHA256,e.capture.inputPostSHA256);
    assert.equal(e.capture.moduleSHA256,e.capture.consumedModulePostSHA256);
    assert.equal(e.capture.child.stdout.eof,true); return true;
  });
  delete process.env.NATIVE_MUTATE_5684;
  fs.writeFileSync('input.wasm',original);
  console.log('PASS post-input mutation rejects publication while private consumed bytes stay pinned');
  // The actual outer process fails AFTER the engine and extraction succeeded.
  // Its early observation must survive independently of the caller's receipt.
  const outerCode = `const assert=require('node:assert/strict');
    const {extractV8}=require(${JSON.stringify(require.resolve('../tools/wasm-native.js'))});
    const s=extractV8(${JSON.stringify(shell)},'input.wasm','outer.bin',
      {stageJournalPath:'outer.stage.json'});assert.equal(s.length,8);`;
  const outer = require('node:child_process').spawnSync(process.execPath,['-e',outerCode],{encoding:'utf8',timeout:19000});
  assert.equal(outer.status,1); assert.match(outer.stderr,/1 !== 8/);
  const stage = JSON.parse(fs.readFileSync('outer.stage.json'));
  assert.equal(stage.qualified,false); assert.equal(stage.phase,'engine-observation');
  assert.equal(stage.capture.child.exit,0);
  assert.ok(stage.capture.child.exitObserved && stage.capture.child.closeObserved);
  assert.ok(stage.capture.child.stdout.eof && stage.capture.child.stderr.eof);
  assert.equal(stage.capture.consumedModuleSHA256,hash);
  assert.equal(stage.capture.codeBytes,2); assert.deepEqual(stage.capture.segments,[[0,0,2]]);
  assert.equal(stage.capture.moduleFacts.defined,1);
  assert.throws(()=>extractV8(shell,'input.wasm','collision.bin',{stageJournalPath:'outer.stage.json'}),/exist/i);
  assert.equal(fs.existsSync('collision.bin'),false);
  console.log('PASS failed actual outer assertion retains exclusive unqualified engine-stage observation');
  const publicFacts = require('../tools/wasm-native.js').moduleFunctionFacts;
  const eight = Buffer.from(require('../tools/watx.js').compile(Array.from({length:8},(_,i)=>
    `(func $f${i} (export "f${i}") (result i32) (i32.const ${i}))`).join('\n'),new Map(),{mode:'production'}).wasmBinary);
  assert.ok(WebAssembly.validate(eight));
  const ef=publicFacts(eight); assert.equal(ef.imports,0); assert.equal(ef.defined,11);
  assert.deepEqual([...ef.exports],Array.from({length:8},(_,i)=>['f'+i,i+3]));
  const control = Buffer.from(require('../tools/watx.js').compile(
    '(import "env" "foreign" (func $foreign (result i32))) (func $other (export "different") (result i32) (call $foreign))',
    new Map(),{mode:'production'}).wasmBinary);
  assert.ok(WebAssembly.validate(control));const cf=publicFacts(control);
  assert.equal(cf.imports,1);assert.equal(cf.defined,4);assert.deepEqual([...cf.exports],[['different',4]]);
  console.log('PASS actual WATX eight authored/eleven total and independent imported corpus mapping');
} finally {
  process.chdir(cwd);
  fs.rmSync(dir, {recursive:true, force:true});
}
assert.deepEqual(failures, []);

(async()=>{
  const node = process.execPath;
  const check = async (label,code,options,verify) => {
    await assert.rejects(command(node,['-e',code],options),e=>{
      assert.ok(e.child); verify(e.child);
      assert.equal(e.child.stdout.eof,true); assert.equal(e.child.stderr.eof,true);
      assert.equal(e.child.exitObserved,true); assert.equal(e.child.closeObserved,true);
      assert.deepEqual(e.child.custody.survivors,[]);
      console.log(JSON.stringify({label,child:e.child})); return true;
    });
  };
  await check('binary/truncation', "process.stdout.write(Buffer.from([0,255,128,65,66]));process.stderr.write(Buffer.from([254,0,67]));process.exitCode=6",
    {captureLimit:3},r=>{
      assert.equal(r.stdout.bytes,5); assert.equal(r.stdout.base64,'AP+A'); assert.equal(r.stdout.truncated,true);
      assert.equal(r.stderr.bytes,3); assert.equal(r.stderr.base64,'/gBD'); assert.equal(r.stderr.truncated,false);
      assert.equal(r.exit,6);
    });
  await check('signal', "process.stdout.write('before-signal');process.kill(process.pid,'SIGTERM')",{},r=>assert.equal(r.signal,'SIGTERM'));
  const text = await command(node,['-e',"process.stdout.write('separate-success');process.stderr.write('separate-warning')"],{});
  assert.equal(Buffer.from(text.stdout.base64,'base64').toString(),'separate-success');
  assert.equal(Buffer.from(text.stderr.base64,'base64').toString(),'separate-warning');
  await check('timeout', "process.stdout.write('before-timeout');setInterval(()=>{},100)",{timeoutMs:120},r=>{
    assert.equal(r.termination,'timeout'); assert.equal(r.signal,'SIGKILL');
  });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(),'native-cancel-5684-'));
  try {
    const cancelFile=path.join(tmp,'cancel');
    await check('cancel', `require('node:fs').writeFileSync(${JSON.stringify(cancelFile)},'cancel');process.stderr.write('before-cancel');setInterval(()=>{},100)`,
      {cancelFile},r=>assert.equal(r.termination,'cancel file'));
    await check('descendant', `require('node:child_process').spawn(process.execPath,['-e','setInterval(()=>{},100)'],{stdio:'inherit',detached:true});setTimeout(()=>process.exit(0),200)`,
      {timeoutMs:1000},r=>{
        assert.equal(r.exit,0); assert.equal(r.termination,'descendants after exit');
        assert.ok(r.custody.tracked.length>=2);
      });
  } finally { fs.rmSync(tmp,{recursive:true,force:true}); }
  await assert.rejects(command('/absent-native-engine-5684',[],{timeoutMs:200}),e=>{
    assert.equal(e.child.spawnError.code,'ENOENT'); assert.equal(e.child.exitObserved,false);
    assert.equal(e.child.closeObserved,true); console.log(JSON.stringify({label:'spawn failure',child:e.child})); return true;
  });
  console.log('PASS bounded actual subprocess binary/signal/timeout/cancel/escaped descendant/spawn controls');
})().catch(e=>{ console.error(e); process.exitCode=1; });
