'use strict';

// Run-scoped immutable source reads. Only metadata crosses Worker boundaries;
// source bytes live for one read (or in Node's normal compiled-module cache).
const fs = require('node:fs');
const cp = require('node:child_process');
const path = require('node:path');
const Module = require('node:module');
const crypto = require('node:crypto');
const wt = require('node:worker_threads');
const {fileURLToPath} = require('node:url');
const key = 'h3-scoped-git-source-v1';
const bootstrapBytes = module[Symbol.for(key)];
let installed;

// Only this owned helper may be a candidate. Record the bytes actually passed
// to _compile, rather than describing mutable helper code as an old Git blob.
function loadCandidate(config) {
  if (config.ownedHelperCandidate !== true ||
      path.resolve(config.root, 'tools/h3-scoped-git-source.cjs') !== __filename) throw Error('invalid helper candidate');
  const b = fs.readFileSync(__filename);
  const digest = crypto.createHash('sha256').update(b).digest('hex');
  if (config.helperSha256 && config.helperSha256 !== digest) throw Error('helper candidate identity drift');
  const m = new Module(__filename, module);
  m.filename = __filename;
  m.paths = Module._nodeModulePaths(path.dirname(__filename));
  m[Symbol.for(key)] = b;
  m._compile(b.toString(), __filename);
  return m.exports.install({...config, helperSha256:digest});
}

