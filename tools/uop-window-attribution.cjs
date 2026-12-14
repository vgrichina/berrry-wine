'use strict';

// A dispatch visit includes exits and failed fast arms; a service continuation
// is not another visit, while retrying the same memory op is. Never infer CPU.
const UNIT = 'uop-dispatch-visits';
// ops 0..160; uop_hist_count(161) is the bucket for an op word past them
const OPS = 161;
const safe = value => typeof value === 'bigint' && value >= 0n && value <= BigInt(Number.MAX_SAFE_INTEGER);
function readUopAttribution(e) {
  if (!e.uop_hist_count || !e.uop_hist_stat) return null;
  const values = Array.from({ length: OPS }, (_, id) => e.uop_hist_count(id));
  const stats = [0, 1, 2].map(k => e.uop_hist_stat(k));
  const invalid = e.uop_hist_count(OPS);
  if (![...values, ...stats, invalid].every(safe)) return { unit: UNIT, complete: false, error: 'overflowed uop attribution' };
  const [total, blocks, enters] = stats.map(Number);
  const rows = values.map((n, id) => [id, Number(n)]).filter(([, n]) => n);
  const complete = invalid === 0n && values.reduce((n, v) => n + v, 0n) === stats[0];
  return { unit: UNIT, complete, total, blocks, enters, rows,
    invalid: Number(invalid) };
}
function validateUopAttribution(a, blocks, enters) {
  if (!a || a.unit !== UNIT || a.complete !== true || a.invalid !== 0 || !Array.isArray(a.rows))
    throw new Error('missing/incomplete internal uop attribution');
  const valid = n => Number.isSafeInteger(n) && n >= 0;
  if (![a.total, a.blocks, a.enters].every(valid) || a.blocks !== blocks || a.enters !== enters)
    throw new Error('unmatched/overflowed uop attribution totals');
  const ids = new Set(); let total = 0;
  for (const row of a.rows) {
    if (!Array.isArray(row) || row.length !== 2) throw new Error('invalid uop attribution row');
    const [id, count] = row;
    if (!Number.isInteger(id) || id < 0 || id >= OPS || ids.has(id) || !valid(count) || count === 0)
      throw new Error('invalid/duplicate uop attribution row');
    ids.add(id); total += count;
    if (!valid(total)) throw new Error('overflowed uop attribution sum');
  }
  if (total !== a.total || (enters > 0 && total === 0) || (blocks > 0 && enters === 0))
    throw new Error('truncated/unmatched uop attribution total');
  return a;
}
module.exports = { UNIT, OPS, readUopAttribution, validateUopAttribution };
