# RegQueryInfoKeyA/W allocated shared outputs — 2026-12-04

Wine Assembly Windows 98 game/API compatibility. This fixture uses authored
guest API calls and no game binary, external media, real-user input or Wine
reference. Evidence: `scratch/runs/20261204-refill-1200-registry-info-shared/`.

Both APIs already have public exports, dispatch entries and implemented WAT
handlers. The handlers forward the requested metadata cells to
`lib/storage.js`'s `reg_query_info`. Existing
`test-storage-registry.js`, `test-registry-enumvalue-shared.js` and
`test-registry-queryvalue-shared.js` supplied equivalent host and public x86
fixture patterns; none tests this allocated shared metadata comparison.

The new fixture resolves both exports before creating a unique HKCU temporary
key. It authors children `Oak` and `Juniper`, and short REG_SZ values `Map=Bay`
and `PlayerName=Ada`. Its independent expectations are exactly two subkeys,
maximum subkey-name length seven, two values and maximum value-name length ten.
Lengths exclude NUL. Class, class length, maximum class length, maximum value
data, security size and last-write-time outputs are NULL. No timestamp,
security-size or value-data-size oracle is claimed.

Before repair, public A and W linear controls return success with
`2, 7, 2, 10`. Separate fresh A and W shared-output runs return success but
leave all four DWORDs at their sentinel bytes. Shared memory comes from actual
`HeapCreate(HEAP_SHARED)` and `HeapAlloc`, with `HeapSize` and `HeapValidate`
checks; no guessed sparse address is used. Both fresh failure runs completely
remove the authored keys and values and release the heap, DLL and guest
allocations.

The repair is confined to `reg_query_info`: write requested DWORD cells through
the existing synchronous `guest_write32` authority, retaining `gs32` for minimal
host-only contexts. All computation, NULL checks and other registry helpers
remain as before. In particular, `writeStrA/W` are preserved. The producer's
separate ownership review records that no callbacks, retained spans or
asynchronous writes are introduced. The shared maximum-value-data output uses
the same writer but is outside this fixture's proof.

The canonical and compatibility builds each pass four public comparisons and
39 compiled x86 calls. Checks cover every byte of the active and inactive
80-byte output allocations, a separate 73-byte decoy, complete authored input
allocations, the full 4096-byte call stack, exact stdcall cleanup, EBX/ESI/EDI/EBP,
and zero retained/overflowed spans. Cleanup attempts every resource even if a
prior cleanup operation fails and compares the entire persistent registry store
to its initial value. The original host registry suite and mandatory locked
full build pass; the build has only a wall-time warning on this busy box.

A separate in-memory compilation of committed HEAD WAT, with committed host
sources and only this helper substituted, also passes all four comparisons.
`lib/storage.js` was clean before the repair, and its entire diff is this one
helper. The build's retained compiler facts identify its exact modules; a later
comparison finds one unrelated DirectDraw source file changed by its owner,
while the registry handler and all other 151 inputs still match. No foreign
source change is included in this repair or needed by the isolated result.

The first runner helper had an incorrect relative import and failed before
starting an emulator. The first runtime exposed a fixture error: DLL unload
yield 5 was treated as a synchronous-call failure, masking the original output
assertion. Both records are retained. The corrected fixture services unload
through the existing DLL loader; the fresh baseline failures and repaired runs
have clean resource reports. These are bounded API checks, with no gameplay,
rendering, performance, Windows reference or broader registry claim.
