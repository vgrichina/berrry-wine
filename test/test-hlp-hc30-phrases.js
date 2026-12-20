// Authored offline HC30 data only; no shipped assets, downloads or native Help.
'use strict';
const assert = require('assert/strict');
const crypto = require('crypto');
const cp = require('child_process');
const path = require('path');
const { HlpParser } = require('../lib/hlp-parser');
const hash = b => crypto.createHash('sha256').update(b).digest('hex');
function fixture({cross = false, literal = false, high = false, minor16 = false} = {}) {
  const phrases = high ? Array.from({length: 1800}, (_, i) => `phrase${i}`)
    : ['First title', 'Alpha beta', 'Second title'];
  const ref = (i, space = false) => {
    const code = i * 2 + Number(space);
    return Buffer.from([1 + (code >>> 8), code & 255]);
  };
  const first = Buffer.concat([ref(high ? 1799 : 1, true), Buffer.from('Z\0\0\xe9\x80', 'latin1'),
    Buffer.from('X'.repeat(cross ? 4300 : 0))]);
  const expanded = `${phrases[high ? 1799 : 1]} Z\0\0\xe9\x80${'X'.repeat(cross ? 4300 : 0)}`;
  const strings = ['First title\0MacroStaysData()\0', expanded, 'Second title\0', 'End\0'];
  const sources = [Buffer.concat([ref(0), Buffer.from('\0MacroStaysData()\0')]), first,
    high ? Buffer.from(strings[2]) : Buffer.concat([ref(2), Buffer.from([0])]), Buffer.from(strings[3])];
  if (high) sources[0] = Buffer.from(strings[0]);
  if (literal) { sources[1] = Buffer.from('\x01\x02\0\xe9\x80', 'latin1'); strings[1] = sources[1].toString('latin1'); }
  const records = sources.map((src, i) => {
    const d1 = i % 2 ? 38 : 33, b = Buffer.alloc(d1 + src.length);
    b.writeUInt32LE(b.length); b.writeUInt32LE(Buffer.byteLength(strings[i], 'latin1'), 4);
    b.writeUInt32LE(d1, 16); b[20] = i % 2 ? 1 : 2; src.copy(b, d1); return b;
  });
  const sentinel = Buffer.alloc(33); sentinel.writeUInt32LE(33); sentinel.writeUInt32LE(33, 16); sentinel[20] = 2;
  records.push(sentinel);
  let at = 0; const chunks = [], positions = [];
  for (const r of records) {
    if (2036 - at % 2036 < 21) { const n = 2036 - at % 2036; chunks.push(Buffer.alloc(n, 0xcc)); at += n; }
    positions.push(12 + Math.floor(at / 2036) * 2048 + at % 2036); chunks.push(r); at += r.length;
  }
  records.forEach((r, i) => {
    r.writeInt32LE(i ? positions[i] - positions[i - 1] : 0, 8);
    r.writeInt32LE(i + 1 < records.length ? positions[i + 1] - positions[i] : 33, 12);
  });
  const flat = Buffer.concat(chunks), blocks = [];
  for (let i = 0; i < flat.length; i += 2036) {
    const h = Buffer.alloc(12); h.writeInt32LE(-1); h.writeInt32LE(i ? -1 : 12, 4);
    blocks.push(h, flat.subarray(i, i + 2036));
  }
  const phraseHeader = minor16 ? 8 : 4;
  const tableSize = (phrases.length + 1) * 2, ph = Buffer.alloc(phraseHeader + tableSize);
  ph.writeUInt16LE(phrases.length); ph.writeUInt16LE(0x100, 2);
  let off = tableSize;
  phrases.forEach((s, i) => { ph.writeUInt16LE(off, phraseHeader + i * 2); off += s.length; });
  ph.writeUInt16LE(off, phraseHeader + phrases.length * 2);
  let image = Buffer.from(phrases.join(''));
  if (minor16) {
    ph.writeUInt32LE(image.length, 4);
    // Independent literal-only LZ77 stream; large dictionary exceeds 16K.
    const chunks = [];
    for (let i = 0; i < image.length; i += 8) chunks.push(Buffer.from([0]), image.subarray(i, i + 8));
    image = Buffer.concat(chunks);
  }
  const system = Buffer.alloc(20); system.writeUInt16LE(0x36c); system.writeUInt16LE(minor16 ? 16 : 15, 2);
  system.writeUInt16LE(10, 10); system.write('Fixture\0', 12);
  const internals = {'|SYSTEM': system, '|Phrases': Buffer.concat([ph, image]), '|TOPIC': Buffer.concat(blocks)};
  const dir = Buffer.alloc(38 + 256); dir.writeUInt16LE(0x293b); dir.writeUInt16LE(256, 4);
  dir.writeUInt16LE(1, 30); dir.writeUInt16LE(1, 32); dir.writeUInt16LE(3, 40);
  dir.writeUInt16LE(0xffff, 42); dir.writeUInt16LE(0xffff, 44);
  const file = Buffer.alloc(16), parts = [file], offsets = {}; let fileAt = 16, entry = 46;
  const internal = data => { const h = Buffer.alloc(9); h.writeUInt32LE(data.length + 9); h.writeUInt32LE(data.length, 4); return Buffer.concat([h, data]); };
  for (const [name, data] of Object.entries(internals)) {
    offsets[name] = fileAt; dir.write(name + '\0', entry); entry += name.length + 1;
    dir.writeUInt32LE(fileAt, entry); entry += 4; const b = internal(data); parts.push(b); fileAt += b.length;
  }
  file.writeUInt32LE(0x35f3f); file.writeUInt32LE(fileAt, 4); parts.push(internal(dir));
  return {bytes: Buffer.concat(parts), offsets, positions, phrases, expected: [
    {title: 'First title', text: strings[1].replace(/\0/g, '\n')}, {title: 'Second title', text: 'End\n'}]};
}
function parse(bytes) { const p = new HlpParser(bytes); assert.equal(p.parse(), true, p.error); return p; }
for (const options of [{}, {cross:true}, {literal:true}, {high:true}, {cross:true, high:true},
  {minor16:true}, {minor16:true, high:true, cross:true}]) {
  const f = fixture(options), p = parse(f.bytes);
  assert.deepEqual(p.topics, f.expected); assert.deepEqual(p.phrases, f.phrases);
  assert.equal(p.helpTitle, 'Fixture');
}
for (const terminal of [0, -1, 33]) {
  const f = fixture({cross:true});
  f.bytes.writeInt32LE(terminal, f.offsets['|TOPIC'] + 9 + f.positions.at(-1) + 12);
  assert.deepEqual(parse(f.bytes).topics, f.expected);
}
for (const mutate of [
  (f, p) => f.bytes.writeUInt32LE(0x1000000, p + 4),
  (f, p) => f.bytes.writeUInt32LE(1, p + 4),
  (f, p) => { f.bytes[p + 16] = 1; f.bytes[p + 17] = 0xff; f.bytes[p + 18] = 0xff; },
  (f, p) => f.bytes.writeUInt32LE(17, f.offsets['|Phrases'] + 4),
]) {
  const f = fixture({minor16:true}); mutate(f, f.offsets['|Phrases'] + 9);
  const p = new HlpParser(f.bytes); assert.equal(p.parse(), false); assert.deepEqual(p.topics, []); assert(p.error);
}
// Feed genuine bytes through the existing CLI entry points without disk assets.
function consumers(bytes, expected) {
  for (const name of ['hlp-fulltext.js', 'hlp-parse-topic.js']) {
    // Node's child stdin is a socket here; cat supplies a real pipe which
    // readFileSync('/dev/stdin') can reopen, without a temporary HLP file.
    const output = cp.execFileSync('/bin/sh', ['-c', 'cat | "$1" "$2" /dev/stdin',
      'hlp-consumer', process.execPath, path.join(__dirname, '../tools', name)],
      {input: bytes, encoding: 'utf8', timeout: 5000});
    for (const [i, topic] of expected.entries()) {
      assert(output.includes(`=== Topic ${i}: ${topic.title} ===\n${topic.text}`), name);
    }
  }
}
const cli = fixture({cross:true}); consumers(cli.bytes, cli.expected);
for (const mutate of [
  (f, t, p) => f.bytes.writeUInt16LE(0, p + 2),
  (f, t, p) => f.bytes.writeUInt16LE(0xffff, p),
  (f, t, p) => f.bytes.writeUInt16LE(0, p + 4),
  (f, t, p) => f.bytes.writeUInt16LE(0xffff, p + 6),
  (f, t, p) => f.bytes.writeUInt16LE(8, p + 10), // decreasing/final offset
  (f, t) => f.bytes.writeUInt32LE(3, f.offsets['|Phrases'] + 4),
  (f, t) => f.bytes.writeInt32LE(1, t + 12),
  (f, t) => f.bytes.writeInt32LE(-1, t + 8),
  (f, t) => f.bytes.writeUInt32LE(20, t + 16),
  (f, t) => { f.bytes[t + 20] = 0x20; },
  (f, t) => f.bytes.writeUInt32LE(0x100001, t + 4),
  (f, t) => f.bytes.writeUInt32LE(1, t + 4), // expanded payload length mismatch
  (f, t) => f.bytes.writeUInt32LE(100, t + 4), // source exhausted before expanded length
  (f, t) => f.bytes.writeUInt32LE(9, t + 4), // valid phrase exceeds declared output
  (f, t) => { f.bytes[t + 38] = 15; f.bytes[t + 39] = 255; }, // absent phrase
  (f, t) => { f.bytes.writeUInt32LE(39, t); }, // truncated phrase token
  (f, t) => f.bytes.writeInt32LE(2048 - f.positions[1], t + 12), // targets block header
  (f, t) => f.bytes.writeInt32LE(32, f.offsets['|TOPIC'] + 9 + f.positions.at(-1) + 12),
]) {
  const f = fixture(), t = f.offsets['|TOPIC'] + 9 + f.positions[1];
  mutate(f, t, f.offsets['|Phrases'] + 9);
  const p = new HlpParser(f.bytes); assert.equal(p.parse(), false); assert.deepEqual(p.topics, []); assert(p.error);
}
// Original Alien Force remains a literal HC30 regression; explicit RAM input
// keeps original assets out of the repository and the default test hermetic.
if (process.env.HC30_ALIEN_BASE64) {
  const bytes = Buffer.from(process.env.HC30_ALIEN_BASE64, 'base64');
  assert.equal(hash(bytes), 'a2c2919177d8cd1807478606e3bed4f8f9f66076c9a7c805750247563e26b6a4');
  const p = parse(bytes); assert.equal(p.topics.length, 1); assert.equal(p.topics[0].text.length, 1233);
  assert.equal(hash(JSON.stringify(p.topics)), '86eae7f312fb507539e91a7e9f36956b526f8ba8d4b5f12f1476de2e840a306c');
  console.log('PASS pinned original Alien Force 1233-byte literal Help identity');
}
// Optional explicit input only; no scratch dependency or copyrighted fixture in Git.
// Independent RAM decoder before implementation matched 10408's complete raw
// 18-record / 2470-byte digest 9af18e32..., including both titles and sentinel.
if (process.env.HC30_ORIGINAL_BASE64) {
  const bytes = Buffer.from(process.env.HC30_ORIGINAL_BASE64, 'base64');
  assert.equal(hash(bytes), '40b4423f204367fa8617e68108a1a86e200fec8af9434fe49c12d9030825c6f1');
  const p = parse(bytes); assert.equal(p.phrases.length, 46);
  assert.deepEqual(p.topics.map(t => [t.title, t.text.length]), [['Instructions',1261], ['Revisions',1188]]);
  assert.equal(hash(JSON.stringify(p.topics)), 'd410850119ca41be3401e6024eb9fc30e18da1455c7b8cac11c3e0431cb8c7ad');
  consumers(bytes, p.topics);
  console.log('PASS pinned original WinRisk complete two-topic Help identity');
}
console.log('PASS authored HC30 phrases/literal/multitopic/crossblock/relativechain/sentinel/bounds');
