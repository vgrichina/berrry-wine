#!/usr/bin/env node
'use strict';
// snapshot-part.js -- print one host part of a .wasnap as JSON.
//
//   tl;dr
//   node tools/snapshot-part.js FILE.wasnap            list the HOST part ids
//   node tools/snapshot-part.js FILE.wasnap PART       that part's json
//   node tools/snapshot-part.js FILE.wasnap META       the META chunk (Worker
//                                                      descriptors included)
//   (codec-encoded: Maps/classes appear in the codec's tagged form; blobs
//   are counted, not printed)
const { readSnapshot, decodeHost } = require('../lib/snapshot/format');

const [file, part] = process.argv.slice(2);
if (!file) {
  console.error('usage: node tools/snapshot-part.js FILE.wasnap [PART]');
  process.exit(2);
}
const chunks = readSnapshot(file);
if (part === 'META') {
  console.log(JSON.stringify(JSON.parse(chunks.find(c => c.tag === 'META').data.toString('utf8')), null, 1));
  process.exit(0);
}
const hosts = chunks.filter(c => c.tag === 'HOST');
if (!part) {
  for (const c of hosts) console.log(c.id);
  process.exit(0);
}
const chunk = hosts.find(c => c.id === part);
if (!chunk) {
  console.error(`no HOST part ${part}; have: ${hosts.map(c => c.id).join(', ')}`);
  process.exit(1);
}
// HOST data: JSON {v} header, a NUL, then the encodeHost payload (session.js).
const z = chunk.data.indexOf(0);
const { json, blobs } = decodeHost(chunk.data.subarray(z + 1));
console.log(JSON.stringify(json, null, 1));
if (blobs.length) console.log(`(${blobs.length} blobs)`);
