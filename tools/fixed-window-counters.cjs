'use strict';
const { UNIT, readUopAttribution, validateUopAttribution } = require('./uop-window-attribution.cjs');

// Cooperative instances share histogram memory, but have private enable flags,
// overflow counters and uop statistics. Reset shared memory only once.
class FixedWindowCounters {
  constructor({ start, stop, instances, apiCounts, inherit, edge = false }) {
    if (!Number.isInteger(start) || !Number.isInteger(stop) || stop <= start)
      throw new Error('invalid counter window');
    Object.assign(this, { start, stop, instances, apiCounts, inherit, edge });
    this.members = new Map();
    this.errors = new Set();
    this.state = 'pending';
  }
  observe() {
    const live = this.instances();
    for (const [tid, e] of live) {
      if (this.members.has(e)) continue;
      // A late instance may already have executed. Do not invent its baseline.
      this.errors.add('instance membership changed inside window');
      this.members.set(e, { tid, baseline: null });
      e.set_handler_hist_enabled?.(1);
      e.set_uop_hist_enabled?.(1);
      e.set_api_log?.(1);
    }
    return live;
  }
  arm(batch) {
    if (this.state !== 'pending') throw new Error('counter window already armed');
    if (batch !== this.start) this.errors.add('start boundary missed');
    this.actualStart = batch;
    const live = this.instances();
    if (!live.length) throw new Error('no counter instances');
    for (const [tid, e] of live) {
      if (!e.set_handler_hist_enabled || !e.reset_handler_hist || !e.uop_stats || !e.set_api_log ||
          !e.get_api_calls || !e.get_hot_block_hist_collisions ||
          !e.reset_uop_hist || !e.set_uop_hist_enabled || !e.uop_hist_count || !e.uop_hist_stat)
        throw new Error(`T${tid} lacks counter exports`);
      this.members.set(e, { tid, baseline: [e.uop_stats(5) >>> 0, e.uop_stats(4) >>> 0,
        e.get_hot_block_hist_collisions?.() >>> 0, e.get_api_calls() >>> 0] });
    }
    const e = live[0][1];
    if (this.edge) for (const [, member] of live) member.set_edge_hist?.(1);
    e.reset_handler_hist();
    // reset_handler_hist resets only the caller's private collision global.
    // Read each baseline AFTER the one shared reset.
    for (const [member, record] of this.members)
      record.baseline[2] = member.get_hot_block_hist_collisions?.() >>> 0;
    this.apiBaseline = new Map(this.apiCounts);
    this.inherit('set_api_log', 1);
    for (const [, member] of live) {
      member.reset_uop_hist();
      member.set_uop_hist_enabled(1);
      member.set_api_log(1); // snapshots restore the saved logging flag
      member.set_handler_hist_enabled(1);
    }
    this.state = 'armed';
    return e;
  }
  finish(batch) {
    if (this.state !== 'armed') throw new Error('counter window not armed');
    this.observe();
    if (batch !== this.stop) this.errors.add('stop boundary missed');
    const byInstance = [];
    for (const e of this.members.keys()) {
      e.set_handler_hist_enabled(0);
      e.set_uop_hist_enabled?.(0);
    }
    for (const [e, { tid, baseline }] of this.members) {
      byInstance.push({ tid, internal: baseline ? readUopAttribution(e) : null, blocks: baseline ? ((e.uop_stats(5) >>> 0) - baseline[0]) >>> 0 : null,
        enters: baseline ? ((e.uop_stats(4) >>> 0) - baseline[1]) >>> 0 : null,
        blockDrops: baseline ? ((e.get_hot_block_hist_collisions?.() >>> 0) - baseline[2]) >>> 0 : null,
        apiCalls: baseline ? ((e.get_api_calls() >>> 0) - baseline[3]) >>> 0 : null });
    }
    for (const row of byInstance) {
      try { validateUopAttribution(row.internal, row.blocks, row.enters); }
      catch (error) {
        this.errors.add(error.message);
        if (row.internal) row.internal.complete = false;
      }
    }
    const rows = [...this.apiCounts].map(([name, count]) => [name, count - (this.apiBaseline.get(name) || 0)])
      .filter(([, count]) => count > 0).sort((a, b) => b[1] - a[1]);
    const known = byInstance.every(r => r.blocks !== null);
    const apiTotal = rows.reduce((n, r) => n + r[1], 0);
    const apiCounterTotal = known ? byInstance.reduce((n, r) => n + r.apiCalls, 0) : null;
    if (apiTotal !== apiCounterTotal) this.errors.add('API names/counter total mismatch');
    if (byInstance.some(r => r.blockDrops !== 0)) this.errors.add('dropped/unknown block entries');
    const internalKnown = byInstance.every(r => r.internal?.complete === true);
    const counts = new Map();
    if (internalKnown) for (const r of byInstance) for (const [id, n] of r.internal.rows)
      counts.set(id, (counts.get(id) || 0) + n);
    const internal = internalKnown ? { unit: UNIT, complete: true, invalid: 0,
      total: byInstance.reduce((n, r) => n + r.internal.total, 0),
      blocks: byInstance.reduce((n, r) => n + r.internal.blocks, 0),
      enters: byInstance.reduce((n, r) => n + r.internal.enters, 0),
      rows: [...counts].sort((a, b) => a[0] - b[0]) } : null;
    if (internal) {
      try { validateUopAttribution(internal, byInstance.reduce((n, r) => n + r.blocks, 0),
        byInstance.reduce((n, r) => n + r.enters, 0)); }
      catch (error) { this.errors.add(error.message); internal.complete = false; }
    }
    this.state = 'done';
    return { collection: { execution: 'cooperative', allThreads: true,
      complete: this.errors.size === 0, errors: [...this.errors],
      window: { start: this.actualStart, stop: batch }, instances: byInstance.map(r => r.tid) },
    uop: { blocks: known ? byInstance.reduce((n, r) => n + r.blocks, 0) : null,
      enters: known ? byInstance.reduce((n, r) => n + r.enters, 0) : null,
      attribution: internal?.complete ? 'dispatch-visits-v1' : 'unknown', internal, byInstance },
    blockDrops: known ? byInstance.reduce((n, r) => n + r.blockDrops, 0) : null,
    api: { window: { start: this.actualStart, stop: batch }, rows,
      total: apiTotal, counterTotal: apiCounterTotal } };
  }
}
module.exports = { FixedWindowCounters };
