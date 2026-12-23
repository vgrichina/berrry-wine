'use strict';
// Authored subprocess adapter exercises verifier phase order and exact storage.
// No guest game, actual-game capsule or performance acceptance is inferred.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const F = require('../lib/snapshot/format');
const storage = require('../tools/snapshot-phase-storage.cjs');
const root = path.resolve(__dirname, '..');

async function main() {
  if (cp.spawnSync('zstd', ['--version']).error) { console.log('SKIP: zstd not installed'); process.exitCode = 77; return; }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'snapshot-verify-phases-'));
  try {
    const preload = path.join(dir, 'adapter.cjs');
    fs.writeFileSync(preload, `
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),z=require('node:zlib');
const formatPath=${JSON.stringify(require.resolve('../lib/snapshot/format'))},F=require(formatPath);
const actual=cp.spawnSync;let phase=0;
cp.spawnSync=function(exe,args,opts){
 if(!args[0].endsWith('/test/run.js'))return actual.apply(this,arguments);
 const name=['A','C','R'][phase++],get=n=>args.find(a=>a.startsWith('--'+n+'='))?.split('=').slice(1).join('=');
 const save=get('snapshot-save'),folder=path.dirname(save.split(':').slice(1).join(':').split(',')[0]);
 fs.appendFileSync(path.join(folder,'adapter.jsonl'),JSON.stringify({name,args})+'\\n');
 if(name==='R'&&process.env.PHASE_COMPACT==='1'){
  if(fs.existsSync(path.join(folder,'C-end.wasnap'))||!fs.existsSync(path.join(folder,'C-end.wasnap.recovery.json')))throw Error('C duplicate still retained before R');
 }
 const bad=process.env.PHASE_NEGATIVE;
 let log='';
 for(const s of save.split(',')){
  const at=s.indexOf(':'),batch=+s.slice(0,at),file=s.slice(at+1);
  const payload=Buffer.alloc(12+4096);payload.writeUInt32LE(32,0);payload.writeUInt32LE(1,4);payload[8]=1;payload.writeUInt32LE(batch,16);
  if(name==='C'&&bad==='memory')payload[12]=1;
  const host=Buffer.from(name==='C'&&bad==='host'?'different host':'complete host state');
  const chunks=[{tag:'META',data:Buffer.from(JSON.stringify({batch,savedAt:name,identity:name}))},
   {tag:'MEMM',data:payload,compress:true},{tag:'GLOB',data:Buffer.from('raw FP words and ALL instance globals'),compress:true},
   {tag:'HOST',id:'fixture',data:host,compress:true}];
  if(get('snapshot-save-delta-base')){
   const atBases=(get('snapshot-save-delta-base-at')||'').split(',').filter(Boolean).map(s=>[+s.slice(0,s.indexOf(':')),s.slice(s.indexOf(':')+1)]);
   const options={kind:args.includes('--snapshot-save-delta-pages')?'page-delta':'delta',base:atBases.find(v=>v[0]===batch)?.[1]||get('snapshot-save-delta-base'),maxOutputBytes:+get('snapshot-save-delta-max-bytes'),minimumFreeBytes:+get('snapshot-save-delta-min-free-bytes')};
   const code='const fs=require("node:fs"),F=require('+JSON.stringify(formatPath)+');const v=JSON.parse(fs.readFileSync(0));F.writeSnapshot(v.file,v.chunks.map(c=>({...c,data:Buffer.from(c.data.data)})),v.options).catch(e=>{console.error(e);process.exitCode=1;});';
   const w=actual(process.execPath,['-e',code],{input:JSON.stringify({file,chunks,options}),encoding:'utf8',timeout:10000});
   if(w.status!==0)throw Error(w.stderr);
  }else F.writeSnapshot(file,chunks,get('snapshot-save-reference-base')?{base:get('snapshot-save-reference-base'),maxOutputBytes:+get('snapshot-save-reference-max-bytes'),minimumFreeBytes:+get('snapshot-save-reference-min-free-bytes')}:undefined);
  log+='[snapshot] saved batch '+batch+'\\n';
 }
 const verify=get('snapshot-verify-at');if(verify){const at=verify.indexOf(':'),batch=+verify.slice(0,at),out=verify.slice(at+1);
  const write=(f,v)=>fs.writeFileSync(f,f.endsWith('.gz')?z.gzipSync(Buffer.from(JSON.stringify(v))):JSON.stringify(v));
  write(out,{instances:2,globals:[[0,-0],[17,19]],memHash:[1,2],crossings:name==='C'&&bad==='crossings'?101:100,crossingDigest:name==='C'&&bad==='digest'?[3,5]:[3,4],parts:{fixture:'same-report-digest'}});
  write(out.replace(/\\.json(?:\\.gz)?$/,'' )+'.parts.json'+(out.endsWith('.gz')?'.gz':''),{fixture:{json:{complete:true},blobs:[]}});
 }
 const png=get('png');if(png)fs.writeFileSync(png,Buffer.from('authored same PNG bytes'));
 return{status:0,signal:null,stdout:log,stderr:''};
};
`);
    for (const mode of ['ordinary', 'crossings', 'digest', 'compact', 'reference', 'reference-memory', 'reference-host', 'gzip', 'gzip-memory', 'gzip-host', 'memory', 'host', 'delta', 'delta-memory', 'delta-host', 'page', 'page-memory', 'page-host', 'page-shared']) {
      const out = path.join(dir, mode), compact = mode === 'compact';
      const reference = mode.startsWith('reference');
      const gzip = mode.startsWith('gzip');
      const page = mode.startsWith('page'), delta = mode.startsWith('delta') || page, negative = /(?:^|-)(memory|host|crossings|digest)$/.test(mode);
      const extra = delta ? ['--'+(page?'page-delta-snapshots':'delta-snapshots')+'='+path.join(dir,'ordinary/S.wasnap'),'--delta-end-base='+path.join(dir,'ordinary/A-end.wasnap'),'--compact-min-free-bytes=1500000000','--compact-max-bytes=1048576'] : gzip ? ['--gzip-reports'] : reference ? ['--reference-snapshots', '--compact-min-free-bytes=1500000000', '--compact-max-bytes=1048576'] : compact ? ['--compact-snapshots', '--compact-min-free-bytes=1500000000', '--compact-max-bytes=1048576'] : [];
      if (mode === 'page-shared') extra.push('--share-page-payloads');
      const result = cp.spawnSync(process.execPath, ['--require=' + preload, path.join(root, 'tools/snapshot-verify.js'),
        '--out=' + out, '--at=10', '--k=3', ...extra, '--', '--no-build'], {
        encoding: 'utf8', timeout: 30000,
        env: { ...process.env, PHASE_COMPACT: compact ? '1' : '0', PHASE_NEGATIVE: mode.replace(/^(reference|gzip|delta|page)-/, '') },
      });
      assert.equal(result.status, negative ? 1 : 0, result.stdout + result.stderr);
      const verdict = JSON.parse(fs.readFileSync(path.join(out, 'verdict.json')));
      assert.equal(verdict.status, negative ? 'FAIL' : 'PASS');
      if (mode === 'page-shared') {
        assert.equal(verdict.sharedPagePayloads.length, 2);
        for (const name of ['C-end', 'S2']) {
          const m = JSON.parse(fs.readFileSync(path.join(out, name + '.wasnap')));
          assert(m.payloadSpans);
          assert(!fs.existsSync(m.payload.path), 'verified duplicate payload retired before next phase');
        }
      }
      if (negative) assert(verdict.diffs.some(d => d.includes(mode.endsWith('memory') ? 'MEMM' : mode === 'crossings' ? 'crossings' : mode === 'digest' ? 'import-crossing digest' : 'HOST')));
      if(delta){
        assert.equal(verdict.deltaSnapshots,path.join(dir,'ordinary/S.wasnap'));
        for(const name of ['S.wasnap','A-end.wasnap','C-end.wasnap','S2.wasnap']){
          const m=JSON.parse(fs.readFileSync(path.join(out,name)));
          assert.equal(m.kind,page?'exact-snapshot-page-delta':'exact-snapshot-zstd-delta');
          if(!page)assert(m.encode.stdoutEOF&&m.decode.stderrEOF);
          assert.equal(verdict.pageDeltaSnapshots,page);
          assert.equal(m.base.path,path.join(dir,'ordinary',name==='S.wasnap'||name==='S2.wasnap'?'S.wasnap':'A-end.wasnap'));
          assert(F.readSnapshot(path.join(out,name)).some(c=>c.tag==='MEMM'));
        }
      }
      if (reference) {
        assert.equal(verdict.referenceSnapshots, true);
        for (const name of ['C-end.wasnap', 'S2.wasnap']) {
          const m = JSON.parse(fs.readFileSync(path.join(out, name)));
          assert.equal(m.kind, 'exact-snapshot-encoded-spans');
          assert.equal(m.parts.find(p => p.key === 'MEMM/').length > 0, true);
          const meta = JSON.parse(F.readSnapshot(path.join(out, name)).find(c => c.tag === 'META').data);
          assert.equal(meta.identity, name === 'S2.wasnap' ? 'R' : 'C');
        }
      }
      if (compact) {
        assert.equal(verdict.compactSnapshots.length, 2);
        for (const name of ['C-end.wasnap', 'S2.wasnap']) {
          assert.equal(fs.existsSync(path.join(out, name)), false);
          const m = JSON.parse(fs.readFileSync(path.join(out, name + '.recovery.json')));
          await storage.restore(m, path.join(out, name + '.new'), { maxOutputBytes: 1 << 20, minimumFreeBytes: 1500000000 });
          assert.equal(storage.identity(path.join(out, name + '.new')).sha256, m.original.sha256);
          const meta = JSON.parse(F.readSnapshot(path.join(out, name + '.new')).find(c => c.tag === 'META').data);
          assert.equal(meta.identity, name === 'S2.wasnap' ? 'R' : 'C', 'distinct raw META preserved');
        }
      }
      // Each mode has already completed all byte/state assertions. Only the
      // ordinary dictionary is needed by later modes and seed-routing checks.
      if (mode !== 'ordinary') fs.rmSync(out, { recursive: true });
    }
    // A compatible seed is passed to A only. C and R use the newly earned S.
    const seed = path.join(dir, 'ordinary/S.wasnap'), out = path.join(dir, 'seeded');
    const result = cp.spawnSync(process.execPath, ['--require=' + preload, path.join(root, 'tools/snapshot-verify.js'),
      '--out=' + out, '--at=10', '--k=3', '--from-snapshot=' + seed, '--', '--no-build'], { encoding: 'utf8', timeout: 30000 });
    assert.equal(result.status, 0, result.stdout + result.stderr);
    const calls = fs.readFileSync(path.join(out, 'adapter.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
    assert(calls[0].args.includes('--snapshot-load=' + seed));
    for (const call of calls.slice(1)) assert(call.args.includes('--snapshot-load=' + path.join(out, 'S.wasnap')));
    const reused = path.join(dir, 'reused');
    const reuseArgs = ['--require=' + preload, path.join(root, 'tools/snapshot-verify.js'),
      '--out=' + reused, '--at=10', '--k=3', '--from-snapshot=' + seed, '--reuse-from-snapshot',
      '--reference-snapshots', '--compact-min-free-bytes=1500000000', '--compact-max-bytes=1048576', '--', '--no-build'];
    const reuse = cp.spawnSync(process.execPath, reuseArgs, {encoding:'utf8',timeout:30000});
    assert.equal(reuse.status, 0, reuse.stdout + reuse.stderr);
    assert(!fs.existsSync(path.join(reused, 'S.wasnap')), 'earned S must not be copied');
    const reusedCalls = fs.readFileSync(path.join(reused, 'adapter.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
    assert(reusedCalls.every(c => c.args.includes('--snapshot-load=' + seed)));
    assert.equal(reusedCalls[0].args.find(a => a.startsWith('--snapshot-save=')), '--snapshot-save=13:' + path.join(reused, 'A-end.wasnap'));
    assert.equal(JSON.parse(fs.readFileSync(path.join(reused,'verdict.json'))).reusedEarnedSeed, true);
    const mismatch = cp.spawnSync(process.execPath, reuseArgs.map(a => a === '--at=10' ? '--at=11' : a), {encoding:'utf8',timeout:30000});
    assert.notEqual(mismatch.status,0); assert.match(mismatch.stderr,/exact --at batch/);
    console.log('PASS snapshot verifier phases: compare before compact/R, exact recovery, full MEMM/HOST negatives, seed routing');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
if (require.main === module) main().catch(e => { console.error(e); process.exitCode = 1; });
