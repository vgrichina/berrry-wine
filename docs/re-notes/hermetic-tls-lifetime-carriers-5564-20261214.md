# Hermetic TLS lifetime carriers — 5564, 2026-12-14

`test/test-tls-lifetime.js` now generates its EXE/DLL carriers from tracked
JavaScript using `test/helpers/mini-pe.js`. It needs neither Notepad nor
ShFolder. These are **AUTHORED PE32 carriers**, not Windows binaries or new
native answers. Production TLS code was not changed.

The unchanged baseline failed with `ENOENT` for
`test/binaries/dlls/shfolder.dll`, after reaching the existing EXE TLS checks.
The old construction read real files, then overwrote the TLS directory,
template and index storage with test constants. It did not test either
Windows application's behavior.

The replacements have one bounded section, explicit PE32 EXE/DLL types,
no imports/resources/exports, four template bytes and eight zero-fill bytes.
The DLL has a returning stdcall DllMain and three HIGHLOW relocations for its
absolute TLS addresses. `checkLoadPeEntry(e.load_pe(n))` checks process load;
`loadDlls` performs public DLL mapping, relocation, TLS setup and initialization
without fabricated bindings. Preferred guest bases are distinct from emulator
control storage; the queried compiler region layout is retained in evidence.

All 108 native API observations, the 80-slot scope, error results, raw
cross-instance clearing, stale high-water metadata and late registration
remain unchanged. The retained Win98 README/serial/capture, parser, native
probe and historical review are byte-identical. All previous behavioral
assertions remain; only two real-file section-tail preconditions and the
low-level DLL load check were replaced by authored layout/public-load checks.
The EXE/DLL template, zero-fill, separate static reservations and dynamic reuse
checks remain. Independent literal layout, ABI, index, template and guard
expectations accompany poisoned allocation storage, preventing fresh zeroed
memory from hiding omitted zero-fill.

Validation used Node 24.18.1 with its bin directory first in PATH:

- Locked full `tools/build.sh` and `tools/check-load-pe-callers.js` passed.
- Native fixture integrity and its unchanged four negative controls passed.
- Authored carrier layout and maintained lifetime regression passed. With
  ignored binary reads denied, the regression passed with **zero attempts**.
  The exact old Git fixture under the same denial still failed with `ENOENT`.
- Ten behavioral corruptions of EXE/DLL index, template, both zero-fill words
  and reservation state failed assertions. Six authored-byte mutations of
  index destination, template and zero-fill size also failed behavior checks.
- Static data/ABI test 5476, main EXE 5516 (`true-15-1-attach`), startup DLL
  5548 (`2-true-15-live`), selected 5516 serial-callback and 5548 parallel
  two-DLL guest Worker cases passed. The latter retained labelled actual exit
  and terminate-Promise join receipts for all 16 created guest Workers.
- Import/relocation bounds, no-ILT imports, loader caller checks and tracked
  test scratch-dependency checks passed.

The shared-instance lifetime replay is not new concurrent Worker proof or a
new Windows oracle. Static TLS assertions remain authored emulator checks;
the native fixture's original measurement scope is unchanged. No game,
browser, Windows VM, Wine, remote box, deployment, performance or CI result is
claimed. The build used the shared tree with foreign changes, not a clean
release. Initial slot admission, missing-file baseline, authored relocation
mistake, control-harness mistakes and the corrected offset-literal build gate
failure are retained as failures, not relabeled as passes.

Evidence: `scratch/runs/hermetic-tls-lifetime-carriers-20261214T5564/` contains
old/new hashes, assertion inventory/audit, controls, module/source pins,
native-supervise receipts, actual outer close records and the final
`result.json`. Git plus the recorded diffs and deterministic generators are
the recovery recipe. Local commit and normal pull/push outcome are recorded
there. No remote box was created; box ID/state/expiry/stop receipt are null.
