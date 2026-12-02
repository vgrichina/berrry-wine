'use strict';

// Separate performance overlay: never rewrite release review JSON or gameplay,
// input, correctness, package or distribution decisions.
const fs = require('node:fs');
const path = require('node:path');
const {isDeepStrictEqual:equal} = require('node:util');
const job = require('../tools/perf-gate-job.cjs');
const sha = require('../tools/perf-suite.js').sha256;
function load(root) {
  try {
    const state=JSON.parse(fs.readFileSync(path.join(job.home(root),'state.json'),'utf8'));
    const bytes=fs.readFileSync(path.join(job.home(root),'readiness.json'));
    const report=JSON.parse(bytes);
    if(report.kind!=='quiet-performance-readiness' || !Array.isArray(report.entries))return null;
    const queued=JSON.parse(fs.readFileSync(job.jobFile(root,report.jobId),'utf8'));
    const valid=state.latest===report.jobId && state.readiness?.sha256===sha(bytes) &&
      state.readiness?.jobId===report.jobId && (!['passed','regression'].includes(report.status) || queued.status===report.status) &&
      equal(job.identity(root,report.identity.suiteRoot),report.identity);
    const fresh=Date.now()-Date.parse(report.checkedAt);
    // A missed daily cycle must not leave a permanent passing performance gate.
    const current=valid && fresh>=0 && fresh<36*60*60*1000;
    return {...report,entries:report.entries.map(e=> current ? e : {...e,
      gate:{status:'unknown',summary:'Performance evidence is stale or source/module/recipe identity changed.',source:'scratch/perf-gate/readiness.json'},
      performance:{status:'stale',metric:'cpuMsPerPresentedFrame',physicalFps:null,engines:[]}})};
  } catch { return null; }
}
function overlay(snapshot, report) {
  if(!report || !snapshot.releaseReadiness?.entries)return snapshot;
  const readiness=snapshot.releaseReadiness;
  const order={blocked:0,unknown:1,'review-needed':2,passed:3};
  for(const entry of readiness.entries) {
    const matches=report.entries.filter(e=>entry.appIds.includes(e.app));
    if(!matches.length)continue;
    const worst=[...matches].sort((a,b)=>(order[a.gate.status]??1)-(order[b.gate.status]??1))[0];
    const permitted=['passed','blocked','review-needed','unknown'];
    const status=permitted.includes(worst.gate.status)?worst.gate.status:'unknown';
    const wasReady=entry.status==='ready';
    entry.gates.performance={...worst.gate,status};
    entry.performance=matches.length===1 ? worst.performance : {status:worst.performance.status,metric:'cpuMsPerPresentedFrame',physicalFps:null,apps:matches.map(e=>({app:e.app,...e.performance}))};
    entry.blockers=entry.blockers.filter(b=>b.code!=='gate:performance');
    if(status==='blocked')entry.blockers.push({code:'gate:performance',summary:worst.gate.summary,source:worst.gate.source});
    const complete=!!entry.reviewedAt && !entry.fixture.localMissing && !entry.reviewStale &&
      Object.values(entry.gates).every(g=>g.status==='passed');
    entry.prospect=complete?'evidence-complete':entry.reviewedGameplay?'gameplay-reviewed':'needs-evidence';
    entry.status=entry.productionMembership==='yes'?'already-production':entry.blockers.length?'blocked'
      :entry.productionMembership==='unknown'?'unknown':complete && entry.scope==='game'?'ready':'review-needed';
    entry.rank=entry.status==='ready'?0:entry.productionMembership==='no' && entry.reviewedGameplay && !entry.blockers.length?1
      :entry.status==='review-needed'?2:entry.status==='unknown'?3:entry.status==='blocked'?4:5;
    entry.summary=entry.status==='ready'?'Explicit release gates reviewed; not deployed by this dashboard.'
      :entry.blockers.length?entry.blockers[0].summary:wasReady?worst.gate.summary:entry.summary;
  }
  readiness.entries.sort((a,b)=>a.rank-b.rank || a.name.localeCompare(b.name));
  const games=readiness.entries.filter(e=>e.scope==='game');
  for(const status of Object.keys(readiness.counts))readiness.counts[status]=games.filter(e=>e.status===status).length;
  readiness.prospects=games.filter(e=>e.productionMembership==='no' && e.reviewedGameplay && !e.blockers.length).length;
  // Keep the corpus detail and release list pointing to the same decision.
  for(const c of snapshot.candidates||[]) c.releaseReadiness=readiness.entries.find(e=>e.id===c.id);
  return snapshot;
}
function apply(root,snapshot) { return overlay(snapshot,load(root)); }
module.exports={load,overlay,apply};
