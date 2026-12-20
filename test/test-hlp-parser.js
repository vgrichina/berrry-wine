// Offline manual data only. No PE, macros, native help, or game execution.
'use strict';
const assert = require('assert/strict');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const cp = require('child_process');
const os = require('os');
const { HlpParser } = require('../lib/hlp-parser');
const root = path.resolve(__dirname, '..');
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

// Authored HCW internal files; none of these bytes come from a shipped HLP.
// A small independent LZ77 encoder compares the original input, including
// overlaps, and writes groups of eight literal/back-reference tokens.
function compress(input) {
  const out = [];
  for (let at = 0; at < input.length;) {
    const controlAt = out.length;
    out.push(0);
    for (let bit = 0; bit < 8 && at < input.length; bit++) {
      let length = 0, distance = 0;
      for (let d = 1; d <= Math.min(at, 4096); d++) {
        let n = 0;
        while (n < 18 && at + n < input.length && input[at + n] === input[at + n - d]) n++;
        if (n > length) { length = n; distance = d; }
      }
      if (length >= 3) {
        const word = ((length - 3) << 12) | (distance - 1);
        out[controlAt] |= 1 << bit;
        out.push(word & 255, word >>> 8);
        at += length;
      } else out.push(input[at++]);
    }
  }
  return Buffer.from(out);
}

function fixture(flags = 4, crossBlock = false, hc30 = false, padding = false) {
  const strings = ['First\0TitleMacroMustRemainData()\0',
    'Literal \x80\x82\xe9\0' + 'A'.repeat(padding ? 1908 : crossBlock ? 4200 : 64) + '\0',
    'Second\0', 'End of second topic.\0'];
  const records = strings.map((s, i) => {
    const text = Buffer.from(s, 'latin1');
    // Keep real LinkData1 bytes between the link header and literal text:
    // type 2 has a 28-byte TOPICHEADER; type 0x20 has paragraph metrics
    // and one character command per NUL-terminated string.
    let format = Buffer.alloc(hc30 ? 12 : 28);
    if (i % 2) {
      const shortSize = text.length < 128 ? 1 : 2;
      const stringCount = [...text].filter(ch => ch === 0).length;
      format = Buffer.alloc(8 + shortSize + stringCount);
      format.writeUInt16LE((text.length + 0x4000) * 2, 0);
      if (shortSize === 1) format[2] = text.length * 2;
      else format.writeUInt16LE(text.length * 2 + 1, 2);
      format.fill(0x81, 8 + shortSize);
      format[format.length - 1] = 0xff;
    }
    const record = Buffer.alloc(21 + format.length + text.length);
    record.writeUInt32LE(record.length, 0);
    record.writeUInt32LE(text.length, 4);
    record.writeUInt32LE(21 + format.length, 16);
    record[20] = i % 2 === 0 ? 2 : hc30 ? 1 : 0x20;
    format.copy(record, 21);
    text.copy(record, 21 + format.length);
    return record;
  });
  if (hc30) {
    const sentinel = Buffer.alloc(33);
    sentinel.writeUInt32LE(33, 0);
    sentinel.writeUInt32LE(33, 16);
    sentinel[20] = 2;
    records.push(sentinel);
  }
  const payload = hc30 ? 2036 : 4084;
  const pos = n => hc30 ? 12 + Math.floor(n / payload) * 2048 + n % payload
    : 12 + Math.floor(n / payload) * 16384 + n % payload;
  let at = 0;
  const chunksWithPadding = [];
  const positions = records.map(r => {
    if (hc30 && payload - at % payload < 21) {
      const gap = payload - at % payload;
      chunksWithPadding.push(Buffer.alloc(gap, 0xcc));
      at += gap;
    }
    const p = pos(at); at += r.length;
    chunksWithPadding.push(r);
    return p;
  });
  records.forEach((r, i) => {
    r.writeInt32LE(hc30 ? i ? positions[i] - positions[i - 1] : 0
      : i ? positions[i - 1] : -1, 8);
    r.writeInt32LE(hc30 ? i + 1 < records.length ? positions[i + 1] - positions[i] : r.length
      : i + 1 < records.length ? positions[i + 1] : -1, 12);
  });
  const links = Buffer.concat(chunksWithPadding), blocks = [];
  const compressed = !hc30 && flags !== 0;
  const chunks = compressed ? [links] : Array.from({length: Math.ceil(links.length / payload)},
    (_, i) => links.subarray(i * payload, (i + 1) * payload));
  for (const [i, chunk] of chunks.entries()) {
    const header = Buffer.alloc(12);
    header.writeInt32LE(-1, 0);
    header.writeInt32LE(i ? -1 : 12, 4);
    blocks.push(header, compressed ? compress(chunk) : chunk);
  }
  const system = Buffer.alloc(12 + 4 + 8);
  system.writeUInt16LE(0x36c, 0);
  system.writeUInt16LE(hc30 ? 15 : 33, 2);
  system.writeUInt16LE(1, 4);
  system.writeUInt16LE(flags, 10);
  if (hc30) system.write('Fixture\0', 12);
  else {
    system.writeUInt16LE(1, 12);
    system.writeUInt16LE(8, 14);
    system.write('Fixture\0', 16);
  }
  const internals = { '|SYSTEM': system, '|TOPIC': Buffer.concat(blocks) };
  const directory = Buffer.alloc(38 + 256);
  directory.writeUInt16LE(0x293b, 0);
  directory.writeUInt16LE(256, 4);
  directory.writeUInt16LE(1, 30);
  directory.writeUInt16LE(1, 32);
  directory.writeUInt16LE(2, 40);
  directory.writeUInt16LE(0xffff, 42);
  directory.writeUInt16LE(0xffff, 44);
  let offset = 16, entry = 46;
  const parts = [Buffer.alloc(16)], offsets = {};
  function internal(data) {
    const header = Buffer.alloc(9);
    header.writeUInt32LE(9 + data.length, 0);
    header.writeUInt32LE(data.length, 4);
    return Buffer.concat([header, data]);
  }
  for (const [name, data] of Object.entries(internals)) {
    offsets[name] = offset;
    directory.write(name + '\0', entry);
    entry += name.length + 1;
    directory.writeUInt32LE(offset, entry); entry += 4;
    const bytes = internal(data); parts.push(bytes); offset += bytes.length;
  }
  parts[0].writeUInt32LE(0x35f3f, 0);
  parts[0].writeUInt32LE(offset, 4);
  parts.push(internal(directory));
  return { bytes: Buffer.concat(parts), offsets, strings, positions };
}

