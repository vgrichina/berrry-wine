'use strict';
// tl;dr: open and close a `perf stat --delay=-1 --control=fifo:CTL,ACK` counting
// window from inside the measured process, so hardware counters cover exactly
// the measured guest work and none of the boot.
//
// The perf suite (tools/perf-suite.js) starts every measured process as
//   perf stat --delay=-1 --control=fifo:$PERF_SUITE_CTL,$PERF_SUITE_ACK -e ... -- node ...
// which leaves the counters DISABLED. `enable()` / `disable()` write the perf
// control command and block until perf acknowledges it, so the first and last
// counted instruction are the caller's, not a race with perf's poll loop.
// With no PERF_SUITE_CTL in the environment both are no-ops returning false,
// which is how the same code runs on a laptop or a CI runner without perf.
//
// Both fifos are opened O_RDWR: opening a fifo read-only or write-only blocks
// until the other end opens, and perf opens its ends on its own schedule.

const fs = require('fs');

const CTL = process.env.PERF_SUITE_CTL || '';
const ACK = process.env.PERF_SUITE_ACK || '';
let ctlFd = -1;
let ackFd = -1;

function send(cmd) {
  if (!CTL || !ACK) return false;
  if (ctlFd < 0) {
    ctlFd = fs.openSync(CTL, fs.constants.O_RDWR);
    ackFd = fs.openSync(ACK, fs.constants.O_RDWR);
  }
  fs.writeSync(ctlFd, `${cmd}\n`);
  // perf writes sizeof("ack\n"), including the terminating NUL. A FIFO
  // read can return only part of that frame; do not start guest work until
  // all five bytes arrive, or leave bytes for the next command's ACK.
  const expected = Buffer.from('ack\n\0');
  const buf = Buffer.alloc(expected.length);
  let offset = 0;
  while (offset < buf.length) {
    const n = fs.readSync(ackFd, buf, offset, buf.length - offset, null);
    if (n === 0) throw new Error('perf window: incomplete control acknowledgement');
    offset += n;
  }
  if (!buf.equals(expected)) throw new Error('perf window: invalid control acknowledgement');
  return true;
}

const enable = () => send('enable');
const disable = () => send('disable');
const active = () => Boolean(CTL && ACK);

module.exports = { enable, disable, active };
