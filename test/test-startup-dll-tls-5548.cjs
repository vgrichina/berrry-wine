'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs');
const path = require('node:path'), crypto = require('node:crypto');
const fixture = require('./helpers/startup-dll-tls-5548.cjs');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { createHostImports } = require('../lib/host-imports');
const { ThreadManager } = require('../lib/thread-manager');
const dll = require('../lib/dll-loader');
const { createSnapshotRegistry } = require('../lib/snapshot/registry');
const wasm = require('../lib/snapshot/wasm-state');
async function runtime(module, spec, beforeDllLoad = null) {
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const clock = { now: 1000 }, registry = createSnapshotRegistry(), contexts = [], notes = [];
  let manager;
  const makeImports = () => {
    const ctx = { getMemory: () => memory.buffer, snapshot: registry, guestNowMs: () => clock.now,
      resourceJson: { menus: {}, dialogs: {}, strings: {}, bitmaps: {} }, onExit(code) { clock.exit = code >>> 0; } };
    contexts.push(ctx);
    ctx.closeSyncHandle = h => manager.closeSyncHandle(h);
    const imports = createHostImports(ctx), h = imports.host;
    h.memory = memory; h.log = (p,n) => notes.push(Buffer.from(memory.buffer,p,n).toString());
    h.create_thread = (...args) => manager.createThread(...args); h.exit_thread = v => manager.exitThread(v);
    h.wait_single = (h,t) => manager.waitSingle(h,t,manager.currentWin32ThreadId());
    h.get_exit_code_thread = h => manager.getExitCodeThread(h);
    const ctl = h.process_ctl;
    h.process_ctl = (op,h,t) => { if (op === 13 || op === 14) { const q = manager.queryExitCodeThread(h,t); return op === 13 ? q.status : q.code; } return ctl(op,h,t); };
    imports.__setInstance = instance => { ctx.exports = instance.exports; };
    return imports;
  };
  const imports = makeImports(), instance = await WebAssembly.instantiate(module,imports), e = instance.exports;
  imports.__setInstance(instance);
  new Uint8Array(memory.buffer,e.get_staging(),spec.bytes.length).set(spec.bytes); checkLoadPeEntry(e.load_pe(spec.bytes.length));
  beforeDllLoad?.(e,memory);
  const loaded = dll.loadDlls(e,memory.buffer,spec.bytes,spec.dlls,() => {});
  const unused = e.get_heap_end() >>> 0, wa = e.guest_to_wasm(unused) >>> 0;
  new Uint8Array(memory.buffer,wa,16*1024*1024).fill(0xa5);
  manager = new ThreadManager(module,memory,instance,makeImports,{ now: () => clock.now, waitNow: () => clock.now }); manager._log = () => {};
  manager.setLoadedDlls(loaded,dll.callDllMain);
  registry.state('clock',clock);
  require('../lib/snapshot/run-wiring').registerHostSnapshotParts({ snap: { active: true },ctx: contexts[0],base: imports,renderer: null }); manager.registerSnapshot(registry); registry.boot();
  const guards = new Map();
  const verify = (restored = false) => {
    if (!e.get_dll_static_tls_table) return; // identical baseline must reach guest RED
    const view=new DataView(memory.buffer), slots=new Set(), blocks=new Set();
    for (const [j,r] of loaded.entries()) {
      const d=spec.dlls[j], row=e.get_dll_static_tls_table()+r.index*16;
      const slot=view.getUint32(row,true)-1, primary=view.getUint32(row+4,true), recipe=view.getUint32(row+8,true);
      assert.equal(view.getUint32(row+12,true),r.generation); assert(!slots.has(slot)); slots.add(slot);
      assert.equal(e.guest_read32(r.loadAddr+d.indexRva)>>>0,slot);
      assert.equal(e.guest_read32(r.loadAddr+d.indexRva-4)>>>0,0x12345678);
      assert.equal(e.guest_read32(r.loadAddr+d.indexRva+4)>>>0,0x87654321);
      assert.equal(e.guest_read32(r.loadAddr+d.sourceRva)>>>0,0x64636261);
      assert.equal(e.guest_read32(r.loadAddr+d.sourceRva+4+d.raw)>>>0,0x74737271);
      assert.equal(e.guest_read32(recipe)>>>0,r.generation); assert.equal(e.guest_read32(recipe+4)>>>0,slot);
      assert.equal(e.guest_read32(recipe+8),d.raw); assert.equal(e.guest_read32(recipe+12),d.zero);
      for(let k=0;k<d.raw;k++) { assert.equal(new Uint8Array(memory.buffer,e.guest_to_wasm(recipe+16+k),1)[0],d.ordinal*32+k); assert.equal(new Uint8Array(memory.buffer,e.guest_to_wasm(r.loadAddr+d.sourceRva+4+k),1)[0],d.ordinal*32+k); }
      assert(!blocks.has(primary)); blocks.add(primary);
      for(const t of manager.threads.values()) {
        if(!t.instance) continue; const ex=t.instance.exports;
        if(t.state==='exited') { assert.equal(ex.get_dll_tls_owned_blocks(),0,'normal retirement releases only owned DLL nodes'); continue; }
        const block=ex.guest_read32(ex.get_tls_slots()+slot*4)>>>0;
        assert(block,'private DLL vector entry'); assert(!blocks.has(block),'primary/sibling/module blocks distinct'); blocks.add(block);
        const guard=block+d.raw+d.zero, wa=ex.guest_to_wasm(guard)>>>0;
        if(!guards.has(block)) { const byte=new Uint8Array(memory.buffer,wa,1)[0];if(d.raw+d.zero)assert(byte===0xa5||(restored&&byte===0xd6),'clone must preserve poisoned trailing allocation guard');new Uint8Array(memory.buffer,wa,1)[0]=0xd6; guards.set(block,guard); }
        assert.equal(new Uint8Array(memory.buffer,wa,1)[0],0xd6,'allocation end guard');
      }
    }
    if(e.guest_read32(spec.started)) assert(!slots.has(e.guest_read32(spec.dynamic)>>>0),'TlsAlloc uses a separate index');
  };
  return { e,memory,clock,registry,manager,notes,spec,loaded,verify,makeImports,
    list: () => [e,...[...manager.threads.values()].filter(t=>t.instance).map(t=>t.instance.exports)],
    step() { if (clock.exit === undefined && !manager.checkMainYield()) e.run(1000); manager.noteMainSleep(); manager.spawnPending(); manager.runSlice(1000,{quantumSteps:1000}); clock.now += 10;
      const failure = e.guest_read32(spec.failure) >>> 0; assert.equal(failure,0,spec.failures[failure-1] + ': ' + notes.join('\n')); },
  };
}
function finish(f) { for(let i=0;i<8000 && f.clock.exit === undefined;i++) f.step(); assert.equal(f.clock.exit,37,JSON.stringify(f.notes)); assert.equal(f.e.guest_read32(f.spec.done)>>>0,0x55480001); }
function footprint(f) {
  if(!f.e.get_dll_static_tls_table)return null;
  const e=f.e,read=(a,n)=>Buffer.from(f.memory.buffer,e.guest_to_wasm(a),n).toString('hex');
  const view=new DataView(f.memory.buffer),table=e.get_dll_static_tls_table();
  return {table:Buffer.from(f.memory.buffer,table,e.get_dll_count()*16).toString('hex'),modules:f.loaded.map((r,j)=>{const d=f.spec.dlls[j],row=table+r.index*16,recipe=view.getUint32(row+8,true);return [r.index,r.generation,read(recipe,16+d.raw),read(view.getUint32(row+4,true),Math.max(1,d.raw+d.zero))];}),threads:f.list().map(ex=>{
    const nodes=[];for(let n=ex.get_dll_tls_owned_blocks();n;n=ex.guest_read32(n)){const index=ex.guest_read32(n+8),d=f.spec.dlls[f.loaded.findIndex(r=>r.index===index)];nodes.push([n,read(n,17+d.raw+d.zero)]);}
    return {tls:ex.get_tls_slots(),vector:read(ex.get_tls_slots(),80*4),owned:ex.get_dll_tls_owned_blocks(),nodes};
  })};
}
function capture(f,globals) { assert.equal(f.registry.quiesce(),null); return { memory:wasm.saveMemory(f.memory).data,globals:wasm.saveGlobals(f.list(),globals),parts:f.registry.save(),tls:footprint(f),instances:[...f.manager.threads.values()].filter(t=>t.instance).map(t=>({kind:'coop',tid:t.tid})) }; }
async function restore(module,spec,snap,globals) { const f=await runtime(module,spec); f.manager.snapshotCreateInstances(snap.instances); wasm.restoreMemory(f.memory,snap.memory); wasm.restoreGlobals([f.e,...f.manager._snapshotInstances.values()].map(e=>e.exports||e),globals,snap.globals); await f.registry.restore(snap.parts); assert.deepEqual(wasm.saveGlobals(f.list(),globals),snap.globals); assert.deepEqual(f.registry.save(),snap.parts);assert.deepEqual(footprint(f),snap.tls,'exact recipe/vector/block bytes and ownership in fresh instances, before execution'); return f; }
function peer(module,f,tid=2) {
  const imports=f.makeImports(), instance=new WebAssembly.Instance(module,imports), e=instance.exports,m=f.e;imports.__setInstance(instance);
  e.init_thread(tid-1,m.get_image_base(),m.get_code_start(),m.get_code_end(),m.get_thunk_base(),m.get_thunk_end(),m.get_num_thunks(),m.get_rsrc_rva());
  const storage=m.thread_allocate_tls_storage();assert(storage);e.thread_attach_tls_storage(Number(storage&0xffffffffn),Number(storage>>32n));assert(e.ensure_tls_slots());assert.equal(e.get_current_thread_id(),tid);return e;
}
async function controls(module) {
  const f=await runtime(module,fixture({modules:2,exeTls:true,count:1})),e=f.e,view=new DataView(f.memory.buffer),r=f.loaded[0],row=e.get_dll_static_tls_table()+r.index*16,life=e.get_dll_lifecycle_table()+r.index*64;
  const recipe=view.getUint32(row+8,true);
  for(const [name,address] of [['row-generation',row+12],['module-generation',life+4],['slot-owner',row]]) {
    const saved=view.getUint32(address,true);view.setUint32(address,saved+1,true);
    const child=peer(module,f);assert.equal(child.thread_clone_exe_tls(e.get_exe_tls_recipe()),0,name);assert.equal(child.get_dll_tls_owned_blocks(),0);assert.equal(child.get_exe_tls_owned_block(),0);view.setUint32(address,saved,true);
  }
  const saved=e.guest_read32(recipe);e.guest_write32(recipe,saved+1);assert.equal(peer(module,f).thread_clone_exe_tls(0),0,'recipe generation');e.guest_write32(recipe,saved);
  assert.equal(e.seal_startup_dll_tls(r.index,r.generation+1),0,'stale initializer cannot reseal');
  const old=e.guest_read32(recipe+16),entry=e.get_eip(),vector=e.get_tls_slots();
  const replacement=fixture({modules:0});new Uint8Array(f.memory.buffer,e.get_staging(),replacement.bytes.length).set(replacement.bytes);
  assert.equal(e.load_pe(replacement.bytes.length),-11,'rooted startup DLL replacement refused before heap/epoch/image mutation');assert.equal(e.get_eip(),entry);assert.equal(e.get_tls_slots(),vector);assert.equal(e.guest_read32(recipe+16),old);
  const fresh=peer(module,f,16);assert.equal(fresh.thread_clone_exe_tls(e.get_exe_tls_recipe()),1);assert(fresh.get_dll_tls_owned_blocks());fresh.thread_release_exe_tls();fresh.thread_release_exe_tls();assert.equal(fresh.get_dll_tls_owned_blocks(),0);assert.equal(e.guest_read32(recipe+16),old);
  let exhausted;
  await assert.rejects(runtime(module,fixture({count:1}),ex=>{exhausted=ex;for(let i=0;i<80;i++)ex.test_reserve_tls_index();assert.equal(ex.test_reserve_tls_index(),-1);}),/Unsupported startup DLL static TLS/);
  assert.equal(exhausted.get_dll_count(),1);
  // Unsupported startup combinations fail at the startup transaction, rather
  // than silently obtaining a qualified recipe.
  for(const name of ['callbacks','characteristics']) {
    const spec=fixture({count:1}),b=spec.dlls[0].bytes,opt=0x58,dir=b.readUInt32LE(opt+96+9*8)-0x1000+0x200;
    if(name==='callbacks'){const start=b.readUInt32LE(dir);b.writeUInt32LE(start,dir+12);}else b.writeUInt32LE(0x100000,dir+20);
    await assert.rejects(runtime(module,spec),/Unsupported startup DLL static TLS/,name);
  }
  for(const layout of [[0,7],[13,0],[0,0]]) { const spec=fixture({modules:1,exeTls:true,count:1,layouts:[layout]}),f=await runtime(module,spec);finish(f);f.verify(); }
  console.log('PASS stale generation/slot owner, replacement fence, actual slot exhaustion, unsupported boundaries, zero-only/raw-only/empty indexed data');
}
async function main() {
  const bytes=fs.readFileSync(process.env.QUERY_WASM||'build/wine-assembly.wasm'), twin=wasm.prepareModuleBytes(bytes), globals=wasm.mutableGlobals(twin), module=await WebAssembly.compile(twin);
  for(const [modules,exeTls,count,boundary] of [[1,false,1,'pre'],[1,false,15,'live'],[2,true,15,'live'],[2,true,1,'retired'],[0,true,1,'pre']]) {
    if(process.env.TLS_CASE && process.env.TLS_CASE!==`${modules}-${exeTls}-${count}-${boundary}`) continue;
    const spec=fixture({modules,exeTls,count});
    if(process.env.EVIDENCE_DIR) {
      const dir=path.join(process.env.EVIDENCE_DIR,`inputs-${modules}-${exeTls}-${count}-${boundary}`);fs.mkdirSync(dir,{recursive:true});
      const files=[['TLS5548.EXE',spec.bytes],...spec.dlls.map(d=>[d.name,d.bytes])];
      for(const [name,bytes] of files)fs.writeFileSync(path.join(dir,name),bytes);
      fs.writeFileSync(path.join(dir,'sha256.json'),JSON.stringify(Object.fromEntries(files.map(([n,b])=>[n,crypto.createHash('sha256').update(b).digest('hex')])),null,2));
    }
    const f=await runtime(module,spec);
    if(boundary==='retired') finish(f);
    if(boundary==='live') { for(let i=0;i<8000 && f.e.guest_read32(spec.started)!==count;i++) f.step(); assert.equal(f.e.guest_read32(spec.started),count); }
    f.verify(); const snap=capture(f,globals), notesAt=f.notes.length; finish(f); f.verify();
    const completed={tls:footprint(f),rows:Buffer.from(f.memory.buffer,f.e.guest_to_wasm(spec.rows),17*16).toString('hex'),suffix:f.notes.slice(notesAt)};
    const fresh=await restore(module,spec,snap,globals); fresh.verify(true);const freshNotesAt=fresh.notes.length; finish(fresh); fresh.verify();
    assert.deepEqual({tls:footprint(fresh),rows:Buffer.from(fresh.memory.buffer,fresh.e.guest_to_wasm(spec.rows),17*16).toString('hex'),suffix:fresh.notes.slice(freshNotesAt)},completed,'exact completed TLS ownership, public export results and execution suffix');
    console.log('PASS', {modules,exeTls,count,boundary});
  }
  if(!process.env.TLS_CASE||process.env.TLS_CASE==='controls')await controls(module);
}
if(require.main===module) require('./helpers/tls-fixture-cleanup-5864.cjs')(main).catch(e=>{console.error(e);process.exitCode=1;});
module.exports={runtime,finish,capture,restore};
