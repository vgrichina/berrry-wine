#!/usr/bin/env node
'use strict';

// Reuse the production-handler two-instance/full-memory native fixture.
// Its optional cases add the composite; the original334-check entry remains.
require('./test-heap-global-writer-transactions').main(true).catch(error => {
  console.error(error.stack); process.exitCode = 1;
});
