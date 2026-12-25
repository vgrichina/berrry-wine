(function() {
'use strict';
// snapshot/codec.js -- one graph codec for every host snapshot part.
//
//   tl;dr
//   encode(value, opts) -> { json, blobs }   plain JSON + Uint8Array blobs
//   decode(json, blobs, opts) -> value        same graph, same identities
//   assignInPlace(target, saved)              restore a live state object
//                                             without replacing containers
//   digest(value, opts) -> hex                canonical hash (VERIFY)
//
//   Handles: primitives incl. -0/NaN/Inf/undefined/BigInt, Array, plain
//   objects, Map, Set, Date, ArrayBuffer, typed arrays/DataView (shared
//   buffers keep identity), views over the wasm memory (saved as offsets, not
//   bytes), class instances whose constructor is listed in opts.classes,
//   shared references and cycles. opts.replace(v, path) may turn an object
//   into a JSON token ({$x}), rebuilt on decode by opts.revive(token). A function, or any object of an unlisted
//   class, is an ERROR naming its path: state a part cannot express must be
//   refused or skipped explicitly (opts.skip), never silently dropped.
//
// Not v8.serialize: the browser (stage D) must read the same file.

// Revived tokens belong to the live host, not to the decoded data graph.
// Keep this provenance off the serialized objects; a caller may restore a
// decoded subtree as well as the root. Both collections hold objects weakly.
const decodedOpaque = new WeakMap();
const TYPED = {
  Int8Array, Uint8Array, Uint8ClampedArray, Int16Array, Uint16Array,
  Int32Array, Uint32Array, Float32Array, Float64Array, BigInt64Array, BigUint64Array,
};

function isPlainProto(p) { return p === Object.prototype || p === null; }

// A token is written as JSON text and revived from it, so it may hold only
// JSON values.
function plainToken(t, path) {
  if (t === null || typeof t !== 'object') {
    if (typeof t === 'number' && !Number.isFinite(t)) throw new Error(`snapshot codec: non-finite number in a token at ${path}`);
    if (typeof t === 'function' || typeof t === 'bigint' || typeof t === 'undefined')
      throw new Error(`snapshot codec: ${typeof t} in a token at ${path}`);
    return;
  }
  const p = Object.getPrototypeOf(t);
  if (!Array.isArray(t) && !isPlainProto(p)) throw new Error(`snapshot codec: ${p && p.constructor && p.constructor.name} in a token at ${path}`);
  for (const k of Object.keys(t)) if (t[k] !== undefined) plainToken(t[k], path);
}

function encode(root, opts = {}) {
  const classes = opts.classes || {};
  const classNames = new Map(Object.entries(classes).map(([k, v]) => [v, k]));
  const memBuf = opts.memory ? (opts.memory.buffer || opts.memory) : null;
  const skip = opts.skip || null;
  const replace = opts.replace || null;
  const ids = new Map();
  const blobs = [];
  let nextId = 0;
  const enc = (v, path) => {
    switch (typeof v) {
      case 'undefined': return { $u: 1 };
      case 'boolean': case 'string': return v;
      case 'number':
        if (Number.isNaN(v)) return { $n: 'NaN' };
        if (v === Infinity) return { $n: 'Inf' };
        if (v === -Infinity) return { $n: '-Inf' };
        if (Object.is(v, -0)) return { $n: '-0' };
        return v;
      case 'bigint': return { $b: v.toString() };
      case 'function': throw new Error(`snapshot codec: function at ${path}`);
      case 'symbol': throw new Error(`snapshot codec: symbol at ${path}`);
    }
    if (v === null) return null;
    if (replace) {
      const t = replace(v, path);
      if (t !== undefined) { plainToken(t, path); return { $x: t }; }
    }
    if (ids.has(v)) return { $r: ids.get(v) };
    if (v instanceof ArrayBuffer || (typeof SharedArrayBuffer !== 'undefined' && v instanceof SharedArrayBuffer)) {
      if (memBuf && v === memBuf) return { $mem: 1 };
      const id = nextId++; ids.set(v, id);
      blobs.push(new Uint8Array(v).slice());
      return { $id: id, $ab: blobs.length - 1, sh: v instanceof ArrayBuffer ? 0 : 1 };
    }
    if (ArrayBuffer.isView(v)) {
      const type = v instanceof DataView ? 'DataView' : v.constructor.name;
      if (type !== 'DataView' && !TYPED[type]) throw new Error(`snapshot codec: view ${type} at ${path}`);
      const id = nextId++; ids.set(v, id);
      const len = type === 'DataView' ? v.byteLength : v.length;
      return { $id: id, $v: type, buf: enc(v.buffer, path + '.buffer'), off: v.byteOffset, len };
    }
    const id = nextId++;
    ids.set(v, id);
    if (Array.isArray(v)) return { $id: id, $a: Array.from(v, (x, i) => enc(x, `${path}[${i}]`)) };
    if (v instanceof Map) {
      const out = [];
      let i = 0;
      for (const [k, x] of v) { out.push([enc(k, `${path}<key${i}>`), enc(x, `${path}<${String(k)}>`)]); i++; }
      return { $id: id, $m: out };
    }
    if (v instanceof Set) return { $id: id, $s: [...v].map((x, i) => enc(x, `${path}{${i}}`)) };
    if (v instanceof Date) return { $id: id, $d: v.getTime() };
    const proto = Object.getPrototypeOf(v);
    let cls = null;
    if (!isPlainProto(proto)) {
      cls = classNames.get(proto.constructor);
      if (!cls) throw new Error(`snapshot codec: unlisted class ${proto.constructor && proto.constructor.name} at ${path}`);
    }
    const o = {};
    for (const k of Object.keys(v)) {
      const x = v[k];
      if (skip && skip(k, x, path, v)) continue;
      o[k] = enc(x, `${path}.${k}`);
    }
    return cls ? { $id: id, $c: cls, $o: o } : { $id: id, $o: o };
  };
  return { json: enc(root, opts.path || '$'), blobs };
}

function decode(json, blobs, opts = {}) {
  const classes = opts.classes || {};
  const memBuf = opts.memory ? (opts.memory.buffer || opts.memory) : null;
  const byId = new Map();
  let opaque = null;
  const dec = j => {
    if (j === null || typeof j !== 'object') return j;
    if ('$u' in j) return undefined;
    if ('$n' in j) return { NaN: NaN, Inf: Infinity, '-Inf': -Infinity, '-0': -0 }[j.$n];
    if ('$b' in j) return BigInt(j.$b);
    if ('$r' in j) {
      if (!byId.has(j.$r)) throw new Error(`snapshot codec: forward ref ${j.$r}`);
      return byId.get(j.$r);
    }
    if ('$x' in j) {
      if (!opts.revive) throw new Error('snapshot codec: token without opts.revive');
      const value = opts.revive(j.$x);
      if (value !== null && typeof value === 'object') (opaque ||= new WeakSet()).add(value);
      return value;
    }
    if ('$mem' in j) {
      if (!memBuf) throw new Error('snapshot codec: memory view without opts.memory');
      return memBuf;
    }
    const id = j.$id;
    let v;
    if ('$ab' in j) {
      const src = blobs[j.$ab];
      v = j.sh ? new SharedArrayBuffer(src.length) : new ArrayBuffer(src.length);
      new Uint8Array(v).set(src);
      byId.set(id, v);
      return v;
    }
    if ('$v' in j) {
      const buf = dec(j.buf);
      v = j.$v === 'DataView' ? new DataView(buf, j.off, j.len) : new TYPED[j.$v](buf, j.off, j.len);
      byId.set(id, v);
      return v;
    }
    if ('$a' in j) { v = []; byId.set(id, v); for (const x of j.$a) v.push(dec(x)); return v; }
    if ('$m' in j) { v = new Map(); byId.set(id, v); for (const [k, x] of j.$m) v.set(dec(k), dec(x)); return v; }
    if ('$s' in j) { v = new Set(); byId.set(id, v); for (const x of j.$s) v.add(dec(x)); return v; }
    if ('$d' in j) { v = new Date(j.$d); byId.set(id, v); return v; }
    if ('$o' in j) {
      if (j.$c) {
        const C = classes[j.$c];
        if (!C) throw new Error(`snapshot codec: unknown class ${j.$c}`);
        v = Object.create(C.prototype);
      } else v = {};
      byId.set(id, v);
      for (const k of Object.keys(j.$o)) v[k] = dec(j.$o[k]);
      return v;
    }
    throw new Error('snapshot codec: bad node ' + JSON.stringify(j).slice(0, 80));
  };
  const root = dec(json);
  if (opaque) for (const node of byId.values()) decodedOpaque.set(node, opaque);
  return root;
}

// Restore `saved` (a decoded plain object / class instance) into the live
// object `target`, keeping the identity of target's top-level containers so
// closures that captured them still see the restored contents. Keys the live
// object has and the saved one lacks are deleted (a save is complete).
function assignInPlace(target, saved, keys = null) {
  if (target === saved) return target;
  const opaque = decodedOpaque.get(saved);
  const names = keys || Object.keys(saved);
  // Plan every retained identity before walking any edges. A saved alias can
  // only have one destination, and distinct saved nodes must stay distinct even
  // if boot happened to alias their live containers.
  const destinations = new Map([[saved, target]]);
  const claimed = new Set([target]);
  const buffer = v => v instanceof ArrayBuffer ||
    (typeof SharedArrayBuffer !== 'undefined' && v instanceof SharedArrayBuffer);
  const retain = (source, live) => {
    if (opaque?.has(source) || destinations.has(source) || claimed.has(live)) return;
    const container = (source instanceof Map && live instanceof Map) ||
      (source instanceof Set && live instanceof Set) ||
      (Array.isArray(source) && Array.isArray(live));
    const view = ArrayBuffer.isView(source) && ArrayBuffer.isView(live) &&
      source.constructor === live.constructor && source.byteLength === live.byteLength &&
      source.byteOffset === live.byteOffset && source.buffer.byteLength === live.buffer.byteLength &&
      source.buffer.constructor === live.buffer.constructor;
    if (!container && !view) return;
    if (view) {
      if (destinations.has(source.buffer) ? destinations.get(source.buffer) !== live.buffer
        : claimed.has(live.buffer)) return;
      destinations.set(source.buffer, live.buffer);
      claimed.add(live.buffer);
    }
    destinations.set(source, live);
    claimed.add(live);
  };
  if (!(saved instanceof Map) && !(saved instanceof Set) && !Array.isArray(saved))
    for (const k of names) retain(saved[k], target[k]);
  if (ArrayBuffer.isView(saved) && ArrayBuffer.isView(target) &&
      saved.buffer.byteLength === target.buffer.byteLength) {
    destinations.set(saved.buffer, target.buffer);
    claimed.add(target.buffer);
  }

  const visited = new Map();
  const restore = source => {
    if (source === null || typeof source !== 'object') return source;
    if (source !== saved && opaque?.has(source)) return source;
    if (visited.has(source)) return visited.get(source);
    let out = destinations.get(source) || source;
    if (ArrayBuffer.isView(source)) {
      const backing = restore(source.buffer);
      if (out === source && backing !== source.buffer) out = source instanceof DataView
        ? new DataView(backing, source.byteOffset, source.byteLength)
        : new source.constructor(backing, source.byteOffset, source.length);
      visited.set(source, out);
      return out;
    }
    visited.set(source, out);
    if (buffer(source)) {
      if (out !== source) new Uint8Array(out).set(new Uint8Array(source));
    } else if (source instanceof Map) {
      const before = [...source];
      const entries = before.map(([k, v]) => [restore(k), restore(v)]);
      if (out !== source || entries.some(([k, v], i) => k !== before[i][0] || v !== before[i][1])) {
        out.clear();
        for (const [k, v] of entries) out.set(k, v);
      }
    } else if (source instanceof Set) {
      const before = [...source], entries = before.map(restore);
      if (out !== source || entries.some((v, i) => v !== before[i])) {
        out.clear();
        for (const v of entries) out.add(v);
      }
    } else if (Array.isArray(source)) {
      const entries = source.map(restore);
      out.length = source.length;
      for (let i = 0; i < entries.length; i++) {
        if (i in entries) out[i] = entries[i];
        else delete out[i];
      }
    } else if (!(source instanceof Date)) {
      const fields = source === saved ? names : Object.keys(source);
      if (source === saved && !keys) {
        for (const k of Object.keys(out)) if (!(k in source)) {
          const d = Object.getOwnPropertyDescriptor(out, k);
          if (d && d.configurable && !d.get) delete out[k];
        }
      }
      for (const k of fields) {
        const value = restore(source[k]);
        if (!Object.prototype.hasOwnProperty.call(out, k) || out[k] !== value) out[k] = value;
      }
    }
    return out;
  };
  return restore(saved);
}

// FNV-1a 64 (as two 32-bit lanes) over the canonical JSON + blob bytes.
function hashBytes(h, bytes) {
  let [a, b] = h;
  for (let i = 0; i < bytes.length; i++) {
    a = Math.imul(a ^ bytes[i], 0x01000193);
    b = Math.imul(b ^ bytes[i] ^ (a >>> 24), 0x01000193);
  }
  return [a, b];
}
// Object keys sorted: key order is insertion history, not state. Arrays,
// and Map/Set entries (encoded as arrays), keep their order.
const sortedKeys = (k, v) => v && typeof v === 'object' && !Array.isArray(v)
  ? Object.fromEntries(Object.keys(v).sort().map(n => [n, v[n]])) : v;
function digestEncoded({ json, blobs }) {
  let h = [0x811c9dc5 | 0, 0x2545f491 | 0];
  h = hashBytes(h, new TextEncoder().encode(JSON.stringify(json, sortedKeys)));
  for (const b of blobs) h = hashBytes(h, b);
  return (h[0] >>> 0).toString(16).padStart(8, '0') + (h[1] >>> 0).toString(16).padStart(8, '0');
}
function digest(value, opts) { return digestEncoded(encode(value, opts)); }

if (typeof module !== 'undefined' && module.exports) module.exports = { encode, decode, assignInPlace, digest, digestEncoded, TYPED };
else self.SnapshotCodec = { encode, decode, assignInPlace, digest, digestEncoded, TYPED };

})();
