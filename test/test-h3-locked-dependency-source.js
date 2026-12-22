'use strict';
// Offline authored npm artifacts; no install, network, game or retained-run input.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process'),crypto=require('node:crypto'),zlib=require('node:zlib'),a=require('node:assert/strict');
require('./test-h3-scoped-git-source.cjs'); // Keep its controls in the discovered unit tier too.
const helper=fs.readFileSync(path.resolve(__dirname,'../tools/h3-scoped-git-source.cjs'));
const d=fs.mkdtempSync(path.join(os.tmpdir(),'h3-locked-source-'));
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const git=args=>cp.execFileSync('git',args,{cwd:d,encoding:'utf8'}).trim();
function tar(files) {
  const blocks=[];
  for(const [name,value,type=48] of files) {
    const b=Buffer.from(value),h=Buffer.alloc(512);
    h.write(name);h.write('0000644\0',100);h.write('0000000\0',108);h.write('0000000\0',116);
    h.write(b.length.toString(8).padStart(11,'0')+'\0',124);h.write('00000000000\0',136);h.fill(32,148,156);h[156]=type;
    h.write('ustar\0',257);h.write('00',263);
    h.write(h.reduce((n,v)=>n+v,0).toString(8).padStart(6,'0')+'\0 ',148);
    blocks.push(h,b,Buffer.alloc((512-b.length%512)%512));
  }
  return zlib.gzipSync(Buffer.concat([...blocks,Buffer.alloc(1024)]));
}
try {
  git(['init','-q']);git(['config','user.name','fixture']);git(['config','user.email','fixture@invalid']);
  fs.mkdirSync(d+'/tools');
  fs.writeFileSync(d+'/tools/h3-scoped-git-source.cjs','throw Error("old Git helper must not be attributed to candidate");');
  const pkg={name:'fixture',dependencies:{pngjs:'^7.0.0'}};
  fs.writeFileSync(d+'/package.json',JSON.stringify(pkg));
  const files=[['package/package.json','{"name":"pngjs","version":"7.0.0","main":"lib/png.js"}'],
    ['package/lib/png.js','module.exports={value:require("./value"),data:require("./data.json")};'],
    ['package/lib/value.js','module.exports=71;'],['package/lib/data.json','{"locked":true}'],
    ...Array.from({length:20},(_,i)=>['package/lib/extra'+i+'.js','module.exports='+i+';'])];
  const archive=tar([['package','',53],...files]);
  const lock={name:pkg.name,lockfileVersion:3,packages:{'':pkg,'node_modules/pngjs':{
    version:'7.0.0',resolved:'https://registry.npmjs.org/pngjs/-/pngjs-7.0.0.tgz',integrity:'sha512-'+crypto.createHash('sha512').update(archive).digest('base64')}}};
  function commitLock(value) {
    fs.writeFileSync(d+'/package-lock.json',JSON.stringify(value));
    git(['add','--','package.json','package-lock.json','tools/h3-scoped-git-source.cjs']);git(['commit','-qm','authored lock fixture','--','package.json','package-lock.json','tools/h3-scoped-git-source.cjs']);
    return git(['rev-parse','HEAD']);
  }
  const base=commitLock(lock);
  fs.writeFileSync(d+'/tools/h3-scoped-git-source.cjs',helper);
  fs.writeFileSync(d+'/artifact.tgz',archive);
  const entries=['package.json','tools/h3-scoped-git-source.cjs'].map(file=>{
    const oid=git(['rev-parse',base+':'+file]),b=cp.execFileSync('git',['cat-file','blob',oid],{cwd:d});
    return {file,oid,bytes:b.length,sha256:sha(b)};
  });
  const config={root:d,base,entries,scope:'runtime',audit:d+'/audit.jsonl',lockedDependency:{name:'pngjs',archive:d+'/artifact.tgz'},ownedHelperCandidate:true};
  function run(body,changes={},expected=0) {
    fs.writeFileSync(d+'/artifact.tgz',archive);
    const c={...config,...changes};
    const r=cp.spawnSync(process.execPath,['-e',`const a=require('node:assert/strict'),fs=require('node:fs');const c=${JSON.stringify(c)};const h=require(c.root+'/tools/h3-scoped-git-source.cjs');(async()=>{${body}})().catch(e=>{console.error(e);process.exitCode=1;});`],{encoding:'utf8',timeout:20000});
    a.equal(r.status,expected,r.stderr);return r;
  }
  fs.writeFileSync(d+'/package-lock.json','{"disk":"not authoritative"}');
  run(`const p=h.loadCandidate(c);a.equal(require(c.root+'/package-lock.json').name,'fixture');
    a.deepEqual(require('node:module').createRequire(c.root+'/package.json')('pngjs'),{value:71,data:{locked:true}});
    const pins=p.lockedEntries.filter(e=>/\\.(js|json)$/.test(e.file));a.equal(pins.length,25);
    for(const e of pins){const f=c.root+'/'+e.file;const sync=fs.readFileSync(f);a.equal(require('node:crypto').createHash('sha256').update(sync).digest('hex'),e.sha256);
      a.deepEqual(await fs.promises.readFile(f),sync);a.deepEqual(await new Promise((ok,no)=>fs.readFile(f,(e,b)=>e?no(e):ok(b))),sync);}
    a.equal(fs.readdirSync(c.root+'/node_modules/pngjs/lib',{withFileTypes:true}).filter(e=>e.isFile()).length,23);
    a.throws(()=>fs.readFileSync(c.root+'/node_modules/pngjs/lib/unknown.js'),/unpublished source refused/);
    a.throws(()=>require('node:module').createRequire(c.root+'/package.json')('pngjs/unknown'),/unpublished source refused/);
    a.throws(()=>require('node:module').createRequire(c.root+'/package.json')('pngjs/../../package.json'),/unpublished source refused/);
    await a.rejects(fs.promises.readFile(c.root+'/node_modules/pngjs/missing.json'),/unpublished source refused/);
    a.equal(p.helperIdentity.authority,'owned-helper-candidate');a.equal(p.helperIdentity.oid,undefined);
    a.equal(require('node:crypto').createHash('sha256').update(fs.readFileSync(c.root+'/tools/h3-scoped-git-source.cjs')).digest('hex'),p.helperIdentity.sha256);
    const {Worker}=require('node:worker_threads');const w=new Worker('const {parentPort,workerData}=require("node:worker_threads");parentPort.postMessage(require("node:module").createRequire(workerData+"/package.json")("pngjs").value);',{eval:true,execArgv:[],env:{},workerData:c.root});
    const exit=new Promise(ok=>w.once('exit',ok));a.equal(await new Promise((ok,no)=>{w.once('message',ok);w.once('error',no);}),71);a.equal(await exit,0);
  `);
  const events=fs.readFileSync(config.audit,'utf8').trim().split('\n').map(JSON.parse);
  a(events.some(e=>e.event==='helper-compile'&&e.authority==='owned-helper-candidate'&&!e.oid));
  a.equal(new Set(events.filter(e=>e.event==='read'&&e.authority==='npm-locked-artifact').map(e=>e.file)).size,24);
  a(events.some(e=>e.event==='read'&&e.file==='package-lock.json'&&e.oid===git(['rev-parse',base+':package-lock.json'])));
  run(`a.throws(()=>h.install(c),/must use loadCandidate/);`);
  run(`a.throws(()=>h.install(c),/unpublished helper bootstrap/);`,{ownedHelperCandidate:false});
  run(`a.throws(()=>h.loadCandidate(c),/helper candidate identity drift/);`,{helperSha256:'0'.repeat(64)});
  run(`const p=h.loadCandidate(c);fs.appendFileSync(c.root+'/tools/h3-scoped-git-source.cjs','\\n// changed helper');a.throws(()=>p.read(c.root+'/tools/h3-scoped-git-source.cjs'),/helper candidate identity drift/);
    const {Worker}=require('node:worker_threads');const w=new Worker('0',{eval:true,execArgv:[]});const exit=new Promise(ok=>w.once('exit',ok));const error=new Promise(ok=>w.once('error',ok));a.match((await error).message,/helper candidate identity drift/);a.equal(await exit,1);`);
  fs.writeFileSync(d+'/tools/h3-scoped-git-source.cjs',helper);
  run(`const p=h.loadCandidate(c);fs.appendFileSync(c.lockedDependency.archive,'drift');a.throws(()=>p.read(c.root+'/node_modules/pngjs/lib/value.js'),/integrity mismatch/);`);
  run(`fs.writeFileSync(c.lockedDependency.archive,'not even gzip');a.throws(()=>h.loadCandidate(c),/integrity mismatch/);`);
  run(`fs.unlinkSync(c.lockedDependency.archive);a.throws(()=>h.loadCandidate(c),/ENOENT/);`);
  run(`a.throws(()=>h.loadCandidate(c),/unsupported locked dependency/);`,{lockedDependency:{name:'other',archive:d+'/artifact.tgz'}});
  run(`a.throws(()=>h.loadCandidate(c),/unsupported locked dependency/);`,{lockedDependency:{name:'pngjs',archive:d+'/artifact.tgz',sha256:'0'.repeat(64)}});
  run(`const p=h.loadCandidate(c);a.throws(()=>p.read(c.root+'/node_modules/pngjs/forged.js'),/unpublished source refused/);`,{entries:[...entries,{...entries[0],file:'node_modules/pngjs/forged.js'}]});
  run(`const p=h.loadCandidate(c);a.throws(()=>p.read(c.root+'/node_modules/pngjs/forged.js'),/unpublished source refused/);a.throws(()=>fs.readdirSync(c.root+'/node_modules/pngjs'),/authority required/);`,{lockedDependency:undefined,entries:[...entries,{...entries[0],file:'node_modules/pngjs/forged.js'}]});
  run(`const p=h.loadCandidate(c);a.throws(()=>p.read(c.root+'/node_modules/pngjs/lib/value.js'),/outside helper scope/);a.throws(()=>fs.readdirSync(c.root+'/node_modules/pngjs'),/outside helper scope/);`,{scope:'helper'});
  // Each adversarial lock is a real committed blob, not a caller hash claim.
  function badArtifact(artifact,body) {
    const next=structuredClone(lock);next.packages['node_modules/pngjs'].integrity='sha512-'+crypto.createHash('sha512').update(artifact).digest('base64');
    // Avoid publishing the owned candidate into the authored old-Git fixture.
    fs.writeFileSync(d+'/tools/h3-scoped-git-source.cjs','throw Error("old Git helper must not be attributed to candidate");');
    const changedBase=commitLock(next);fs.writeFileSync(d+'/tools/h3-scoped-git-source.cjs',helper);
    run(`fs.writeFileSync(c.lockedDependency.archive,Buffer.from(${JSON.stringify(artifact.toString('base64'))},'base64'));${body}`,{base:changedBase});
  }
  badArtifact(tar(files.map(([n,v])=>[n,n==='package/package.json'?'{"name":"other","version":"7.0.0"}':v])),`a.throws(()=>h.loadCandidate(c),/package identity mismatch/);`);
  badArtifact(tar(files.filter(([n])=>n!=='package/lib/value.js')),`const p=h.loadCandidate(c);a.throws(()=>p.read(c.root+'/node_modules/pngjs/lib/value.js'),/unpublished source refused/);`);
  for(const extra of [['package/../escape.js','x'],files[0],['package/link','',50]])
    badArtifact(tar([...files,extra]),`a.throws(()=>h.loadCandidate(c),/unsupported locked tar member/);`);
  for(const change of [v=>v.packages['node_modules/pngjs'].version='6.0.0',
      v=>v.packages['node_modules/pngjs'].resolved='https://example.invalid/other.tgz',
      v=>v.packages['node_modules/pngjs'].integrity='sha512-version-only',
      v=>v.packages[''].dependencies.pngjs='^6.0.0',v=>v.name='wrong-root']) {
    const badLock=structuredClone(lock);change(badLock);
    fs.writeFileSync(d+'/tools/h3-scoped-git-source.cjs','throw Error("old Git helper must not be attributed to candidate");');
    const wrongBase=commitLock(badLock);fs.writeFileSync(d+'/tools/h3-scoped-git-source.cjs',helper);
    run(`a.throws(()=>h.loadCandidate(c),/invalid published pngjs lock/);`,{base:wrongBase});
  }
  // Caller-provided lock entries cannot replace the exact base's root lock.
  run(`const p=h.loadCandidate(c);a.equal(JSON.parse(p.read(c.root+'/package-lock.json')).packages['node_modules/pngjs'].version,'7.0.0');`,{entries:[...entries,{file:'package-lock.json',oid:'0'.repeat(40),sha256:'0'.repeat(64),bytes:0}]});
  const tier=require('../tools/test-tiers.js');a.equal(tier.classifyTest(path.basename(__filename)),'unit');a(tier.discoverTests().includes('test/'+path.basename(__filename)));
  console.log('PASS locked Git/SRI authority; all 25 pins; CJS/JSON/sync/callback/promise/Worker; lock/package/integrity/member/mutation/helper negatives; unit discovery');
} finally {fs.rmSync(d,{recursive:true,force:true});}
