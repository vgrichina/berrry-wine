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
let installed;

function install(config) {
  if (installed) return installed;
  const {root, base, entries, scope, audit} = config;
  if (!path.isAbsolute(root) || !/^[a-f0-9]{40}$/.test(base) ||
      !['runtime', 'compiler', 'helper'].includes(scope)) throw Error('invalid source config');
  const names = new Map(entries.map(e => [e.file, e]));
  for (const e of entries) {
    if (!/^[a-f0-9]{40}$/.test(e.oid) || !/^[a-f0-9]{64}$/.test(e.sha256) ||
        path.normalize(e.file) !== e.file || e.file.startsWith('../') || path.isAbsolute(e.file)) {
      throw Error('invalid source entry');
    }
  }
  const read = fs.readFileSync.bind(fs);
  const append = fs.appendFileSync.bind(fs);
  const hash = b => crypto.createHash('sha256').update(b).digest('hex');
  function record(event) {
    if (audit) append(audit, JSON.stringify({pid:process.pid, threadId:wt.threadId, scope, base, ...event})+'\n');
  }
  const protectedName = n => n === 'host.js' || n === 'package.json' || n.startsWith('fonts/') ||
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
    const e = names.get(n);
    if (!e) throw Error('unpublished source refused: '+n);
    return e;
  }
  function bytes(f) {
    const e = entry(f);
    if (!e) return null;
    const b = cp.execFileSync('git', ['cat-file', 'blob', e.oid], {
      cwd:root, maxBuffer:64*1024*1024, stdio:['ignore','pipe','pipe']
    });
    if (b.length !== e.bytes || hash(b) !== e.sha256) throw Error('source hash mismatch: '+e.file);
    record({event:'read', file:e.file, oid:e.oid, sha256:e.sha256, bytes:b.length});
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
      if (ext === '.json') m.exports=JSON.parse(b); else m._compile(b.toString(),f);
    };
  }
  const exists=fs.existsSync.bind(fs), readdir=fs.readdirSync.bind(fs);
  fs.existsSync=f=>{const n=relative(f);if(n!==null&&protectedName(n)){entry(f);return true;}return exists(f);};
  fs.readdirSync=(f,o)=>{
    if (relative(f) === 'src') {
      if (o && (typeof o !== 'string' || o !== 'utf8')) throw Error('unsupported pinned src directory options');
      return entries.filter(e=>path.dirname(e.file)==='src').map(e=>path.basename(e.file)).sort();
    }
    return readdir(f,o);
  };
  wt.setEnvironmentData(key,config);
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
  installed={base,scope,count:entries.length,read:bytes};
  record({event:'installed',count:entries.length,residentBlobCache:0,rss:process.memoryUsage().rss});
  return installed;
}
module.exports={install};
const inherited=wt.getEnvironmentData(key);
if (inherited) install(inherited);
