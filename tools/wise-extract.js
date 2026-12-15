#!/usr/bin/env node
'use strict';

// Extract the payload of an old Wise (WiseMain) installer without running it.
//
// A Wise package is a stub PE followed by an overlay of raw-deflate streams,
// each followed by the CRC-32 of its inflated bytes: the installer's own DLLs
// and WiseScript come first, then the payload files in script order. This
// tool finds the first stream whose CRC checks after the PE overlay start,
// then inflates every stream in sequence (same order as REWise `--raw`,
// https://codeberg.org/CYBERDEV/REWise). File names live in the WiseScript;
// rather than interpret it, callers pin each payload stream by index and
// SHA-256 (--map), so a different installer fails instead of mis-naming.
//
//   node tools/wise-extract.js SETUP.EXE                 list streams
//   node tools/wise-extract.js SETUP.EXE --out=DIR --map=MAP.json
//     MAP.json: [{"index": 18, "path": "Elma.exe", "sha256": "..."}, ...]
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');

function overlayStart(buf) {
  const pe = buf.readUInt32LE(0x3c);
  if (buf.toString('latin1', pe, pe + 4) !== 'PE\0\0') throw new Error('not a PE file');
  const sections = buf.readUInt16LE(pe + 6);
  const table = pe + 24 + buf.readUInt16LE(pe + 20);
  let end = 0;
  for (let i = 0; i < sections; i++) {
    const s = table + i * 40;
    end = Math.max(end, buf.readUInt32LE(s + 20) + buf.readUInt32LE(s + 16));
  }
  return end;
}

// One stream at `offset`, or null when no CRC-checked stream starts there.
function streamAt(buf, offset) {
  let result;
  try {
    result = zlib.inflateRawSync(buf.subarray(offset), { info: true });
  } catch {
    return null;
  }
  const consumed = result.engine.bytesWritten;
  const crcAt = offset + consumed;
  if (crcAt + 4 > buf.length) return null;
  if (zlib.crc32(result.buffer) !== buf.readUInt32LE(crcAt)) return null;
  return { offset, data: result.buffer, next: crcAt + 4 };
}

function streams(buf) {
  const start = overlayStart(buf);
  let first = null;
  for (let o = start; o < buf.length && !first; o++) {
    const s = streamAt(buf, o);
    if (s && s.data.length) first = s;
  }
  if (!first) throw new Error('no CRC-checked deflate stream found in the overlay');
  const out = [first];
  let at = first.next;
  while (at < buf.length) {
    const s = streamAt(buf, at);
    if (!s) break;
    out.push(s);
    at = s.next;
  }
  return { start, streams: out, trailing: buf.length - at };
}

function main() {
  const args = process.argv.slice(2);
  const opt = name => args.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3);
  const input = args.find(a => !a.startsWith('--'));
  if (!input) {
    console.error('usage: node tools/wise-extract.js SETUP.EXE [--out=DIR --map=MAP.json]');
    process.exit(2);
  }
  const buf = fs.readFileSync(input);
  const found = streams(buf);
  const sha = data => crypto.createHash('sha256').update(data).digest('hex');
  const mapFile = opt('map');
  const outDir = opt('out');
  if (!mapFile || !outDir) {
    console.log(`overlay 0x${found.start.toString(16)}; ${found.streams.length} streams; ${found.trailing} trailing bytes`);
    found.streams.forEach((s, i) => console.log(`${String(i).padStart(4)} @0x${s.offset.toString(16).padStart(6, '0')} ${String(s.data.length).padStart(9)} ${sha(s.data)}`));
    return;
  }
  const map = JSON.parse(fs.readFileSync(mapFile, 'utf8'));
  extractPinned(found, map, outDir);
  console.log(`extracted ${map.length} pinned files of ${found.streams.length} streams into ${outDir}`);
}

// Write each pinned stream to outDir/path after checking its SHA-256.
function extractPinned(found, map, outDir) {
  const sha = data => crypto.createHash('sha256').update(data).digest('hex');
  for (const entry of map) {
    const s = found.streams[entry.index];
    if (!s) throw new Error(`stream ${entry.index} missing (${found.streams.length} streams)`);
    if (sha(s.data) !== entry.sha256) throw new Error(`stream ${entry.index} (${entry.path}) sha256 ${sha(s.data)} != pinned ${entry.sha256}`);
    if (path.isAbsolute(entry.path) || entry.path.split(/[\\/]/).includes('..')) throw new Error(`unsafe path ${entry.path}`);
    const file = path.join(outDir, entry.path);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, s.data);
  }
}

if (require.main === module) {
  try { main(); } catch (error) { console.error(error.message); process.exit(1); }
}
module.exports = { streams, overlayStart, extractPinned };
