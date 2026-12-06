'use strict';
const A = require('node:assert/strict');
const {readinessFailure, signalCallback} = require('../tools/readiness-stop.cjs');
const records = [];
let stop = null;
// Reproduce the prior queue's actual control path at 25 seconds of 600.
// Invoke its callback directly; no dummy process or synthetic OS sender claim.
for (const signal of ['SIGINT', 'SIGTERM']) {
  const callback = signalCallback(signal, {now: () => 25000,
    lifecycle: () => ({generation: 'test-generation', phase: 'readiness'}),
    record: value => records.push(value), onStop: value => {
      A.equal(records.at(-1), value); stop = value;
    }});
  callback(signal, 15);
  A.equal(stop.signal, signal);
  A.equal(stop.callback, 'ownedReadinessStop:' + signal);
  A.equal(stop.sender, null);
  A.deepEqual(stop.callbackArguments, [signal, 15]);
  A.equal(stop.lifecycle.phase, 'readiness');
  const error = readinessFailure({allocation: null, stop, deadline: 600000, now: 25000});
  A.equal(error.code, 'READINESS_INTERRUPTED');
  A(!error.message.includes('expired'));
  A.equal(error.stop.at, 25000);
  // An interruption wins even if admission/deadline races with the callback.
  A.equal(readinessFailure({allocation: {}, stop, deadline: 600000, now: 600001}).code, 'READINESS_INTERRUPTED');
}
A.equal(readinessFailure({allocation: null, stop: null, deadline: 600000, now: 600000}).code, 'READINESS_EXPIRED');
A.equal(readinessFailure({allocation: null, stop: null, deadline: 600000, now: 25000}).code, 'READINESS_NOT_ADMITTED');
A.equal(readinessFailure({allocation: {}, stop: null, deadline: 600000, now: 25000}), null);
console.log('readiness-stop: interrupted/expired/admitted paths and callback journal ordering pass');
