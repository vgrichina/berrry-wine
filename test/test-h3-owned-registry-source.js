'use strict';
// Authored offline source fixture. No game, network or retained run dependency.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process'),crypto=require('node:crypto'),a=require('node:assert/strict');
const helper=fs.readFileSync(path.resolve(__dirname,'../tools/h3-scoped-git-source.cjs'));
const d=fs.mkdtempSync(path.join(os.tmpdir(),'h3-registry-source-'));
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const git=args=>cp.execFileSync('git',args,{cwd:d,encoding:'utf8'}).trim();
try {
  git(['init','-q']);git(['config','user.name','fixture']);git(['config','user.email','fixture@invalid']);
  fs.mkdirSync(d+'/tools');fs.mkdirSync(d+'/lib');
  const contents={'lib/apps.js':'module.exports={edition:"published"};',
    'lib/value.js':'module.exports=71;',
    'tools/h3-scoped-git-source.cjs':'throw Error("old Git helper must not be used");'};
  for(const [file,b]of Object.entries(contents))fs.writeFileSync(d+'/'+file,b);
  git(['add','--',...Object.keys(contents)]);git(['commit','-qm','authored source fixture']);
  const base=git(['rev-parse','HEAD']);
  const entries=Object.entries(contents).map(([file,b])=>({file,oid:git(['rev-parse',base+':'+file]),sha256:sha(b),bytes:Buffer.byteLength(b)}));
  const candidate='module.exports={edition:"original German candidate",value:require("./value")};';
  fs.writeFileSync(d+'/tools/h3-scoped-git-source.cjs',helper);
  const config={root:d,base,entries,scope:'runtime',audit:d+'/audit.jsonl',ownedHelperCandidate:true,helperSha256:sha(helper),
    ownedRegistryCandidate:{file:'lib/apps.js',sha256:sha(candidate),bytes:Buffer.byteLength(candidate)}};
  function run(body,overrides={}) {
    fs.writeFileSync(d+'/lib/apps.js',candidate);
    fs.writeFileSync(d+'/lib/value.js','throw Error("foreign dependency executed");');
    fs.rmSync(d+'/audit.jsonl',{force:true});
    const r=cp.spawnSync(process.execPath,['-e',`const a=require('node:assert/strict'),fs=require('node:fs');const c=${JSON.stringify({...config,...overrides})};const h=require(c.root+'/tools/h3-scoped-git-source.cjs');(async()=>{${body}})().catch(e=>{console.error(e);process.exitCode=1;});`],{encoding:'utf8',timeout:20000});
    a.equal(r.status,0,r.stderr);return fs.existsSync(config.audit)?fs.readFileSync(config.audit,'utf8').trim().split('\n').filter(Boolean).map(JSON.parse):[];
  }
  const events=run(`const p=h.loadCandidate(c);const file=c.root+'/lib/apps.js';
    a.equal(p.registryIdentity.authority,'owned-registry-candidate');a.equal(p.registryIdentity.oid,undefined);
    a.deepEqual(require(file),{edition:'original German candidate',value:71});
    const bytes=fs.readFileSync(file);a.equal(require('node:crypto').createHash('sha256').update(bytes).digest('hex'),c.ownedRegistryCandidate.sha256);
    a.deepEqual(await fs.promises.readFile(file),bytes);
    a.deepEqual(await new Promise((ok,no)=>fs.readFile(file,(e,b)=>e?no(e):ok(b))),bytes);
    const {Worker}=require('node:worker_threads');
    const w=new Worker('const {parentPort,workerData}=require("node:worker_threads");parentPort.postMessage(require(workerData+"/lib/apps.js"));',{eval:true,execArgv:[],env:{},workerData:c.root});
    const exit=new Promise(ok=>w.once('exit',ok));a.deepEqual(await new Promise((ok,no)=>{w.once('message',ok);w.once('error',no);}),{edition:'original German candidate',value:71});a.equal(await exit,0);
  `);
  const captures=events.filter(e=>e.event==='registry-capture'),compiles=events.filter(e=>e.event==='registry-compile');
  a.equal(captures.length,2);a.equal(compiles.length,2);
  a.deepEqual(new Set(compiles.map(e=>e.threadId)),new Set([0,1]));
  for(const e of [...captures,...compiles,...events.filter(e=>e.event==='read'&&e.file==='lib/apps.js')]){
    a.equal(e.authority,'owned-registry-candidate');a.equal(e.oid,undefined);a.equal(e.sha256,sha(candidate));a.equal(e.bytes,Buffer.byteLength(candidate));
  }
  a(events.some(e=>e.event==='read'&&e.file==='lib/value.js'&&e.oid===entries.find(e=>e.file==='lib/value.js').oid));
  run(`const p=h.loadCandidate(c),file=c.root+'/lib/value.js';
    const cp=require('node:child_process'),exec=cp.execFileSync;let blobs=0;
    cp.execFileSync=function(cmd,args,...rest){if(cmd==='git'&&args[0]==='cat-file')blobs++;return exec.call(this,cmd,args,...rest);};
    fs.writeFileSync(file,'module.exports=71;');
    for(let i=0;i<20;i++)a.equal(fs.readFileSync(file,'utf8'),'module.exports=71;');
    a.equal(await fs.promises.readFile(file,'utf8'),'module.exports=71;');
    a.equal(await new Promise((ok,no)=>fs.readFile(file,'utf8',(e,b)=>e?no(e):ok(b))),'module.exports=71;');
    a.equal(require(file),71);a.equal(blobs,0,'matching source reads must not spawn Git');
    fs.writeFileSync(file,'module.exports=72;');
    a.equal(fs.readFileSync(file,'utf8'),'module.exports=71;');a.equal(blobs,1);
    fs.unlinkSync(file);a.equal(fs.readFileSync(file,'utf8'),'module.exports=71;');a.equal(blobs,2);
    fs.writeFileSync(file,'module.exports=71;');a.equal(fs.readFileSync(file,'utf8'),'module.exports=71;');a.equal(blobs,2);
  `);
  run(`fs.writeFileSync(c.root+'/lib/value.js','module.exports=71;');
    const p=h.loadCandidate(c);a.throws(()=>p.read(c.root+'/lib/value.js'));
  `,{entries:entries.map(e=>e.file==='lib/value.js'?{...e,oid:'0'.repeat(40)}:e)});
  run(`fs.writeFileSync(c.root+'/lib/value.js','module.exports=71;');
    const p=h.loadCandidate(c);a.throws(()=>p.read(c.root+'/lib/value.js'),/source hash mismatch/);
  `,{entries:entries.map(e=>e.file==='lib/value.js'?{...e,sha256:'0'.repeat(64)}:e)});
  for(const ownedRegistryCandidate of [null,false,true,{},
    {...config.ownedRegistryCandidate,file:'lib/value.js'},
    {...config.ownedRegistryCandidate,file:'lib/../lib/apps.js'},
    {...config.ownedRegistryCandidate,sha256:undefined},
    {...config.ownedRegistryCandidate,sha256:'0'.repeat(64)},
    {...config.ownedRegistryCandidate,bytes:undefined},
    {...config.ownedRegistryCandidate,bytes:0},
    {...config.ownedRegistryCandidate,bytes:Buffer.byteLength(candidate)+1},
    {...config.ownedRegistryCandidate,fallback:true}])
    run(`a.throws(()=>h.loadCandidate(c),/registry candidate/);`,{ownedRegistryCandidate});
  run(`a.throws(()=>h.loadCandidate(c),/registry candidate/);`,{scope:'compiler'});
  const absent=run(`const p=h.loadCandidate(c);a.equal(p.registryIdentity,null);a.equal(require(c.root+'/lib/apps.js').edition,'published');`,{ownedRegistryCandidate:undefined});
  a(!absent.some(e=>e.authority==='owned-registry-candidate'));
  run(`const p=h.loadCandidate(c);fs.appendFileSync(c.root+'/lib/apps.js','\\n// changed');a.throws(()=>p.read(c.root+'/lib/apps.js'),/registry candidate identity drift/);
    const {Worker}=require('node:worker_threads');const w=new Worker('0',{eval:true,execArgv:[]});const exit=new Promise(ok=>w.once('exit',ok));const error=new Promise(ok=>w.once('error',ok));a.match((await error).message,/registry candidate identity drift/);a.equal(await exit,1);`);
  run(`const p=h.loadCandidate(c);const file=c.root+'/lib/apps.js',changed='module.exports="changed";';fs.writeFileSync(file,changed);
    c.ownedRegistryCandidate.sha256=require('node:crypto').createHash('sha256').update(changed).digest('hex');
    c.ownedRegistryCandidate.bytes=Buffer.byteLength(changed);a.throws(()=>p.read(file),/registry candidate identity drift/);
    const {Worker}=require('node:worker_threads');const w=new Worker('0',{eval:true,execArgv:[]});const exit=new Promise(ok=>w.once('exit',ok));const error=new Promise(ok=>w.once('error',ok));a.match((await error).message,/registry candidate identity drift/);a.equal(await exit,1);`);
  run(`fs.unlinkSync(c.root+'/lib/apps.js');a.throws(()=>h.loadCandidate(c),/registry candidate/);`);
  run(`fs.renameSync(c.root+'/lib/apps.js',c.root+'/registry-target');fs.symlinkSync(c.root+'/registry-target',c.root+'/lib/apps.js');a.throws(()=>h.loadCandidate(c),/registry candidate/);`);
  fs.unlinkSync(d+'/lib/apps.js'); // Remove the authored symlink before next case.
  run(`const p=h.loadCandidate(c);fs.unlinkSync(c.root+'/lib/apps.js');fs.symlinkSync(c.root+'/lib/value.js',c.root+'/lib/apps.js');a.throws(()=>p.read(c.root+'/lib/apps.js'),/registry candidate/);`);
  const tier=require('../tools/test-tiers.js');a.equal(tier.classifyTest(path.basename(__filename)),'unit');a(tier.discoverTests().includes('test/'+path.basename(__filename)));
  console.log('PASS exact registry candidate CJS/sync/callback/promise + parent/Worker actual bytes; no Git OID; published dependencies; declaration/path/hash/length/symlink/drift negatives; unit discovery');
} finally {fs.rmSync(d,{recursive:true,force:true});}
