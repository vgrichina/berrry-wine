# Unresolved ordinal diagnostic test maintenance (10432)

2026-12-20; base `aec78a900e4a098c8d1aff74d17742e124d7c2e9`.
Authored PE import interoperability in the Win98 emulator; no game assets or
Windows/Wine reference execution.

Cause: the existing test fails before any resolved-call assertions on both
canonical modules at line 92: `248510441` (`0x0ecff7e9`) versus `0x80000063`.
`load_pe` now binds KERNEL32 imports to executable EAT entries;
`kernel32_emit_export` emits E9 rel32 to an ordinary dispatch record, and
`kernel32_import_entry` selects it by resolved API ID. Reading the IAT entry as
the old dispatch metadata is stale. No production behavioral defect was found.
For this test's DLL case, the EXE has no imports: `resolve_dll_imports` still
uses the direct system-fallback dispatch record. Each route is asserted exactly,
including ordinal99 API ID 2600; this is not permissive encoding acceptance.

The test now executes authored x86 indirect CALLs through each loaded IAT.
It retains numeric ordinal/name records and checks distinct entries/records,
full originating DLL-name overwrite, per-call logs and real fail-fast traps
with an unexecuted return marker. Ordinal99 returns 1 for arguments 0, 1, a
guarded memory address and FFFFFFFF, retains argument/stack guards, performs
ret 4 cleanup and leaves all 192 guarded bytes untouched. Named
GetCurrentProcess returns FFFFFFFF with zero-argument cleanup. Unknown named
imports also trap and log their actual name. Ten real calls per EXE/DLL route,
40 total across the two modules.

Node v24.18.1 focused tests PASS on unchanged canonical modules:

- normal SHA256 `9e3e34454ff9cf405d79c2689737980b502113f671125a99b3172c1ec83ffb11`
- compat SHA256 `bf5cd15fde2df157604c45c54c708733feec5a73c7d5c107d856cc3b93aedf69`
- `test/test-unresolved-ordinal-diagnostic.js` (compat via ORDINAL_TEST_WASM)
- `test/test-kernel32-import-identity.js` with each module argument: static
  IAT/EAT/GetProcAddress identity, executable stdcall, stripped imports and
  capacity rejection without record/IAT corruption.
- `test/test-directx-ordinals.js`, `test/test-kernel32-image-generator.js`,
  scratch-dependency gate, syntax, scoped diff check and unit-tier discovery.

Four in-memory test mutations per module were rejected by behavioral checks:
post-structural-check ordinal99 IAT rebound to GetCurrentProcess; SHLWAPI import
rebound to OLEAUT32; unknown ordinal rebound to returning GetCurrentProcess;
unknown name rebound to KERNEL32 ordinal98. Wrong bindings, silent returns and
misdiagnostics cannot pass merely because the structural checks succeeded.
Mutation edits existed only in process memory; no framework or fixtures added.

Only this note and `test/test-unresolved-ordinal-diagnostic.js` are owned WIP.
No production changes, source candidate compilation, module copies or foreign
WIP adoption. The tested canonical modules differ from peers' uncommitted
source candidates. Exact test diff is retained in the task session.
Single disk measurement: 1472348160 bytes free, below the 1500000000-byte floor.
No full build, commit, pull/push or run-directory/result allocation was attempted.
`scratch/runs/ordinal-diagnostic-regression-10432-20261220/result.json` is absent;
no retained run evidence is claimed. Publication remains pending safe headroom
and applicable checks; use explicit owned paths and required strict SSH pull/push.
All foreign files, originals, holds, donors and recovery proofs are preserved.
No worker, box, Wine or deployment; box ID/state/expiry/stop receipt are null.
Telegram API accepted the concise completion report as message 6865; owner
read status is unknown. All ownership is released on the append-only board.
