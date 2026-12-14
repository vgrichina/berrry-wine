'use strict';
// Guest timing compatibility diagnostic. Uses the maintained completed API
// observer and block-entry probes; never writes guest data or changes clocks.
const installApi = require('../../tools/jig-owning-api-observer');
const apis = require('../../src/api_table.json');
function predicate(saved, now, mode, screen, flags) {
  const threshold = (saved + 180000) >>> 0;
  return {threshold, eligible: mode === 7 && (screen === 0 || screen === 1) && !(flags & 128), below: threshold < (now >>> 0)};
}
function create({host, getExports, getBuffer, isMain, config, enabled = true, ledger = () => null}) {
  let e, api, apiRetirement, closed = false, bound = false, generation = 1, pending = null, store = null, probeOriginal, probeWrapper;
  const rows = [], errors = [], seen = new Set();
  let selected = null;
  const read = a => {
    const w = e.guest_to_wasm(a) >>> 0, buf = getBuffer();
    if (w < 256 || w + 4 > buf.byteLength || (e.guest_to_wasm(a + 3) >>> 0) !== w + 3) throw Error('unmapped scalar');
    return new DataView(buf, w, 4).getUint32(0, true);
  };
  const state = () => ({saved: read(config.saved), mode: e.guest_read8(config.mode) >>> 0,
    phase: e.guest_read8(config.mode + 2) >>> 0, screen: read(config.screen), flags: e.guest_read8(config.flags) >>> 0});
  const regs = () => ({eip: e.get_eip() >>> 0, esp: e.get_esp() >>> 0, eax: e.get_eax() >>> 0, ecx: e.get_ecx() >>> 0});
  function live() { return !closed && bound && getExports() === e && isMain(e) && e.get_current_thread_id() === 1; }
  function fail(message) { if (errors.length < 4) errors.push(message); retire(); }
  function retire() {
    if (closed) return;
    closed = true;
    if (bound && enabled) { e.set_count_probe_mask(0); e.clear_counts(); }
    if (api && !apiRetirement) apiRetirement = api.close();
    if (probeWrapper && host.log_eip === probeWrapper) host.log_eip = probeOriginal;
  }
  function finish(r) {
    if (!live() || !r.completed || !config.returns.includes(r.returnAddress) || seen.has(r.sequence)) return;
    if (rows.length === 16) return;
    seen.add(r.sequence);
    const s = state(), row = {sequence: rows.length + 1, generation, instance: 'main', tid: 1,
      apiId: r.apiId, returnPC: r.returnAddress, handlerPC: r.exit.eip,
      entryESP: r.entry.esp, completedESP: r.exit.esp, stdcallDelta: r.espDelta,
      eax: r.exit.eax, oldSlot: s.saved, state: s, predicate: predicate(s.saved, r.exit.eax, s.mode, s.screen, s.flags), ledger: ledger()};
    rows.push(row);
    if (r.returnAddress === config.returns[2]) pending = row;
    else {
      store = row;
      // Initial return first pops ESI; refresh stores immediately. Observe the
      // first *subsequent* block, rather than call the pre-store slot new EAX.
      const target = r.returnAddress === config.returns[0] ? read(r.exit.esp + 4) : config.refreshAfter;
      row.postStoreExpectedPC = target;
      e.set_count(7, target);
    }
    if (rows.length === 16) apiRetirement = api.close();
  }
  function probe(tag) {
    if (!live() || (tag | 0) > -256 || (tag | 0) < -263) return;
    const pc = e.get_eip() >>> 0, r = regs();
    const returned = rows.at(-1);
    if (returned && pc === returned.returnPC && !returned.callerReturn) {
      returned.callerReturn = r;
      if (r.eax !== returned.eax || r.esp !== returned.completedESP) return fail('caller return changed');
    }
    if (store && pc === store.postStoreExpectedPC && !store.postStore) {
      store.postStore = {registers: r, saved: read(config.saved), equalReturnedEAX: read(config.saved) === store.eax}; store = null;
    }
    if (selected && pc === config.callback && !selected.callback) {
      selected.callback = {pc, registers: r, state: state(), returnPC: read(r.esp),
        sourceFrame: [0, 4, 8, 12].map(offset => ({offset, value: read(r.esp + offset)})),
        index: read(config.selectionSlot), tableCallback: read(config.table + 20)};
      if (selected.callback.returnPC !== config.callbackReturn || selected.callback.index !== 10 ||
          selected.callback.tableCallback !== pc || r.eax !== pc) return fail('wrong callback source');
      selected = null;
      e.set_count(7, 0);
    }
    if (!pending) return;
    if (pc === pending.returnPC && !pending.callerReturn) pending.callerReturn = r;
    if ((pc === config.taken || pc === config.skipped) && !pending.branch) {
      pending.branch = {pc, taken: pc === config.taken, registers: r, saved: read(config.saved),
        sameEAX: r.eax === pending.eax, sameThreshold: r.ecx === pending.predicate.threshold};
      if (!pending.branch.sameEAX || !pending.branch.sameThreshold) return fail('branch operands changed');
      if (pending.branch.taken !== pending.predicate.below) return fail('branch disagrees with unsigned comparison');
      if (!pending.branch.taken) pending = null;
    }
    if (pc === config.destination && pending.branch?.taken && !pending.destination) {
      pending.destination = {pc, returnPC: read(r.esp), registers: r};
      if (pending.destination.returnPC !== config.branchReturn) return fail('wrong branch source');
    }
    if (pc === config.select && pending.destination && !pending.selection) {
      pending.selection = {pc, returnPC: read(r.esp), index: read(r.esp + 4), tableDelay: read(config.table + 16), tableCallback: read(config.table + 20)};
      if (pending.selection.returnPC !== config.selectReturn) return fail('wrong selection source');
      if (config.callback && pending.selection.index === 10 && pending.selection.tableCallback === config.callback) {
        if (store || !rows.some(row => row.postStore?.equalReturnedEAX)) return fail('callback slot before proven poststore');
        selected = pending;
        e.set_count(7, config.callback);
      }
      pending = null;
    }
    if (Buffer.byteLength(JSON.stringify(rows)) > 32768) fail('32KiB bound');
  }
  return {
    bind() {
      if (bound || closed) throw Error('one binding');
      e = getExports();
      if (!isMain(e) || e.get_current_thread_id() !== 1 || (e.get_image_base() >>> 0) !== config.imageBase) throw Error('main PE binding');
      for (const check of config.code) for (let i = 0; i < check.bytes.length; i++) if ((e.guest_read8(check.pc + i) & 255) !== check.bytes[i]) throw Error('guest source binding');
      bound = true;
      if (!enabled) return;
      probeOriginal = host.log_eip;
      probeWrapper = function(...a) { try { probe(a[0]); } catch (x) { fail(x.message); } return Reflect.apply(probeOriginal, this, a); };
      host.log_eip = probeWrapper;
      api = installApi({apis, names: ['timeGetTime'], returnAddresses: config.returns, host,
        getExports, getBuffer, g2w: a => e.guest_to_wasm(a), onExit: finish});
      api.arm();
      [config.returns[2], config.taken, config.skipped, config.destination, config.select, config.returns[0], config.returns[1], 0].forEach((a, i) => e.set_count(i, a));
      e.set_count_probe_mask(255);
    },
    snapshot() { return JSON.parse(JSON.stringify({enabled, bound, closed, generation, rows, errors,
      api: api ? {ambiguous: api.snapshot().ambiguous, errors: api.snapshot().errors, dropped: api.snapshot().dropped, restored: apiRetirement?.restored ?? null} : null})); },
    close() { retire(); return this.snapshot(); }
  };
}
module.exports = {create, predicate};
