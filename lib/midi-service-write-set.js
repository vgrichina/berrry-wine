'use strict';
// Node recorder contract, keyed by the exact service function. Do not copy it
// to decorators or thread proxies: those may have additional host effects.
// Reconstructed construction-time wiring, never saved host state or a cached
// empty/nonempty answer. WeakMap lookup cannot trigger a Proxy's property traps.
const owners = new WeakMap();

function declareService(service, owner, getMemory) {
  owners.set(service, { owner, getMemory });
}

function isEmptyService(service, name, memory) {
  if (name !== 'midi_stream_service') return false;
  const live = owners.get(service);
  // Read the same owner object that the service closes over on EVERY call.
  // Snapshot restore mutates it in place, including replacing its device map.
  return !!live && live.getMemory() === memory.buffer && live.owner.devices.size === 0;
}

module.exports = { declareService, isEmptyService };