function parse(bytes) {
  // A nonzero byteOffset catches accidental DataView use of the whole Buffer.
  const padded = Buffer.concat([Buffer.alloc(7, 0xcc), bytes, Buffer.alloc(7, 0xcc)]);
  const parser = new HlpParser(padded.subarray(7, 7 + bytes.length));
  assert.equal(parser.parse(), true, parser.error);
  return parser;
}
for (const [flags, cross] of [[4, false], [8, false], [0, false], [0, true]]) {
  const f = fixture(flags, cross), p = parse(f.bytes);
  assert.deepEqual(p.topics, [
    { title: 'First', text: f.strings[1].replace(/\0/g, '\n') },
    { title: 'Second', text: f.strings[3].replace(/\0/g, '\n') },
  ]);
  assert.equal(p.helpTitle, 'Fixture');
  assert(!JSON.stringify(p.topics).includes('TitleMacroMustRemainData'));
}
// HC30 flags are not HC31 compression selectors. Text uses type 1, links
// are relative physical byte distances, and the empty last header is a sentinel.
for (const flags of [0, 4, 8, 10]) for (const cross of [false, true]) {
  const f = fixture(flags, cross, true), p = parse(f.bytes);
  assert.equal(p.helpTitle, 'Fixture');
  assert.deepEqual(p.topics, [
    { title: 'First', text: f.strings[1].replace(/\0/g, '\n') },
    { title: 'Second', text: f.strings[3].replace(/\0/g, '\n') },
  ]);
}
const padded30 = fixture(10, false, true, true);
assert.equal(padded30.positions[2], 2060, 'next header skips a short block tail and block header');
assert.deepEqual(parse(padded30.bytes).topics.map(t => t.text),
  [padded30.strings[1], padded30.strings[3]].map(s => s.replace(/\0/g, '\n')));
