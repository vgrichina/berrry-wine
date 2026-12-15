'use strict';
// Test the reply publication point with a real Worker. Holding the sender
// after postMessage makes an early reply observable without changing any
// guest memory, identity, registration or protocol field.
const wt = require('node:worker_threads');
if (!wt.isMainThread) {
  const post = wt.parentPort.postMessage.bind(wt.parentPort);
  const delay = new Int32Array(new SharedArrayBuffer(4));
  wt.parentPort.postMessage = (message, ...args) => {
    const result = post(message, ...args);
    if (message.t === 'exportsRead') {
      console.log('6344:exports-reply-published-before-sender-delay');
      Atomics.wait(delay, 0, 0, 100);
    }
    return result;
  };
}
