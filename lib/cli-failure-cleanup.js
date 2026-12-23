'use strict';

// Register only resources already initialized by the CLI. Unwind in reverse
// order, so trace summaries enter the buffer before that buffer is drained.
// Cleanup failures must neither replace the guest/loader error nor skip the
// remaining cleanup (especially a control pipe which keeps Node alive).
async function withCliFailureCleanup(run) {
  const cleanups = [];
  try {
    return await run(cleanup => cleanups.push(cleanup));
  } catch (error) {
    for (const cleanup of cleanups.reverse()) {
      try { await cleanup(); }
      catch (cleanupError) { console.error('[cli] failure cleanup failed:', cleanupError); }
    }
    throw error;
  }
}

// Finalizers apply on success as well as failure. A producer which refuses to
// close must not prevent the remaining producers from retiring. Keep the
// original run error as the rejection and report additional cleanup failures.
async function withCliFinalCleanup(run, cleanups) {
  let value, failure, failed = false;
  try { value = await run(); }
  catch (error) { failure = error; failed = true; }
  for (const cleanup of cleanups) {
    try { await cleanup(); }
    catch (error) {
      if (failed) console.error('[cli] final cleanup failed:', error);
      else { failure = error; failed = true; }
    }
  }
  if (failed) throw failure;
  return value;
}

module.exports = { withCliFailureCleanup, withCliFinalCleanup };
