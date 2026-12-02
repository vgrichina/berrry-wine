'use strict';

// Cooperative instances share histogram memory, but have private enable flags,
// overflow counters and uop statistics. Never reset once per instance.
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
          !e.get_api_calls || !e.get_hot_block_hist_collisions)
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
    for (const [e, { tid, baseline }] of this.members) {
      e.set_handler_hist_enabled(0);
      byInstance.push({ tid, blocks: baseline ? ((e.uop_stats(5) >>> 0) - baseline[0]) >>> 0 : null,
        enters: baseline ? ((e.uop_stats(4) >>> 0) - baseline[1]) >>> 0 : null,
        blockDrops: baseline ? ((e.get_hot_block_hist_collisions?.() >>> 0) - baseline[2]) >>> 0 : null,
        apiCalls: baseline ? ((e.get_api_calls() >>> 0) - baseline[3]) >>> 0 : null });
    }
    const rows = [...this.apiCounts].map(([name, count]) => [name, count - (this.apiBaseline.get(name) || 0)])
      .filter(([, count]) => count > 0).sort((a, b) => b[1] - a[1]);
    const known = byInstance.every(r => r.blocks !== null);
    const apiTotal = rows.reduce((n, r) => n + r[1], 0);
    const apiCounterTotal = known ? byInstance.reduce((n, r) => n + r.apiCalls, 0) : null;
    if (apiTotal !== apiCounterTotal) this.errors.add('API names/counter total mismatch');
    if (byInstance.some(r => r.blockDrops !== 0)) this.errors.add('dropped/unknown block entries');
    this.state = 'done';
    return { collection: { execution: 'cooperative', allThreads: true,
      complete: this.errors.size === 0, errors: [...this.errors],
      window: { start: this.actualStart, stop: batch }, instances: byInstance.map(r => r.tid) },
    uop: { blocks: known ? byInstance.reduce((n, r) => n + r.blocks, 0) : null,
      enters: known ? byInstance.reduce((n, r) => n + r.enters, 0) : null,
      attribution: 'unknown', byInstance },
    blockDrops: known ? byInstance.reduce((n, r) => n + r.blockDrops, 0) : null,
    api: { window: { start: this.actualStart, stop: batch }, rows,
      total: apiTotal, counterTotal: apiCounterTotal } };
  }
}
module.exports = { FixedWindowCounters };
