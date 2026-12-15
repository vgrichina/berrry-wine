'use strict';
// The maintained two-Worker fixture checks exact physical registration,
// FIFO behavior, every restored global and eleven rollback controls. Run
// those same assertions while the reply sender is deliberately held.
const cp = require('node:child_process'), path = require('node:path');
const spawn = cp.spawn;
let replies = '';
cp.spawn = function(command, args, options) {
  if (args?.[0] === 'test/run.js') options = { ...options, env: { ...options.env,
    NODE_OPTIONS: options.env.NODE_OPTIONS + ' --require=' +
      path.join(__dirname, 'helpers/native-heap-readexports-settle-6344.cjs'),
  } };
  const child = spawn.call(this, command, args, options);
  child.stdout?.on('data', bytes => { replies += bytes; });
  return child;
};
process.on('exit', () => require('node:assert/strict').match(replies,
  /6344:exports-reply-published-before-sender-delay/, 'actual Worker reply-delay probe ran'));
require('./test-native-heap-fifo-5740.cjs');
