// wasm-sigs.js -- read a module's import/export function signatures from bytes.
//
//   tl;dr
//   +-----------------+      +-------------------------------------------+
//   | wasm bytes      | ---> | { imports: [{module,name,params,results}] |
//   | (Uint8Array)    |      |   exports: [{name,kind,params,results}] } |
//   +-----------------+      +-------------------------------------------+
//   Value types are the raw wasm codes: 0x7f i32, 0x7e i64, 0x7d f32,
//   0x7c f64, 0x7b v128. Only what the replay log needs; no code section.
//
// Plain ES5-ish, no require: the same file is loaded by node (module.exports)
// and pasted into d8 / sm / jsc shell bundles (global WasmSigs).
var WasmSigs = (function () {
  function parse(bytes) {
    var p = 8;
    function u32() {
      var r = 0, s = 0, b;
      do { b = bytes[p++]; r += (b & 0x7f) * Math.pow(2, s); s += 7; } while (b & 0x80);
      return r >>> 0;
    }
    function name() {
      var n = u32(), s = '';
      for (var i = 0; i < n; i++) s += String.fromCharCode(bytes[p + i]);
      p += n;
      // names here are ASCII; decode UTF-8 properly only if needed
      return s;
    }
    function limits() { var f = bytes[p++]; u32(); if (f & 1) u32(); }
    var types = [], imports = [], funcTypes = [], exports = [], globals = [], sections = [];
    var importFuncCount = 0, importGlobalCount = 0;
    while (p < bytes.length) {
      var secStart = p;
      var id = bytes[p++], size = u32(), end = p + size;
      sections.push({ id: id, start: secStart, bodyStart: p, end: end });
      if (id === 1) {
        var n = u32();
        for (var i = 0; i < n; i++) {
          var form = bytes[p++];
          if (form !== 0x60) throw new Error('wasm-sigs: unsupported type form 0x' + form.toString(16));
          var np = u32(), params = [];
          for (var j = 0; j < np; j++) params.push(bytes[p++]);
          var nr = u32(), results = [];
          for (j = 0; j < nr; j++) results.push(bytes[p++]);
          types.push({ params: params, results: results });
        }
      } else if (id === 2) {
        var n2 = u32();
        for (var k = 0; k < n2; k++) {
          var mod = name(), nm = name(), kind = bytes[p++];
          if (kind === 0) {
            var t = types[u32()];
            imports.push({ module: mod, name: nm, kind: 'func', params: t.params, results: t.results });
            importFuncCount++;
          } else if (kind === 1) { p++; limits(); imports.push({ module: mod, name: nm, kind: 'table' }); }
          else if (kind === 2) { var mflags = bytes[p]; limits(); imports.push({ module: mod, name: nm, kind: 'memory', shared: (mflags & 2) !== 0 }); }
          else if (kind === 3) { p += 2; importGlobalCount++; imports.push({ module: mod, name: nm, kind: 'global' }); }
          else throw new Error('wasm-sigs: import kind ' + kind);
        }
      } else if (id === 3) {
        var n3 = u32();
        for (var f = 0; f < n3; f++) funcTypes.push(u32());
      } else if (id === 6) {
        var n6 = u32();
        for (var g = 0; g < n6; g++) {
          var gt = bytes[p++], gm = bytes[p++], i0 = p;
          // constant expression: skip to its `end` (0x0b), honouring immediates
          for (;;) {
            var op = bytes[p++];
            if (op === 0x0b) break;
            if (op === 0x41 || op === 0x42 || op === 0x23 || op === 0xd2) u32(); // i32/i64.const (LEB), global.get, ref.func
            else if (op === 0x43) p += 4;
            else if (op === 0x44) p += 8;
            else if (op === 0xd0) p++;
            else if (op === 0xfd) { u32(); p += 16; }
            else throw new Error('wasm-sigs: unsupported init op 0x' + op.toString(16));
          }
          // init: the constant expression's bytes, as a hex string, so two
          // builds can be compared global for global (a moved region base
          // shows up here)
          var ih = '';
          for (var ib = i0; ib < p; ib++) ih += (bytes[ib] < 16 ? '0' : '') + bytes[ib].toString(16);
          globals.push({ type: gt, mutable: gm === 1, index: importGlobalCount + g, init: ih });
        }
      } else if (id === 7) {
        var n7 = u32();
        for (var e = 0; e < n7; e++) {
          var en = name(), ek = bytes[p++], idx = u32();
          var rec = { name: en, kind: ['func', 'table', 'memory', 'global'][ek], index: idx };
          exports.push(rec);
        }
      }
      p = end;
    }
    var funcImports = imports.filter(function (x) { return x.kind === 'func'; });
    exports.forEach(function (x) {
      if (x.kind !== 'func') return;
      var t = x.index < importFuncCount ? funcImports[x.index]
        : types[funcTypes[x.index - importFuncCount]];
      x.params = t.params; x.results = t.results;
    });
    return { imports: imports, funcImports: funcImports, exports: exports, types: types,
      globals: globals, sections: sections };
  }
  // Words one value of type `t` takes in the log.
  function words(t) { return t === 0x7e || t === 0x7c ? 2 : t === 0x7b ? 4 : 1; }
  return { parse: parse, words: words };
})();
if (typeof module !== 'undefined') module.exports = WasmSigs;
