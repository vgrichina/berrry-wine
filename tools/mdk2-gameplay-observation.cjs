'use strict';
// Called inside the owning MDK2 main Worker between synchronous slices. Keep
// this function closure-free: callers serialize it beside their read-only Lua
// menu and payload expressions so readiness and payload share one Worker turn.
function observeGameplay(readMenu, readPayload, kind) {
  if (typeof readMenu !== 'function' || typeof readPayload !== 'function' ||
      !['player', 'stage'].includes(kind)) throw new Error('invalid MDK2 gameplay observation');
  const menu = readMenu();
  if (!menu || menu.source !== 'original-mdk2-menu-state')
    throw new Error('unverified MDK2 menu observation');
  if (menu.file !== 'l1' || menu.scheme !== 'game' || menu.loadFlag !== 0 ||
      menu.pending !== null || menu.freeze !== null || menu.playdemo !== null ||
      menu.showmenu !== 0) {
    return {gameplayPending: true, kind, menu};
  }
  // Payload/layout failures in ready gameplay still fail closed; this guard
  // never converts an unmapped/stale player or reader exception into readiness.
  return readPayload();
}
module.exports = {observeGameplay};
