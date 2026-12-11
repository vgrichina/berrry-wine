# Retired property targets, 2026-12-11

This is Win98 emulator guest API compatibility work. The fixture uses normal
public API calls, registered windows and allocated guest strings/metadata;
there is no real input collection, security research, fuzzing or Wine oracle.

## Fault and boundary

`GetPropA`, `SetPropA` and `RemovePropA` entered the property table without
checking the existing known-retired predicate. During a real `DestroyWindow`,
the host retires the guest row before removing its renderer publication, then
`wnd_table_remove` retains that row through its removal notification. At either
checkpoint public calls could read/remove retained values or replace/create
entries for a retired HWND. SetProp with a fresh string also added an atom.

The full unchanged module produced 548 passing and 380 failing checks. Failures
were confined to retired targets: query returned literal `0x11223344`, removal
returned `0x55667788`, and replace/create returned success; a subsequent query
returned the new literal `0xfedcba98`. Independent property-table byte snapshots
also caught mutation. The test accumulates assertions so each handler and A/W
string/actual-global-atom route is observable in the failing run.

Each named A handler now returns zero, with its normal stdcall cleanup, when
`wnd_lookup_retired(hwnd)` is true. SetProp checks before storing its key. W
continues to convert through the existing wrappers and delegate to A; the
encoding fix from `805046f9` is unchanged. No LastError behavior was introduced.

This is admission only. It does not purge properties on destruction or change
caller ownership, property/atom helpers, class registration, conversion,
publication order or lifecycle. Once the guest row is absent, its existing
unknown-handle behavior remains in force. NULL, desktop and renderer-only
policy also remains intact. These are emulator regressions, not measured
historical Windows 98 return/error parity claims.

## Public coverage and validation

`test/test-properties-retired-target.js` loads the canonical full module and a
PE, resolves public API thunks through GetProcAddress, and checks guest stdcall
frames, nonvolatile registers, input/stack guards and span cleanup. Real
DestroyWindow supplies both retirement checkpoints; the host observations do
not fabricate retirement state. Independent live windows remain usable.

The matrix includes hidden custom, builtin BUTTON, Unicode, zero window
procedure and subclass windows, automatic row reuse, deliberately repeated
numeric HWNDs, real global atoms and valid strings. Guest WM_DESTROY and
WM_NCDESTROY callbacks set/query/replace/remove properties while live. The
actual NE executable calls relocated far USER.24/.25/.26, checks literal HANDLE
values, Pascal stack cleanup and preserved registers, and mutates properties
inside both live destruction callbacks.

The repaired matrix passes 928 public Win32 checks and 17 actual Win16 bridge
checks. The older wide-property suite additionally covers shared/split guest
strings, byte conversion, atom/string identity, capacity and live teardown.
Disabling GetProp alone produces 40 failures, SetProp alone 180, and RemoveProp
alone 80; disabling all three reproduces the original 380. The isolated candidate
changes exactly code bodies 5160, 5161 and 5184, with ABI equality. The same three
bodies in the captured locked-build module are byte-exact. Concurrent MinMax and
Unicode changes in that module are separately recorded, and are absent from the
Git-based isolated candidate. Exact module hashes and source inputs accompany
the logs in the evidence directory.

The focused set covers wide properties, property/atom identity, atom tables,
class mapping and registered class atoms, common-control class info, Unicode
stock-control text, shared class-info output, Win16 atoms/class chaining,
retired class/window mutations and window-timer lifetime. The locked Node 24
build passes.

Reproduce with Node 24:

```sh
node test/test-properties-retired-target.js
node test/test-window-properties-wide.js
flock /tmp/wine-build.lock bash tools/build.sh
```

Evidence: `scratch/runs/properties-retired-target-fix-20261211T3396/`.
The original proof is `before3.log`, repeated with the final fixture in
`final-before.log`; `before.log` and `before2.log` are earlier
fixture failures, not acceptance results. The first attempted an observer on a
non-region atom table and its cleanup masked that exception. The second tried
a zero-class-procedure top-level popup whose CreateWindow call did not complete
the expected frame; that scope closed and the fixture now uses a real public
API to set a live window procedure to zero. No production change addresses
those fixture incidents, and no failed runtime endpoint was reused.
