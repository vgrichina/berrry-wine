# GetTextExtentExPointA/W allocated shared outputs

Run: `20261204-refill-1055-gdi-extentex-shared`.

This is Windows 98 emulator rendering compatibility for original games. No
game executable, Wine reference, Windows reference measurement, browser route,
remote box or deployment was used.

Search first found direct `test_call_GetTextExtentExPointA/W` coverage in the
stock-font, public-font, font-object, spacing, TTC and codepage tests. The
allocated-shared text-extent regression covers `GetTextExtentPoint32A/W`, not
ExtentEx's three outputs. No equivalent public compiled-x86 allocated
`HEAP_SHARED` ExtentEx regression was found.

The new `test/test-gdi-extentex-shared.js` loads a small PE fixture, resolves
public GDI32 exports with `GetProcAddress`, and executes guest x86
`push`/`call`/`ret` instructions. It creates a shared heap with
`HeapCreate(HEAP_SHARED,4096,0)` and uses distinct `HeapAlloc` allocations for
SIZE, cumulative dx, fit count and an unrelated decoy. Separate guest-linear
allocations supply the control outputs and another decoy. Heap size, validity
and shared authority addresses are checked.

The selected `OEM_FIXED_FONT` is the bundled Terminal 8x12 asset. For the
literal ASCII text `Hi!`, count 3, maximum extent 17, the independent expected
little-endian outputs are:

| Output | Value | Bytes |
| --- | --- | --- |
| SIZE | `(24,12)` | `180000000c000000` |
| dx | `[8,16,24]` | `080000001000000018000000` |
| fit | `2` | `02000000` |

These are emulator asset expectations, not universal Windows font dimensions.
The test checks every output byte, all 32 surrounding guard bytes per output,
inactive output allocations, both unrelated allocations and both input strings.
All eight linear/shared output combinations run for A and W. Additional cases
cover omitted optional outputs, zero count, negative/excessive counts, null
SIZE/text and an invalid DC. Rejected calls preserve all allocations. The
fixture checks all 4096 stack bytes against the exact x86 call footprint,
stdcall ESP cleanup, EBX/ESI/EDI/EBP and the guest span cursor on every public
return. Cleanup restores the stock font selection, deletes the DC, frees every
shared allocation, destroys the shared heap, unloads GDI32 and frees every
fixture allocation, including generated x86 call code.

Baseline module
`e80c2ca515a2ecf437142ac789220224de5a4333fc9b77127072a86ccdda6ab5`
passes both fully linear calls. Six separate finite fixtures independently
substitute shared SIZE, dx or fit for A and W: all fail with
`ESHAREDHEAP_LINEAR_ACCESS` in the handlers' eager `g2w` conversions. Every
baseline scope reports successful fixture cleanup and no tracked process leak.

The repair changes only `handle_GetTextExtentExPointA`,
`handle_GetTextExtentExPointW` and a new local boundary adapter
`gdi_text_extent_ex_guest` in `src/09a4-handlers-gdi.wat`. It passes guest output
addresses to the adapter, gathers SIZE/fit/dx separately, calls the existing
linear measurement helper and scatters/releases spans in reverse order.
Count validation precedes multiplication and gathering; a failed measurement
releases every gathered span without writing outputs. Font measurement,
spacing, ANSI decoding and the directly used helpers remain unchanged.

Repaired module
`b6d6d0969de9fa879e170fc5f3a66121827ac1d146167c0b70b29ce3584e4057`
passes 34 cases / 78 public x86 calls, including cleanup. Evidence retains the
baseline and repaired modules, compiler facts, scope receipts, exact relevant
Git/binary diffs, the baseline and final test patches, and the isolated repair
patch. `result.json` is written last in the ignored run directory.

The existing spacing regression passes 180 A/W Point/32/ExPoint cases, 384 fit
boundaries, 396 raw-width controls and independent public GDI pixels. The
existing allocated-shared Point32 regression also passes. The mandatory
`flock /tmp/wine-build.lock bash tools/build.sh` passes. Its first supervised
attempt reached the 180-second deadline after a long shared-lock wait and was
terminated without tracked leaks; the fresh final attempt completes. The
final build's canonical module is byte-identical to the tested repaired module.

Publication deliberately excludes the mixed GDI source and its dependent new
test. Both remain tested, uncommitted WIP in the shared tree; the isolated
repair is retained as `implementation.patch` in the run directory and passes
the reverse-application check. Foreign GetPath, SetMenu, DescribePixelFormat
and Point32 edits are preserved. Only this independent findings note is
committed and published. See the run metadata for the mandatory locked build,
existing focused-test results, exact compiler input checks and publication
receipt.
