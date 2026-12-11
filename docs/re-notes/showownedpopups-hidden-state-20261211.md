# ShowOwnedPopups restores only its own hides

Microsoft's [ShowOwnedPopups contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-showownedpopups)
limits restoration to windows hidden by an earlier ShowOwnedPopups call. A
popup independently hidden through ShowWindow must remain hidden. This is a
documented contract, not an observed Windows VM result. No Wine reference was
used. Emulated Win98 guest window API compatibility is the sole scope.

`show_owned_popups_core` previously made every directly owned nonchild visible
on TRUE. It now records bit 3 in the existing per-window show-state byte only
when FALSE actually hides a visible window. Repeated FALSE preserves history;
TRUE consumes it, including when another path already showed the popup. Existing
owned overlapped-window support, child/nested-owner exclusion, nonzero BOOL
normalization, invalid-owner failure and transition notification/paint/host
ordering remain intact. No LastError contract or destruction-time callback
ordering is added. Explicit ShowWindow hides before the first owner hide, and
hides after restoration has consumed history, stay independent. The tests do
not prescribe the undocumented interleaving of an additional SW_HIDE while an
owner hide remains pending.

History is scoped to the current registry lifetime. `wnd_owner_reset_slot`
clears the disappearing window's history and the history of surviving records
that name it as owner. This is needed because current teardown can retain
owned top-level records; a replacement owner with the same numeric HWND must
not inherit their history. This does not change which windows destruction
removes. Normal slot initialization already clears the entire show-state byte.
The new helper does only table work and has no callbacks or host imports.
No allocator, arena, renderer, message-pump, ShowWindow, IsWindowVisible or
Enum implementation changes are involved.

`test-showownedpopups-public.js` loads a generated PE into the whole canonical
module. Real guest x86 PUSH/CALL instructions resolve and invoke RegisterClass,
CreateWindowEx, ShowWindow, ShowOwnedPopups, IsWindowVisible, GetWindowLong,
PeekMessage/DispatchMessage and DestroyWindow. Seventeen cases check visible
and independently hidden siblings, initially hidden windows, repeat calls,
noncanonical TRUE values, unrelated owners/nonowned windows/children/nested
owners, existing owned overlapped behavior, explicit shows/hides, actual slot
reuse, deliberately reused numeric HWNDs, owner replacement and empty owners.
They query guest styles and actual renderer visibility, observe host show calls,
and dispatch retained WM_SHOWWINDOW notifications to a real x86 WNDPROC. Each
call checks BOOL where specified, exact stdcall cleanup, stack guards and
nonvolatile registers. Guest code and complete registry/renderer cleanup are
also checked. Before the fix: 3 PASS / 14 FAIL; after: 17 PASS (729 public calls).
A scoped mutation that never restores eligible popups fails seven public cases,
while ten negative/exclusion controls still pass. An initial mutation targeted
an earlier unrelated occurrence of the style expression and passed; its log is
retained as an invalid mutation attempt, not accepted sensitivity evidence.

The original untracked `test-owned-popup-visibility-restore.cjs` is retained
with all seventeen assertions unchanged; only the new production dependency
is added to its extraction list. It runs actual registry/style/show-state,
helper/ABI, host and renderer code; locking, paint/resource cleanup and queue
transport are explicit seams, and it does not execute x86. Its 4 PASS / 13 FAIL
baseline becomes 17 PASS. It is supplementary, not a Windows oracle.

`test-showownedpopups-win16-lifetime.js` runs real generated NE USER.41/53 far
Pascal creation/destruction calls in the whole module. USER.265 currently has
no implementation, so this test explicitly seeds only the restore-history bit
through memory. It checks owner retirement clears surviving popup history,
unrelated-owner/other show-state bits survive, actual slot reuse starts clean,
and BOOL/stack/nonvolatiles remain valid. This is a shared registry-lifetime
bridge check, not Win16 ShowOwnedPopups coverage. Baseline: 2 PASS / 1 FAIL;
repaired: 3 PASS. No new Win16 API is introduced.

Evidence and the compile/run recovery recipes are in
`scratch/runs/showownedpopups-hidden-state-20261211T3124/`. Paired full modules
use Git baseline `3a865e8f00c3c5ab418341446d278143002bc09e` plus only the three
owned function changes (including the new registry helper), with per-input
SHA-256 manifests. Shared-worktree build and focused regression results are
recorded separately so unrelated concurrent edits are not attributed to this
repair.
