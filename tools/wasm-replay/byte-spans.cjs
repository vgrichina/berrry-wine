'use strict';
// Storage only. Byte anchors select exact dictionary spans; every other byte
// remains a literal. This confers no guest range, writer or state authority.
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const check = (v, m) => { if (!v) throw Error('exact byte spans: ' + m); };
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const MAX_TARGET = 1024 * 1024;
const MAX_DICTIONARY = 600 * 1024 * 1024;
const dictionaries = new WeakMap();
function anchor(b, i) {
  const a=b.readUInt32LE(i), c=b.readUInt32LE(i+4), d=b.readUInt32LE(i+8), e=b.readUInt32LE(i+12);
  return (Math.imul(a ^ ((c << 7) | (c >>> 25)), 0x9e3779b1) ^ d ^ ((e << 13) | (e >>> 19))) >>> 0;
}
function pin(bytes) { return { bytes: bytes.length, sha256: sha(bytes) }; }
function matches(bytes, identity) {
  return identity && Number.isSafeInteger(identity.bytes) && identity.bytes === bytes.length &&
    /^[a-f0-9]{64}$/.test(identity.sha256) && sha(bytes) === identity.sha256;
}
function indexDictionary(bytes) {
  check(Buffer.isBuffer(bytes) && bytes.length > 0 && bytes.length <= MAX_DICTIONARY, 'dictionary bound');
  const index = new Map(), identity = pin(bytes), token = Object.freeze({ ...identity });
  for (let i=0; i+16<=bytes.length; i+=256) {
    const key=anchor(bytes,i); if (!index.has(key)) index.set(key,i);
  }
  dictionaries.set(token, { bytes, index, identity }); return token;
}
function encode(bytes, token) {
  check(Buffer.isBuffer(bytes) && bytes.length > 0 && bytes.length <= MAX_TARGET, 'target bound');
  const entry=dictionaries.get(token); check(entry, 'private dictionary index required');
  const { bytes:dict, index, identity }=entry; check(matches(dict,identity), 'dictionary drift');
  const spans=[], literals=[]; let emitted=0, at=0, literalBytes=0;
  function literal(end) {
    if (end===emitted) return;
    const b=bytes.subarray(emitted,end); spans.push([b.length,null]); literals.push(b); literalBytes+=b.length;
  }
  while (at+16<=bytes.length) {
    const where=index.get(anchor(bytes,at));
    if (where===undefined || !bytes.subarray(at,at+16).equals(dict.subarray(where,where+16))) { at+=4; continue; }
    let first=at, off=where;
    while (first>emitted && off>0 && bytes[first-1]===dict[off-1]) { first--; off--; }
    let end=at+16, to=where+16;
    while (end<bytes.length && to<dict.length && bytes[end]===dict[to]) { end++; to++; }
    if (end-first<32) { at+=4; continue; }
    literal(first); spans.push([end-first,off]); emitted=end; at=(end+3)&~3;
  }
  literal(bytes.length);
  const raw=Buffer.concat(literals,literalBytes), packed=zlib.gzipSync(raw,{level:9});
  const manifest={schema:1,kind:'exact-byte-spans',dictionary:{...identity},original:pin(bytes),
    literals:{...pin(raw),gzipBytes:packed.length,gzipSHA256:sha(packed)},spans};
  check(decode(manifest,packed,dict).equals(bytes), 'EVERY original byte recovery');
  check(matches(dict,identity), 'dictionary drift');
  return { manifest, packed };
}
function decode(manifest, packed, dict) {
  check(manifest?.schema===1 && manifest.kind==='exact-byte-spans', 'format');
  check(Buffer.isBuffer(dict) && dict.length>0 && dict.length<=MAX_DICTIONARY && matches(dict,manifest.dictionary), 'dictionary identity');
  const original=manifest.original, literal=manifest.literals;
  check(original && Number.isSafeInteger(original.bytes) && original.bytes>0 && original.bytes<=MAX_TARGET && /^[a-f0-9]{64}$/.test(original.sha256), 'original bound');
  check(literal && Number.isSafeInteger(literal.bytes) && literal.bytes>=0 && literal.bytes<=original.bytes && /^[a-f0-9]{64}$/.test(literal.sha256), 'literal bound');
  check(Buffer.isBuffer(packed) && packed.length<=MAX_TARGET+4096 && packed.length===literal.gzipBytes && sha(packed)===literal.gzipSHA256, 'packed literal identity');
  const raw=zlib.gunzipSync(packed,{maxOutputLength:Math.max(1,literal.bytes)});
  check(matches(raw,literal), 'literal identity');
  check(Array.isArray(manifest.spans) && manifest.spans.length>0 && manifest.spans.length<=2*Math.ceil(MAX_TARGET/32)+1, 'span count');
  const out=Buffer.allocUnsafe(original.bytes); let at=0, used=0;
  for (const span of manifest.spans) {
    check(Array.isArray(span) && span.length===2, 'span shape');
    const [n,offset]=span;check(Number.isSafeInteger(n) && n>0 && n<=out.length-at, 'span target bound');
    if (offset===null) { check(n<=raw.length-used, 'literal span bound');raw.copy(out,at,used,used+n);used+=n; }
    else { check(Number.isSafeInteger(offset) && offset>=0 && n<=dict.length-offset, 'dictionary span bound');dict.copy(out,at,offset,offset+n); }
    at+=n;
  }
  check(at===out.length && used===raw.length && matches(out,original), 'complete original identity');return out;
}
module.exports={indexDictionary,encode,decode,MAX_TARGET,MAX_DICTIONARY};
