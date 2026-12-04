# ExpandEnvironmentStrings allocated shared output, 2026-12-04

Run: `20261204-refill-1150-expand-env-shared` (ignored evidence directory).

No expansion defect reproduced. No production function was claimed or edited;
`GetEnvironmentVariableA/W` and their implementation remain unchanged.

Before authoring, inspected `test/test-expand-environment-strings.js` (A) and
`test/test-spelunky-hd-win32-gaps.js` (W). Both invoke handlers through extra
WAT and use ordinary memory. Repository searches found no equivalent public
compiled-x86 expansion fixture with an actually allocated `HEAP_SHARED` output.

`test/test-expand-env-shared-output.js` loads an authored PE, resolves public
Kernel32 exports, and executes bounded x86 CALLs. One temporary guest variable,
`WA_SHARED_EXPAND=Az7_qP`, expands `pre%WA_SHARED_EXPAND%post` to the independent
literal `preAz7_qPpost`. Both spellings return **14 TCHARs including NUL**;
the ANSI output occupies 14 bytes and UTF-16LE output occupies 28 bytes.
Each spelling has a size query and an exact-capacity call for a process-linear
control and an actual `HeapCreate(HEAP_SHARED)` / `HeapAlloc` allocation.

The normal and compatibility modules each pass four output comparisons and
46 public calls. Checks cover every byte of the 80-byte active and inactive
allocations, an unrelated 73-byte shared allocation, both 96-byte source
allocations, the full 4096-byte stack, exact stdcall cleanup, EBX/EBP/ESI/EDI,
and zero retained/overflowed spans. HeapSize/HeapValidate confirm allocation
ownership. Cleanup frees both shared allocations, destroys the heap, releases
the DLL reference and guest allocations, and restores last error. The complete
guest environment is compared byte for byte with its initial double-NUL block
after deleting the temporary variable; environment-copy allocations are freed.
No host environment is changed.

Both existing A/W tests pass unchanged using separately retained harness
modules. Twenty relevant environment, expansion, conversion and shared-store
functions match HEAD; the evidence retains their fingerprints and the actual
compiler-input hashes plus relevant foreign source diff. Foreign WIP is
preserved. These results establish this one ASCII expansion, not a broader
Unicode, short-buffer or environment-variable behavior claim.

The final mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passes,
and the fixture passes again on both retained final modules. All 152 captured
compiler-input hashes match their source at capture. Two earlier locked builds
failed before compilation because the active storage writer change needed a
callback-census review update. Its owner corrected the review; no foreign file
was edited here. The initial original-test preparation
also failed before launch because its artifact path omitted `.wasm`; corrected
preparation and both original tests passed. An optional static fingerprint
helper initially failed to match a no-parameter WAT function followed by a
newline; the corrected matcher passed. These failures and closed supervisor
receipts are retained separately.

Evidence contains the exact tested modules, relevant Git binary diffs,
compiler facts, own new-file patches, logs and process receipts. `result.json`
is written last. No game/browser route, Wine reference, worker, remote box or
deployment was used; box ID/state/expiry/create/stop receipt are all null.
