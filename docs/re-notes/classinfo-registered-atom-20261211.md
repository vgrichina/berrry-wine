# Class-info registered ATOM oracle and noncontiguous input names

Run: `classinfo-registered-atom-fix-20261211T3384`.

This is Windows 98 emulator guest API compatibility. Authored PE/NE guests use
public API exports/ordinals and valid allocated metadata. No Windows VM/Wine
reference, game execution, real-user input collection, fuzzing, performance
measurement, external box or deployment was used.

## The reported ATOM failure is a fixture error

Microsoft's [GetClassInfoA](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getclassinfoa),
[GetClassInfoW](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getclassinfow),
[GetClassInfoExA](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getclassinfoexa)
and [GetClassInfoExW](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getclassinfoexw)
contracts accept the class ATOM returned by registration, in the low word with
the high word zero. Successful lookup and copy returns nonzero. Structure
oracles follow the independent literal 32-bit
[WNDCLASS](https://learn.microsoft.com/en-us/windows/win32/api/winuser/ns-winuser-wndclassa)
and [WNDCLASSEX](https://learn.microsoft.com/en-us/windows/win32/api/winuser/ns-winuser-wndclassexa)
layouts, 40 and 48 bytes respectively.

Tracing RegisterClassA/W's actual returned values shows both `class_name_key`
and `class_wide_name_key` already preserve small integer keys. `class_find_slot`
first checks the name hash (including builtin atoms), then the registered ATOM
column. All four public queries reach that lookup. The old mapping fixture's
ANSI exclusion and final `valid:false` registered-ATOM assertion describe an
obsolete implementation: its original failure is **actual TRUE, expected
FALSE**, not an unexpected FALSE from the emulator. No GetClassLong guard is
involved.

Independent proof on the unchanged module
`e63609e579532b49ab9d4881c666681966158a844ab46a2507c0e4c864314d9f`
passed 2,736 public PE checks and four actual USER.404 NE checks. Independent
name controls, actual registration return values and literal outputs establish
the expected result without borrowing the output of one query as another's
oracle. A run-local negative disabling registered ATOM admission produced 644
failed checks. Only after this proof was the old FALSE assertion removed and
the ANSI registered-ATOM cases added to the complete mapping matrix.

## Adjacent public input failure and local repair

The requested adjacent investigation found a separate, concrete failure. Put
the *same* independently checked, NUL-terminated registered name into a valid
HeapCreate(HEAP_SHARED)/HeapAlloc allocation and query it. All four public APIs
throw `ESHAREDHEAP_LINEAR_ACCESS` through the old name-key helpers' `g2w` path.
Each of the four valid baseline probes has its own closed process receipt.
The expanded tracked test also fails on the unchanged full module at this
ordinary public call. Nonadjacent sparse-page input names exercise the same
contiguity assumption without using shared heap storage.

The change stays inside `09a-handlers3-sync.wat`: three query implementations
use a private `class_info_name_key` adapter. ATOMs pass through. Affine input
names delegate to the original helpers. Nonaffine names are read through
`gl_char` authority operations into the existing private text scratch before
lookup. Valid ANSI names retain their full 256-character bound; W keeps its
existing 255-code-unit, low-byte canonicalization. This does not claim general
Unicode transcoding parity or alter the saved name pointer's registration
encoding.

The shared class-name helpers, hash/slot scan, registration/unregistration,
system/common-control fallback, HINSTANCE policy, LastError policy, output
scatter stores, window procedures and all lifetime guards are unchanged.
There is no new guest allocation or span lease to release. System fallback
continues to echo the caller's original name pointer, including shared input.
LastError checks assert existing emulator preservation, not measured Win98
error parity. The Win16 adapter remains unchanged.

An in-memory disabled control leaves the new adapter present but restores only
the three original lookup expressions. Its ABI matches the positive module;
exactly bodies 2741, 2742 and 2743 differ. All four valid shared-name probes
pass with the adapter and fail with this disabled control.

## Regression scope and evidence

`test/test-classinfo-registered-atom.js` loads full production modules without
additional WAT exports. Public USER32 export resolution and emulator x86
execution cover RegisterClassA/W return values; both name spellings; returned
ATOMs; case controls; normal/shared/every split 40/48-byte output; shared and
split input names; a 256-character ANSI name; system and common-control
fallbacks; missing/unregistered names and ATOMs; complete allocation, backing
and decoy canaries; input referents; query frames; stdcall cleanup; nonvolatile
registers; released spans and public LastError. Class queries survive hidden
custom/Unicode/zero-window-procedure lifetimes and four slot/numeric HWND
reuses. Actual x86 callbacks query during WM_DESTROY and WM_NCDESTROY. A loaded
NE guest calls relocated USER.57/404/403 far thunks and checks literal guarded
26-byte WNDCLASS16, name/ATOM queries, removal and Pascal ABI restoration.
Existing focused lifetime tests additionally cover builtin windows and retired
handle admission.

The final positive module passes 3,808 Win32 checks (11,547 public calls),
four actual USER.404 checks and four slot/numeric HWND reuse cycles. The full
disabled-adapter suite fails at the valid shared input, after ordinary name
and ATOM controls. The locked Node 24 build passes; all 157 compiler inputs
match at capture, and its executable bodies exactly match the tested module.
All 12 focused class/registration/Unicode/lifetime/memory suites pass and are
recorded individually in the run's post-focused summary.

Initial fixture incidents are retained separately: a CreateWindow callback
frame was incorrectly subjected to the read-only query-frame assertion;
cleanup then obscured its primary error. Primary reporting and the query-only
frame check correct that. A test optimization incorrectly attempted shared
linear access and was corrected to authority operations. An early run-local
adjacent probe escaped the terminator incorrectly and is excluded from proof;
the corrected probes independently compare the complete input including NUL
before invocation. The original authority refusal precedes string reads.
These are not accepted emulator regressions. All failed scopes were closed.
An intermediate build caught another worker's transient region-gate failure;
that worker corrected its own files before the final passing build. The first
baseline compile briefly held one emulator slot above 512 MB; a supplemental
second slot was acquired, and subsequent heavy runs held two slots.

Evidence, module hashes, exact Git/diffs, source input pins, focused results,
build logs, publication/CI observations and cleanup receipts are retained in
the run directory. `result.json` is written last. No evidence is a dependency
of a tracked test. Recovery uses Git plus the recorded patches and retained
modules, without source-tree snapshots. No box was created: box ID, state,
expiry and stop receipt are null.
Retained modules are losslessly gzipped after testing; decompress the selected
`.wasm.gz` to recover the exact recorded SHA-256 module for a replay.

Run the public test with Node 24, optionally passing a `.wasm` path:

```
node test/test-classinfo-registered-atom.js [module.wasm]
```
