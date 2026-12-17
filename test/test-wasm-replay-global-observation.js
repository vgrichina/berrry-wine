'use strict';
const a = require('assert/strict');
const { compile } = require('../tools/watx.js');
const state = require('../lib/snapshot/wasm-state.js');
const { gexport } = require('../tools/wasm-replay/gexport.js');
const { observeGlobals } = require('../tools/wasm-replay/observe-globals.cjs');
const O = require('../tools/wasm-replay/observe-state.cjs');
const S = require('../tools/wasm-replay/wasm-sigs.js');

const base = compile(`
 (global $fixed i32 (i32.const 123))
 (global $wide i64 (i64.const -9223372036854775807))
 (global $single f32 (f32.const -0))
 (global $double f64 (f64.const inf))
 (global $moving (mut i32) (i32.const 9))
 (func (export "run") (effects) (global.set $moving (i32.const 27)))`,
 new Map(), { mode: 'production' }).wasmBinary;
// Reproduce the exact previous canonical preparation, including run-depth.
const legacy = gexport(state.addRunDepth(base)).bytes;
a.throws(() => O.globalExports(legacy), /has no export/);
const result = observeGlobals(legacy), current = state.prepareModuleBytes(base);
a.deepEqual(result.bytes, current);
a.equal(result.added, 4);
const before = S.parse(legacy), after = S.parse(current);
a.deepEqual(after.globals, before.globals, 'indices, types, mutability, initializer bytes');
a.deepEqual(after.imports, before.imports);
a.deepEqual(after.exports.slice(0, before.exports.length), before.exports, 'actual export mapping retained');
// Every non-export section, including name/layout/data/code, is byte-identical.
a.equal(after.sections.length, before.sections.length);
for (let i = 0; i < before.sections.length; i++) {
 const x = before.sections[i], y = after.sections[i];
 a.equal(x.id, y.id);
 if (x.id !== 7) a.deepEqual(current.subarray(y.start, y.end), legacy.subarray(x.start, x.end));
}
a.deepEqual(observeGlobals(current).bytes, current, 'idempotent');
const moduleBefore = new WebAssembly.Module(legacy), moduleAfter = new WebAssembly.Module(current);
const originals = [0, 1].map(() => new WebAssembly.Instance(moduleBefore).exports);
const observed = [0, 1].map(() => new WebAssembly.Instance(moduleAfter).exports);
const gl = state.mutableGlobals(base), census = O.globalExports(current);
originals[0].run(); observed[0].run();
const saved = state.saveGlobals(originals, gl);
state.restoreGlobals(observed, gl, saved);
a.deepEqual(state.saveGlobals(observed, gl), saved, 'legacy saved mutable state restores without relabeling');
const rows = O.readRows(observed, census);
a.equal(rows.length, 2);
for (const row of rows) {
 a.equal(row.globals.length, after.globals.length);
 a.deepEqual(row.globals[2].words, [123]);
 a.deepEqual(row.globals[3].words, [1, -2147483648]);
 a.deepEqual(row.globals[4].words, [-2147483648]);
 a.deepEqual(row.globals[5].words, [0, 0x7ff00000]);
}
for (const g of census.filter(g => !g.mutable)) {
 const cell = observed[0][g.name], initial = cell.value;
 a.throws(() => { cell.value = initial; }, TypeError, 'actual immutable export is read-only');
}
a.throws(() => observeGlobals(compile('(global $hidden i32 (i32.const 1)) (func (export "__wro2") (effects))', new Map(), {mode:'production'}).wasmBinary), /collision/);
// Exercise the maintained container writer/importer with an actual legacy
// instance, then restore into the observation twin. META is never rewritten.
(async () => {
 const fs=require('fs'),os=require('os'),path=require('path');
 const {createSnapshotSession}=require('../lib/snapshot/session.js');
 const format=require('../lib/snapshot/format.js');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'global-observation-'));
 const listeners=new Set(process.listeners('exit'));
 function make(file,loading,legacyInstance) {
  const session=createSnapshotSession({log:()=>{},fingerprint:['authored-global-observation'],
   hasFlag:()=>false,getArg:(name,fallback)=>name===(loading?'snapshot-load':'snapshot-save')?(loading?file:'9:'+file):fallback});
  const prepared=session.prepareBytes(base),memory=new WebAssembly.Memory({initial:1});
  const ex=[0,1].map(()=>new WebAssembly.Instance(new WebAssembly.Module(legacyInstance?legacy:prepared)).exports);
  session.bindMemory(memory);ex.forEach((value,i)=>session.addInstance(value,i?'coop':'main',i));
  return {session,memory,ex};
 }
 try {
  const file=path.join(dir,'legacy.wasnap'),source=make(file,false,true);
  await source.session.restoreAtStart();source.ex[0].run();new Uint8Array(source.memory.buffer)[123]=91;
  await source.session.atLoopTop(9);source.session.finish();
  const sealed=fs.readFileSync(file),target=make(file,true,false);
  a.equal(await target.session.restoreAtStart(),9);target.session.finish();
  a.equal(new Uint8Array(target.memory.buffer)[123],91);
  a.deepEqual(state.saveGlobals(target.ex,gl),state.saveGlobals(source.ex,gl));
  a.deepEqual(O.readRows(target.ex,census),rows,'all actual mutable and immutable cells after production restore');
  a.deepEqual(fs.readFileSync(file),sealed,'no META relabeling or input-container write');
  const savedMeta=JSON.parse(format.readSnapshot(file).find(c=>c.tag==='META').data);
  a.equal(savedMeta.moduleSha,require('crypto').createHash('sha256').update(base).digest('hex'));
 } finally {
  for(const listener of process.listeners('exit'))if(!listeners.has(listener))process.removeListener('exit',listener);
  fs.rmSync(dir,{recursive:true,force:true});
 }
 console.log('global observation: legacy guard RED; actual read-only cells, unchanged sections/mappings; legacy WASNAP production import/two-instance exact cells/no META edits PASS');
})().catch(error=>{console.error(error);process.exitCode=1;});
