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
const WasmSigs = require('./wasm-sigs.js');
const L = require('./log-format.js');

const MEM_CHUNK = 16 << 20;
const vw = t => (t === 0x7e || t === 0x7c ? 2 : 1);

// Random-access u32 words of a file through an 8 MB window.
function wordReader(fd, size) {
  const WIN = 1 << 21; // words
  const buf = Buffer.alloc(WIN * 4);
  let lo = 0, hi = 0; // [lo, hi) words loaded
  const nWords = Math.floor(size / 4);
  const at = i => {
    if (i < lo || i >= hi) {
      if (i >= nWords) throw new Error(`split: read past the end of the log (word ${i})`);
      lo = i; hi = Math.min(nWords, i + WIN);
      fs.readSync(fd, buf, 0, (hi - lo) * 4, lo * 4);
    }
    return buf.readUInt32LE((i - lo) * 4);
  };
  return { at, nWords };
}

function splitLog({ log, wasm, out, segmentBytes }) {
  segmentBytes = segmentBytes || L.DEFAULT_SEGMENT_BYTES;
  const sigs = WasmSigs.parse(wasm);
  const inFd = fs.openSync(log, 'r');
  const size = fs.fstatSync(inFd).size;
  const r = wordReader(inFd, size);
  if (r.at(0) !== L.MAGIC) throw new Error('split: not a WARP log');
  const ver = r.at(1);
  if (ver < L.MIN_VERSION || ver > L.VERSION) throw new Error(`split: WARP version ${ver}`);
  if (r.at(4) !== sigs.funcImports.length || r.at(5) !== sigs.exports.length || r.at(6) !== wasm.length || r.at(7) !== L.fnvBytes(wasm))
    throw new Error('split: the log was recorded with a different wasm module (pass the module it was recorded with)');
  const fnv = r.at(7);
  const inPlace = !out || out === log;
  const target = inPlace ? log + '.split-tmp' : out;
  const files = [target];

  // writer: words to the current segment file
  let fd = fs.openSync(target, 'w'), seg = 0, segBytes = 0, total = 0;
  const obuf = Buffer.alloc(1 << 24);
  let on = 0;
  const flush = () => { if (on) fs.writeSync(fd, obuf, 0, on); segBytes += on; total += on; on = 0; };
  const w = v => { if (on + 4 > obuf.length) flush(); obuf.writeUInt32LE(v >>> 0, on); on += 4; };
  const copy = (from, to) => { // input words [from, to)
    for (let i = from; i < to;) {
      if (on + 4 > obuf.length) flush();
      const m = Math.min(to - i, (obuf.length - on) >>> 2);
      fs.readSync(inFd, obuf, on, m * 4, i * 4);
      on += m * 4; i += m;
    }
  };
  const startEvent = t => {
    if (t !== L.T_END && segBytes + on >= segmentBytes) {
      seg++;
      w(L.T_SEG); w(seg);
      flush(); fs.closeSync(fd);
      const p = L.segmentPath(target, seg);
      files.push(p);
      fd = fs.openSync(p, 'w'); segBytes = 0;
      w(L.SEG_MAGIC); w(seg); w(fnv);
    }
  };

  w(L.MAGIC); w(L.VERSION); copy(2, L.HEADER_WORDS);
  let pos = L.HEADER_WORDS, events = 0;
  const stack = []; // result types of the open XCALL / ICALL frames
  for (;;) {
    const t = r.at(pos);
    events++;
    let end;
    switch (t) {
      case L.T_MEM: {
        const nr = r.at(pos + 1);
        let p = pos + 2;
        const runs = [];
        for (let k = 0; k < nr; k++) { const off = r.at(p), len = r.at(p + 1); runs.push([off, len, p + 2]); p += 2 + ((len + 3) >>> 2); }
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
        stack.push(f.results);
        startEvent(t); copy(pos, end);
        break;
      }
      case L.T_XRET: case L.T_IRET: {
        const res = stack.pop();
        if (!res) throw new Error(`split: event ${events}: return with no call open`);
        end = pos + 1 + res.reduce((a, x) => a + vw(x), 0);
        startEvent(t); copy(pos, end);
        break;
      }
      case L.T_XTHROW: case L.T_ITHROW:
        if (!stack.pop()) throw new Error(`split: event ${events}: throw with no call open`);
        end = pos + 1; startEvent(t); copy(pos, end); break;
      case L.T_INST: end = pos + 2; startEvent(t); copy(pos, end); break;
      case L.T_MARK: case L.T_HASH: end = pos + 3; startEvent(t); copy(pos, end); break;
      case L.T_GHASH: {
        let p = pos + 1;
        p += 1 + 2 * r.at(p); p += 1 + 2 * r.at(p); p += 1 + r.at(p); p += 2;
        end = p; startEvent(t); copy(pos, end);
        break;
      }
      case L.T_PAGES: end = pos + 2 + r.at(pos + 1) * 1025; startEvent(t); copy(pos, end); break;
      case L.T_SNAP: {
        const nInst = r.at(pos + 1), nGl = r.at(pos + 2);
        let p = pos + 3;
        for (let i = 0; i < nInst * nGl; i++) p += 2 + vw(r.at(p + 1));
        const np = r.at(p);
        startEvent(t); copy(pos, p);
        w(L.SNAP_PAGES_FOLLOW);
        p++;
        if (np === L.SNAP_PAGES_FOLLOW) { end = p; break; } // already chunked: PAGES follow as events
        for (let i = 0; i < np; i += L.PAGES_PER_CHUNK) {
          const c = Math.min(L.PAGES_PER_CHUNK, np - i);
          startEvent(L.T_PAGES); w(L.T_PAGES); w(c); copy(p, p + c * 1025); p += c * 1025;
        }
        startEvent(L.T_PAGES); w(L.T_PAGES); w(0);
        end = p;
        break;
      }
      case L.T_SEG: throw new Error('split: the log is already segmented');
      case L.T_END: startEvent(t); w(L.T_END); end = pos + 1; break;
      default: throw new Error(`split: event ${events}: bad tag ${t} at word ${pos}`);
    }
    pos = end;
    if (t === L.T_END) break;
    if (pos >= r.nWords) throw new Error('split: the log ends without END (a recording that never finished)');
  }
  flush(); fs.closeSync(fd); fs.closeSync(inFd);
  let outFiles = files;
  if (inPlace) {
    for (let k = 1; fs.existsSync(L.segmentPath(log, k)); k++) fs.unlinkSync(L.segmentPath(log, k));
    outFiles = files.map((f, k) => (k ? L.segmentPath(log, k) : log));
    files.forEach((f, k) => fs.renameSync(f, outFiles[k]));
  }
  return { log: outFiles[0], segments: outFiles.length, events, inBytes: size, outBytes: total, fromVersion: ver,
    largestSegment: Math.max(...outFiles.map(f => fs.statSync(f).size)) };
}

module.exports = { splitLog };
