'use strict';
// Called synchronously on the owning instance's execution thread. No guest can
// run between these reads. Do not reproduce this as async scalar polling.
function readDisciplesCompletionSnapshot(e) {
  const names = ['enabled', 'instanceId', 'epoch', 'threadId', 'attempts', 'recordCount',
    'invalid', 'openPhase', 'completedOutput', 'completedCleanOutput', 'flipErrors',
    'bltErrors', 'unlockErrors', 'reported', 'aborted', 'unmatched', 'overflow',
    'unknownCaller', 'flipCount', 'bltCount', 'dropped'];
  const out = { schema: 'disciples2-owning-output-v1',
    originalSha: 'adba242a0a3563651baffa6ec7d9a6c0978b7ae844a1cccedb2a1f4e8eb7b1f8' };
  names.forEach((name, i) => { out[name] = e.disciples_completion_status(i) >>> 0; });
  const fields = ['invocation', 'M', 'R', 'S', 'returnPC', 'mode', 'surface', 'source',
    'flushContext1', 'flushSurface1', 'unlockHRESULT1', 'flushContext2', 'flushSurface2',
    'unlockHRESULT2', 'outputSite', 'signedHRESULT', 'normalReturn', 'dirtyMask',
    'flushSeen', 'unlockSeen', 'reason', 'lastSite', 'committedReturnSource', 'committedReturnKind'];
  out.records = Array.from({ length: Math.min(out.recordCount, 64) }, (_, row) => {
    const record = {};
    fields.forEach((name, i) => { const raw = e.disciples_completion_field(row, i);
      record[name] = /HRESULT/.test(name) ? raw | 0 : raw >>> 0; });
    return record;
  });
  out.modeCounts = { flip: out.flipCount, blt: out.bltCount };
  // An epoch containing an unsupported/lost fact cannot yield a qualified count.
  if (out.invalid) out.completedOutput = out.completedCleanOutput = 0;
  return out;
}
if (typeof module !== 'undefined') module.exports = { readDisciplesCompletionSnapshot };
if (typeof self !== 'undefined') self.readDisciplesCompletionSnapshot = readDisciplesCompletionSnapshot;
