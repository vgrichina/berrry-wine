#!/usr/bin/env node
'use strict';

// Review regression for the synchronous host decoder, not a second API matrix.
// The public compiled-x86 ABI/shared-allocation test is test-volume-label-shared-input-1258.js.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../lib/host-imports.js'), 'utf8');
const start = source.indexOf('  host.fs_set_volume_label = ');
const end = source.indexOf('\n  };', start);
assert(start >= 0 && end > start, 'exact production decoder exists');
const decoder = source.slice(start, end + '\n  };'.length);

for (const placement of ['exports', 'instance']) {
  const memory = new Uint8Array(512).fill(0xa6);
  const before = Buffer.from(memory);
  const original = new Map([['c', 'ORIGINAL'], ['q', 'OTHER']]);
  const vfs = { cwd: 'C:\\', volumeLabels: new Map(original) };
  const ctx = { vfs, getMemory: () => memory.buffer };
  const reads = [], failure = new Error('authority read refused');
  let fail = true;
  const exports = { guest_read8(address) {
    assert.equal(this, exports, 'export receiver preserved');
    reads.push(address);
    if (fail && reads.length === 2) throw failure;
    return Buffer.from('NEW')[address - 0x80000010];
  } };
  if (placement === 'exports') ctx.exports = exports;
  else ctx.instance = { exports };
  const host = {};
  vm.runInNewContext(decoder, { host, ctx, Uint8Array, Map,
    _guestToWasm() { assert.fail('authority input must never use linear translation'); } });
  assert.throws(() => host.fs_set_volume_label(3, 0x80000010, 3), e => e === failure);
  assert.deepEqual(vfs.volumeLabels, original, 'failed copy publishes no partial label');
  assert.deepEqual(reads, [0x80000010, 0x80000011], 'throw propagates immediately');
  assert.deepEqual(Buffer.from(memory), before, 'failed read changes no linear byte');
  reads.length = 0; fail = false;
  assert.equal(host.fs_set_volume_label(3, 0x80000010, 3), 0, 'synchronous scalar result');
  assert.deepEqual(reads, [0x80000010, 0x80000011, 0x80000012], 'exact bounded copy');
  assert.deepEqual(vfs.volumeLabels, new Map([['c', 'NEW'], ['q', 'OTHER']]));
  assert.deepEqual(Buffer.from(memory), before, 'successful read changes no linear byte');
  assert.deepEqual(Object.keys(host), ['fs_set_volume_label'], 'no retained decoder state');
}
console.log('host-file decoder review PASS: both export receivers, read failure propagation, atomic label publication, exact reads and full linear-memory guards');
