'use strict';
// Optional independent consumer policy. Authority never comes from JSON.
// This object binds a live effect analysis to the exact bytes it compiles.
// Observation/custody and the one-call interval belong to the observer.
function create(WA, effects) {
  const modules = new WeakMap();
  function compile(input) {
    if (!(input instanceof Uint8Array) && !(input instanceof ArrayBuffer))
      throw TypeError('exact loaded module bytes required');
    const source = input instanceof Uint8Array ? input : new Uint8Array(input);
    if (typeof SharedArrayBuffer !== 'undefined' && source.buffer instanceof SharedArrayBuffer)
      throw TypeError('shared module bytes refused');
    const bytes = new Uint8Array(source); // never compile a mutable caller alias
    const report = effects.analyze(bytes);
    const module = new WA.Module(bytes);
    modules.set(module, {report, decisions: new Map()});
    return module;
  }
  function eligible(module, name, args) {
    const binding = modules.get(module);
    // Native Wasm coercion of objects can run arbitrary host/reentrant writes.
    if (!binding || args.some(v => typeof v !== 'number' && typeof v !== 'bigint')) return false;
    // The report is immutable and belongs to these privately copied compile
    // bytes. Cache only the static decision, including refusals. Never cache
    // arguments, observed memory/globals, custody or a call's return digest.
    if (!binding.decisions.has(name)) binding.decisions.set(name,
      !!effects.readonlyExportProof(binding.report, name, binding.report.module.sha256));
    return binding.decisions.get(name);
  }
  return Object.freeze({compile, eligible});
}

// A narrow Buffer adapter for the unchanged published Node analyzer/ABI
// decoder, serialized into actual native shells. No deserialized effect rows.
// Validated Wasm names are UTF-8; decoding failure refuses the analysis.
function nativeBuffer() {
  function from(input, offset, length) {
    const b = input instanceof ArrayBuffer ? new Uint8Array(input, offset || 0, length) : new Uint8Array(input);
    b.readUInt32LE = at => new DataView(b.buffer, b.byteOffset, b.byteLength).getUint32(at, true);
    b.toString = encoding => {
      if (encoding === 'hex') return Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
      if (encoding === 'utf8') return decodeURIComponent(Array.from(b, x => '%' + x.toString(16).padStart(2, '0')).join(''));
      throw Error('unsupported proof encoding');
    };
    return b;
  }
  return {from, isBuffer: () => false};
}
function nativeLibrarySource(hashSource) {
  const fs = require('node:fs');
  const decoder = fs.readFileSync(require.resolve('./wasm-abi-diff.js'), 'utf8').replace(/^#![^\n]*\n/, '');
  const analyzer = fs.readFileSync(require.resolve('./wasm-export-memory-effects.cjs'), 'utf8');
  return `(function(WebAssembly){
    var Buffer=(${nativeBuffer.toString()})();
    var digest=(${hashSource});
    var decoder=(function(){var module={exports:{}};var require=function(n){if(n==='fs')return {};throw Error('proof dependency '+n);};
      ${decoder}\n;return module.exports;})();
    var effects=(function(){var module={exports:{}};var require=function(n){
      if(n==='./wasm-abi-diff.js')return decoder;
      if(n==='node:crypto')return {createHash:function(algorithm){if(algorithm!=='sha256')throw Error('proof hash');var bytes;return {update:function(b){bytes=new Uint8Array(b);return this;},digest:function(format){if(format!=='hex')throw Error('proof digest');return digest(bytes);}};}};
      throw Error('proof dependency '+n);};
      ${analyzer}\n;return module.exports;})();
    var create=(${create.toString()});
    return {create:function(WA){return create(WA,effects);},effects:effects};
  })(WebAssembly)`;
}
module.exports = { create: WA => create(WA, require('./wasm-export-memory-effects.cjs')), nativeLibrarySource };
