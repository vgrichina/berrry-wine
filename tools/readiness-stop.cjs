'use strict';

// Diagnostic state only: callers retain their queue deadline, signal handling,
// watchdogs and cleanup. A callback is not evidence of an OS sender.
function readinessFailure({allocation, stop, deadline, now = Date.now()}) {
  if (stop) {
    const error = new Error('readiness interrupted before admission');
    error.code = 'READINESS_INTERRUPTED';
    error.stop = stop;
    error.deadline = deadline;
    error.observedAt = now;
    return error;
  }
  if (allocation) return null;
  const expired = now >= deadline;
  const error = new Error(expired ? 'readiness queue expired' : 'readiness ended without admission before deadline');
  error.code = expired ? 'READINESS_EXPIRED' : 'READINESS_NOT_ADMITTED';
  error.deadline = deadline;
  error.observedAt = now;
  return error;
}

function signalCallback(signal, {record, lifecycle, onStop, now = Date.now}) {
  return function ownedReadinessStop(...args) {
    const stop = {signal, callback: 'ownedReadinessStop:' + signal,
      at: now(), lifecycle: lifecycle(), callbackArguments: args,
      sender: null, senderEvidence: 'Node signal callback has no siginfo'};
    record(stop); // Persist the actual callback before cleanup can send anything.
    onStop(stop);
  };
}

module.exports = {readinessFailure, signalCallback};
