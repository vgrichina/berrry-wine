#!/usr/bin/env node
'use strict';
// Exact production AST/scanner controls only: no compilation or execution.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const {parseSource} = require('./watx');
const {scanWat, check, loadReviews} = require('./callback-ownership-census');
const census = require('./callback-ownership-census.json');
// Production uses the immutable inventory plus its existing anchored reviews.
// Do not substitute fixture hashes for those reviews in the live-source check.
const reviews = loadReviews();
// Independently pinned scanner fixtures (2026-12-20). These are test-only AST
// identities, never production review records or ownership evidence. A future
// reviewed body change still requires explicitly inspecting these controls.
const fixtureSHA256 = {
  $th_ret: '67368fd2e927dbae6d72bcd5c7ecb0f6f1f24c2cee60a75285af229d608e62df',
  $th_ret_imm: 'ddf71f66a9ae1354a0d8ec3a27cc0955f266fd1ca3ebfd63570dc348a64d1373',
  $th_pop_run_ret: '0b98fea9a2edf615538b65c3f772397f68d0a8b81afe809b5d6ad79edf3c95dc',
  $win32_dispatch: '8eb1855b1126abf85b02e148b2c80022cb523b2ec7d4fbd4bfa16ce7f5626e97',
  $win32_dispatch_inner: '435450220c77b8b8e39a5b5cf0420d121a1652eb2254e3418e9f7f92a6653005',
  $null_transfer_record: '35dc60ab9de8207bf6d503c45d3fe6ba216a13dfd734a83dd82136c024c24f0f',
  $null_transfer_check: '916aedc721854fb4359d8e91b4cc35130d0f6f5219fc1186e4ac06d2f3d3cae6',
  $run: '6136902eb52b5403ee4c74692d165537fbd595b6d4fa8ffb720d45e8bfb747a5',
};
const groups = {
  'src/05-alu.wat': ['$th_ret', '$th_ret_imm', '$th_pop_run_ret'],
  'src/09b-dispatch.wat': ['$win32_dispatch', '$win32_dispatch_inner'],
  'src/13-exports.wat': ['$null_transfer_record', '$null_transfer_check', '$run'],
};
const render = node => Array.isArray(node) ? `(${node.slice(1).map(render).join(' ')})` : node;
function walk(node, visit) {
  if (!Array.isArray(node)) return;
  visit(node);
  for (const child of node.slice(2)) walk(child, visit);
}
let producers = 0, negatives = 0, targetControls = 0, guardControls = 0;
let reviewControls = 0, productionMutationControls = 0;
for (const [file, names] of Object.entries(groups)) {
  const forms = parseSource(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), file);
  for (const name of names) {
    const fn = forms.find(n => n[1] === 'func' && n[2] === name);
    assert(fn, name);
    const scan = tree => scanWat(render(tree), file);
    const entry = census.entries.find(e => e.file === file && e.name === name);
    assert(entry && entry.reason.includes('2026-10-28') && entry.reason.includes('pending'));
    const original = scan(fn);
    const productionLock = {version: 1, entries: [entry]};
    const producerReviews = {version: reviews.version, revisions: reviews.revisions.filter(
      r => r.file === file && r.name === name)};
    assert.deepStrictEqual(check(original, productionLock, producerReviews), [], `${name}: production reviews`);
    const identityError = `changed producer ${file}:${name} (sha256); review its lifetime`;
    if (original[0].sha256 !== entry.sha256) {
      // Real reviewed bodies must fail without their review, with a stale
      // reviewed output, or with a broken immutable-baseline anchor.
      assert.strictEqual(producerReviews.revisions.length, 1);
      assert.deepStrictEqual(check(original, productionLock), [identityError]);
      const stale = structuredClone(producerReviews);
      stale.revisions[0].sha256 = entry.sha256;
      assert.deepStrictEqual(check(original, productionLock, stale), [identityError]);
      const broken = structuredClone(producerReviews);
      broken.revisions[0].baseSHA256 = '0'.repeat(64);
      const errors = check(original, productionLock, broken);
      assert(errors.includes(`invalid anchored producer review ${file}:${name}`));
      assert(errors.includes(identityError));
      reviewControls += 3;
    }
    const lock = {version: 1, entries: [{...entry, sha256: fixtureSHA256[name]}]};
    assert.strictEqual(original[0].sha256, fixtureSHA256[name], `${name}: independent scanner fixture pin`);
    assert.deepStrictEqual(check(original, lock), []);
    producers++;
    assert(check(original, {version: 1, entries: []}).some(e => e.includes('unknown producer')));
    negatives++;
    for (const ownership of [undefined, 'covered', 'proven']) {
      assert(check(original, {version: 1, entries: [{...entry, ownership}]}).some(e => e.includes('unsupported ownership assertion')));
      negatives++;
    }
    const body = structuredClone(fn);
    body.push([0, 'nop']);
    const changed = scan(body);
    assert.strictEqual(JSON.stringify(changed[0].targets), JSON.stringify(entry.targets));
    assert.strictEqual(JSON.stringify(changed[0].boundaryCalls), JSON.stringify(entry.boundaryCalls));
    assert(check(changed, lock).some(e => e.includes('(sha256)')), `${name}: body identity`);
    negatives++;
    assert.deepStrictEqual(check(changed, productionLock, producerReviews), [identityError],
      `${name}: existing production review cannot admit an unreviewed body mutation`);
    productionMutationControls++;
    if (entry.targets.length) {
      const tree = structuredClone(fn);
      let done = false;
      walk(tree, n => {
        if (!done && n[1] === 'global.set' && n[2] === '$eip') {
          n[3] = [0, 'i32.const', '1234567']; done = true;
        }
      });
      assert(done);
      const actual = scan(tree);
      const hashOnly = {version: 1, entries: [{...entry, sha256: actual[0].sha256}]};
      assert(check(actual, hashOnly).some(e => e.includes('(targets)')), `${name}: hash refresh cannot hide changed EIP target`);
      negatives++; targetControls++;
    }
    if (['$null_transfer_record', '$null_transfer_check'].includes(name)) {
      // Removing invalidation/route guards must still reject despite unchanged
      // EIP-write count. The current-token guard also pins its boundary call.
      for (let i = 0; i < fn.length; i++) {
        if (!Array.isArray(fn[i]) || fn[i][1] !== 'if') continue;
        const tree = structuredClone(fn); tree.splice(i, 1);
        assert(check(scan(tree), lock).some(e => /changed producer|stale producer/.test(e)), `${name}: omitted guard ${i}`);
        negatives++; guardControls++;
      }
      const actual = scan(fn);
      const wrongBoundary = {version: 1, entries: [{...entry, boundaryCalls: []}]};
      assert(check(actual, wrongBoundary).some(e => e.includes('(boundaryCalls)')));
      negatives++;
      walk(fn, n => {
        if (n[1] === 'global.set') assert(String(n[2]).startsWith('$null_transfer_'));
        if (n[1] === 'call') assert.strictEqual(n[2], '$invocation_current');
      });
      assert.strictEqual(entry.writes, 0);
      assert.strictEqual(entry.ownershipWrites, undefined);
    }
  }
}
assert.strictEqual(producers, 8);
assert.strictEqual(targetControls, 6);
assert.strictEqual(guardControls, 10);
assert.strictEqual(reviewControls, 18);
assert.strictEqual(productionMutationControls, 8);
console.log(JSON.stringify({verdict: 'PASS_SOURCE_INVENTORY_ONLY', producers, negatives,
  targetControls, guardControls, reviewControls, productionMutationControls,
  ownership: 'pending', runtime: 'UNQUALIFIED', writer: 'UNPROVEN'}));
