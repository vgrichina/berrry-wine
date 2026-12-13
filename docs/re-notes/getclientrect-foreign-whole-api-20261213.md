# GetClientRect: whole foreign API, 2026-12-13

Win98 emulator compatibility only. The new canonical
`test/test-getclientrect-foreign-whole-api.js` loads an authored PE separately
into two 512 MiB processes sharing the actual renderer registry. Windows are
created, resized and destroyed through public guest imports. No original game,
host window query, input capture or Windows reference run is involved.

## Baseline and minimal repair

Published `09c14b9a` fixes the client/screen pair, not GetClientRect. Its exact
module and host fail 84 checks in the qualified 393-case whole-API matrix.
Foreign native STATIC sizing loses the owner's control policy (200 by 120
becomes 194 by 93), a registered superclass loses its existing zero client
size, and renderer publications surviving USER retirement can remain accepted.
Local calls supply the independent baseline; expectations are literal values,
not copies of the production nonclient calculator.

Only GetClientRect now consults a private foreign-owner boundary when it has
no local USER row. The boundary validates the renderer publication's actual
owner, generation and lifetime, then calls the owner's unchanged
`wnd_get_client_size_packed`. Separate i32 status and packed-size reads preserve
every packed DWORD, including zero and signed high halves, through the actual
guest RPC broker. Local rows retain precedence, including local retirement
when a foreign process has reused the same numeric HWND.

The global validity predicate, renderer registry/layout, canonical size helper,
mapping and allocation policies are unchanged. The four original gs32 stores
remain left, top, right, bottom. No output-scatter repair was warranted.

## Whole-call coverage and preserved policies

The compact matrix checks all sixteen output bytes, guards, caller code and
stack, nonvolatile registers, stdcall cleanup, BOOL, LastError, callback absence
and span closure. Both processes run real TIDs 1 through 16 and rejoin. A real
broker control on TID 16 checks fourteen private-boundary RPC calls.

Literal popup, child, grandchild, owned, native control, superclass and caption
dimensions include qualified nonclient [3,23,197,116], public resize/origin
changes, zero sizes, negative extent clamps and packed-16 wrap. Existing tiny
framed-child fallback (2 by 3), tiny framed-top packed dimensions (65532 by
65512), native signed height and zero-sized superclass behavior are retained.
Desktop, NULL/missing invalid HWND, invalid inaccessible output, retirement
observed during actual registry deletion, public numeric reuse and two live
processes with the same numeric HWND are covered. Retirement observation uses
separate caller instances; no API reentry into an active caller occurs.

Caller output includes ordinary memory, shared interiors, adjacent one-byte
allocations with rounded extents, nonaffine page cuts at each RECT byte,
CreateDIBSection storage and physical OWNPTE aliases. Positive guest RW
controls establish the mappings. Equal virtual addresses in distinct memories,
cross-process shared output and decoys establish caller ownership. Expectations
model physical identity rather than repeating the API's size calculator.

Ten separate terminal scopes run on baseline and candidate. They pin existing
per-DWORD atomicity and partial completion for left/top/right/bottom faults,
adjacent allocations and rounded tails. A scalar LONG crossing an allocation
still fails, even when individual bytes are accessible. Prior stores survive;
the failing DWORD is unchanged, EAX remains unpublished, LastError survives,
and the process makes no subsequent API call. Current NULL sink and invalid
buffer behavior remain intact; existing Win16 regressions also pass.

## Evidence and validation

Run: `scratch/runs/getclientrect-foreign-whole-api-20261213T4796/` (ignored).
The final current-main module passes **393 cases / 19,275 checks**, plus ten
fresh terminal roles (eleven fresh processes in the canonical default).
Reverting exactly the three owned WAT hunks and removing exactly the private
host addition restores **84 failures**. Against the initial source interval,
the reversion also reproduces baseline module bytes exactly. Four WAT mutants
(right, bottom, left/top and scalar order) and five host mutants (fallback,
wrong owner, zero fallback, width only, retired live) all fail meaningfully.

The locked Node 24 full build passes. Fifteen focused gates pass: GetClientRect
invalid and Win16, whole MapWindowPoints, whole client/screen, whole class name,
retired/Win16 window rect, timer lifetime, shared authority, nonclient metrics,
placement client size, AdjustWindowRect roundtrip, effective client size,
fullscreen client size and LoadPE caller checking. Final current-module reruns
also pass whole Map (1332 cases, three fault roles) and client/screen (840
cases, twelve fault roles).

Earlier isolated compiles excluded the concurrent GL worker's WIP. The final
build includes its separately published `6a19412c`; an exact canonical rebuild
matches the final module. Outside the five owned production paths, 2204 runtime
files remain byte-identical to the initial pins; the only additional source
change is that separately published GL patch. Exact outside-hunk checks protect
Map, ClassName, ClientScreen and all other bodies in the edited files.

Initial STATIC/tiny-window oracle mistakes, an unstamped reversion comparison,
resource-admission deferrals and an experimental f64 boundary are retained as
unqualified evidence. The actual broker exposed its integral-f64 return rule;
the final private i32 boundary fixes that harness-discovered integration issue
without changing generic RPC. Qualified fresh controls are separate. Lifetime
coverage is serialized, not a simultaneous destruction-race proof. Node process
exit reclaims terminal state; browser/Worker stop acknowledgements do not apply.
