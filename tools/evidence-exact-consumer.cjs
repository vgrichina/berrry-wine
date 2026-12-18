'use strict';

// Reviewers can demand one complete literal file without requiring a second
// disk copy of the target. Each operation still decodes against an authenticated
// permanent base and awaits the real decoder and both pipe EOFs.
const { Writable, PassThrough, Transform } = require('node:stream');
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
  return store.exclusive(dir => compareInScope(store, recipeFile, source, dir));
}
async function compareInScope(store, recipeFile, source, dir, preparedBase) {
    const r = store.recipe(recipeFile);
    store.check(store.baseReservation(r) + 4 * E.HWM);
    const input = await store.ingestSource(typeof source === 'function' ? source : async () => source, { bounded: true });
    const recovered = new PassThrough({ highWaterMark: E.HWM });
    const reference = new PassThrough({ highWaterMark: E.HWM });
    const endpointsClosed = [recovered, reference].map(stream => {
      // A decoder may fail before attaching its sink pipeline. Keep an error
      // observer through actual destruction, while task failures retain causes.
      stream.on('error', () => {});
      return new Promise(resolve => stream.once('close', resolve));
    });
    const hash = crypto.createHash('sha256'); let bytes = 0;
    const meter = new Transform({ highWaterMark: E.HWM, transform(b, enc, cb) {
      bytes += b.length; hash.update(b);
      cb(bytes > r.pin.bytes ? Error('independent source overflow') : null, b);
    }, flush(cb) {
      cb(E.equal({ bytes, sha256: hash.digest('hex') }, r.pin) ? null : Error('independent source identity'));
    }});
    // Open a fresh source for EACH cold verifier. Its actual asynchronous
    // destroy/close joins the same exclusive scope as decoder and comparator.
    const stop = e => { recovered.destroy(e); reference.destroy(e); throw e; };
    const compared = E.compareStreams(recovered, reference).catch(stop);
    const decoded = store.decode(recipeFile, dir, [recovered], preparedBase).catch(stop);
    const sourced = E.joinStreams([input, meter, reference], 'cold-source', store.options.timeoutMs).catch(stop);
    const results = await Promise.allSettled([compared, decoded, sourced]);
    await Promise.all(endpointsClosed);
    const failures = results.filter(r => r.status === 'rejected').map(r => r.reason);
    if (failures.length) {
      const error = new AggregateError(failures, 'cold comparison failed: ' + failures.map(e => e.message).join('; '));
      const pending = failures.filter(e => e.pendingCleanup).map(e => e.pendingCleanup);
      if (pending.length) error.pendingCleanup = Promise.all(pending);
      error.proofJoins = results.map(r => r.status === 'fulfilled' ? { joined: true, close: r.value || null } :
        { joined: true, error: r.reason.message, close: r.reason.streamClose || null });
      throw error;
    }
    return { ...r.pin, close: results[1].value, sourceClose: results[2].value, streamed: true, everyByteCompared: true };
}

// Every target has its own decoder and freshly opened original source. One
// exclusive batch holds at most one prepared disk dictionary. The decoder
// reopens its encoded base and verifies all dictionary bytes before AND after
// each CLI process; neither a successful validation nor an allocation is cached.
async function compareMany(store, rows, onRow = async () => {}, beforeRow = async () => {}) {
  if (!Array.isArray(rows) || !rows.length || rows.length > 4096) throw Error('bounded comparison rows required');
  return store.exclusive(async dir => {
    const fs = require('node:fs');
    let activeBase, objects = 0, bytes = 0, dictionaries = 0;
    const dictionaryCloses = [];
    for (const row of rows) {
      await beforeRow(row);
      const recipe = store.recipe(row.recipeFile);
      let prepared;
      if (store.options.decoder !== 'memory' && recipe.base) {
        if (activeBase !== recipe.base.id) {
          if (fs.existsSync(dir + '/base.raw')) fs.unlinkSync(dir + '/base.raw');
          store.check(store.baseReservation(recipe) + 4 * E.HWM);
          await store.baseFile(recipe.base, dir, close => dictionaryCloses.push(close));
          activeBase = recipe.base.id; dictionaries++;
        }
        prepared = dir + '/base.raw';
      }
      const proof = await compareInScope(store, row.recipeFile, row.source, dir, prepared);
      await onRow(row, proof); objects++; bytes += proof.bytes;
    }
    return { pass: true, objects, bytes, dictionaries, dictionaryCloses, everyOriginalEncodedByte: true };
  });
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

module.exports = { consume, read, compare, compareMany, verifyRows };
