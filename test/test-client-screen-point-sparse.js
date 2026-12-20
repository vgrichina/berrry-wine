'use strict';

// Keep every signed POINT, geometry, ABI and backing canary case in unit CI.
const result = require('./test-client-screen-point-sparse.cjs').run(undefined,undefined,
  {tailCalls:!process.argv.includes('--compat'),setupControls:true});
if (result.fail) process.exitCode = 1;
