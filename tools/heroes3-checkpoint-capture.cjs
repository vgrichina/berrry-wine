'use strict';
// Controller ordering for an immutable original CLI. A frozen ACK is observed
// after the next loop top has already passed its save/recorder hooks. Queueing
// a save there cannot retroactively capture that boundary. Finish the save,
// use its actual returned batch, then record in a fresh normal restore scope.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {readSnapshot} = require('../lib/snapshot/format');
function savedCheckpoint(status, file) {
  const rows = status.filter(r => r.path === file);
  assert.equal(rows.length, 1, 'one checkpoint request required');
  const row = rows[0];
  assert(row.done && Number.isSafeInteger(row.batch) && row.batch >= 0, 'checkpoint not saved');
  const meta = JSON.parse(readSnapshot(file).find(c => c.tag === 'META').data);
  assert.equal(meta.batch, row.batch, 'returned saved batch must match checkpoint bytes');
  return Object.freeze({path: file, batch: row.batch});
}
async function saveCheckpoint(send, file, maxSteps = 5) {
  assert(Number.isSafeInteger(maxSteps) && maxSteps >= 1 && maxSteps <= 5);
  await send({action:'snapshot-save', path:file});
  for (let i=0; i<maxSteps; i++) {
    await send({action:'step', n:1});
    const status = await send({action:'snapshot-status'});
    if (status.some(r => r.path === file && r.done)) return savedCheckpoint(status, file);
  }
  throw Error('CHECKPOINT_NOT_QUIET_WITHIN_BOUND');
}
function captureArguments(checkpoint, file, batches) {
  // Revalidate the actual container. Never derive FROM from an ACK, requested
  // save number, estimated slide, or a separately supplied metadata label.
  const saved = savedCheckpoint([{...checkpoint, done:true}], checkpoint.path);
  assert(Number.isSafeInteger(batches) && batches > 0);
  return ['--snapshot-load='+saved.path, '--replay-record='+file,
    '--replay-window='+saved.batch+':'+(saved.batch+batches),
    '--replay-sync=heavy', '--replay-no-guest-hash'];
}
function closedCapture(file, pid, checkpoint, batches, instances) {
  const rows = fs.readFileSync(file+'.globals.jsonl','utf8').trim().split('\n').map(JSON.parse);
  assert.deepEqual(rows.map(r=>r.batch), [checkpoint.batch, checkpoint.batch+batches], 'exact saved boundary required');
  for (const r of rows) {
    assert.equal(r.rows.length, instances);
    assert(r.rows.every(i=>i.globals.length>0), 'all instance globals required');
    assert(r.memoryBytes > 0 && r.memoryHash.length > 0, 'full memory required');
  }
  const log = fs.readFileSync(file);
  assert.equal(log.readUInt32LE(log.length-4), require('./wasm-replay/log-format').T_END, 'END required before quit');
  const fds = fs.readdirSync('/proc/'+pid+'/fd').map(fd=>{
    try {return fs.readlinkSync('/proc/'+pid+'/fd/'+fd);} catch {return null;}
  });
  assert(!fds.includes(file), 'writer must be closed before quit');
  return {checkpointBatch:checkpoint.batch, firstCapturedBatch:rows[0].batch,
    endpoints:rows.map(r=>({batch:r.batch, instances:r.rows.length,
      globalsPerInstance:r.rows[0].globals.length, memoryBytes:r.memoryBytes, memoryHash:r.memoryHash})),
    END:true, writerClosed:true, beforeQuit:true};
}
module.exports = {savedCheckpoint, saveCheckpoint, captureArguments, closedCapture};