// Neighbors: both conventional terminators and HC30's forward-to-EOF
// sentinel must omit only the sentinel, preserving the preceding text.
for (const terminal of [0, -1, 33]) {
  const f = fixture(10, false, true);
  f.bytes.writeInt32LE(terminal, f.offsets['|TOPIC'] + 9 + f.positions.at(-1) + 12);
  assert.equal(parse(f.bytes).topics.length, 2);
}
for (const corrupt of [
  (f, base) => f.bytes.writeInt32LE(-1, base + 12 + 8), // HC31 first backward link
  (f, base) => f.bytes.writeInt32LE(f.positions[0], base + f.positions[1] + 8), // absolute previous
  (f, base) => f.bytes.writeInt32LE(1, base + f.positions[1] + 12), // overlaps record
  (f, base) => f.bytes.writeInt32LE(2048 - 12, base + 12 + 12), // targets physical block header
  (f, base) => f.bytes.writeInt32LE(2040 - 12, base + 12 + 12), // header crosses block
  (f, base) => f.bytes.writeInt32LE(0x7fffffff, base + 12 + 12), // past EOF
  (f, base) => { f.bytes[base + f.positions[1] + 20] = 0x20; }, // HC31 text type
  (f, base) => f.bytes.writeUInt32LE(0x100001, base + f.positions[1]), // span bound
  (f, base) => f.bytes.writeUInt32LE(0x100001, base + f.positions[1] + 4), // impossible text
  (f, base) => f.bytes.writeInt32LE(32, base + f.positions.at(-1) + 12), // malformed sentinel
]) {
  const f = fixture(10, true, true);
  corrupt(f, f.offsets['|TOPIC'] + 9);
  const p = new HlpParser(f.bytes);
  assert.equal(p.parse(), false);
  assert.deepEqual(p.topics, []);
  assert(p.error);
}
const minor16 = fixture(10, true, true);
minor16.bytes.writeUInt16LE(16, minor16.offsets['|SYSTEM'] + 9 + 2);
assert.equal(parse(minor16.bytes).topics.length, 2);
// Flags 10 are valid for HC30, but still unsupported for HC31/HCW.
const unsupportedFlags = new HlpParser(fixture(10).bytes);
assert.equal(unsupportedFlags.parse(), false);
assert.deepEqual(unsupportedFlags.topics, []);
// Both supported offline consumers must also work without external fixtures.
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'hlp-parser-'));
try {
  for (const hc30 of [false, true]) {
    const f = fixture(hc30 ? 10 : 4, false, hc30), file = path.join(temporary, 'authored.hlp');
    fs.writeFileSync(file, f.bytes);
    for (const tool of ['hlp-fulltext.js', 'hlp-parse-topic.js']) {
      const output = cp.execFileSync(process.execPath, [path.join(root, 'tools', tool), file], {encoding:'utf8'});
      assert(output.includes('=== Topic 0: First ==='));
      assert(output.includes(f.strings[1].replace(/\0/g, '\n')));
      assert(output.includes('=== Topic 1: Second ===\nEnd of second topic.\n'));
      assert(!output.includes('TitleMacroMustRemainData'));
    }
  }
} finally { fs.rmSync(temporary, {recursive:true, force:true}); }
// Malformed input must not return success with a partial or garbled topic.
for (const corrupt of [
  f => { f.bytes[f.offsets['|TOPIC'] + 9 + 12] = 1;
    f.bytes.fill(0, f.offsets['|TOPIC'] + 9 + 13, f.offsets['|TOPIC'] + 9 + 15); },
  f => f.bytes.writeUInt32LE(0x7fffffff, f.offsets['|TOPIC'] + 4),
  f => f.bytes.writeUInt32LE(99, f.offsets['|TOPIC'] + 9 + 4),
  f => f.bytes.writeUInt32LE(14, f.offsets['|TOPIC'] + 4),
]) {
  const f = fixture(); corrupt(f);
  const p = new HlpParser(f.bytes);
  assert.equal(p.parse(), false);
  assert.deepEqual(p.topics, []);
  assert(p.error);
}
for (const change of [
  (b, off) => b.writeInt32LE(12, off + 12), // self-link
  (b, off) => b.writeUInt32LE(20, off + 16), // invalid DataLen1
  (b, off) => b.writeUInt32LE(0xffffff, off + 4), // impossible text length
  (b, off) => b.writeInt32LE(7, off + 8), // wrong backward link
  (b, off) => { b[off + 20] = 0x7f; }, // unknown record remains unknown
]) {
  const f = fixture(0); change(f.bytes, f.offsets['|TOPIC'] + 9 + 12);
  const p = new HlpParser(f.bytes);
  assert.equal(p.parse(), false);
  assert.deepEqual(p.topics, []);
}

