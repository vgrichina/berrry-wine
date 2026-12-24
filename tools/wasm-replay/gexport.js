(function() {
'use strict';
const Buffer = typeof module !== 'undefined' && module.exports ? globalThis.Buffer : globalThis.SnapshotBytes;
// gexport.js -- copy a wasm module with every mutable global exported.
//
//   tl;dr
//   node tools/wasm-replay/gexport.js IN.wasm OUT.wasm
//     export section += { "__wrg<N>" -> global N } for each mutable global N
//     every other byte (code, data, custom sections) is copied unchanged
//
// Why: a replay that starts mid-run (a WARP log with a SNAP event) has to put
// the instance's mutable globals back the way they were, and a module only
// lets a host read/write globals it exports. Exporting a global changes no
// code; it is the same module to every engine's compiler. Both the recording
// run (run.js --wasm=OUT) and every replay engine load OUT.

const WasmSigs = (typeof require === 'function' ? require('./wasm-sigs.js') : globalThis.WasmSigs);

const PREFIX = '__wrg';

function uleb(n) {
  const out = [];
  do { let b = n & 0x7f; n >>>= 7; if (n) b |= 0x80; out.push(b); } while (n);
  return out;
}

function gexport(bytes) {
  const m = WasmSigs.parse(bytes);
  const sec = m.sections.find(s => s.id === 7);
  if (!sec) throw new Error('gexport: no export section');
  if (m.exports.some(e => e.name.startsWith(PREFIX))) throw new Error('gexport: already rewritten');
  // existing export bodies, minus the leading count
  let p = sec.bodyStart, count = 0, shift = 0, b;
  do { b = bytes[p++]; count |= (b & 0x7f) << shift; shift += 7; } while (b & 0x80);
  const oldEntries = bytes.subarray(p, sec.end);
  const extra = [];
  let added = 0;
  for (const g of m.globals) {
    if (!g.mutable) continue;
    const name = Buffer.from(PREFIX + g.index);
    extra.push(...uleb(name.length), ...name, 0x03, ...uleb(g.index));
    added++;
  }
  const body = Buffer.concat([Buffer.from(uleb(count + added)), Buffer.from(oldEntries), Buffer.from(extra)]);
  const head = Buffer.from([7, ...uleb(body.length)]);
  return {
    bytes: Buffer.concat([Buffer.from(bytes.subarray(0, sec.start)), head, body, Buffer.from(bytes.subarray(sec.end))]),
    added,
  };
}

if (typeof module !== 'undefined' && module.exports) module.exports = { gexport, PREFIX };
else globalThis.SnapshotGexport = { gexport, PREFIX };

if (typeof require === 'function' && require.main === module) {
  const fs = require('fs');
  const [inp, out] = process.argv.slice(2);
  if (!inp || !out) { console.error('usage: gexport.js IN.wasm OUT.wasm'); process.exit(2); }
  const r = gexport(fs.readFileSync(inp));
  new WebAssembly.Module(r.bytes); // validate before writing
  fs.writeFileSync(out, r.bytes);
  console.log(`gexport: ${out}: +${r.added} global exports, ${r.bytes.length} bytes`);
}

})();
