'use strict';

// Passive compatibility diagnostics only. Readers MUST be synchronous, read-only,
// selected-build readers inside a caller-established stable/quiescent boundary.
// Equal reads cannot establish quiescence or exclude ABA/concurrent peer access.
function classifyArenaOwnership(options) {
  class Refusal extends Error {
    constructor(reason, address) {
      super(reason);
      this.address = address;
    }
  }
  const summary = {
    status: 'UNKNOWN', localCoverage: 'UNKNOWN', reason: null,
    firstOffendingAddress: null, stableObservations: false,
    peerOwnership: 'UNKNOWN', releasePermitted: false,
    counts: { records: 0, links: 0, headers: 0, covered: 0, steps: 0,
      freeList: 0, bins: Array(31).fill(0), largeList: 0 },
  };
  const fail = (reason, address = null) => {
    throw new Refusal(reason, address);
  };
  const u32 = n => Number.isInteger(n) && n >= 0 && n <= 0xffffffff;
  try {
    const { readers, boundary, selectedRecord } = options || {};
    if (!readers || !['readWord', 'translate', 'readInstance'].every(k => typeof readers[k] === 'function'))
      fail('unavailable-readers');
    if (!boundary || boundary.kind !== 'quiescent' || typeof boundary.identity !== 'string' ||
        !boundary.identity.trim()) fail('quiescent-boundary-required');
    // Copy only the finite schema; caller objects must never become output dumps.
    const b = {};
    for (const k of ['memoryBytes', 'arenaTable', 'arenaTableBytes', 'arenaCapacity',
      'recordsOffset', 'recordStride', 'alignment', 'minBlock', 'binCount', 'binMax',
      'virtualAllocMin', 'nullSentinel']) b[k] = options.selectedBuild?.[k];
    if (typeof options.selectedBuild?.identity !== 'string' || !options.selectedBuild.identity.trim() ||
        !Object.values(b).every(u32) || b.memoryBytes < 4 || b.arenaTable % 4 ||
        b.arenaCapacity !== 1024 || b.recordsOffset !== 16 || b.recordStride !== 16 ||
        b.alignment !== 8 || b.minBlock !== 16 || b.binCount !== 31 || b.binMax !== 256 ||
        b.arenaTableBytes < b.recordsOffset + b.arenaCapacity * b.recordStride ||
        b.arenaTable + b.arenaTableBytes > b.memoryBytes || !b.virtualAllocMin ||
        b.nullSentinel % 4 || b.nullSentinel + 4 > b.memoryBytes)
      fail('absent-or-unsupported-build-metadata');
    const limits = {};
    for (const [k, cap] of Object.entries({ maxRecords: 1024, maxLinks: 65536,
      maxHeaders: 65536, maxSteps: 1000000 })) {
      const n = options.limits?.[k];
      if (!Number.isInteger(n) || n < 1 || n > cap) fail('invalid-proof-limits');
      limits[k] = n;
    }
    const step = address => {
      if (summary.counts.steps >= limits.maxSteps) fail('step-limit', address);
      summary.counts.steps++;
    };
    const words = new Map(), translations = new Map();
    const raw = address => {
      step(address);
      if (!u32(address) || address % 4 || address + 4 > b.memoryBytes ||
          address === b.nullSentinel) fail('invalid-linear-address', address);
      const value = readers.readWord(address);
      if (!u32(value)) fail('unavailable-word', address);
      return value;
    };
    const word = address => {
      const value = raw(address);
      if (words.has(address) && words.get(address) !== value) fail('changed-word', address);
      words.set(address, value);
      return value;
    };
    const translate = address => {
      step(address);
      const wa = readers.translate(address, 4);
      if (!u32(wa) || wa % 4 || wa === b.nullSentinel || wa + 4 > b.memoryBytes)
        fail('invalid-translation', address);
      if (translations.has(address) && translations.get(address) !== wa)
        fail('changed-translation', address);
      translations.set(address, wa);
      return wa;
    };
    const guestWord = address => word(translate(address));
    const instance = () => {
      step(null);
      const value = readers.readInstance();
      const copy = {};
      for (const k of ['heapBase', 'heapPtr', 'heapEnd', 'heapArenaRecord',
        'sparsePtr', 'sparseEnd', 'sparseRecord', 'freeList', 'largeList']) {
        if (!u32(value?.[k])) fail('absent-instance-metadata');
        copy[k] = value[k];
      }
      if (!Array.isArray(value.bins) || value.bins.length !== b.binCount)
        fail('absent-bin-metadata');
      copy.bins = [];
      for (let i = 0; i < b.binCount; i++) {
        const bin = value.bins[i];
        if (!u32(bin?.head) || !u32(bin?.tail)) fail('absent-bin-metadata');
        copy.bins.push({ head: bin.head, tail: bin.tail });
      }
      return copy;
    };
    const before = instance();
    const count = word(b.arenaTable);
    if (count > b.arenaCapacity) fail('invalid-arena-count', b.arenaTable);
    if (count > limits.maxRecords) fail('record-limit', b.arenaTable);
    const arenas = [];
    let target;
    for (let i = 0; i < count; i++) {
      const record = b.arenaTable + b.recordsOffset + i * b.recordStride;
      const [base, end, high, live] = [0, 4, 8, 12].map(offset => word(record + offset));
      summary.counts.records++;
      if (!base) continue; // Unpublished slots still have all words re-observed.
      if (base % b.alignment || end % b.alignment || high % b.alignment ||
          high < base || end < high || end <= base) fail('invalid-arena-extent', record);
      const arena = { record, base, end, high, live };
      arenas.push(arena);
      if (record === selectedRecord) target = arena;
    }
    arenas.sort((a, c) => a.base - c.base);
    for (let i = 1; i < arenas.length; i++) {
      step(arenas[i].base);
      if (arenas[i].base < arenas[i - 1].end) fail('overlapping-arenas', arenas[i].base);
    }
    if (!u32(selectedRecord) || !target) fail('absent-selected-arena');
    if (target.base < b.virtualAllocMin || target.high !== target.end || target.live !== 0 ||
        selectedRecord === before.sparseRecord || selectedRecord === before.heapArenaRecord)
      fail('not-retired-empty-sparse-arena', selectedRecord);
    const find = address => {
      if (!u32(address) || !address || address % b.alignment) fail('invalid-header-address', address);
      for (const arena of arenas) {
        step(address);
        if (address >= arena.base && address < arena.high) return arena;
      }
      fail('header-outside-allocated-extents', address);
    };
    const header = address => {
      const arena = find(address);
      if (address + 8 > arena.high) fail('truncated-header', address);
      const size = guestWord(address);
      if (size < b.minBlock || size % b.alignment || address + size > 0xffffffff ||
          address + size > arena.high || address + size > arena.end)
        fail('invalid-block-size', address);
      return { arena, size };
    };
    const boundaries = new Set();
    let cursor = target.base;
    while (cursor < target.high) {
      if (summary.counts.headers >= limits.maxHeaders) fail('header-limit', cursor);
      const { size } = header(cursor);
      if (cursor === target.base && size === target.end - target.base)
        fail('not-carved-arena', cursor);
      boundaries.add(cursor);
      summary.counts.headers++;
      cursor += size;
    }
    if (cursor !== target.high) fail('inexact-boundary-coverage', cursor);
    const seen = new Set(), local = new Set();
    const walk = (head, tail, binIndex, large) => {
      if (tail !== null && ((!head) !== (!tail))) fail('bad-bin-tail', tail || head);
      let address = head, last = 0;
      while (address) {
        if (summary.counts.links >= limits.maxLinks) fail('link-limit', address);
        if (seen.has(address)) fail('duplicate-or-cycle', address);
        seen.add(address);
        const { arena, size } = header(address);
        if (binIndex !== null && size !== (binIndex + 2) * b.alignment)
          fail('wrong-bin-size', address);
        if (large && (address !== arena.base || size !== arena.end - arena.base ||
            arena.high !== arena.end || arena.live !== 0)) fail('invalid-large-link', address);
        if (arena === target) {
          if (!boundaries.has(address)) fail('extra-interior-link', address);
          local.add(address);
          summary.counts.covered++;
        }
        summary.counts.links++;
        if (large) summary.counts.largeList++;
        else if (binIndex !== null) summary.counts.bins[binIndex]++;
        else summary.counts.freeList++;
        last = address;
        address = guestWord(address + 4);
      }
      if (tail !== null && last !== tail) fail('bad-bin-tail', tail);
    };
    walk(before.freeList, null, null, false);
    for (let i = 0; i < b.binCount; i++) walk(before.bins[i].head, before.bins[i].tail, i, false);
    walk(before.largeList, null, null, true);
    // Re-read every observed translation/word, including shared tuple/live words,
    // and all private roots/cursors. This detects changes, never proves no race.
    for (const address of translations.keys()) translate(address);
    for (const [address, value] of words) {
      if (raw(address) !== value) fail('changed-word', address);
    }
    if (JSON.stringify(instance()) !== JSON.stringify(before)) fail('changed-instance-tuple');
    summary.stableObservations = true;
    for (const address of boundaries) {
      if (!local.has(address)) fail('missing-local-header', address);
    }
    summary.status = 'LOCAL_COMPLETE';
    summary.localCoverage = 'COMPLETE';
    summary.reason = 'exact-local-coverage-only';
  } catch (error) {
    summary.reason = error instanceof Refusal ? error.message : 'reader-error';
    summary.firstOffendingAddress = error instanceof Refusal && u32(error.address) ? error.address : null;
  }
  return summary;
}

module.exports = { classifyArenaOwnership };
