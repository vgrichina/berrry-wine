# SetClassLongA/W retired target admission — 2026-12-11

This is Win98 emulator guest USER API compatibility work. The fixture uses
allocated guest metadata, registered classes, public API calls and authored
x86 procedures. It collects no real input and uses no game binary, Wine,
fuzzing, performance run or Windows reference measurement.

## Public failure and local repair

`DestroyWindow` marks a HWND retired before unlinking its retained window row
and class mapping. Previously `handle_SetClassLongA` passed that HWND directly
to `class_long_set`. A registered class with two live windows demonstrates the
fault: while one window is retired, public SetClassLongA/W on that target
returns its old class value and changes the class data seen by its live
sibling. For example, GCL_STYLE returns 3 and changes the sibling's style to 1;
class extra LONG offset 0 returns 0x89abcdef and changes the sibling to
0x76543210. This occurs in both retained-row and still-published renderer
retirement observations during the actual public DestroyWindow path.

The handler now checks `wnd_lookup_retired` before class access. A retired
target returns zero with the existing three-argument stdcall cleanup. The
shared class helpers, storage, propagation, registration, conversions and
lifecycle are unchanged. SetClassLongW still delegates to A. The released
GetWindowLongA fix in the same source file is unchanged. The concurrent
GetClassLong and GetClassName fixes belong to their separate owners.

This deliberately preserves the existing desktop, host-only, builtin,
unknown-HWND and NULL empty-row policies. It does not impose a new general
IsWindow requirement. A current live numeric HWND is admitted after reuse;
a retired handle whose old row was reused remains rejected. The ordinary
post-DestroyWindow, fully unlinked case already returned zero on the baseline;
the newly demonstrated failure is the retained-mapping interval.

## Validation

Evidence: `scratch/runs/setclasslong-retired-target-fix-20261211T3376/`.
The tracked test is independent of that ignored evidence directory.

| Full production module | Public checks | Actual NE cases |
| --- | ---: | ---: |
| Original setter | 3283 pass, 444 fail | 14 pass |
| Local retired guard | 3727 pass, 0 fail | 14 pass |
| Guard disabled | 3283 pass, 444 fail | — |
| Reject every target control | 2968 pass, 759 fail | — |

The disabled module is byte-identical to the original. The candidate changes
only function body 4882, identified from the handler declaration and compiler
facts; the ABI, data, imports and all other bodies match. The broad rejection
control demonstrates that the live tests detect an overbroad admission rule.
The canonical Node 24 build passed under `/tmp/wine-build.lock`.

The PE fixture resolves actual public thunks and checks return values, exact
stdcall cleanup, complete metadata API stack frames, nonvolatile registers,
continuations, allocated-code canaries, shared class reads, host-call absence
and unchanged metadata/renderer state on rejection. Each failing baseline
mutation is restored through the live sibling so subsequent cases remain
independent. No lifecycle helper is used to retire windows.

Controls include two live custom windows, hidden children, STATIC and BUTTON,
RegisterClassW/CreateWindowExW, zero class and per-window procedures, both row
and numeric HWND reuse, supported scalar fields and the supported extra LONG
at offset zero. Offset 4 and GCL_HICONSM retain their existing unsupported
zero answers. Real x86 WM_DESTROY and WM_NCDESTROY callbacks perform public
idempotent setters and A/W queries while the HWND is still live. Independent
live mutations exercise previous values and sibling visibility. Existing
windows retain their procedures, newly created windows use a changed class
procedure, and per-window subclass dispatch survives class procedure changes.
LastError checks preserve the emulator's inherited sentinel; no numeric
Windows 98 error parity is claimed.

Thirteen focused tests pass: unregister-class; class-info shared output and
Ex shared output; class-name shared output; class-info-atom; superclassed
native controls; IsWindowUnicode invalid targets; GetWindowLong retirement;
ANSI/Unicode SendMessage text setter and getter; Win16 class-info EDIT;
GetClassLong retirement; GetClassName retirement (989 PE checks).

The supplemental `test-class-info-mapping.cjs` fails its pre-existing
GetClassInfoA registered-atom BOOL expectation (expects 0, receives 1). The
same failure is reproduced with this task's handler guard removed through a
run-local compile transform. That test and compatibility issue belong to
classinfo3384; this task changes neither its oracle nor its runtime code.

## Actual Win16 boundary

The generated NE exercises real far Pascal USER.132 setters and USER.131
queries, public registration/window creation/destruction, shared style and
extra data, full DX:AX previous values, preserved nonvolatile registers,
Pascal cleanup and live far WM_DESTROY/WM_NCDESTROY setter/query callbacks.
USER.132 uses the independent `win16_class_long`, not this Win32 handler.
Its existing retained mapped-handle setter still changes shared extra data;
the test records and restores that existing behavior. No Win16 retirement
repair or native Windows parity is claimed by this local Win32 change.

## Investigation corrections

The first PE fixture incorrectly expected builtin mutation and a particular
NULL empty-row class mapping. Both assumptions were corrected to preserve
existing policy before the qualified failure run. A subsequent extra-offset-4
experiment exceeded the emulator's existing four-byte class-extra stride;
that unsupported-field oracle was restored to zero. A supplemental expanded
NE callback first exceeded an authored short branch's range; the fixture now
uses a near conditional branch. These initial logs remain in the evidence.
The first run helper also had a relative require-path error, corrected before
any child process launched. Baseline decoded-source hashes and canonical raw
byte hashes are distinguished in the provenance record.

No benchmark box was created: box ID, state, expiry, creation/deletion times
and stop receipt are all null. Publication and the bounded CI observation are
recorded in the run's final result.json; a queued CI run is not a green result.
