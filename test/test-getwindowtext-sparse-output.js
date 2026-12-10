'use strict';

// Keep the supported sparse caller-output regression in the ordinary unit tier.
const result = require('./test-getwindowtext-sparse-output.cjs').run();
if (result.fail) process.exitCode = 1;
