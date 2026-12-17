'use strict';

// Reviewers can demand one complete literal file without requiring a second
// disk copy of the target. Each operation still decodes against an authenticated
// permanent base and awaits the real decoder and both pipe EOFs.
const { Writable, PassThrough } = require('node:stream');
const crypto = require('node:crypto');
const E = require('./evidence-exact-store.cjs');

async function consume(store, recipeFile, write) {
  return store.exclusive(async dir => {
    const r = store.recipe(recipeFile);
    store.check(store.baseReservation(r) + E.HWM);
    const hash = crypto.createHash('sha256'); let bytes = 0;
    const sink = new Writable({ highWaterMark: E.HWM, write(b, enc, cb) {
      bytes += b.length;
      if (bytes > r.pin.bytes) return cb(Error('consumer overflow'));
      hash.update(b);
      try {
        const pending = write?.(b);
        if (pending?.then) pending.then(() => cb(), cb);
        else cb();
      } catch (e) { cb(e); }
    }});
    const close = await store.decode(recipeFile, dir, [sink]);
    const actual = { bytes, sha256: hash.digest('hex') };
    if (!E.equal(actual, r.pin)) throw Error('consumer identity');
    return { ...actual, close, streamed: true };
  });
}

async function compare(store, recipeFile, source) {
  const recovered = new PassThrough({ highWaterMark: E.HWM });
  const compared = E.compareStreams(recovered, source);
  const decoded = consume(store, recipeFile, b => new Promise((resolve, reject) => {
    recovered.write(b, e => e ? reject(e) : resolve());
  })).then(result => { recovered.end(); return result; }, e => { recovered.destroy(e); throw e; });
  // An error in either stream must still join the decoder, both pipe EOFs,
  // and the independent source iterator before returning a failed comparison.
  const results = await Promise.allSettled([compared, decoded]);
  const failure = results.find(r => r.status === 'rejected');
  if (failure) throw failure.reason;
  return { ...results[1].value, everyByteCompared: true };
}

async function read(store, recipeFile) {
  const chunks = [];
  const verified = await consume(store, recipeFile, b => chunks.push(b));
  // The byte count is independently checked before this bounded materialization
  // becomes visible to a synchronous original reviewer.
  return { ...verified, data: Buffer.concat(chunks, verified.bytes) };
}

async function verifyRows(store, rows, recipes, recovery) {
  recovery.checkInventory(rows);
  const files = [], metadata = [];
  for (const row of rows) {
    if (row.kind !== 'file') { metadata.push(row); continue; }
    const recipe = recipes[row.path];
    if (!recipe || !E.equal(store.recipe(recipe.recipeFile).pin, row)) throw Error('recovery identity ' + row.path);
    const actual = await consume(store, recipe.recipeFile);
    if (!E.equal(actual, row)) throw Error('recovery identity ' + row.path);
    files.push({ ...row, recovered: { bytes: actual.bytes, sha256: actual.sha256 } });
  }
  return { pass: true, files, metadata, metadataPin: recovery.pin(Buffer.from(JSON.stringify(metadata))) };
}

module.exports = { consume, read, compare, verifyRows };
