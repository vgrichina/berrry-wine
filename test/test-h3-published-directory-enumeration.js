'use strict';
// Small authored Git tree, never a clone or a retained-run dependency.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process'),crypto=require('node:crypto'),a=require('node:assert/strict');
const loader=path.resolve(__dirname,'../tools/h3-scoped-git-source.cjs');
const earned=fs.readFileSync(path.resolve(__dirname,'../tools/perf-earned-snapshot.cjs'),'utf8');
// Exercise the real enumeration/manifest functions without loading the replay
// implementation or allocating guest state. Only their filesystem root changes.
const functions=earned.slice(earned.indexOf('function runtimeFiles(){'),earned.indexOf('// File admission checks'));
a(functions.includes('function runtimeManifest()'));
const d=fs.mkdtempSync(path.join(os.tmpdir(),'h3-directory-source-'));
const git=args=>cp.execFileSync('git',args,{cwd:d,encoding:'utf8'}).trim();
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
try {
  git(['init','-q']);git(['config','user.name','fixture']);git(['config','user.email','fixture@invalid']);
  const contents={
    'host.js':'module.exports=1;', 'test/run.js':'module.exports=2;',
    'tools/perf-earned-snapshot.cjs':'// authored manifest root',
    'tools/wasm-replay/log-format.js':'module.exports=3;',
    'tools/wasm-replay/nested/value.json':'{"published":true}',
    'lib/value.js':'module.exports=require("../tools/lazy.cjs");',
    'lib/nested/data.json':'{"value":71}', 'lib/ignored.txt':'published non-source',
    'lib/unlisted.js':'module.exports=72;',
    'tools/lazy.cjs':'module.exports=71;',
    'src/main.watx':'(module)', 'src/win16-ordinals.generated.json':'{}',
    'package.json':'{"name":"fixture"}',
    'package-lock.json':'{"name":"fixture","lockfileVersion":3}'
  };
  for(const [file,b]of Object.entries(contents)){
    fs.mkdirSync(path.dirname(d+'/'+file),{recursive:true});fs.writeFileSync(d+'/'+file,b);
  }
  fs.symlinkSync('nested',d+'/lib/link');
  fs.symlinkSync('value.js',d+'/lib/file-link');fs.symlinkSync('loop',d+'/lib/loop');
  git(['add','--',...Object.keys(contents),'lib/link','lib/file-link','lib/loop']);git(['commit','-qm','authored directory fixture']);
  const base=git(['rev-parse','HEAD']);
  const entries=Object.entries(contents).map(([file,b])=>({file,oid:git(['rev-parse',base+':'+file]),bytes:Buffer.byteLength(b),sha256:sha(b)}));
  fs.writeFileSync(d+'/lib/newer.js','module.exports="newer HEAD";');
  git(['add','--','lib/newer.js']);git(['commit','-qm','newer tree must not replace the base']);
  // The pngjs branch has its own authored integrity suite. Here it is an empty
  // neutral walk, so the real manifest functions exercise just Git directories.
  const body=`
    const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
    const c=CONFIG;require(LOADER).install(c);
    const pin=file=>({path:path.resolve(file),sha256:require('node:crypto').createHash('sha256').update(fs.readFileSync(file)).digest('hex')});
    const nativeReaddir=fs.readdirSync;
    fs.readdirSync=(f,o)=>f===c.root+'/node_modules/pngjs'?[]:nativeReaddir(f,o);
    const {runtimeManifest}=new Function('fs','path','__dirname','__filename','require','pin',FUNCTIONS+';return {runtimeManifest};')(fs,path,c.root+'/tools',c.root+'/tools/perf-earned-snapshot.cjs',require,pin);
    const list=()=>fs.readdirSync(c.root+'/lib');
    a.deepEqual(list(),['file-link','ignored.txt','link','loop','nested','unlisted.js','value.js']);
    const manifest=runtimeManifest();
    a(manifest.files.some(e=>e.path===c.root+'/tools/lazy.cjs'));
    a.equal(manifest.files.find(e=>e.path===c.root+'/lib/value.js').sha256,c.entries.find(e=>e.file==='lib/value.js').sha256);
    const before=list();
    a.deepEqual(fs.readdirSync(c.root+'/lib',{encoding:'buffer'}).map(b=>b.toString()),before);
    a.deepEqual(fs.readdirSync(c.root+'/tools/wasm-replay',{recursive:true}),['log-format.js','nested','nested/value.json']);
    const recursive=fs.readdirSync(c.root+'/lib',{withFileTypes:true,recursive:true});
    a.equal(recursive.filter(e=>e.name==='data.json').length,1,'never follow published symlink');
    a.equal(recursive.find(e=>e.name==='data.json').parentPath,c.root+'/lib/nested');
    a.deepEqual(fs.readdirSync(c.root+'/lib',{encoding:'buffer',withFileTypes:true}).map(e=>e.name.toString()),before);
    fs.writeFileSync(c.root+'/lib/untracked.js','throw Error("unpublished")');
    fs.mkdirSync(c.root+'/lib/foreign');fs.writeFileSync(c.root+'/lib/foreign/nested.js','');
    fs.writeFileSync(c.root+'/tools/wasm-replay/authored-untracked.cjs','');
    a.deepEqual(list(),before);
    a.deepEqual(fs.readdirSync(c.root+'/tools/wasm-replay'),['log-format.js','nested']);
    a.deepEqual(runtimeManifest(),manifest);
    a.throws(()=>fs.readFileSync(c.root+'/lib/untracked.js'),/unpublished source refused/);
    a.throws(()=>require(c.root+'/lib/untracked.js'),/unpublished source refused/);
    const dirents=fs.readdirSync(new URL('file://'+c.root+'/lib'),{withFileTypes:true});
    for(const e of dirents){a(e instanceof fs.Dirent);a.equal(e.parentPath,c.root+'/lib');a.equal(e.isFIFO(),false);a.equal(e.isSocket(),false);}
    a(dirents.find(e=>e.name==='link').isSymbolicLink());a(!dirents.find(e=>e.name==='link').isDirectory());
    a(dirents.find(e=>e.name==='nested').isDirectory());a(dirents.find(e=>e.name==='value.js').isFile());
    fs.unlinkSync(c.root+'/lib/link');fs.mkdirSync(c.root+'/lib/link');
    fs.rmSync(c.root+'/lib/nested',{recursive:true});fs.writeFileSync(c.root+'/lib/nested','wrong checkout type');
    a.deepEqual(fs.readdirSync(c.root+'/lib/nested'),['data.json']);
    a.equal(fs.readFileSync(c.root+'/lib/nested/data.json','utf8'),'{"value":71}');
    a.deepEqual(fs.readdirSync(c.root+'/lib/link'),['data.json']);
    a.throws(()=>fs.readdirSync(c.root+'/lib/file-link'),e=>e.code==='ENOTDIR');
    a.throws(()=>fs.readdirSync(c.root+'/lib/loop'),e=>e.code==='ELOOP');
    a.throws(()=>fs.readdirSync(c.root+'/lib/foreign'),e=>e.code==='ENOENT');
    a.throws(()=>fs.readdirSync(c.root+'/lib/value.js'),e=>e.code==='ENOTDIR');
    a.throws(()=>fs.readdirSync(c.root+'/lib',{unknown:true}),/unsupported pinned directory options/);
    a.equal(fs.readFileSync(c.root+'/lib/value.js','utf8'),VALUE);
    a.deepEqual(fs.readdirSync(c.root+'/src',{withFileTypes:true}).map(e=>[e.name,e.isFile()]),[['main.watx',true],['win16-ordinals.generated.json',true]]);
    console.log('PASS pinned names, recursive walks, Dirents, symlink/type metadata, dirty/missing bytes and unpublished refusals');
  `;
  function run(code,scope='runtime',extra={}){
    const script=code.replace('CONFIG',JSON.stringify({root:d,base,entries,scope,...extra})).replace('LOADER',JSON.stringify(loader)).replace('FUNCTIONS',JSON.stringify(functions)).replace('VALUE',JSON.stringify(contents['lib/value.js']));
    return cp.spawnSync(process.execPath,['-e',script],{encoding:'utf8',timeout:20000});
  }
  fs.writeFileSync(d+'/lib/value.js','throw Error("dirty checkout")');
  const result=run(body);a.equal(result.status,0,result.stderr);process.stdout.write(result.stdout);
  // An incomplete caller inventory must expose the actual published dependency
  // during enumeration, then fail its read, rather than silently omit it.
  const missing=run(`const a=require('node:assert/strict'),fs=require('node:fs');const c=CONFIG;require(LOADER).install(c);a(fs.readdirSync(c.root+'/lib').includes('unlisted.js'));a.throws(()=>fs.readFileSync(c.root+'/lib/unlisted.js'),/unpublished source refused/);`,'runtime',{entries:entries.filter(e=>e.file!=='lib/unlisted.js')});
  a.equal(missing.status,0,missing.stderr);
  for(const scope of ['helper','compiler']){
    const r=run(`const a=require('node:assert/strict'),fs=require('node:fs');const c=CONFIG;require(LOADER).install(c);a.throws(()=>fs.readdirSync(c.root+'/lib'),/outside ${scope} scope/);a.deepEqual(fs.readdirSync(c.root+'/tools/wasm-replay'),['log-format.js','nested']);`,scope);
    a.equal(r.status,0,r.stderr);
  }
  const extra=run(`const a=require('node:assert/strict'),fs=require('node:fs');const c=CONFIG;require(LOADER).install(c);a.deepEqual(fs.readdirSync(c.root+'/lib'),['nested']);a.deepEqual(fs.readdirSync(c.root+'/lib/nested'),['data.json']);a.throws(()=>fs.readdirSync(c.root+'/lib/link'),/outside helper scope/);`,'helper',{extraPaths:['lib/nested/data.json']});
  a.equal(extra.status,0,extra.stderr);
  const tier=require('../tools/test-tiers.js');a.equal(tier.classifyTest(path.basename(__filename)),'unit');a(tier.discoverTests().includes('test/'+path.basename(__filename)));
  console.log('PASS compiler/helper scope and unit discovery');
} finally {fs.rmSync(d,{recursive:true,force:true});}
