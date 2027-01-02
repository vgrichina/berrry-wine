(function() {
'use strict';
const Buffer = typeof module !== 'undefined' && module.exports ? globalThis.Buffer : globalThis.SnapshotBytes;
// Add access to actual cells without changing any declaration or executable
// section. In particular, an immutable export remains immutable; initializer
// expressions are never evaluated or projected into an observation.
const S = (typeof require === 'function' ? require('./wasm-sigs.js') : globalThis.WasmSigs);
const PREFIX = '__wro';
const uleb = n => {
  const out = [];
  do { let b = n & 127; n >>>= 7; if (n) b |= 128; out.push(b); } while (n);
  return out;
};

function observeGlobals(bytes) {
  const m = S.parse(bytes);
  if (m.imports.some(i => i.kind === 'global'))
    throw new Error('observe-globals: imported globals require an explicit census');
  const section = m.sections.find(s => s.id === 7);
  if (!section) throw new Error('observe-globals: no export section');
  const exported = new Set(m.exports.filter(e => e.kind === 'global').map(e => e.index));
  const names = new Set(m.exports.map(e => e.name)), extra = [];
  let added = 0;
  for (const g of m.globals) {
    if (exported.has(g.index)) continue;
    // JS cannot read SIMD globals. Refuse rather than claim full observation.
    if (![0x7f, 0x7e, 0x7d, 0x7c].includes(g.type))
      throw new Error('observe-globals: unsupported global type at ' + g.index);
    const name = PREFIX + g.index;
    if (names.has(name)) throw new Error('observe-globals: export name collision: ' + name);
    const encoded = Buffer.from(name);
    extra.push(Buffer.from([...uleb(encoded.length), ...encoded, 3, ...uleb(g.index)]));
    added++;
  }
  if (!added) return { bytes: Buffer.from(bytes), added };
  let entries = section.bodyStart;
  while (bytes[entries++] & 128) {} // preserve original entries byte for byte
  const body = Buffer.concat([Buffer.from(uleb(m.exports.length + added)),
    bytes.subarray(entries, section.end), ...extra]);
  return { bytes: Buffer.concat([bytes.subarray(0, section.start),
    Buffer.from([7, ...uleb(body.length)]), body, bytes.subarray(section.end)]), added };
}

if (typeof module !== 'undefined' && module.exports) module.exports = { observeGlobals, PREFIX };
else globalThis.SnapshotObserveGlobals = { observeGlobals, PREFIX };

})();
