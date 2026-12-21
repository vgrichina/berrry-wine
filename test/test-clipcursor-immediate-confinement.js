#!/usr/bin/env node
'use strict';
// Discoverable entrypoint; retain the .cjs extraWat consumed by Worker tests.
require('./test-clipcursor-immediate-confinement.cjs').exercise({
  tailCalls: !process.argv.includes('--compat'),
}).catch(error => { console.error(error); process.exitCode = 1; });
