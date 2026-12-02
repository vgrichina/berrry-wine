'use strict';

// CLI cooperative diagnostic only. Copy during log_eip, never after a slice.
function createEntryObserver(actionOffset = null) {
  if (actionOffset !== null && (!Number.isInteger(actionOffset) || actionOffset < 0 || actionOffset > 0xffff)) {
    throw new Error('entry action offset must be 0..0xffff');
  }
  const records = [];
  let suppressed = 0;
  return {
    capture(identity, eip, e, memory) {
      if (records.length === 4) { suppressed++; return; }
      const record = { instance: identity, eip: eip >>> 0, ecx: null, esp: null,
        argument: null, text: '', units: 0, status: 'read-error', error: null };
      records.push(record);
      try {
        if (!e) throw new Error('missing-instance');
        record.ecx = e.get_ecx() >>> 0;
        record.esp = e.get_esp() >>> 0;
        // Validate every byte independently: adjacent guest pages need not have
        // adjacent backings. guest_to_wasm returns the null sentinel on a miss.
        const dv = new DataView(memory.buffer);
        function read(address, size) {
          if (!Number.isSafeInteger(address) || address < 0x10000 || address + size > 0x100000000) throw new Error('guest-range');
          if (typeof e.guest_to_wasm !== 'function') throw new Error('missing-translation');
          let value = 0;
          for (let i = 0; i < size; i++) {
            const p = e.guest_to_wasm(address + i) >>> 0;
            if (p < 0x100 || p >= dv.byteLength) throw new Error('unmapped-read');
            value += dv.getUint8(p) * (2 ** (i * 8));
          }
          return value >>> 0;
        }
        if (actionOffset !== null) {
          record.action = { offset: actionOffset, value: null, error: null };
          try { record.action.value = read(record.ecx + actionOffset, 4); }
          catch (err) { record.action.error = err.message; }
        }
        record.argument = read(record.esp + 4, 4);
        for (let i = 0; i < 256; i++) {
          const unit = read(record.argument + i * 2, 2);
          if (!unit) { record.status = 'nul'; return; }
          record.text += String.fromCharCode(unit);
          record.units++;
        }
        record.status = 'truncated';
      } catch (err) { record.error = err.message; }
    },
    snapshot() { return { records: records.map(r => ({ ...r, ...(r.action ? { action: { ...r.action } } : {}) })), suppressed }; },
  };
}

// Main is outside ThreadManager. Its propagation table covers live and future
// cooperative instances, including a disabled setting replacing an earlier arm.
function setEntryRange(main, threadManager, enabled, lo, hi) {
  const args = [enabled ? 1 : 0, lo >>> 0, hi >>> 0];
  if (main && main.set_trace_eip_range) main.set_trace_eip_range(...args);
  if (threadManager) threadManager.setWasmGlobalAll('set_trace_eip_range', ...args);
}

module.exports = { createEntryObserver, setEntryRange };
