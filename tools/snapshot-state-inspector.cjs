'use strict';
// File-only canonical WASNAP inspection. No instantiation or guest execution.
// A recovery caller supplies the exact retained production readers; defaults
// are this checkout. Decode live-resource tokens only with caller-owned opts.
const crypto = require('node:crypto');
const check = (v, m) => { if (!v) throw Error('snapshot inspection: ' + m); };
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
function createInspector({format = require('../lib/snapshot/format.js'),
  wasm = require('../lib/snapshot/wasm-state.js'),
  codec = require('../lib/snapshot/codec.js')} = {}) {
  function memory(data) {
    const pageBytes = wasm.PAGE;
    check(Number.isSafeInteger(pageBytes) && pageBytes > 0, 'production page size');
    check(data.length >= 8, 'memory header');
    const pages = data.readUInt32LE(0), nonzeroPages = data.readUInt32LE(4);
    const bitmapBytes = Math.ceil(pages / 8), start = 8 + bitmapBytes;
    check(pages > 0 && nonzeroPages <= pages &&
      start + nonzeroPages * pageBytes === data.length, 'memory payload length');
    const bitmap = data.subarray(8, start);
    check(!(pages % 8) || !(bitmap.at(-1) & (255 << (pages % 8))), 'memory bitmap padding');
    const h = crypto.createHash('sha256'), zero = Buffer.alloc(pageBytes);
    let at = start, count = 0;
    for (let i = 0; i < pages; i++) {
      if (bitmap[i >> 3] & (1 << (i & 7))) {
        check(at + pageBytes <= data.length, 'memory page bounds');
        h.update(data.subarray(at, at + pageBytes)); at += pageBytes; count++;
      } else h.update(zero);
    }
    check(count === nonzeroPages && at === data.length, 'memory bitmap count');
    return {bytes: pages * pageBytes, pages, nonzeroPages, zeroPages: pages - count,
      pageBytes, zeroPagesIncluded: true, sha256: h.digest('hex')};
  }
  function inspect(file, source) {
    check(Buffer.isBuffer(source) || source instanceof Uint8Array, 'source module bytes required');
    const chunks = format.readSnapshot(file), singles = new Map(), hosts = new Map();
    for (const c of chunks) {
      if (['META', 'MEMM', 'GLOB', 'DIGS'].includes(c.tag)) {
        check(c.id === '' && !singles.has(c.tag), 'duplicate or identified ' + c.tag);
        singles.set(c.tag, c);
      } else {
        // Parallel workers and child trees need their own inspectors. Refuse
        // these explicitly rather than claiming their states were inspected.
        check(c.tag === 'HOST', 'unsupported chunk ' + c.tag);
        check(c.id.length > 0 && !hosts.has(c.id), 'duplicate or empty HOST identifier');
        const z = c.data.indexOf(0); check(z > 0, 'HOST version header ' + c.id);
        const header = JSON.parse(c.data.subarray(0, z));
        check(header && Object.keys(header).join(',') === 'v' &&
          Number.isSafeInteger(header.v) && header.v > 0, 'HOST version ' + c.id);
        hosts.set(c.id, {id: c.id, version: header.v, ...format.decodeHost(c.data.subarray(z + 1))});
      }
    }
    for (const tag of ['META', 'MEMM', 'GLOB', 'DIGS']) check(singles.has(tag), 'missing ' + tag);
    const meta = JSON.parse(singles.get('META').data);
    check(meta.format === format.FORMAT_VERSION && meta.moduleSha === sha(source) && meta.gexport === 1,
      'module/format identity');
    check(!meta.tree && !meta.workers, 'tree/worker state unsupported');
    check(Number.isSafeInteger(meta.batch) && meta.batch >= 0, 'batch');
    check(Array.isArray(meta.parts) && meta.parts.length === hosts.size &&
      new Set(meta.parts).size === hosts.size && meta.parts.every(id => hosts.has(id)), 'HOST part set');
    const hostSchema = meta.parts.map(id => ({id, version: hosts.get(id).version}));
    check(codec.digest(hostSchema.map(p => [p.id, p.version])) === meta.schema, 'HOST schema digest');
    const digests = JSON.parse(singles.get('DIGS').data);
    check(digests && Object.keys(digests).length === hosts.size &&
      meta.parts.every(id => Object.hasOwn(digests, id) && typeof digests[id] === 'string'), 'HOST digest set');
    const globals = JSON.parse(singles.get('GLOB').data), layout = wasm.mutableGlobals(source);
    check(Array.isArray(meta.instances) && meta.instances.length > 0 && meta.instances.every(i =>
      i && typeof i.kind === 'string' && Number.isSafeInteger(i.tid)), 'instance descriptors');
    // TIDs may be reused by retired cooperative instances. Array ordinal is
    // their identity, as in production saveGlobals/restoreGlobals.
    check(Array.isArray(globals) && globals.length === meta.instances.length && globals.every(row =>
      Array.isArray(row) && row.length === layout.length), 'instance/global matrix');
    globals.forEach(row => row.forEach((v, i) => {
      const type = layout[i].type;
      check(type === 0x7f ? Number.isInteger(v) && v >= -2147483648 && v <= 2147483647 :
        type === 0x7e ? typeof v === 'string' && /^-?(0|[1-9][0-9]*)$/.test(v) &&
          BigInt(v) >= -(1n << 63n) && BigInt(v) < (1n << 63n) :
        [0x7d, 0x7c].includes(type) && (typeof v === 'number' || ['NaN', '-0'].includes(v)), 'global value');
    }));
    return {meta, chunks: chunks.length, memory: memory(singles.get('MEMM').data), globals, layout,
      hostSchema, digests,
      host(id, opts = {}) {
        check(hosts.has(id), 'missing HOST/' + id);
        const {json, blobs} = hosts.get(id);
        return codec.decode(json, blobs, opts);
      }};
  }
  return {inspect, memory};
}
module.exports = {createInspector};
