'use strict';

// Run the full isolated production OffsetRect sparse-page matrix in CI.
const result = require('./test-offsetrect-sparse-pages.cjs').run();
if (result.fail) process.exitCode = 1;
