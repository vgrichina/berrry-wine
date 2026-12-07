'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process'),crypto=require('node:crypto'),a=require('node:assert/strict');
const loader=path.resolve(__dirname,'../tools/h3-scoped-git-source.cjs');
const d=fs.mkdtempSync(path.join(os.tmpdir(),'h3-source-controls-'));
const git=args=>cp.execFileSync('git',args,{cwd:d,encoding:'utf8'}).trim();
try {
  git(['init','-q']);git(['config','user.name','fixture']);git(['config','user.email','fixture@invalid']);
  for(const name of ['lib','src','tools','test'])fs.mkdirSync(d+'/'+name);
  const contents={'lib/value.js':'module.exports="published";','src/main.watx':'(module)',
    'tools/helper.cjs':'module.exports=17;', 'test/data.json':'{"published":true}'};
  for(const [name,value]of Object.entries(contents))fs.writeFileSync(d+'/'+name,value);
  git(['add','--',...Object.keys(contents)]);git(['commit','-qm','authored fixture']);
  const base=git(['rev-parse','HEAD']);
  const entries=Object.entries(contents).map(([file,value])=>({file,oid:git(['rev-parse',base+':'+file]),bytes:Buffer.byteLength(value),sha256:crypto.createHash('sha256').update(value).digest('hex')}));
  fs.writeFileSync(d+'/lib/value.js','throw Error("mutable tree executed")');
  fs.unlinkSync(d+'/src/main.watx'); // Published bytes remain available from Git.
  fs.writeFileSync(d+'/lib/unpublished.js','module.exports="unpublished"');
  function run(scope,body,overrides={}) {
    const config={root:d,base,entries,scope,...overrides};
    return cp.spawnSync(process.execPath,['-e',`const a=require('node:assert/strict'),fs=require('node:fs');const config=${JSON.stringify(config)};const pinned=require(${JSON.stringify(loader)}).install(config);(async()=>{${body}})().catch(e=>{console.error(e);process.exitCode=1;});`],{encoding:'utf8',timeout:20000});
  }
  const good=run('runtime',`
    a.equal(require(config.root+'/lib/value.js'),'published');
    a.equal(fs.readFileSync(config.root+'/src/main.watx','utf8'),'(module)');
    a.equal(await fs.promises.readFile(config.root+'/lib/value.js','utf8'),'module.exports="published";');
    a.equal(await new Promise((ok,no)=>fs.readFile(config.root+'/lib/value.js','utf8',(e,v)=>e?no(e):ok(v))),'module.exports="published";');
    a.throws(()=>require(config.root+'/lib/unpublished.js'),/unpublished source refused/);
    a.throws(()=>fs.readFileSync(config.root+'/lib/absent.js'),/unpublished source refused/);
    await a.rejects(fs.promises.readFile(config.root+'/lib/absent.js'),/unpublished source refused/);
    a.match((await new Promise(ok=>fs.readFile(config.root+'/lib/absent.js',e=>ok(e)))).message,/unpublished source refused/);
    const {Worker}=require('node:worker_threads');
    const w=new Worker('const {parentPort,workerData}=require("node:worker_threads"); parentPort.postMessage(require(workerData+"/lib/value.js"));',{eval:true,execArgv:[],env:{},workerData:config.root});
    const message=new Promise((ok,no)=>{w.once('message',ok);w.once('error',no);});
    const exit=new Promise(ok=>w.once('exit',ok));a.equal(await message,'published');a.equal(await exit,0);
    a.equal(pinned.count,4);
  `);
  a.equal(good.status,0,good.stderr);
  fs.writeFileSync(d+'/bootstrap.cjs',`require(${JSON.stringify(loader)}).install(${JSON.stringify({root:d,base,entries,scope:'runtime'})});`);
  const preloads=cp.spawnSync(process.execPath,['--require',d+'/bootstrap.cjs','--require',d+'/lib/value.js','-e',`require('node:assert/strict').equal(require(${JSON.stringify(d+'/lib/value.js')}),'published')`],{encoding:'utf8',timeout:20000});
  a.equal(preloads.status,0,preloads.stderr); // Node 24 supplies a null preload parent filename.
  const helper=run('helper',`a.equal(require(config.root+'/tools/helper.cjs'),17);a.throws(()=>require(config.root+'/lib/value.js'),/outside helper scope/);a.equal(pinned.scope,'helper');`);
  a.equal(helper.status,0,helper.stderr);
  const compiler=run('compiler',`a.equal(fs.readFileSync(config.root+'/src/main.watx','utf8'),'(module)');a.equal(require(config.root+'/tools/helper.cjs'),17);a.throws(()=>require(config.root+'/lib/value.js'),/outside compiler scope/);`);
  a.equal(compiler.status,0,compiler.stderr);
  const wrong=entries.map(e=>({...e,sha256:'0'.repeat(64)}));
  a.equal(run('runtime',`a.throws(()=>require(config.root+'/lib/value.js'),/hash mismatch/);`,{entries:wrong}).status,0);
  const missing=entries.map(e=>({...e,oid:'0'.repeat(40)}));
  a.equal(run('runtime',`a.throws(()=>require(config.root+'/lib/value.js'));`,{entries:missing}).status,0);
  console.log('PASS actual immutable CJS/sync/callback/promise reads; absent/unpublished/hash/object refusal; explicit-empty Worker inheritance; compiler and helper scope isolation');
} finally {fs.rmSync(d,{recursive:true,force:true});}
