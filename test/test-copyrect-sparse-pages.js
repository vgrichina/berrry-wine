'use strict';

// Run the full isolated production CopyRect sparse-page matrix in the unit tier.
const result = require('./test-copyrect-sparse-pages.cjs').run();
if (result.fail) process.exitCode = 1;
