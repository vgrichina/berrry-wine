'use strict';
// Caller attachment for one native-supervise lifetime. Install from onChild,
// after its TERM/INT handlers exist. This observer has no signalling authority.
const fs = require('node:fs');
const path = require('node:path');
const {startAudit} = require(path.resolve('tools/launcher-signal-audit.cjs'));

module.exports = function observeReceiver({file, binary}) {
  const audit = startAudit({file, binary});
  const flush = () => audit.flush();
  // Keep the existing Node dispositions live until native disposal; removing
  // native-supervise's listeners at join must not remove our final drain.
  for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, flush);
  const timer = setInterval(flush, 250);
  let closed = false;
  return {
    summary: audit.summary,
    close() {
      if (closed) return;
      closed = true;
      clearInterval(timer);
      audit.dispose();
      for (const signal of ['SIGTERM', 'SIGINT']) process.removeListener(signal, flush);
      audit.summary.disposed = true;
      // Persistence failures are explicit and cannot be mistaken for READY.
      try {
        const fd = fs.openSync(file, 'r');
        try {
          if (!fs.fstatSync(fd).isFile()) throw Error('audit log is not a regular file');
          fs.fsyncSync(fd);
        } finally { fs.closeSync(fd); }
        audit.summary.fsynced = true;
      } catch (error) {
        audit.summary.status = 'UNKNOWN';
        audit.summary.fsynced = false;
        audit.summary.reason = String(error.message || error);
      }
    },
  };
};
