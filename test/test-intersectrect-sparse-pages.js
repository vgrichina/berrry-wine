'use strict';

// Maintain the complete production IntersectRect sparse-page matrix in CI.
const result = require('./test-intersectrect-sparse-pages.cjs').run();
if (result.fail) process.exitCode = 1;
