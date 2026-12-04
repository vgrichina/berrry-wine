// segment.js -- rewrite a one-file WARP log (v1/v2, or v3 recorded with
// --replay-segment-mb=0) as a v3 segment chain that every shell can read.
//
//   tl;dr
//   node tools/wasm-replay.js split --log=R.warp --wasm=M.gexp.wasm [--segment-mb=256] [--out=R2.warp]
//     R.warp (one file, any size)  --walk events-->  R.warp, R.warp.s1, R.warp.s2 ...
//     every event copied byte for byte, except:
//       SNAP with inline pages  -> SNAP(nPages = FOLLOW) + PAGES chunks + PAGES 0
//       MEM larger than 16 MB   -> one MEM per <= 16 MB piece of each run
//     header version -> 3; SEG at an event boundary once a file holds the
//     segment size (log-format.js "Segments").
//   The input is read through a small pread window, never whole, so a 10 GB
//   log converts in node (readFileSync stops at 2 GiB). Event lengths come
//   from the module's import/export signatures, which is why --wasm is needed
//   (the module the log was recorded with; its fingerprint is checked).
//   Without --out the log is replaced in place (written beside it, then
//   renamed); the .json/.pages/.final files keep their names.
'use strict';
const fs = require('fs');
const path = require('path');
const WasmSigs = require('./wasm-sigs.js');
const L = require('./log-format.js');

const MEM_CHUNK = 16 << 20;
const vw = t => (t === 0x7e || t === 0x7c ? 2 : 1);

// Synchronous file IO may legally transfer fewer bytes than requested, even
// inside a word. Advance only by actual progress and never retry EOF/zero IO.
function readExact(fd, buf, offset, length, position) {
  for (let done = 0; done < length;) {
    const n = fs.readSync(fd, buf, offset + done, length - done, position + done);
    if (n <= 0) throw new Error(`split: premature EOF reading log at byte ${position + done}`);
    done += n;
  }
}
function writeExact(fd, buf, length) {
  for (let done = 0; done < length;) {
    const n = fs.writeSync(fd, buf, done, length - done);
    if (n <= 0) throw new Error('split: write made no progress');
    done += n;
  }
}

// Random-access u32 words of a file through an 8 MB window.
function wordReader(fd, size) {
  const WIN = 1 << 21; // words
  const buf = Buffer.alloc(WIN * 4);
  let lo = 0, hi = 0; // [lo, hi) words loaded
  const nWords = Math.floor(size / 4);
  const at = i => {
    if (i < 0 || i >= nWords) throw new Error(`split: read past the end of the log (word ${i})`);
    if (i < lo || i >= hi) {
      lo = i; hi = Math.min(nWords, i + WIN);
      readExact(fd, buf, 0, (hi - lo) * 4, lo * 4);
    }
    return buf.readUInt32LE((i - lo) * 4);
  };
  return { at, nWords };
}

