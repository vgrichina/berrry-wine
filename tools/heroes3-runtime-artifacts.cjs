'use strict';
const GLOBALS_SIDECAR_BYTES = 16 * 1024 * 1024;
// Two complete JSONL endpoints, with room for four-word values and metadata.
// Refuse a plan before spawning; runtime writes still enforce the byte cap.
function globalsSidecar(path, {instances, globalsPerInstance}) {
  if (!Number.isSafeInteger(instances) || instances < 1 ||
      !Number.isSafeInteger(globalsPerInstance) || globalsPerInstance < 1 ||
      2 * (4096 + instances * (128 + globalsPerInstance * 128)) > GLOBALS_SIDECAR_BYTES)
    throw Error('GLOBALS_DIMENSION_CAP');
  return {path, maxBytes:GLOBALS_SIDECAR_BYTES};
}
// Finite, task-declared checkpoint/recorder outputs. Serialized into the
// authenticated host; never grants access to other files or source bytes.
function installArtifacts(fs, declarations, fail) {
  const path = require('node:path');
  const native = Object.fromEntries(['openSync','closeSync','writeSync','readSync','fstatSync','writeFileSync',
    'appendFileSync','readFileSync','statSync','existsSync','renameSync','unlinkSync','statfsSync']
    .map(k => [k, fs[k].bind(fs)]));
  const rows = new Map(declarations.map(r => [r.path, {...r, used:false, complete:false}]));
  const handles = new Map(), temps = new Map();
  const key = p => typeof p === 'string' ? path.resolve(p) : null;
  const floor = n => {
    const s = native.statfsSync('/home');
    if (s.bavail * s.bsize - n < 1560000000) fail('ARTIFACT_DISK_FLOOR');
  };
  const claim = (p, flags) => {
    const k = key(p); let r = rows.get(k), temporary = false;
    if (!r) {
      const m = k?.match(/^(.*\.wasnap)\.tmp-[a-f0-9-]{36}$/);
      r = m && rows.get(m[1]);
      if (!r) return null;
      if (flags !== 'wx') fail('ARTIFACT_EXCLUSIVE_REQUIRED');
      temporary = true;
    }
    if (r.used || !['w','wx'].includes(flags)) fail('ARTIFACT_ALREADY_USED');
    r.used = true; r.bytes = 0;
    floor(4096);
    const fd = native.openSync(k, 'wx', 0o600);
    if (temporary) temps.set(k,r);
    handles.set(fd, {r, path:k}); return fd;
  };
  const charge = (h, n) => {
    if (!Number.isSafeInteger(n) || n < 0) fail('ARTIFACT_WRITE_LENGTH');
    if (h.r.bytes + n > h.r.maxBytes) fail('ARTIFACT_BYTE_CAP');
    floor(n); h.r.bytes += n;
  };
  const writeAll = (fd,b) => {
    let off = 0;
    while (off < b.length) {
      const n = native.writeSync(fd,b,off,b.length-off,null);
      if (!n) fail('ARTIFACT_ZERO_WRITE');
      off += n;
    }
  };
  const before = {};
  // Capture native operations first, then install over the authenticated FS
  // through attach(). This preserves its immutable input and PNG rules.
  return {attach() {
    for (const k of Object.keys(native)) before[k] = fs[k].bind(fs);
    fs.openSync = (p, flags, ...rest) => claim(p, flags) ?? before.openSync(p, flags, ...rest);
    fs.writeSync = (fd, b, offset, length, position) => {
      const h = handles.get(fd);
      if (!h) return before.writeSync(fd,b,offset,length,position);
      if (!Buffer.isBuffer(b) || (position !== undefined && position !== null)) fail('ARTIFACT_SEQUENTIAL_REQUIRED');
      const off = offset ?? 0, len = length ?? b.length - off;
      if (!Number.isSafeInteger(off) || off < 0 || off + len > b.length) fail('ARTIFACT_WRITE_LENGTH');
      charge(h,len); const n = native.writeSync(fd,b,off,len,null);
      h.r.bytes -= len - n; return n;
    };
    fs.closeSync = fd => {
      const h = handles.get(fd);
      if (!h) return before.closeSync(fd);
      native.closeSync(fd); handles.delete(fd);
      if (!temps.has(h.path)) h.r.complete = true;
    };
    fs.writeFileSync = (p, data, options) => {
      if (handles.has(p)) {
        const b = Buffer.isBuffer(data) ? data : Buffer.from(data, typeof options === 'string' ? options : undefined);
        charge(handles.get(p),b.length); return writeAll(p,b);
      }
      if (!rows.has(key(p))) return before.writeFileSync(p,data,options);
      const fd = claim(p,'wx');
      try { fs.writeFileSync(fd,data,options); } finally { fs.closeSync(fd); }
    };
    fs.appendFileSync = (p,data,options) => {
      const r = rows.get(key(p));
      if (!r) return before.appendFileSync(p,data,options);
      if (!r.complete || !r.path.endsWith('.jsonl')) fail('ARTIFACT_APPEND_REFUSED');
      const b = Buffer.isBuffer(data) ? data : Buffer.from(data);
      charge({r},b.length);
      const fd = native.openSync(p,'a');
      try {writeAll(fd,b);} finally {native.closeSync(fd);}
    };
    fs.renameSync = (a,b) => {
      const r = temps.get(key(a));
      if (!r || r !== rows.get(key(b)) || [...handles.values()].some(h => h.r === r) || native.existsSync(b)) fail('ARTIFACT_RENAME_REFUSED');
      native.renameSync(a,b); temps.delete(key(a)); r.complete = true;
    };
    fs.unlinkSync = p => {
      if (!temps.has(key(p))) return before.unlinkSync(p);
      native.unlinkSync(p); temps.delete(key(p));
    };
    fs.statSync = (p,...rest) => rows.get(key(p))?.complete || temps.has(key(p)) ? native.statSync(p,...rest) : before.statSync(p,...rest);
    fs.existsSync = p => rows.has(key(p)) ? rows.get(key(p)).complete : before.existsSync(p);
    fs.readFileSync = (p,...rest) => {
      if (!rows.get(key(p))?.complete) return before.readFileSync(p,...rest);
      const fd = native.openSync(p,'r');
      try {
        const b = Buffer.alloc(native.fstatSync(fd).size);
        let off = 0;
        while (off < b.length) {const n = native.readSync(fd,b,off,b.length-off,null);if (!n) fail('ARTIFACT_SHORT_READ');off += n;}
        const enc = typeof rest[0] === 'string' ? rest[0] : rest[0]?.encoding;
        return enc ? b.toString(enc) : b;
      } finally {native.closeSync(fd);}
    };
  }};
}
module.exports = {installArtifacts, globalsSidecar, GLOBALS_SIDECAR_BYTES};
