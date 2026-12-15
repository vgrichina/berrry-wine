#!/usr/bin/env node
// Allegro 4 datafile reader: the ground truth for games built on Allegro
// (Icy Tower, other Free Lunch Design titles). It reads plain (`slh.`),
// LZSS-packed (`slh!`) and password-encrypted datafiles, lists the objects,
// and exports PAL objects (6-bit VGA values) and 8-bit BMP objects as PNGs,
// so a framebuffer can be compared against the art the game shipped.
//
//   node tools/allegro-dat.js FILE.dat [--password=STR] [--list]
//        [--out=DIR] [--pal=NAME]        export every BMP through palette NAME
//   node tools/allegro-dat.js FILE.dat --find-password=RUNLOG
//        scan the hexdump regions of a test/run.js log (`--input=B:dump-mem`)
//        for the NUL-terminated string that the encrypted magic was made with.
//        Dump while the file is being read (the batch its ReadFile shows up):
//        Allegro clears its password copy afterwards. Icy Tower: "gostflor".
//
// Encryption (Allegro 4 file.c): the 4-byte magic is XORed with
// encrypt_id(password) (password bytes XORed into byte i&3), and every later
// byte with the password repeated, phased by file offset.
// PAL objects are 256 x {r,g,b,filler}, 6-bit; DirectX/GDI drivers scale them
// as (v << 2) | (v >> 4), which is what --pal applies.

const fs = require('fs');
const path = require('path');

const F_PACK = 0x736c6821, F_NOPACK = 0x736c682e, DAT_MAGIC = 0x414c4c2e;
const tag = s => ((s.charCodeAt(0) << 24) | (s.charCodeAt(1) << 16) | (s.charCodeAt(2) << 8) | s.charCodeAt(3)) >>> 0;
const tagStr = v => String.fromCharCode(v >>> 24, (v >>> 16) & 255, (v >>> 8) & 255, v & 255);

function encryptMask(pw, newFormat) {
  if (!pw.length) return 0;
  let mask = 0;
  for (let i = 0; i < pw.length; i++) mask ^= pw[i] << ((i & 3) * 8);
  if (newFormat) mask ^= 42;
  return mask >>> 0;
}

function lzssUnpack(src, start) {
  const N = 4096, F = 18, T = 2;
  const ring = new Uint8Array(N);
  let r = N - F, flags = 0, p = start;
  const out = [];
  while (p < src.length) {
    flags >>>= 1;
    if (!(flags & 256)) { flags = src[p++] | 0xff00; if (p > src.length) break; }
    if (flags & 1) {
      if (p >= src.length) break;
      const c = src[p++]; out.push(c); ring[r] = c; r = (r + 1) & (N - 1);
    } else {
      if (p + 1 >= src.length) break;
      let i = src[p++], j = src[p++];
      i |= (j & 0xf0) << 4; j = (j & 0x0f) + T;
      for (let k = 0; k <= j; k++) {
        const c = ring[(i + k) & (N - 1)]; out.push(c); ring[r] = c; r = (r + 1) & (N - 1);
      }
    }
  }
  return Buffer.from(out);
}

// Returns the datafile byte stream (starting at "ALL.") or throws.
function openStream(raw, pw) {
  const magic = raw.readUInt32BE(0);
  const body = Buffer.from(raw.subarray(4));
  if (pw.length) for (let i = 0; i < body.length; i++) body[i] ^= pw[(i + 4) % pw.length];
  for (const nf of [true, false]) {
    const m = (magic ^ encryptMask(pw, nf)) >>> 0;
    if (m === F_PACK) return lzssUnpack(body, 0);
    if (m === F_NOPACK) return body;
  }
  throw new Error(`magic 0x${magic.toString(16)} is not slh!/slh. under this password`);
}

function parseDatafile(buf) {
  let p = 0;
  const l = () => { const v = buf.readInt32BE(p); p += 4; return v; };
  if ((buf.readUInt32BE(0) >>> 0) !== DAT_MAGIC) throw new Error('stream does not start with ALL.');
  p = 4;
  function readObjects(count) {
    const objs = [];
    for (let n = 0; n < count; n++) {
      const props = {};
      let type;
      for (;;) {
        type = l() >>> 0;
        if (type !== tag('prop')) break;
        const pt = tagStr(l() >>> 0), len = l();
        props[pt] = buf.toString('latin1', p, p + len); p += len;
      }
      const packed = l(), size = l();
      let data = buf.subarray(p, p + packed); p += packed;
      if (size < 0) data = lzssUnpack(data, 0);
      const o = { type: tagStr(type), name: props.NAME || '', props, data };
      if (o.type === 'FILE') {
        // A nested datafile is the same object list without its own magic.
        o.children = parseDatafile(Buffer.concat([Buffer.from('ALL.'), data]));
      }
      objs.push(o);
    }
    return objs;
  }
  return readObjects(l());
}

