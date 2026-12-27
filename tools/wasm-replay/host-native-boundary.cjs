'use strict';

// Recording integration WIP. This confines the supported Host bridges from
// birth; it never certifies an ordinary CLI/Host that already owns raw aliases.
// This is an emulator recording boundary, not a sandbox for hostile programs.
const vm = require('node:vm');
const path = require('node:path');
const {Worker} = require('node:worker_threads');

function create({sources, pages = 1, timeoutMs = 5000}) {
  if (!vm.SyntheticModule) throw Error('Host async bridge needs --experimental-vm-modules');
  const context = vm.createContext(Object.create(null), {
    microtaskMode: 'afterEvaluate', codeGeneration: {strings: false, wasm: true}
  });
  const modules = new Map(), functions = new Map(), workers = new Map(), timers = new Map();
  const events = [], history = [];
  let closed = false, next = 0, generation = 1, awaiting = false;
  // No supported bridges imply complete coverage. In particular, ordinary
  // Worker Memory/Module transport and CLI context construction are missing.
  const report = {coverage: 'unknown', fullSyncRequired: true, reason: 'ordinary CLI/Worker aliases not covered',
    nativeCopies: 0, delivered: 0, cancelled: 0, rejectedAliases: 0};
  const unknown = reason => {
    report.coverage = 'unknown'; report.fullSyncRequired = true;
    history.push({event: 'unknown', reason: String(reason), generation});
  };
  function resolve(specifier, parent) {
    if (!specifier.startsWith('.')) {
      if (Object.hasOwn(sources, specifier)) return specifier;
      throw Error('uncovered module ' + specifier);
    }
    const base = path.posix.normalize(path.posix.join(path.posix.dirname(parent), specifier));
    return [base, base + '.js', base + '.cjs', base + '.json'].find(n => Object.hasOwn(sources, n)) || base;
  }
  async function importModule(specifier, parent) {
    if (closed) throw Error('Host bridge retired');
    const name = resolve(String(specifier), parent);
    if (!Object.hasOwn(sources, name)) { unknown(name); throw Error('uncovered module ' + name); }
    if (!modules.has(name)) {
      // CJS bodies execute with realm-created require and exports. The async
      // import resolves to a same-context module, never a native require result.
      const exports = load(name);
      const names = ['default', ...Object.keys(exports).filter(n => n !== 'default')];
      const module = new vm.SyntheticModule(names, function () {
        this.setExport('default', exports);
        for (const n of names) if (n !== 'default') this.setExport(n, exports[n]);
      }, {context, identifier: name});
      modules.set(name, {module, ready: (async () => { await module.link(() => {}); await module.evaluate(); })()});
    }
    const row = modules.get(name); await row.ready;
    return row.module;
  }
  function script(source, filename = 'entry.js') {
    return new vm.Script(source, {filename, importModuleDynamically: specifier => importModule(specifier, filename)});
  }
  function load(name) {
    if (functions.has(name)) return functions.get(name);
    if (!Object.hasOwn(sources, name)) { unknown(name); throw Error('uncovered module ' + name); }
    // Installed functions/objects below are realm values. Their sole native
    // operation accepts and returns primitive JSON; no raw views cross it.
    const source = name.endsWith('.json') ? 'module.exports=' + sources[name] : sources[name];
    const fn = script('(function(require,module,exports,__filename,__dirname){\n' + source + '\n})', name)
      .runInContext(context, {timeout: timeoutMs});
    context.__body = fn;
    context.__name = name;
    const exports = vm.runInContext('__loadBody(__name,__body)', context, {timeout: timeoutMs});
    functions.set(name, exports);
    return exports;
  }
  function operation(op, args) {
    if (closed) throw Error('Host bridge retired');
    if (op === 'load') {
      const name = resolve(args[0], args[1]);
      load(name); return name;
    }
    if (op === 'clock') return args[0] === 'origin' ? performance.timeOrigin : performance.now();
    if (op === 'decode') {
      const [encoding, options, bytes, decodeOptions] = args;
      // JSON parsing creates an independent native allocation, even for an
      // offset DataView over guest memory. Native code never receives the view.
      const copy = Uint8Array.from(bytes); report.nativeCopies++;
      return new TextDecoder(encoding, options).decode(copy, decodeOptions);
    }
    if (op === 'timer') {
      const [callback, delay] = args, id = ++next, born = generation;
      timers.set(id, setTimeout(() => {
        timers.delete(id);
        if (!closed && generation === born) events.push({type: 'timer', callback, id, generation: born});
      }, Math.max(0, Math.min(2147483647, Number(delay) || 0))));
      return id;
    }
    if (op === 'cancel') {
      const [id] = args; clearTimeout(timers.get(id)); timers.delete(id);
      for (let i = events.length - 1; i >= 0; i--) if (events[i].type === 'timer' && events[i].id === id) events.splice(i, 1);
      report.cancelled++; return null;
    }
    if (op === 'worker') {
      // Creation alone is not writer registration. This physical owner must
      // exit and be separately joined even when the init transport refuses.
      unknown('ordinary Worker bootstrap has no from-birth mapping authority');
      const id = ++next, worker = new Worker(args[0]), row = {id, worker, exit: null, joined: false};
      workers.set(id, row);
      row.exitPromise = new Promise(resolve => worker.once('exit', code => {
        row.exit = code; history.push({event: 'exit', id, code});
        if (!closed) events.push({type: 'worker', id, event: 'exit', value: code, generation}); resolve(code);
      }));
      worker.on('error', error => { if (!closed) events.push({type: 'worker', id, event: 'error', value: String(error.message), generation}); });
      worker.on('message', value => {
        if (closed) return;
        // Incoming structured objects are copied into JSON and reconstructed
        // in the realm. Buffers/Memory are not a supported transport contract.
        try { events.push({type: 'worker', id, event: 'message', value: JSON.parse(JSON.stringify(value)), generation}); }
        catch (_) { unknown('unsupported Worker reply'); }
      });
      history.push({event: 'created', id, threadId: worker.threadId});
      return {id, threadId: worker.threadId};
    }
    if (op === 'post') {
      const [id, message] = args;
      workers.get(id).worker.postMessage(message); return null;
    }
    if (op === 'reject-alias') {
      report.rejectedAliases++; unknown('raw Worker buffer/view/Memory/Module transport refused');
      throw Error('uncovered raw Worker buffer/view/Memory/Module transport');
    }
    throw Error('uncovered native operation ' + op);
  }
  const wire = text => {
    try { const [op, args] = JSON.parse(text); return JSON.stringify({ok: true, value: operation(op, args)}); }
    catch (error) { unknown(error.message); return JSON.stringify({ok: false, error: String(error.message)}); }
  };
  Object.setPrototypeOf(wire, null);
  Object.defineProperty(context, '__wire', {value: wire});
  vm.runInContext(`
    const memory=new WebAssembly.Memory({initial:${pages},maximum:${pages},shared:true});
    const buffer=memory.buffer, bytes=new Uint8Array(buffer);
    const __cache=Object.create(null),__callbacks=new Map(),__workerListeners=new Map();let __cb=0;
    function __rpc(op,...args){const r=JSON.parse(__wire(JSON.stringify([op,args])));if(!r.ok)throw Error(r.error);return r.value;}
    function __loadBody(name,body){if(__cache[name])return __cache[name].exports;const m={exports:{}};__cache[name]=m;try{body(s=>{
      if(s==='worker_threads'||s==='node:worker_threads')return {Worker};
      const n=__rpc('load',s,name);return __cache[n].exports;
    },m,m.exports,name,name.slice(0,name.lastIndexOf('/')));return m.exports;}catch(e){delete __cache[name];throw e;}}
    function require(name){const n=__rpc('load',name,'entry.js');return __cache[n].exports;}
    class TextDecoder {
      constructor(encoding='utf-8',options={}){this.encoding=encoding;this.options=options;}
      decode(input=new Uint8Array(0),options={}){
        if(options.stream)throw Error('streaming decoder bridge not covered');
        const v=ArrayBuffer.isView(input)?new Uint8Array(input.buffer,input.byteOffset,input.byteLength):new Uint8Array(input);
        return __rpc('decode',this.encoding,this.options,Array.from(v),options);
      }
    }
    const process={versions:{node:'recording-bridge'}};
    const performance={timeOrigin:__rpc('clock','origin'),now:()=>__rpc('clock','now')};
    function setTimeout(fn,delay,...args){if(typeof fn!=='function')throw TypeError('callback required');const callback=++__cb;
      __callbacks.set(callback,{fn,args});const id=__rpc('timer',callback,delay);__callbacks.get(callback).id=id;return id;}
    function clearTimeout(id){__rpc('cancel',id);for(const [k,v]of __callbacks)if(v.id===id)__callbacks.delete(k);}
    function __rejectAlias(value,seen=new Set()){
      if(value===null||typeof value!=='object')return;
      if(value instanceof WebAssembly.Memory||value instanceof WebAssembly.Module||value instanceof ArrayBuffer||
        value instanceof SharedArrayBuffer||ArrayBuffer.isView(value)){__rpc('reject-alias');}
      if(seen.has(value))throw TypeError('cyclic Worker data unsupported');seen.add(value);
      for(const key of Object.keys(value))__rejectAlias(value[key],seen);seen.delete(value);
    }
    class Worker {
      constructor(url){const r=__rpc('worker',String(url));this.id=r.id;this.threadId=r.threadId;__workerListeners.set(this.id,new Map());}
      on(event,fn){const m=__workerListeners.get(this.id);if(!m.has(event))m.set(event,[]);m.get(event).push(fn);return this;}
      once(event,fn){const f=(...v)=>{this.off(event,f);fn(...v)};return this.on(event,f);}
      off(event,fn){const m=__workerListeners.get(this.id),v=m.get(event)||[];m.set(event,v.filter(x=>x!==fn));return this;}
      postMessage(value){__rejectAlias(value);__rpc('post',this.id,value);}
      terminate(){throw Error('join through recording boundary close');}
    }
    function __deliver(text){for(const e of JSON.parse(text)){
      if(e.type==='timer'){const v=__callbacks.get(e.callback);__callbacks.delete(e.callback);if(v)v.fn(...v.args);}
      else {const m=__workerListeners.get(e.id);for(const fn of [...(m?.get(e.event)||[])])fn(e.event==='error'?Error(e.value):e.value);}
    }}
    function __retire(){__callbacks.clear();__workerListeners.clear();}
    let __asyncResult=null,__asyncToken=0;
    function __awaitValue(value){const token=++__asyncToken;__asyncResult=null;Promise.resolve(value).then(value=>{
      if(token!==__asyncToken)return;
      if(value!==null&&!['undefined','string','number','boolean','bigint'].includes(typeof value))throw Error('raw/object async result refused');
      __asyncResult=JSON.stringify({ok:true,type:typeof value,value:typeof value==='bigint'?String(value):value});
    }).catch(error=>{if(token!==__asyncToken)return;__asyncResult=JSON.stringify({ok:false,error:typeof error==='object'&&typeof error?.message==='string'?error.message:'producer exception contained'});});}
  `, context, {timeout: timeoutMs});
  function run(source) {
    if (closed) throw Error('Host bridge retired');
    try {
      const value = script(source).runInContext(context, {timeout: timeoutMs});
      if (value !== null && !['undefined','string','number','boolean','bigint'].includes(typeof value))
        throw Error('raw/object result refused');
      return value;
    } catch (error) {
      // Do not return a thrown foreign buffer, callback, or native exception.
      const message = Object.getOwnPropertyDescriptor(error || {}, 'message')?.value;
      throw Error(typeof message === 'string' ? message : 'producer exception contained');
    }
  }
  function pump() {
    if (closed) return;
    context.__events = JSON.stringify(events.splice(0));
    run('__deliver(__events);null'); report.delivered++;
  }
  return {
    run,
    async runAsync(source) {
      if (awaiting) throw Error('overlapping async evaluations unsupported');
      awaiting = true;
      try {
      run('__awaitValue((' + source + '));null');
      const deadline = Date.now() + timeoutMs;
      for (;;) {
        pump(); const text = run('__asyncResult');
        if (text) { const result = JSON.parse(text); if (!result.ok) throw Error(result.error);
          return result.type === 'bigint' ? BigInt(result.value) : result.value; }
        if (Date.now() >= deadline) { unknown('async module/callback deadline'); throw Error('async module/callback deadline'); }
        await new Promise(resolve => setTimeout(resolve, 1));
      }
      } finally { awaiting = false; }
    },
    pump,
    report() { return {...report, generation, closed, timers: timers.size, queued: events.length,
      workers: [...workers.values()].map(({id, exit, joined}) => ({id, exit, joined})), history: history.slice()}; },
    async close() {
      if (closed) return;
      closed = true; generation++;
      for (const timer of timers.values()) clearTimeout(timer); timers.clear(); events.length = 0;
      vm.runInContext('__retire()', context, {timeout: timeoutMs});
      for (const row of workers.values()) {
        if (row.exit === null) await row.worker.terminate();
        await row.exitPromise; row.joined = true; history.push({event: 'awaited-join', id: row.id, code: row.exit});
      }
    }
  };
}
module.exports = {create};
