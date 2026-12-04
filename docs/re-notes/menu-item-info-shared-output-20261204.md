# GetMenuItemInfo allocated shared output, 2026-12-04

Run: `20261204-refill-1105-menuiteminfo-shared`.

This is guest game menu compatibility. The existing `test-menu-item-info-wide.js`,
`test-menu-insert.js`, and `test-detached-menu-handle.js` exercise direct WAT
handler calls with linear storage. None supplies the requested public compiled
x86 calls with independently allocated HEAP_SHARED structure and text outputs.

`test/test-menu-item-info-shared-output.js` loads the normal shipped module,
loads USER32, resolves public exports through GetProcAddress, and executes
authored x86 calls through the emulator. It injects no WAT or internal menu state.
HeapCreate(HEAP_SHARED), HeapAlloc, HeapSize, and HeapValidate establish three
separate authority-backed allocations: a guarded MENUITEMINFO, a guarded text
buffer, and an unrelated sentinel. Linear controls are separate allocations.

An ordinary CreatePopupMenu/AppendMenuA item has literal command ID `0x3471`,
state `0x0b` (checked and disabled), label `&Launch\tCtrl+L` (14 characters),
and separately authored item data `0x1234cafe`. IsMenu, GetMenuItemCount,
GetMenuItemID and GetSubMenu validate opaque menu identity and the ordinary
command topology. GetModuleHandleA separately validates the loaded DLL identity;
no fabricated numeric handle is used as the expected menu/DLL identity.

The 48-query matrix covers A/W, all four independent linear/shared structure/text
placements, alternating command/position lookup, NULL measurement, non-NULL
zero capacity, capacities 1 and 5, and full capacities 15 and 20. The Win98
44-byte MENUITEMINFO requests state, ID, submenu, item data, string and type.
Every byte of both output allocations is compared against authored expectations,
including NUL width/position, unchanged pointer/mask/size/unrequested bitmap
fields, all 32 structure guard bytes, text tails and guards. Both inactive
allocations and the entire unrelated shared allocation must remain unchanged.

The [MENUITEMINFO documentation](https://learn.microsoft.com/en-us/windows/win32/api/winuser/ns-winuser-menuiteminfoa)
defines `cch` as a character count and describes its replacement with the label
length. The [GetMenuItemInfo documentation](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getmenuiteminfow)
describes NULL measurement followed by allocation of `cch+1` characters. The
fixture checks literal returned `cch=14`, independently of linear/shared parity.
No Windows or Wine reference run was used.

Each public call checks bounded x86 return, stdcall ESP, EBX/ESI/EDI/EBP,
arguments, the surrounding 4096-byte stack allocation, and zero active guest
spans. Cleanup destroys the menu, verifies its handle is invalid, frees every
shared allocation, destroys its heap, unloads USER32 (servicing the unload
yield), and frees every guest fixture/code/name/stack allocation. Kernel32 is
borrowed with GetModuleHandleA and carries no acquired reference to release.

The initial module SHA-256 was
`813c0710b2d7f53fc2eac136f0af3205d943bcd5dfba96faf73693932a1c098b`.
All 48 queries and 95 public calls including cleanup passed. No menu defect was
reproduced; production handlers remain read-only. Sixteen relevant menu,
translation and string helper functions compare byte-for-byte with HEAD.

The first mandatory locked build failed on another worker's in-progress
GetScrollInfo edit calling nonexistent guest_read32/guest_write32 functions.
The failure and closed process receipt are retained; its owner was notified on
the board and corrected that handler. No foreign files were edited here.
The next build failed the A/W census on the active GetMenuStringA repair owned
by another worker; that owner was also notified. The existing A/W ownership
regression passed in a fresh scope after its first compilation was refused
because source inputs changed during compilation; both receipts are retained.

Final validation: mandatory `flock /tmp/wine-build.lock bash tools/build.sh`
passed, including all build gates. The retained final module SHA-256 is
`5896805d55a5f8551ec0e57c9e4b3009b26af8c7f1b87c6b689eec987487c9e7`.
The new fixture passed all 48 queries / 95 public calls including cleanup
against that exact retained module. All 152 compiler input hashes matched the
checkout when checked, and all 16 relevant function bodies still matched HEAD.
Syntax, owned-path whitespace, and test-tier checks passed. The two owned new
files are independently ready; no foreign repair is needed by this regression.

Evidence contains bounded native-supervise receipts, logs, exact relevant Git
diffs, owned new-file patches, compiler facts and retained tested module bytes.
All local fixtures use one free emulator flock slot and release it on exit;
build scopes hold no emulator slot. Disk guard is 6 GiB; reservation is 200 MiB.
No game/browser route, worker, remote box, deployment, or automatic review
rejection occurred. Box ID/state/expiry/create/stop receipt are all null.
