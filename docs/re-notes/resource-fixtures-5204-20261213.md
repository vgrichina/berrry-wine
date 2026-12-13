# Resource fixture maintenance and mapped-name repair (5204)

Authored public Win32 emulator compatibility work. Evidence:
`scratch/runs/resource-fixtures-20261213T5204/`. No game binaries, Wine,
Windows VM, private binary analysis, performance measurements or deployment.

## Historical baseline and independent reproduction

LocaleInfo4740's board closeout and
`scratch/runs/locale-info-whole-api-mapping-fix-20261213T4740/result.json`
record the three resource failures on both its baseline and candidate:
missing `$name_ga` reversion anchor; decimal 602/856 passing (254 failures,
zero traps); and enumeration's loaded-DLL error 6 instead of 0 at old line 289.
The earlier locale shared-output note also distinguishes its own getter work
from unproved behavior. This pass independently reproduces all three, using
an authored MiniPe seed instead of the enumeration test's calc.exe dependency.

The name/decimal closures anticipated guest-reader repairs absent from actual
production. `$rsrc_name_match` translated each string once, then used physical
pointer arithmetic for length, characters and terminator. `$rsrc_find_entry`
did the same for digits after '#'. Adjacent mapped guest pages can have
nonadjacent backing, so these assertions could not be made correct by changing
the oracle or relaxing the boundary cases.

An independent compact MiniPe imports VirtualAlloc and FindResourceA and
contains literal named and ordinal resource entries. Public x86 calls find
NAME, #130, TEST and #10 in ordinary buffers but return zero for the same
NUL-terminated inputs across two separately committed guest pages, with an
intervening allocation forcing nonadjacent backing. All four controls succeed.
The first probe had an incorrectly placed PE resource header and failed its
direct control; that closed attempt is retained separately. The corrected
header probe establishes the production RED before source ownership/repair.

The public contract accepts NUL-terminated names and decimal identifiers:
[EnumResourceNamesA documentation](https://learn.microsoft.com/en-us/windows/win32/api/libloaderapi/nf-libloaderapi-enumresourcenamesa).
Physical backing adjacency is an emulator detail, not a string requirement.

## Narrow repair and fixture seams

Production changes only `$rsrc_name_match` and the decimal digit load in
`$rsrc_find_entry`, using existing gl8/gl16 readers. Initial caller/resource
translations, evaluation order, short circuits, decoding/folding, low-byte
wide-path behavior, directory scan and matched-ID publication stay intact.
No global reader, span, GetProcAddress or GL function changes.

The name fixture retains all cases, exact translation/read ordering,
whole-memory/global and publication checks, controls and 18 targeted mutants.
Its original-body transform now reconstructs the actual baseline byte for
byte. Closure membership is reported and the real comparison/readers are
required. The decimal fixture now runs its previously dormant probed,
raw-digit-reversion and 12 mutation checks, retaining every original case,
BigInt bounds, callbacks/aliases and publication checkpoints. It also retains
a public MiniPe regression with A/W ASCII names and decimal IDs, actual guest
thread IDs 1 through 16, verified nonadjacent physical backing, balanced
stdcall returns and unchanged caller bytes. No test reads retained run data.

Enumeration's synthetic DLL seam populated export/resource metadata and the
high-water count but omitted the separate lifecycle row. Actual
`dll_pin_module` rejects FREE rows. The seam now publishes a live generation
with one explicit root before exposing the row. This exposes the second
stale seam: DLL callback completion yields reason 5 to drain pending unloads.
The fixture now uses the real `serviceLoadLibraryYieldSync` protocol and
forbids unexpected loads. It retains all name/ID, nested callback order,
LANGID, decimal, error and stack assertions, and additionally checks live
roots and zero remaining temporary pins. Production enumeration is unchanged.
The intermediate parked-callback failure and one lock-wait denial are retained.

## Validation and limits

The repaired name fixture passes 1,860 cases in ordinary and probed forms,
including 1,042 controls; its raw baseline has 158 semantic failures. All
18 mutants and four additional unprobed raw-read regressions are detected.
Decimal ordinary/probed runs pass all 856 cases; the ordinary raw-digit
reversion reproduces 254 failures, and all 12 mutants are detected without
traps. Controls pass in both baseline and repaired variants.

The compact full-module exact two-function reversion reconstructs the
published baseline bodies and yields canonical module SHA-256
`7983f91c923cb0aa52dcdf4c1081ce7a0e7776cbc2163a268611074e743b3445`.
The public A/W ASCII boundary checks reject that reversion, while the repaired
module passes. The source closure, module identities, commands and finite
native-supervise receipts are retained with the run.

Related resource/menu/Win16 checks, the Node 24 locked full build and the
load-PE caller gate are recorded in the run's final result. Test fixtures cover
controlled resident mappings; they do not establish fault-filter, remapping,
shared-heap authority, Unicode high-byte/case-folding or native Windows parity.
Existing low-byte wide matching and malformed-decimal expectations remain
regressions for existing behavior, not newly asserted Windows semantics.
Broader character/invalid-input policy needs its own real Windows reference
before any semantic change; this repair changes only mapped-byte transport.