function bitmapOf(o) {
  const d = o.data;
  const bits = d.readInt16BE(0), w = d.readUInt16BE(2), h = d.readUInt16BE(4);
  if (o.type === 'BMP ' && bits === 8) return { bits, w, h, px: d.subarray(6, 6 + w * h) };
  if (o.type === 'RLE ' && bits === 8) {
    const size = d.readInt32BE(6), src = d.subarray(10, 10 + size);
    const px = new Uint8Array(w * h); let s = 0;
    for (let y = 0; y < h; y++) {
      let x = 0;
      for (;;) {
        const c = (src[s++] << 24) >> 24;
        if (c > 0) { for (let k = 0; k < c; k++) px[y * w + x++] = src[s++]; }
        else if (c < 0) x += -c;
        else break;
      }
    }
    return { bits, w, h, px, rle: true };
  }
  return { bits, w, h, px: null };
}

const scale6 = v => ((v << 2) | (v >> 4)) & 255;

function walk(objs, f, prefix = '') {
  for (const o of objs) { f(o, prefix); if (o.children) walk(o.children, f, prefix + o.name + '/'); }
}

function main() {
  const args = process.argv.slice(2);
  const flag = (n, d) => { const a = args.find(x => x.startsWith(`--${n}=`)); return a ? a.slice(n.length + 3) : d; };
  const file = args.find(a => !a.startsWith('--'));
  if (!file) { console.error('usage: node tools/allegro-dat.js FILE.dat [--password=S] [--list] [--out=DIR --pal=NAME] [--find-password=RUNLOG]'); process.exit(2); }
  const raw = fs.readFileSync(file);

  const findLog = flag('find-password', null);
  if (findLog) {
    const text = fs.readFileSync(findLog, 'utf8');
    const bytes = [];
    for (const line of text.split('\n')) {
      const row = /^\s{2}0x[0-9a-fA-F]+\s{2}((?:[0-9a-fA-F]{2} )+)/.exec(line);
      if (row) for (const b of row[1].trim().split(/\s+/)) bytes.push(parseInt(b, 16)); else bytes.push(0);
    }
    const seen = new Set();
    for (let i = 0; i < bytes.length; i++) {
      if (i && bytes[i - 1] >= 0x20 && bytes[i - 1] < 0x7f) continue;
      let j = i; while (j < bytes.length && bytes[j] >= 0x20 && bytes[j] < 0x7f && j - i < 128) j++;
      if (j === i || bytes[j] !== 0) continue;
      const pw = Buffer.from(bytes.slice(i, j));
      const key = pw.toString('latin1'); if (seen.has(key)) continue; seen.add(key);
      try {
        const s = openStream(raw, pw);
        if (s.length >= 4 && (s.readUInt32BE(0) >>> 0) === DAT_MAGIC) console.log(`password: ${JSON.stringify(key)}`);
      } catch (_) { /* not this one */ }
    }
    return;
  }

  const pw = Buffer.from(flag('password', ''), 'latin1');
  const objs = parseDatafile(openStream(raw, pw));
  const palName = flag('pal', null), out = flag('out', null);
  let pal = null;
  walk(objs, (o, pre) => {
    let info = `${o.type} ${pre}${o.name} ${o.data.length}B`;
    if (o.type === 'BMP ' || o.type === 'RLE ') { const b = bitmapOf(o); info += ` ${b.w}x${b.h} ${b.bits}bpp`; }
    if (args.includes('--list')) console.log(info);
    if (o.type === 'PAL ' && (pre + o.name) === palName) pal = o.data;
  });
  if (!out) return;
  if (!pal) throw new Error(`--pal=${palName}: no such PAL object`);
  const { PNG } = require('pngjs');
  fs.mkdirSync(out, { recursive: true });
  const palJson = [];
  for (let i = 0; i < 256; i++) palJson.push([pal[i * 4], pal[i * 4 + 1], pal[i * 4 + 2]]);
  fs.writeFileSync(path.join(out, 'palette.json'), JSON.stringify({ name: palName, sixBit: palJson, scaled: palJson.map(c => c.map(scale6)) }));
  walk(objs, (o, pre) => {
    if (o.type !== 'BMP ' && o.type !== 'RLE ') return;
    const b = bitmapOf(o); if (!b.px) return;
    const png = new PNG({ width: b.w, height: b.h });
    for (let i = 0; i < b.w * b.h; i++) {
      const c = b.px[i];
      png.data[i * 4] = scale6(pal[c * 4]); png.data[i * 4 + 1] = scale6(pal[c * 4 + 1]);
      png.data[i * 4 + 2] = scale6(pal[c * 4 + 2]); png.data[i * 4 + 3] = 255;
    }
    const nm = (pre + o.name).replace(/[^A-Za-z0-9_.-]/g, '_');
    fs.writeFileSync(path.join(out, nm + '.png'), PNG.sync.write(png));
    fs.writeFileSync(path.join(out, nm + '.idx'), Buffer.from(b.px));
  });
}

if (require.main === module) main();
module.exports = { openStream, parseDatafile, lzssUnpack, encryptMask, bitmapOf, scale6 };