function splitLog({ log, wasm, out, segmentBytes }) {
  segmentBytes = segmentBytes || L.DEFAULT_SEGMENT_BYTES;
  const sigs = WasmSigs.parse(wasm);
  const inFd = fs.openSync(log, 'r');
  let fd, staging, retainStaging = false;
  try {
  const inputStat = fs.fstatSync(inFd), size = inputStat.size;
  if (size % 4) throw new Error('split: log has a partial word');
  const r = wordReader(inFd, size);
  if (r.at(0) !== L.MAGIC) throw new Error('split: not a WARP log');
  const ver = r.at(1);
  if (ver < L.MIN_VERSION || ver > L.VERSION) throw new Error(`split: WARP version ${ver}`);
  if (r.at(4) !== sigs.funcImports.length || r.at(5) !== sigs.exports.length || r.at(6) !== wasm.length || r.at(7) !== L.fnvBytes(wasm))
    throw new Error('split: the log was recorded with a different wasm module (pass the module it was recorded with)');
  const fnv = r.at(7);
  const inPlace = !out || out === log;
  const destination = inPlace ? log : out;
  const rejectSourceAlias = p => {
    if (!fs.existsSync(p)) return;
    const stat = fs.statSync(p);
    if (stat.dev === inputStat.dev && stat.ino === inputStat.ino)
      throw new Error(`split: output aliases the source log: ${p}`);
  };
  if (!inPlace) rejectSourceAlias(destination);
  // All outputs stay private until the complete physical input is validated.
  staging = fs.mkdtempSync(path.join(path.dirname(destination), '.warp-split-'));
  const target = path.join(staging, 'log');
  const files = [target];

  // writer: words to the current segment file
  fd = fs.openSync(target, 'wx');
  let seg = 0, segBytes = 0, total = 0;
  const obuf = Buffer.alloc(1 << 24);
  let on = 0;
  const flush = () => { if (on) writeExact(fd, obuf, on); segBytes += on; total += on; on = 0; };
  const w = v => { if (on + 4 > obuf.length) flush(); obuf.writeUInt32LE(v >>> 0, on); on += 4; };
  const copy = (from, to) => { // input words [from, to)
    if (from < 0 || to > r.nWords) throw new Error('split: truncated event');
    for (let i = from; i < to;) {
      if (on + 4 > obuf.length) flush();
      const m = Math.min(to - i, (obuf.length - on) >>> 2);
      readExact(inFd, obuf, on, m * 4, i * 4);
      on += m * 4; i += m;
    }
  };
  const startEvent = t => {
    if (t !== L.T_END && segBytes + on >= segmentBytes) {
      seg++;
      w(L.T_SEG); w(seg);
      flush(); fs.closeSync(fd); fd = undefined;
      const p = L.segmentPath(target, seg);
      files.push(p);
      fd = fs.openSync(p, 'wx'); segBytes = 0;
      w(L.SEG_MAGIC); w(seg); w(fnv);
    }
  };

  w(L.MAGIC); w(L.VERSION); copy(2, L.HEADER_WORDS);
  let pos = L.HEADER_WORDS, events = 0;
  const stack = []; // result types of the open XCALL / ICALL frames
  let pagesPending = false;
  for (;;) {
    const t = r.at(pos);
    if (pagesPending && t !== L.T_PAGES) throw new Error('split: SNAP missing PAGES terminator');
    events++;
    let end;
    switch (t) {
      case L.T_MEM: {
        const nr = r.at(pos + 1);
        let p = pos + 2;
        const runs = [];
        for (let k = 0; k < nr; k++) { const off = r.at(p), len = r.at(p + 1); runs.push([off, len, p + 2]); p += 2 + Math.ceil(len / 4); }
        end = p;
        if ((end - pos) * 4 <= MEM_CHUNK + 4096) { startEvent(t); copy(pos, end); break; }
        for (const [off, len, data] of runs) {
          for (let q = 0; q < len; q += MEM_CHUNK) {
            const plen = Math.min(MEM_CHUNK, len - q);
            startEvent(t); w(L.T_MEM); w(1); w(off + q); w(plen);
            copy(data + (q >>> 2), data + (q >>> 2) + ((plen + 3) >>> 2));
          }
        }
        break;
      }
      case L.T_XCALL: case L.T_ICALL: {
        const id = r.at(pos + 1);
        const f = t === L.T_XCALL ? sigs.exports[id] : sigs.funcImports[id];
        if (!f || !f.params) throw new Error(`split: event ${events}: call to unknown ${t === L.T_XCALL ? 'export' : 'import'} ${id}`);
        end = pos + 3 + f.params.reduce((a, x) => a + vw(x), 0);
        stack.push({ tag: t, results: f.results });
        startEvent(t); copy(pos, end);
        break;
      }
      case L.T_XRET: case L.T_IRET: {
        const frame = stack.pop();
        if (!frame) throw new Error(`split: event ${events}: return with no call open`);
        if (frame.tag !== (t === L.T_XRET ? L.T_XCALL : L.T_ICALL)) throw new Error('split: mismatched return');
        end = pos + 1 + frame.results.reduce((a, x) => a + vw(x), 0);
        startEvent(t); copy(pos, end);
        break;
      }
      case L.T_XTHROW: case L.T_ITHROW: {
        const frame = stack.pop();
        if (!frame) throw new Error(`split: event ${events}: throw with no call open`);
        if (frame.tag !== (t === L.T_XTHROW ? L.T_XCALL : L.T_ICALL)) throw new Error('split: mismatched throw');
        end = pos + 1; startEvent(t); copy(pos, end); break;
      }
      case L.T_INST: end = pos + 2; startEvent(t); copy(pos, end); break;
      case L.T_MARK: case L.T_HASH: end = pos + 3; startEvent(t); copy(pos, end); break;
      case L.T_GHASH: {
        let p = pos + 1;
        p += 1 + 2 * r.at(p); p += 1 + 2 * r.at(p); p += 1 + r.at(p); p += 2;
        end = p; startEvent(t); copy(pos, end);
        break;
      }
      case L.T_PAGES:
        if (!pagesPending) throw new Error('split: PAGES without SNAP');
        end = pos + 2 + r.at(pos + 1) * 1025;
        pagesPending = r.at(pos + 1) !== 0;
        startEvent(t); copy(pos, end); break;
      case L.T_SNAP: {
        const nInst = r.at(pos + 1), nGl = r.at(pos + 2);
        let p = pos + 3;
        for (let i = 0; i < nInst * nGl; i++) p += 2 + vw(r.at(p + 1));
        const np = r.at(p);
        startEvent(t); copy(pos, p);
        w(L.SNAP_PAGES_FOLLOW);
        p++;
        if (np === L.SNAP_PAGES_FOLLOW) { pagesPending = true; end = p; break; } // already chunked: PAGES follow as events
        for (let i = 0; i < np; i += L.PAGES_PER_CHUNK) {
          const c = Math.min(L.PAGES_PER_CHUNK, np - i);
          startEvent(L.T_PAGES); w(L.T_PAGES); w(c); copy(p, p + c * 1025); p += c * 1025;
        }
        startEvent(L.T_PAGES); w(L.T_PAGES); w(0);
        end = p;
        break;
      }
      case L.T_SEG: throw new Error('split: the log is already segmented');
      case L.T_END:
        if (stack.length) throw new Error('split: END inside an open call');
        if (pos + 1 !== r.nWords) throw new Error('split: END has trailing data');
        startEvent(t); w(L.T_END); end = pos + 1; break;
      default: throw new Error(`split: event ${events}: bad tag ${t} at word ${pos}`);
    }
    pos = end;
    if (t === L.T_END) break;
    if (pos >= r.nWords) throw new Error('split: the log ends without END (a recording that never finished)');
  }
  flush(); fs.closeSync(fd); fd = undefined;
  const outFiles = files.map((f, k) => (k ? L.segmentPath(destination, k) : destination));
  // A continuation destination may itself be the only source (or a hard link).
  outFiles.forEach((f, k) => { if (!inPlace || k) rejectSourceAlias(f); });
  const largestSegment = Math.max(...files.map(f => fs.statSync(f).size));
  // Preserve the exact old directory entries before replacing any of them.
  // Hard links need no log-sized copy, and also preserve symlinks themselves.
  // A backup failure happens before publication. Do not sweep old .sN files:
  // only paths actually replaced by this invocation belong to this operation.
  const backups = outFiles.map((f, k) => {
    const backup = path.join(staging, `previous-${k}`);
    try { fs.linkSync(f, backup); return backup; }
    catch (e) { if (e.code === 'ENOENT') return null; throw e; }
  });
  const published = [];
  try {
    // Entry last keeps the one-file source intact until all successors exist.
    for (const k of [...files.keys()].slice(1).concat(0)) {
      fs.renameSync(files[k], outFiles[k]);
      published.push(k);
    }
  } catch (publicationError) {
    const rollbackErrors = [];
    for (const k of published.reverse()) {
      try {
        if (backups[k]) fs.renameSync(backups[k], outFiles[k]);
        else fs.unlinkSync(outFiles[k]);
      } catch (e) { rollbackErrors.push(e); }
    }
    if (rollbackErrors.length) {
      // Never discard the remaining originals when the filesystem also fails
      // during recovery. previous-K corresponds to outFiles[K] (0 = entry).
      retainStaging = true;
      throw new AggregateError([publicationError, ...rollbackErrors],
        `split: publication and rollback failed; recovery files retained in ${staging}`, { cause: publicationError });
    }
    throw publicationError;
  }
  // This is handled-error rollback, not cross-file atomicity. Readers can see
  // mixed generations during publication; crashes and concurrent writers are
  // unsupported. Callers must provide exclusive access to destination paths.
  return { log: outFiles[0], segments: outFiles.length, events, inBytes: size, outBytes: total, fromVersion: ver,
    largestSegment };
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
    fs.closeSync(inFd);
    if (staging && !retainStaging) fs.rmSync(staging, { recursive: true, force: true });
  }
}

module.exports = { splitLog };
