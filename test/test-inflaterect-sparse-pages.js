'use strict';

// Run the complete production InflateRect sparse-page matrix in the unit tier.
const result = require('./test-inflaterect-sparse-pages.cjs').run();
if (result.fail) process.exitCode = 1;
