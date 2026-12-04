# GetTextCharsetInfo allocated shared output, 2026-12-04

Run: `20261204-refill-1125-text-charset-shared`.

This is Windows 98 game rendering/API compatibility engineering. Any input is
emulated guest input, never real-user capture. No game, browser, Wine reference,
remote benchmark box, or production source change is needed for this fixture.

## Existing coverage and independent contract

Inspected `test/test-text-charset-mapping.cjs` and `test/test-wat-gdi-state.js`
before authoring. They cover mapped output or handler wrappers, not an actual
`HeapCreate(HEAP_SHARED)` / `HeapAlloc` allocation passed through compiled x86
to the public export. A repository search found no equivalent fixture.

The new test selects just `OEM_FIXED_FONT` (stock index 10) into one compatible
DC. The configured font is the bitmap Terminal face documented in
`fonts/README.md`; `tools/gen-wine-fonts.sh` builds it with `--charset=oem`, and
`test/test-generated-wine-fonts.js` independently declares its charset as 255.
That configured asset contract supplies literal `OEM_CHARSET = 255`; it is not
a claim that every Windows installation uses this particular Terminal face.

[Microsoft's GetTextCharsetInfo contract](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-gettextcharsetinfo)
specifies an all-zero signature for a selected non-TrueType font, the selected
font's charset as the successful return, and reserved flags of zero.
[FONTSIGNATURE](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/ns-wingdi-fontsignature)
contains four USB DWORDs and two CSB DWORDs, hence 24 bytes. The expected bytes
are a literal 24-byte zero buffer, independently checked for both destinations;
shared/linear equality is an additional check. Neither the handler nor
`TranslateCharsetInfo` supplies an oracle. These modern API documents establish
the tested rule; this run is not an independent Windows 98 VM observation.

## Fixture and limits

`test/test-text-charset-shared-output.js` loads an authored PE and executes
bounded x86 PUSH/CALL/RET sequences through public DLL/IAT resolution. It
creates and validates a real shared heap and shared allocations, with one
64-byte output allocation, a 64-byte process-linear control, and a distinct
73-byte shared decoy. Each of the two signature calls targets offset 20 and
checks all output bytes, all 40 guard bytes, the entire inactive output and
the complete decoy. Both buffers are initialized before use.

Every public call checks the full 4096-byte stack, exact stdcall ESP, EBX/EBP/
ESI/EDI preservation, bounded return, and span cursor/overflow counters.
Selection and literal charset are checked before and after the queries.
Cleanup restores the borrowed original font, deletes the DC, frees both
shared allocations, destroys the shared heap, unloads the acquired GDI DLL,
frees guest allocations, and stops host audio. The stock font is borrowed and
is not deleted. Cleanup attempts all remaining releases even after a failure.

This covers one raster stock font with flags zero, not TrueType bitsets,
invalid handles, partial spans, all fonts, or actual game rendering. The
shared main tree contains unrelated work; relevant source identity and diffs
are retained in the ignored run folder, without committing foreign changes.

## Validation

The mandatory locked `bash tools/build.sh` passed. The new fixture passed
against both retained normal and compatibility modules: each executed two
signature queries and 41 public calls with full guards, ABI checks, span
checks and successful cleanup. No production defect was reproduced or repaired.
All 152 compiler input hashes matched the source when checked after the run.
The 18 relevant WAT functions, shared-heap host import, and four fixture/heap
support files matched HEAD (23 identities total), despite unrelated dirty
regions elsewhere in this shared tree. Only this note and the new test are
included in the commit.

Reproduce after building:

```sh
node test/test-text-charset-shared-output.js
node test/test-text-charset-shared-output.js build/wine-assembly.compat.wasm
```

The executions used `tools/native-supervise.cjs` with finite deadlines and a
sampled 6 GiB free-space guard. Each short fixture held one available weighted
emulator flock; the build held no emulator flock. All three supervised scopes
exited zero with `leaked:false`. No remote box was created (box ID, state,
expiry and stop receipt are null). Evidence occupies about 9 MiB, below the
64 MiB reservation; retained logs, modules, compiler facts, relevant Git diffs,
owned new-file patches and final `result.json` live in the run folder above.
The old mapping matrix was inspected, not rerun: the new change is only this
bounded allocated-shared fixture, with production kept read-only.