// Protect existing phrase-table output without claiming it is fully decoded.
const protectedTopics = {
  'calc.hlp': 'fd3c9c83e404cb3029045098069c81e1c77565a559499faf1a969ebf9e1d7509',
  'freecell.hlp': 'a4be58472f1c6fe20212c6d732c13b657c4d92e4b8aded241da84902af8fd6b7',
  'mspaint.hlp': '82e0833ca038d742e2fa4e48de352bd0b0c2ca13b62bdb0536ed9a5a9f6f2673',
  'notepad.hlp': 'b6e63bd6249208985735b28de82ecd5eed6fa7991ca2b0cf068dcd123cab504d',
  'sol.hlp': 'd8231d9f81dec7795cbd322c778f11438a5655cc609a8ef1512be4271713b901',
  'wordpad.hlp': '4ac58658d1c658ea716925d6c559d615cc4ba6059db920ba640aa6b288da9430',
};
for (const [file, expected] of Object.entries(protectedTopics)) {
  const target = path.join(__dirname, 'binaries/help', file);
  if (!fs.existsSync(target)) { console.log('SKIP missing optional HLP:', file); continue; }
  assert.equal(hash(JSON.stringify(parse(fs.readFileSync(target)).topics)), expected, file);
}
const manual = path.join(__dirname, 'binaries/candidates/qbob/qbob.hlp');
if (fs.existsSync(manual)) {
  const bytes = fs.readFileSync(manual);
  assert.equal(hash(bytes), '063e7e65adbe04db46720aa76eb526b95be5a246d9f2c4a5bde35f222b13260c',
    'exact original manual pin');
  const p = parse(bytes);
  assert.equal(p.topics.length, 10);
  assert.deepEqual(p.topics.slice(1, 4).map(t => t.title),
    ['Game Characters', 'Game Environment', 'Menu Items']);
  assert.equal(p.topics[5].title, 'Getting Started');
  assert.deepEqual(p.topics.map(t => t.text.length), [475,2998,2769,7251,837,1811,1627,2798,2,0]);
  assert(p.topics[3].text.includes('F1'));
  assert(p.topics[3].text.includes('F4'));
  assert(!p.topics[5].text.includes('Menu Items'));
  for (const tool of ['hlp-fulltext.js', 'hlp-parse-topic.js']) {
    const output = cp.execFileSync(process.execPath, [path.join(root, 'tools', tool), manual], {encoding:'utf8'});
    for (const [index, topic] of p.topics.entries()) {
      assert(output.includes(`=== Topic ${index}: ${topic.title} ===\n${topic.text}`), tool);
    }
  }
  console.log('PASS original QBob manual and both existing consumers (no game execution)');
} else console.log('SKIP original QBob manual absent; authored fixtures still required');
console.log('PASS authored compressed/literal HLP, boundaries, malformed records, available protected HLPs');
