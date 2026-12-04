'use strict';

const { performance } = require('node:perf_hooks');

// Small ACKs prove retired batches; neither output bytes nor a live PID does.
// The stage budget is absolute and is never renewed by successful progress.
async function advance(send, n, { budgetMs = 120000, chunk = 16,
  now = () => performance.now(), progress = () => {} } = {}) {
  if (!Number.isSafeInteger(n) || n < 1 || !Number.isSafeInteger(chunk) ||
      chunk < 1 || chunk > 32 || !Number.isFinite(budgetMs) || budgetMs <= 0)
    throw new TypeError('positive finite advance budget and 1..32 batch chunks required');
  const deadline = now() + budgetMs;
  async function request(command) {
    const remaining = deadline - now();
    if (remaining <= 0) throw new Error('advance total deadline; completion UNKNOWN');
    let timer;
    try {
      const reply = await Promise.race([send(command), new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('advance total deadline; completion UNKNOWN')), remaining);
      })]);
      if (now() >= deadline) throw new Error('advance total deadline; completion UNKNOWN');
      return reply;
    } finally { clearTimeout(timer); }
  }
  const initial = await request({ action: 'ping' });
  if (!initial.pong || initial.frozen !== true || !Number.isSafeInteger(initial.batch))
    throw new Error('advance requires a parked frozen game');
  let batch = initial.batch;
  for (let left = n; left > 0;) {
    const count = Math.min(chunk, left);
    const reply = await request({ action: 'step', n: count });
    if (reply.ran !== count || reply.batch !== batch + count || reply.frozen !== true)
      throw new Error('advance batch liveness mismatch; retire scope');
    batch = reply.batch; left -= count;
    progress({ batch, ran: count, remaining: left });
  }
  return { batch, ran: n };
}

module.exports = { advance };
