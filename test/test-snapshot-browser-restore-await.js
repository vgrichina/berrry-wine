'use strict';
// Win98 emulator snapshot compatibility; authored silent contexts only.
const assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm');
const { createAudioHost } = require('../lib/host-audio');
const { createSnapshotRegistry } = require('../lib/snapshot/registry');
const { registerAudioPart } = require('../lib/snapshot/audio-part');
const realm = vm.createContext({ TextEncoder, TextDecoder, DOMException,
  SnapshotRegistry: { createSnapshotRegistry } });
vm.runInContext(fs.readFileSync(require.resolve('../lib/snapshot/browser-owner'), 'utf8'), realm);
const deferred = () => { let resolve, reject; const promise = new Promise((a,b) => { resolve=a; reject=b; }); return { promise, resolve, reject }; };
const turn = () => new Promise(resolve => setImmediate(resolve));
const descriptors = Object.fromEntries(['window','navigator'].map(k => [k,Object.getOwnPropertyDescriptor(globalThis,k)]));
let active = false;
Object.defineProperty(globalThis, 'navigator', { configurable:true, value:{ userActivation:{ get hasBeenActive() { return active; } } } });
const listeners = new Map();
globalThis.window = { addEventListener(k,f) { if(!listeners.has(k))listeners.set(k,new Set());listeners.get(k).add(f); }, removeEventListener(k,f) { listeners.get(k)?.delete(f); } };
function boot() {
  const memory={buffer:new ArrayBuffer(65536)}, events=new EventTarget(), gate=deferred();
  const ac={state:'suspended',sampleRate:8000,currentTime:0,resumes:0,
    addEventListener:events.addEventListener.bind(events), removeEventListener:events.removeEventListener.bind(events),
    resume() { this.resumes++;return gate.promise; },
    suspend() { this.state='suspended';return Promise.resolve(); },
    close() { this.state='closed';events.dispatchEvent(new Event('statechange'));return Promise.resolve(); } };
  const ctx={snapshotBrowserClock:true,getMemory:()=>memory.buffer,exports:{memory},sharedAudio:{}};
  createAudioHost(ctx,{readStr:()=>'',readStrW:()=>'',readVfsFile:()=>null,readVfsFileAsync:async()=>null,profileNow:()=>0,profileEvent(){},getHost:()=>({})});
  ctx._voices._ac=ctx._audioCtx=ac;
  const wine={running:true,renderer:{},_audioSchedulerNow:()=>0,_guestTickState:()=>({})};
  const owner=new realm.BrowserSnapshotOwner(wine,{maxOutputBytes:4096,maxChunkBytes:4096,maxChunks:64});
  owner.ctx=ctx;owner.booted=true;
  return {ctx,ac,gate,owner,graph:ctx._audioGraphSnapshot,events};
}
const logical = a => a.graph.capture().data.context.running;
(async()=>{let passed=0;
 try {
  // The actual boundary finalizer must return without issuing a native resume
  // whose only completion resource is a future document gesture.
  {
    active=false;const a=boot();
    const restored=a.owner.boundary(()=>{a.graph.holdContext(true);return 17;});
    await turn();assert.equal(a.owner.busy,false,'activation must not strand the boundary finalizer');
    assert.equal(await restored,17);
    assert.equal(a.ac.resumes,0);assert.equal(a.ac.state,'suspended');assert(logical(a));assert(!a.owner.busy&&!a.owner.holding);
    // A second snapshot boundary preserves the saved running intention.
    assert.equal(await a.owner.boundary(()=>logical(a)),true);assert(logical(a));assert.equal(a.ac.resumes,0);
    active=true;for(const f of [...listeners.get('pointerdown')||[]])f();assert.equal(a.ac.resumes,1);
    a.ac.state='running';a.events.dispatchEvent(new Event('statechange'));a.gate.resolve();await turn();assert(logical(a));
    a.ctx.stopAudio();assert.equal(a.ac.state,'closed');assert.equal(a.ctx._audioCtx,null);passed++;
  }
  // Once activation exists, a real pending resume remains part of custody.
  // Abort cannot release an executing participant or bypass its actual join.
  {
    active=true;const a=boot(),abort=new AbortController();let returned=false;
    const p=a.owner.boundary(()=>a.graph.holdContext(true),{signal:abort.signal});p.then(()=>returned=true,()=>returned=true);await turn();
    assert.equal(a.ac.resumes,1);abort.abort();await turn();assert(!returned);assert(a.owner.busy&&a.owner.holding);
    a.ac.state='running';a.gate.resolve();await p;assert(!a.owner.busy&&!a.owner.holding);a.ctx.stopAudio();passed++;
  }
  // Autoplay-permitted contexts that already ran need no new activation.
  {
    active=false;const a=boot();a.ac.state='running';
    const p=a.owner.boundary(()=>19);await turn();assert.equal(a.ac.resumes,1);assert(a.owner.busy);
    a.ac.state='running';a.gate.resolve();assert.equal(await p,19);a.ctx.stopAudio();passed++;
  }
  // A native resume failure is still visible; no swallowed finalizer fault.
  {
    active=true;const a=boot(),fault=Error('authored resume failure');
    const p=a.owner.boundary(()=>a.graph.holdContext(true));await turn();a.gate.reject(fault);await assert.rejects(p,e=>e===fault);
    assert(!a.owner.busy&&!a.owner.holding);a.ctx.stopAudio();passed++;
  }
  // Retire before activation: no native request, no listener, no late writer.
  {
    active=false;const a=boot();a.graph.holdContext(true);await a.graph.releaseContext(true);assert(logical(a));
    a.ctx.stopAudio();active=true;for(const f of [...listeners.get('keydown')||[]])f();assert.equal(a.ac.resumes,0);assert.equal(a.ctx._audioCtx,null);passed++;
  }
  // An old unlock reaction cannot resynchronize a replacement host context.
  {
    active=false;const a=boot();a.graph.holdContext(true);await a.graph.releaseContext(true);
    active=true;for(const f of [...listeners.get('click')||[]])f();assert.equal(a.ac.resumes,1);a.ctx.stopAudio();
    const replacement={state:'running'};a.ctx._voices._ac=a.ctx._audioCtx=replacement;
    let resyncs=0;a.ctx._voices._resumeSnapshotRings=()=>resyncs++;a.ac.state='running';a.gate.resolve();await turn();
    assert.equal(resyncs,0);assert.equal(a.ctx._audioCtx,replacement);a.ctx.stopAudio();passed++;
  }
  // Explicitly suspended audio and shutdown do not acquire a resume request.
  for(const running of [false,true]){
    active=false;const a=boot();a.graph.holdContext(running);await a.graph.releaseContext(false);assert.equal(a.ac.resumes,0);assert.equal(logical(a),false);a.ctx.stopAudio();passed++;
  }
  // Whole production audio digests stay exact across deferred boundaries.
  // No fields are removed or normalized by the regression assertion.
  {
    active=false;const a=boot();registerAudioPart(a.owner.registry,a.ctx,{session:true});
    a.graph.holdContext(true);const expected=a.owner.registry.digests().audio;
    await a.graph.releaseContext(true);assert.equal(a.owner.registry.digests().audio,expected);
    await a.owner.boundary(()=>assert.equal(a.owner.registry.digests().audio,expected));
    assert.equal(a.owner.registry.digests().audio,expected);assert.equal(a.ac.resumes,0);a.ctx.stopAudio();passed++;
  }
  console.log(JSON.stringify({pass:true,cases:passed,productionBoundary:true,productionAudio:true}));
 } finally {for(const [k,d] of Object.entries(descriptors)){if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];}}
})().catch(e=>{console.error(e);process.exitCode=1;});
