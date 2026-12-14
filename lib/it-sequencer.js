/* IT 2.14/2.15 row/tick transport. No PCM or voice effects are evaluated.
 * ITTECH.TXT and libxmp 5c63c2f (IT_210 flow mode) define this subset.
 * S6 uses it2play 4ff2781 InitCommandS / OpenMPT f0ebb34 S3MExtended:
 * additive fine ticks, distinct from the pinned libxmp loader's S6->EE mapping.
 * See docs/re-notes/it-fine-pattern-delay-6144-20261214.md for policy boundaries.
 * S6+SE0 / S6+SE+flow use the primary delayed counter ordering described in
 * docs/re-notes/it-delay-ordering-6156-20261214.md; older rows retain IT_210.
 * Sample boundaries use libxmp's floor(rate * 5 / (2 * BPM)) PER tick:
 * fractional samples do not carry to the next tick. Integer accumulation
 * avoids drift without silently substituting a different rounding policy.
 */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ITSequencer = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const LIMITS = Object.freeze({maxOrders: 256, maxPatterns: 254, maxRows: 50800,
    maxCells: 262144, maxTicks: 10000000, maxTicksPerAdvance: 4096,
    maxOutputs: 4096, maxCommands: 262144});
  class ITSequenceError extends Error {
    constructor(code, message, context = null) {
      super(message); this.name = 'ITSequenceError'; this.code = code;
      this.context = context && {...context};
    }
  }
  function fail(code, message, context) { throw new ITSequenceError(code, message, context); }
  function int(n, lo, hi, label, context) {
    if (!Number.isSafeInteger(n) || n < lo || n > hi) fail('INVALID', label + ' out of range', context);
    return n;
  }
  function array(a, max, label) {
    if (!Array.isArray(a)) fail('INVALID', label + ' must be an array');
    if (a.length > max) fail('LIMIT', label + ' cap');
    return a;
  }
  function createSequencer(header, table, options = {}) {
    const cap = {};
    for (const k of Object.keys(LIMITS)) {
      cap[k] = options[k] === undefined ? LIMITS[k] : int(options[k], 0, LIMITS[k], k);
    }
    if (!header || !table) fail('INVALID', 'decoded header and pattern table required');
    if (header.compatibleVersion !== 0x214 && header.compatibleVersion !== 0x215)
      fail('UNSUPPORTED', 'requires IT compatible version 2.14..2.15');
    if (table.compatibleVersion !== header.compatibleVersion || table.flags !== header.flags)
      fail('INVALID', 'header/pattern table disagree');
    int(header.flags, 0, 63, 'flags');
    const initialSpeed = int(header.initialSpeed, 1, 255, 'initial speed');
    const initialTempo = int(header.initialTempo, 32, 255, 'initial tempo');
    // At 8kHz and BPM255 a tick is >=78 samples, above libxmp's 8-sample
    // anticlick minimum; integer arithmetic here is exact throughout this range.
    const sampleRate = options.sampleRate === undefined ? 44100 : int(options.sampleRate, 8000, 192000, 'sample rate');
    if (options.loop !== undefined && typeof options.loop !== 'boolean') fail('INVALID', 'loop must be boolean');
    const loop = options.loop === true;
    int(header.instrumentCount, 0, 99, 'instrument count');
    int(header.sampleCount, 0, 256, 'sample count');
    const indexLimit = header.flags & 4 ? header.instrumentCount : header.sampleCount;
    // Retain only the fields used by transport. Instrument descriptors are a
    // separate voice-engine input; instrument numbers survive in command cells.
    const muted = header.channels === undefined ? Array(64).fill(false) :
      array(header.channels, 64, 'channels').map((c, i) => {
        if (!c || c.index !== i || typeof c.muted !== 'boolean') fail('INVALID', 'channel descriptor');
        return c.muted;
      });
    if (muted.length !== 64) fail('INVALID', '64 channels required');
    let rows = 0, cells = 0;
    const patterns = array(table.patterns, cap.maxPatterns, 'patterns').map((p, pattern) => {
      if (!p || p.index !== pattern) fail('INVALID', 'pattern index');
      int(p.rowCount, 32, 200, 'row count');
      rows += p.rowCount; if (rows > cap.maxRows) fail('LIMIT', 'total rows cap');
      if (!Array.isArray(p.rows) || p.rows.length !== p.rowCount) fail('INVALID', 'pattern rows');
      return p.rows.map((r, row) => {
        let last = -1;
        return array(r, 64, 'row cells').map(e => {
          const ctx = {pattern, row, channel: e && e.channel};
          if (!e) fail('INVALID', 'cell required', ctx);
          int(e.channel, last + 1, 63, 'sorted unique channel', ctx); last = e.channel;
          if (++cells > cap.maxCells) fail('LIMIT', 'cell cap', ctx);
          for (const [k, hi] of [['note', 255], ['instrument', Math.min(99, indexLimit)],
            ['volume', 212], ['command', 31], ['parameter', 255]]) {
            if (e[k] !== null) int(e[k], 0, hi, k, ctx);
          }
          if (e.volume !== null && e.volume >= 125 && e.volume <= 127)
            fail('UNSUPPORTED', 'undefined volume command', ctx);
          if ((e.command === null) !== (e.parameter === null)) fail('INVALID', 'effect pair', ctx);
          return {channel: e.channel, note: e.note, noteKind: e.note === null ? null :
            e.note < 120 ? 'pitch' : e.note === 255 ? 'off' : e.note === 254 ? 'cut' : 'fade',
          instrument: e.instrument, volume: e.volume, command: e.command, parameter: e.parameter};
        });
      });
    });
    const orders = array(table.orders, cap.maxOrders, 'orders').map((o, i) => {
      if (!o || o.index !== i) fail('INVALID', 'order index');
      int(o.value, 0, 255, 'order value');
      const kind = o.value === 255 ? 'end' : o.value === 254 ? 'skip' : 'pattern';
      if (o.kind !== kind || o.pattern !== (kind === 'pattern' ? o.value : null)) fail('INVALID', 'order descriptor');
      if (kind === 'pattern' && o.value >= patterns.length) fail('INVALID', 'order pattern index');
      return o.value;
    });
    let s, specialMemory, fineMemoryChannels, deferredBreakRow, deferredOrder, flowBoundary;
    function reset() {
      // Transport needs the same playback-time whole-S recall to recognize
      // SB/SE before issuing a tick. Raw cells still reach the effect owner,
      // which validates/resolves its own memory before voice allocation.
      specialMemory = new Map();
      fineMemoryChannels = new Set();
      deferredBreakRow = 0;
      deferredOrder = null; flowBoundary = undefined;
      s = {order: 0, row: 0, tick: 0, rowCycle: 0, speed: initialSpeed, tempo: initialTempo,
        elapsedFrames: 0, totalTicks: 0, restarts: 0, status: 'running', endReason: null,
        entered: false, jump: null, breakRow: null, loopDest: null, rowDelaySet: false,
        delayRemaining: 0, tempoMemory: Array(64).fill(0), slides: Array(64).fill(null),
        loops: Array.from({length: 64}, () => ({start: 0, count: 0}))};
      return getState();
    }
    function getState() {
      return {...s, pattern: orders[s.order] < 254 ? orders[s.order] : null,
        tempoMemory: [...s.tempoMemory], slides: [...s.slides], loops: s.loops.map(l => ({...l})), sampleRate, loop};
    }
    function end(reason) { s.status = 'ended'; s.endReason = reason; }
    function selectOrder() {
      // One scan + one explicit restart, never an unbounded FE/FF spin.
      let restarted = false;
      for (let scans = 0; scans <= 2 * orders.length + 1; scans++) {
        if (s.order >= orders.length || orders[s.order] === 255) {
          if (!loop) { end(s.order >= orders.length ? 'order-list-end' : 'end-order'); return; }
          if (restarted) { end('no-playable-orders'); return; }
          restarted = true;
          s.order = 0; s.row = 0; s.restarts++;
        }
        if (orders[s.order] < 254) {
          if (s.row >= patterns[orders[s.order]].length) s.row = 0;
          return;
        }
        s.order++;
      }
      end('no-playable-orders');
    }
    function control(e) {
      const ctx = {order: s.order, pattern: orders[s.order], row: s.row, tick: s.tick,
        channel: e.channel, command: e.command, parameter: e.parameter};
      const c = e.channel, p = e.command === 19 && e.parameter === 0 ?
        specialMemory.get(c) || 0 : e.parameter;
      if (e.command === 1) { return; } // Axx already applied by enter/check_delay.
      else if (e.command === 2) {
        if (s.delayOrdering) { s.processOrder = p - 1; s.processRow = 0xfffe; }
        else { s.jump = p; if (deferredOrder !== null) deferredOrder = p - 1; }
      }
      else if (e.command === 3) {
        if (s.delayOrdering) {
          if (!s.patternLooping) { deferredBreakRow = p; s.processRow = 0xfffe; }
        } else if (s.loopDest === null) s.breakRow = p;
      }
      else if (e.command === 20) {
        if (p >= 32) s.tempo = p;
        else {
          if (p) s.tempoMemory[c] = p < 16 ? -p : p & 15;
          s.slides[c] = s.tempoMemory[c];
        }
      } else if (e.command === 19) {
        const sub = p >> 4, n = p & 15;
        if (sub === 6) {
          fineMemoryChannels.add(c);
          s.fineDelay = (s.fineDelay || 0) + n;
        }
        // Raw transport inventory may contain effects the voice stage refuses.
        // Such a cell must never seed a later supported recall in this stage.
        if ((p >= 0x30 && p <= 0x32) || (p >= 0x70 && p <= 0x72) || (p >= 0x80 && p <= 0x91) ||
            (p >= 0xa0 && p <= 0xaf) || sub === 6 || sub === 11 || sub === 12 || sub === 13 || sub === 14 ||
            (fineMemoryChannels.has(c) && ((p >= 0x40 && p <= 0x42) || (p >= 0x50 && p <= 0x52))))
          specialMemory.set(c, p);
        if (sub === 14) {
          // IT honors the FIRST SEx, including SE0. Unlike A/T/B/C, the
          // rightmost channel does not win. Do not retrigger initial commands.
          if (!s.rowDelaySet) { s.rowDelaySet = true; s.delayRemaining = n; }
        } else if (sub === 11) {
          const l = s.loops[c];
          if (!n) l.start = s.row;
          else {
            let take;
            if (l.count) { l.count--; take = l.count !== 0; if (!take) l.start = s.row + 1; }
            else { l.count = n; take = true; }
            if (take) {
              if (s.delayOrdering) {
                // it2play InitCommandS: SB overwrites ProcessRow, retaining
                // ProcessOrder/BreakRow. PatternLooping lasts through repeats.
                s.processRow = (l.start - 1) & 0xffff;
                s.patternLooping = true;
                return;
              }
              s.loopDest = l.start;
              // IT_210: a loop cancels prior jump and break; later B can
              // override it, but later C cannot. Loop targets persist across orders.
              s.jump = null; s.breakRow = null;
            }
          }
        }
      }
      // D..R, U..Z and non-transport S subcommands remain raw voice commands.
      // They are emitted, never represented as having been played.
    }
    function enter() {
      const applied = [];
      const suppressed = s.rowDelaySet;
      if (!suppressed) {
        // Preflight the complete row before changing speed, timing or memories.
        // Keep the established transport byte-exact outside the two newly
        // qualified combinations. These use primary delayed target counters.
        const row = patterns[orders[s.order]][s.row];
        const resolved = row.map(e => e.command === 19 && e.parameter === 0 ?
          {...e, parameter: specialMemory.get(e.channel) || 0} : e);
        const fine = resolved.some(e => e.command === 19 && e.parameter >> 4 === 6);
        const delay = resolved.some(e => e.command === 19 && e.parameter >> 4 === 14);
        const ordering = fine && (resolved.some(e => e.command === 19 && e.parameter === 0xe0) ||
            (delay && resolved.some(e => e.command === 2 || e.command === 3 ||
              (e.command === 19 && e.parameter >> 4 === 11))));
        for (const e of resolved) {
          const sub = e.parameter >> 4;
          if ((e.command === 19 && ((sub === 0 && e.parameter !== 0) || sub === 15)))
            fail('UNSUPPORTED', 'undefined/MIDI special or unknown extension',
              {order: s.order, pattern: orders[s.order], row: s.row, tick: s.tick, channel: e.channel, command: e.command, parameter: e.parameter});
          if (e.command !== null && e.command > 26)
            fail('UNSUPPORTED', 'unknown extension may affect timing',
              {order: s.order, pattern: orders[s.order], row: s.row, tick: s.tick, channel: e.channel, command: e.command, parameter: e.parameter});
          // Preserve existing SE0 suppression on rows without S6.
          if (!ordering && e.command === 19 && e.parameter === 0xe0) break;
        }
        if (ordering) {
          s.delayOrdering = true; s.processOrder = deferredOrder === null ? s.order : deferredOrder;
          s.processRow = s.row; s.patternLooping = false;
        }
        delete s.fineDelay;
        s.slides.fill(null);
      }
      // Repeated primary cycles reinitialize effect commands with note bits
      // masked. Only transport is evaluated here; no second voice command list.
      if (s.delayOrdering && suppressed) delete s.fineDelay;
      for (const e of patterns[orders[s.order]][s.row]) {
          // libxmp check_delay applies Axx before testing row-delay suppression,
          // including on repeated cycles and suppressed destination rows.
          if (e.command === 1 && e.parameter) s.speed = e.parameter;
          // Legacy IT_210 suppression is retained outside delayOrdering.
          // The primary path treats SE0 as a zero-repeat latch, not a cut-off.
          const execute = s.delayOrdering || (!suppressed && (!s.rowDelaySet || s.delayRemaining > 0));
          if (execute) control(e);
          if (!suppressed) applied.push({...e, applied: execute,
            timingApplied: execute || e.command === 1});
      }
      s.entered = true;
      return applied;
    }
    function nextRow() {
      s.tick = 0;
      if (s.delayOrdering) {
        if (s.delayRemaining) {
          s.delayRemaining--; s.rowCycle++; s.entered = false;
          return;
        }
        const target = (s.processRow + 1) & 0xffff;
        flowBoundary = target >= patterns[orders[s.order]].length && s.processOrder + 1 <= s.order;
        if (target >= patterns[orders[s.order]].length) {
          s.order = s.processOrder + 1; s.row = deferredBreakRow; deferredBreakRow = 0;
          deferredOrder = null;
        } else { s.row = target; deferredOrder = s.processOrder; }
        delete s.delayOrdering; delete s.processOrder; delete s.processRow; delete s.patternLooping;
        s.rowDelaySet = false; s.rowCycle = 0; delete s.fineDelay;
        s.jump = null; s.breakRow = null; s.loopDest = null;
        s.entered = false; selectOrder();
        return;
      }
      if (s.jump !== null || s.breakRow !== null) {
        s.order = s.jump === null ? (deferredOrder === null ? s.order + 1 : deferredOrder + 1) : s.jump;
        s.row = s.breakRow === null ? deferredBreakRow : s.breakRow;
        deferredOrder = null; deferredBreakRow = 0;
      } else {
        if (s.delayRemaining) { s.delayRemaining--; s.rowCycle++; }
        else { s.row++; s.rowDelaySet = false; s.rowCycle = 0; delete s.fineDelay; }
        if (s.loopDest !== null) s.row = s.loopDest;
        if (s.row >= patterns[orders[s.order]].length) {
          s.order = deferredOrder === null ? s.order + 1 : deferredOrder + 1;
          s.row = deferredBreakRow; deferredOrder = null; deferredBreakRow = 0;
        }
      }
      s.jump = null; s.breakRow = null; s.loopDest = null;
      s.entered = false; selectOrder();
    }
    function advance(request = {}) {
      if (!request || typeof request !== 'object') fail('INVALID', 'advance request');
      const ticks = request.maxTicks === undefined ? cap.maxTicksPerAdvance :
        int(request.maxTicks, 0, cap.maxTicksPerAdvance, 'maxTicks');
      const outputs = request.maxOutputs === undefined ? cap.maxOutputs :
        int(request.maxOutputs, 0, cap.maxOutputs, 'maxOutputs');
      const commands = request.maxCommands === undefined ? cap.maxCommands :
        int(request.maxCommands, 0, cap.maxCommands, 'maxCommands');
      if (s.status === 'error') fail('STATE', 'reset required after sequence error');
      const events = []; let used = 0, yieldReason = null;
      try {
        while (s.status === 'running') {
          if (events.length >= ticks || events.length >= outputs) { yieldReason = 'output-budget'; break; }
          if (!s.entered) selectOrder();
          if (s.status !== 'running') break;
          if (s.entered && s.tick >= s.speed + (s.fineDelay || 0)) { nextRow(); continue; }
          if (s.totalTicks >= cap.maxTicks) fail('LIMIT', 'total tick cap', {order: s.order, row: s.row, tick: s.tick});
          const row = patterns[orders[s.order]][s.row], count = s.entered ? 0 : row.length;
          if (count > commands - used) { yieldReason = 'command-budget'; break; }
          used += count;
          const rowStart = !s.entered && !s.rowDelaySet;
          const rowCommands = !s.entered ? enter() : [];
          if (s.tick !== 0) {
            for (const slide of s.slides) if (slide !== null) s.tempo = Math.max(32, Math.min(255, s.tempo + slide));
          }
          const frames = Math.floor(sampleRate * 5 / (2 * s.tempo));
          const endFrame = s.elapsedFrames + frames;
          if (!Number.isSafeInteger(endFrame)) fail('LIMIT', 'sample frame overflow');
          events.push({type: 'tick', order: s.order, pattern: orders[s.order], row: s.row,
            ...(flowBoundary === undefined ? {} : {flowBoundary}),
            tick: s.tick, rowCycle: s.rowCycle, rowStart, speed: s.speed, tempo: s.tempo,
            startFrame: s.elapsedFrames, endFrame, frames,
            commands: rowCommands.map(e => ({...e, muted: muted[e.channel],
              disposition: e.command === 1 || e.command === 2 || e.command === 3 || e.command === 20 ||
                (e.command === 19 && [6, 11, 14].includes(e.parameter >> 4)) ? 'transport' : 'voice-pending'}))});
          flowBoundary = undefined;
          s.elapsedFrames = endFrame; s.totalTicks++; s.tick++;
        }
      } catch (e) { s.status = 'error'; throw e; }
      return {events, commandsUsed: used, yieldReason, state: getState()};
    }
    reset();
    return Object.freeze({advance, reset, getState});
  }
  return Object.freeze({createSequencer, ITSequenceError, LIMITS});
});