function install(config) {
  if (installed) return installed;
  const {root, base, entries, scope, audit} = config;
  if (!path.isAbsolute(root) || !/^[a-f0-9]{40}$/.test(base) ||
      !['runtime', 'compiler', 'helper'].includes(scope)) throw Error('invalid source config');
  const names = new Map(entries.map(({file,oid,bytes,sha256}) => [file, {file,oid,bytes,sha256}]));
  for (const e of entries) {
    if (!/^[a-f0-9]{40}$/.test(e.oid) || !/^[a-f0-9]{64}$/.test(e.sha256) ||
        path.normalize(e.file) !== e.file || e.file.startsWith('../') || path.isAbsolute(e.file)) {
      throw Error('invalid source entry');
    }
  }
  for (const name of names.keys()) if (name==='node_modules/pngjs' || name.startsWith('node_modules/pngjs/')) names.delete(name);
  const read = fs.readFileSync.bind(fs);
  const append = fs.appendFileSync.bind(fs);
  const hash = b => crypto.createHash('sha256').update(b).digest('hex');
  function record(event) {
    if (audit) append(audit, JSON.stringify({pid:process.pid, threadId:wt.threadId, scope, base, ...event})+'\n');
  }
  const gitBlob = file => cp.execFileSync('git', ['show', base+':'+file], {
    cwd:root, maxBuffer:64*1024*1024, stdio:['ignore','pipe','pipe']
  });
  const gitEntry = (file, b) => ({file, oid:cp.execFileSync('git', ['rev-parse', base+':'+file], {
    cwd:root, encoding:'utf8', stdio:['ignore','pipe','pipe']
  }).trim(), sha256:hash(b), bytes:b.length});
  // Root lock authority always comes from the exact published tree, never the
  // caller's entry hashes or an installed dependency's package metadata.
  const dependency = config.lockedDependency;
  let lockBytes, lockEntry;
  try {lockBytes=gitBlob('package-lock.json');lockEntry=gitEntry('package-lock.json',lockBytes);}
  catch (e) {if(dependency)throw e;}
  // An absent published lock is never supplied by a caller entry or disk.
  names.delete('package-lock.json');
  if (lockEntry) names.set(lockEntry.file,Object.freeze(lockEntry));
  let members, packageAuthority;
  function packageMembers() {
    const archive = read(dependency.archive);
    if ('sha512-'+crypto.createHash('sha512').update(archive).digest('base64') !== packageAuthority.integrity) {
      throw Error('locked dependency integrity mismatch');
    }
    // Nothing is decompressed, parsed or extracted until SRI has passed.
    const tar = require('node:zlib').gunzipSync(archive, {maxOutputLength:16*1024*1024});
    const found = new Map(), seen = new Set();
    const text = b => b.toString('utf8').replace(/\0.*$/s, '');
    const octal = b => {const s=text(b).trim();if(!/^[0-7]+$/.test(s))throw Error('invalid locked tar number');return parseInt(s,8);};
    let at=0;
    for (; at+512<=tar.length; ) {
      const h=tar.subarray(at,at+512);
      if (h.every(v=>v===0)) break;
      const checksum=h.reduce((sum,v,i)=>sum+(i>=148&&i<156?32:v),0);
      if (checksum!==octal(h.subarray(148,156))) throw Error('locked tar checksum mismatch');
      const prefix=text(h.subarray(345,500)),name=(prefix?prefix+'/':'')+text(h.subarray(0,100));
      const size=octal(h.subarray(124,136)), type=h[156];
      const file=type===53?name.slice('package/'.length).replace(/\/$/,''):name.slice('package/'.length);
      if ((name==='package/' || name==='package') && type===53 && size===0 && !seen.has('')) {seen.add('');at+=512;continue;}
      if (!name.startsWith('package/') || !file || path.posix.normalize(file)!==file ||
          file.startsWith('../') || path.posix.isAbsolute(file) || file.includes('\\') ||
          seen.has(file) || ![0,48,53].includes(type) || (type===53&&size!==0) || at+512+size>tar.length) throw Error('unsupported locked tar member: '+name);
      seen.add(file);
      if (type!==53) found.set(file,tar.subarray(at+512,at+512+size));
      at+=512+Math.ceil(size/512)*512;
    }
    if (tar.length%512 || tar.length-at<1024 || !tar.subarray(at).every(v=>v===0)) throw Error('incomplete locked tar');
    const metadata=JSON.parse(found.get('package.json') || 'null');
    if (metadata?.name!=='pngjs' || metadata.version!==packageAuthority.version) throw Error('locked package identity mismatch');
    return found;
  }
  if (dependency) {
    if (dependency.name!=='pngjs' || !path.isAbsolute(dependency.archive) ||
        Object.keys(dependency).some(k=>!['name','archive'].includes(k))) throw Error('unsupported locked dependency');
    const lock=JSON.parse(lockBytes), pkg=JSON.parse(gitBlob('package.json'));
    const p=lock.packages?.['node_modules/pngjs'];
    if (lock.lockfileVersion!==3 || lock.name!==pkg.name ||
        lock.packages?.['']?.dependencies?.pngjs!==pkg.dependencies?.pngjs ||
        p?.version!=='7.0.0' || p.resolved!=='https://registry.npmjs.org/pngjs/-/pngjs-7.0.0.tgz' ||
        !/^sha512-[A-Za-z0-9+/]{86}==$/.test(p.integrity)) throw Error('invalid published pngjs lock');
    packageAuthority=Object.freeze({authority:'npm-locked-artifact',name:'pngjs',version:p.version,resolved:p.resolved,
      integrity:p.integrity,lockOid:lockEntry.oid,lockSha256:lockEntry.sha256});
    members=new Map([...packageMembers()].map(([file,b])=>[file,Object.freeze({file:'node_modules/pngjs/'+file,
      ...packageAuthority,member:file,sha256:hash(b),bytes:b.length})]));
    for (const e of members.values()) names.set(e.file,e);
  }
  let helperEntry;
  if (config.ownedHelperCandidate) {
    if (!Buffer.isBuffer(bootstrapBytes) || hash(bootstrapBytes)!==config.helperSha256) throw Error('helper candidate must use loadCandidate');
    helperEntry=Object.freeze({file:'tools/h3-scoped-git-source.cjs',authority:'owned-helper-candidate',
      sha256:hash(bootstrapBytes),bytes:bootstrapBytes.length});
    names.set(helperEntry.file,helperEntry);
    record({event:'helper-compile',...helperEntry});
  } else if (path.resolve(root,'tools/h3-scoped-git-source.cjs')===__filename &&
      hash(read(__filename))!==hash(gitBlob('tools/h3-scoped-git-source.cjs'))) {
    throw Error('unpublished helper bootstrap: use loadCandidate');
  }
  // One explicitly declared registry input may precede its publication. Capture
  // its actual bytes, never assign it the published registry's Git identity,
  // and recheck the owned path before every read. Workers inherit only the pin
  // and must independently capture the same bytes before executing anything.
  let registryEntry = null, registryBytes = null;
  const registryDeclaration = config.ownedRegistryCandidate;
  let registry;
  const registryPath = path.join(root, 'lib/apps.js');
  function readRegistry() {
    try {
      if (!fs.lstatSync(registryPath).isFile()) throw Error('not a regular file');
      const b = read(registryPath);
      if (b.length !== registry.bytes || hash(b) !== registry.sha256) throw Error('pin mismatch');
      return b;
    } catch (e) {
      throw Error('registry candidate identity drift: lib/apps.js', {cause:e});
    }
  }
  if (registryDeclaration !== undefined) {
    if (!registryDeclaration || typeof registryDeclaration !== 'object' || Array.isArray(registryDeclaration) ||
        scope !== 'runtime' || registryDeclaration.file !== 'lib/apps.js' ||
        Object.keys(registryDeclaration).some(k => !['file','sha256','bytes'].includes(k)) ||
        !/^[a-f0-9]{64}$/.test(registryDeclaration.sha256) ||
        !Number.isSafeInteger(registryDeclaration.bytes) || registryDeclaration.bytes <= 0) {
      throw Error('invalid owned registry candidate');
    }
    registry = Object.freeze({file:registryDeclaration.file,sha256:registryDeclaration.sha256,bytes:registryDeclaration.bytes});
    registryBytes = Buffer.from(readRegistry());
    registryEntry = Object.freeze({file:'lib/apps.js',authority:'owned-registry-candidate',
      sha256:hash(registryBytes),bytes:registryBytes.length});
    names.set(registryEntry.file,registryEntry);
    record({event:'registry-capture',...registryEntry});
  }
  const protectedName = n => n === 'host.js' || n === 'package.json' || n === 'package-lock.json' ||
    n === 'node_modules/pngjs' || n.startsWith('node_modules/pngjs/') || n.startsWith('fonts/') ||
    (/^(src|lib|tools|test)\//.test(n) && !n.startsWith('test/binaries/') && /\.(js|cjs|json|wat|watx)$/.test(n));
  const allowed = n => scope === 'runtime' || (config.extraPaths || []).includes(n) ||
    (scope === 'helper' ? n.startsWith('tools/') : /^(src|tools)\//.test(n));
  function relative(f) {
    if (f instanceof URL) f = fileURLToPath(f);
    if (typeof f !== 'string') return null;
    return path.relative(root, path.resolve(f));
  }
  function entry(f) {
    const n = relative(f);
    if (n === null || !protectedName(n)) return null;
    if (!allowed(n)) throw Error('source outside '+scope+' scope: '+n);
    if (n==='node_modules/pngjs' || n.startsWith('node_modules/pngjs/')) {
      const e=members?.get(n.slice('node_modules/pngjs/'.length));
      if (!e) throw Error('unpublished source refused: '+n);
      return e;
    }
    const e = names.get(n);
    if (!e) throw Error('unpublished source refused: '+n);
    return e;
  }
  function bytes(f) {
    const e = entry(f);
    if (!e) return null;
    let b;
    if (e===helperEntry) {
      if (hash(read(__filename))!==e.sha256) throw Error('helper candidate identity drift');
      b=Buffer.from(bootstrapBytes);
    } else if (e===registryEntry) {
      readRegistry(); // Reject changed/deleted/replaced input, even after capture.
      b=Buffer.from(registryBytes);
    } else if (e.authority==='npm-locked-artifact') {
      b=packageMembers().get(e.member);
      if (!b) throw Error('missing locked dependency member: '+e.member);
    } else {
      // Repeated snapshot/source attestations must not fork Git for every
      // unchanged file. Accept only the captured buffer matching BOTH blob
      // identity and the declared SHA-256; a dirty/missing path still reads
      // the immutable Git object. No source bytes survive this read.
      try { b = read(path.join(root, e.file)); } catch { b = null; }
      if (!b || b.length !== e.bytes || hash(b) !== e.sha256 ||
          crypto.createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex') !== e.oid) {
        b = cp.execFileSync('git', ['cat-file', 'blob', e.oid], {
          cwd:root, maxBuffer:64*1024*1024, stdio:['ignore','pipe','pipe']
        });
      }
    }
    if (b.length !== e.bytes || hash(b) !== e.sha256) throw Error('source hash mismatch: '+e.file);
    record({event:'read', ...e, bytes:b.length});
    return b;
  }
  const decode = (b, o) => {const e = typeof o === 'string' ? o : o?.encoding; return e ? b.toString(e) : Buffer.from(b);};
  fs.readFileSync = (f,o) => {const b=bytes(f); return b === null ? read(f,o) : decode(b,o);};
  const asyncRead = fs.readFile.bind(fs), promiseRead = fs.promises.readFile.bind(fs.promises);
  fs.readFile = (f,o,cb) => {
    if (typeof o === 'function') {cb=o;o=undefined;}
    let b;
    try {b=bytes(f);} catch(e) {queueMicrotask(()=>cb(e));return;}
    if (b === null) return asyncRead(f,o,cb);
    queueMicrotask(()=>cb(null,decode(b,o)));
  };
  fs.promises.readFile = async(f,o) => {const b=bytes(f);return b === null ? promiseRead(f,o) : decode(b,o);};
  const resolve = Module._resolveFilename;
  Module._resolveFilename = function(q,p,...rest) {
    if (dependency && (q==='pngjs' || q.startsWith('pngjs/'))) {
      const member=q==='pngjs'?'lib/png.js':q.slice(6);
      if (!member || path.posix.normalize(member)!==member || member.startsWith('../') ||
          path.isAbsolute(member) || member.includes('\\')) throw Error('unpublished source refused: '+q);
      const f=path.join(root,'node_modules/pngjs',member);
      for (const suffix of ['', '.js','.json','/index.js']) if (names.has(relative(f+suffix))) {entry(f+suffix);return f+suffix;}
      throw Error('unpublished source refused: '+q);
    }
    if (typeof q === 'string' && (q.startsWith('.') || path.isAbsolute(q))) {
      const f=path.resolve(p?.filename ? path.dirname(p.filename) : root,q);
      for (const suffix of ['', '.js','.cjs','.json','/index.js']) {
        const n=relative(f+suffix);
        if (names.has(n)) {entry(f+suffix);return f+suffix;}
      }
    }
    return resolve.call(this,q,p,...rest);
  };
  for (const ext of ['.js','.cjs','.json']) {
    const prior=Module._extensions[ext] || Module._extensions['.js'];
    Module._extensions[ext]=(m,f)=>{
      const b=bytes(f);
      if (b === null) return prior(m,f);
      if (registryEntry && relative(f) === registryEntry.file)
        record({event:'registry-compile',...registryEntry});
      if (ext === '.json') m.exports=JSON.parse(b); else m._compile(b.toString(),f);
    };
  }
  const exists=fs.existsSync.bind(fs), readdir=fs.readdirSync.bind(fs);
  fs.existsSync=f=>{const n=relative(f);if(n!==null&&protectedName(n)){entry(f);return true;}return exists(f);};
  // Directory membership and types belong to the published tree, not the
  // checkout or the caller's (possibly incomplete) read inventory. Retain only
  // tree metadata; enumeration never grants an additional source-read entry.
  let directories, treeTypes;
  const {UV_DIRENT_DIR:directoryType,UV_DIRENT_LINK:linkType,UV_DIRENT_FILE:fileType}=fs.constants;
  const pinnedDirectory = n => /^(src|lib|tools|test|fonts)(\/|$)/.test(n) &&
    n!=='test/binaries' && !n.startsWith('test/binaries/');
  const directoryAllowed = n => allowed(n+'/') || (config.extraPaths || []).some(p=>p===n || p.startsWith(n+'/'));
  function publishedDirectory(n,links=0) {
    if (!directoryAllowed(n)) throw Error('source outside '+scope+' scope: '+n);
    if (!directories) {
      const tree=cp.execFileSync('git',['ls-tree','-r','-t','-z','--full-tree',base,'--','src','lib','tools','test','fonts'],
        {cwd:root,maxBuffer:64*1024*1024,encoding:'utf8',stdio:['ignore','pipe','pipe']});
      directories=new Map();treeTypes=new Map();
      for (const row of tree.split('\0')) {
        if (!row) continue;
        const tab=row.indexOf('\t'),mode=row.slice(0,6),file=row.slice(tab+1);
        const type=mode==='040000'||mode==='160000'?directoryType:mode==='120000'?linkType:fileType;
        treeTypes.set(file,type);
        const parent=path.posix.dirname(file);
        if (!directories.has(parent)) directories.set(parent,[]);
        directories.get(parent).push({name:path.posix.basename(file),type});
        if (type===directoryType && !directories.has(file)) directories.set(file,[]);
      }
    }
    const parts=n.split('/');
    for (let i=1;i<=parts.length;i++) {
      const file=parts.slice(0,i).join('/'),type=treeTypes.get(file);
      if (type===linkType) {
        if (links>=40) throw Object.assign(Error('ELOOP: published directory: '+n),{code:'ELOOP'});
        const target=gitBlob(file).toString('utf8');
        const resolved=path.posix.normalize(path.posix.join(path.posix.dirname(file),target,...parts.slice(i)));
        if (path.posix.isAbsolute(target) || !pinnedDirectory(resolved)) throw Error('source outside pinned directory scope: '+n);
        return publishedDirectory(resolved,links+1);
      }
      const code=type===undefined?'ENOENT':type!==directoryType?'ENOTDIR':null;
      if (code) throw Object.assign(Error(code+': published directory: '+file),{code,path:path.join(root,n),syscall:'scandir'});
    }
    return directories.get(n).filter(e=>directoryAllowed(n+'/'+e.name)||allowed(n+'/'+e.name));
  }
  fs.readdirSync=(f,o)=>{
    const n=relative(f);
    if (n==='node_modules/pngjs' || n?.startsWith('node_modules/pngjs/')) {
      if (!allowed(n)) throw Error('source outside '+scope+' scope: '+n);
      if (!members) throw Error('locked dependency authority required');
      packageMembers(); // Refuse artifact drift even during enumeration.
      const prefix=n==='node_modules/pngjs'?'':n.slice('node_modules/pngjs/'.length)+'/';
      const children=new Map();
      for (const member of members.keys()) if (member.startsWith(prefix)) {
        const tail=member.slice(prefix.length),name=tail.split('/')[0];children.set(name,tail.includes('/'));
      }
      if (!children.size) throw Error('missing locked dependency directory: '+n);
      const encoding=typeof o==='string'?o:o?.encoding;
      if ((encoding && encoding!=='utf8') || (o && typeof o==='object' && Object.keys(o).some(k=>!['encoding','withFileTypes'].includes(k)))) throw Error('unsupported locked directory options');
      return [...children].sort(([a],[b])=>a.localeCompare(b)).map(([name,dir])=>o?.withFileTypes?
        {name,isDirectory:()=>dir,isFile:()=>!dir,isSymbolicLink:()=>false}:name);
    }
    if (n!==null && pinnedDirectory(n)) {
      const encoding=typeof o==='string'?o:o?.encoding;
      if ((encoding && encoding!=='buffer' && !Buffer.isEncoding(encoding)) ||
          (o && typeof o!=='string' && (typeof o!=='object' || Object.keys(o).some(k=>!['encoding','withFileTypes','recursive'].includes(k))))) {
        throw Error('unsupported pinned directory options');
      }
      const result=[],pending=[n];
      while (pending.length) {
        const dir=pending.shift();
        for (const e of publishedDirectory(dir)) {
          const name=o?.withFileTypes?e.name:path.posix.relative(n,dir+'/'+e.name);
          const encoded=encoding==='buffer'?Buffer.from(name):encoding?Buffer.from(name).toString(encoding):name;
          result.push(o?.withFileTypes?new fs.Dirent(encoded,e.type,path.join(root,dir)):encoded);
          if (o?.recursive && e.type===directoryType && pinnedDirectory(dir+'/'+e.name)) pending.push(dir+'/'+e.name);
        }
      }
      return result;
    }
    return readdir(f,o);
  };
  wt.setEnvironmentData(key,registryEntry ? {...config,ownedRegistryCandidate:registry} : config);
  const Worker=wt.Worker;
  wt.Worker=class PinnedSourceWorker extends Worker {
    constructor(filename,options={}) {
      // Explicit execArgv:[] must not discard source custody. The preload gets
      // its metadata from environmentData even with an explicit empty env.
      const args=[...(options.execArgv || process.execArgv)];
      if (!args.includes(__filename)) args.push('--require',__filename);
      super(filename,{...options,execArgv:args});
    }
  };
  installed={base,scope,count:names.size,read:bytes,lockedEntries:Object.freeze(members?[lockEntry,...members.values()]:lockEntry?[lockEntry]:[]),helperIdentity:helperEntry||null,registryIdentity:registryEntry};
  record({event:'installed',count:names.size,residentBlobCache:0,residentHelperBytes:bootstrapBytes?.length||0,rss:process.memoryUsage().rss});
  return installed;
}
module.exports={install,loadCandidate};
const inherited=wt.getEnvironmentData(key);
if (inherited && !bootstrapBytes) {
  if (inherited.ownedHelperCandidate) loadCandidate(inherited); else install(inherited);
}
