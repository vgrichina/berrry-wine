'use strict';
// Registration-only authority for the maintained full CLI snapshot profile.
// Execute the same registration functions as run.js, never a captured list.
// No save/digest/restore, guest memory, namespace or guest execution is needed.
const {createSnapshotRegistry}=require('./registry');

// These two parts have callbacks over run.js/run-wiring locals. Keep their
// registration metadata here so the live path and authority have one source.
function registerCliPart(registry, id, callbacks) {
  const metadata=id==='process-tree'
    ? {id:'process-tree',version:1,owner:'test/run.js'}
    : id==='run-loop' ? {id:'run-loop',version:1,owner:'test/run.js',after:['clock']} : null;
  if(!metadata)throw Error('canonical CLI: unknown inline part '+id);
  if(['id','version','owner','after'].some(k=>Object.hasOwn(callbacks,k)))
    throw Error('canonical CLI: inline metadata override');
  return registry.register({...metadata,...callbacks});
}

function currentRegistry() {
  const registry=createSnapshotRegistry();
  // Construction wiring selects the maintained CLI profile, independently
  // of producer descriptors: active snapshot, renderer, VFS, DirectInput,
  // process references and deterministic DirectDraw pacing, cooperative Node.
  // All state is deliberately absent. Touching a state callback is an error.
  const ctx={snapshot:registry,vfs:{},diKeyboardBuffers:[],getMemory(){throw Error('canonical CLI: state read');}};
  const snap={active:true};
  require('./run-wiring').registerHostSnapshotParts({snap,ctx,base:{host:{},gdi:{
    processReferences:{},surfacePresentations:new Map(),regionPresentations:{},dxPresentState:{}}},renderer:{windows:{}}});
  require('../process-desktop').ProcessDesktop.prototype.registerSnapshot.call({},registry);
  require('./com-part').registerComPart(registry,{});
  registerCliPart(registry,'process-tree',{});
  require('./run-wiring').wireClocks({ctx,realTicks:false,guestClock:{},tickState:{},batchClock:{},startupClock:{},snap,dxPresent:{}});
  require('../thread-manager').ThreadManager.prototype.registerSnapshot.call({},registry);
  registerCliPart(registry,'run-loop',{});
  return registry;
}

function descriptors(registry) {
  return registry.ids().map(id=>({id,version:registry.get(id).version}));
}

// Explicit source/runtime provenance. A historical file is never silently
// promoted to current authority by having an equal part count or schema hash.
function identity() {
  const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
  const root=path.resolve(__dirname,'../..');
  const sha=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
  const names=['test/run.js','lib/host-imports.js','lib/process-desktop.js','lib/thread-manager.js','lib/storage.js','lib/filesystem.js',
    ...['cli-schema','registry','run-wiring','host-parts','com-part','audio-part','gps-part','d3d-worker-part','vfs-part','shared-heap-part'].map(n=>'lib/snapshot/'+n+'.js')];
  return {kind:'current-cli-registration-v1',node:{version:process.version,sha256:sha(process.execPath)},
    sources:names.sort().map(p=>({path:p,sha256:sha(path.join(root,p))}))};
}

function validate(host,meta,manifest) {
  const {isDeepStrictEqual:equal}=require('node:util');
  const registry=currentRegistry(),parts=descriptors(registry),provenance=identity();
  if(!equal(host.parts,parts)||!equal(meta.parts,registry.ids())||meta.schema!==registry.schemaHash())
    throw Error('canonical CLI: complete current registration IDs/versions/order/schema required');
  if(!equal(host.authority,provenance))throw Error('canonical CLI: explicit current source/runtime provenance required');
  if(!Array.isArray(manifest)||provenance.sources.some(p=>manifest.filter(x=>equal(x,p)).length!==1))
    throw Error('canonical CLI: registration source manifest drift');
  return registry;
}

module.exports={registerCliPart,currentRegistry,descriptors,identity,validate};
