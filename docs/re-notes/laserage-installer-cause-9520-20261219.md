# LaserAge 1.7 installer: DOS LFN open-existing (9520, 2026-12-19)

Implemented one verified Windows 98 emulator API repair. LaserAge remains **not playable**: the original installer now opens and reads itself, then reports a WinZip Self-Extractor header error. No installation, licence acceptance or game launch occurred.

## Original and causal failure

Used the existing intake file `scratch/runs/coordinator-laserage-intake-20261219T0241Z/LASERA~1.EXE`, 3,980,087 bytes, SHA-256 `554a85234fde1b9a27c312aeebbd2d6b19e06bb62884912af2598f140b210f2a`. The retained mirror establishes continuity, not publisher authentication. No media download, expansion or copy was needed.

Fresh canonical source was rebuilt from Git a577eefd26fee33e94fbb6d91965ee8b39fd24e4, following the initial strict pull. Incoming 4801137bb only changes documentation; code equivalence was checked. Foreign working-tree changes were excluded by a pinned Git source reader. The baseline module SHA-256 was `61f3f983eaff7905b30cabb47620e416c85dea923081cd9d6eac859b76663784`.

Maintained Win16/API tracing on the original reaches batch 7 and traps at KERNEL.102 DOS3Call AX=716Ch, BX=0040h, CX=0000h, DX=0001h, DS:SI pointing to the executable filename. The prior 7160h blocker is already repaired on main. Guest inspection here serves Windows 98 emulator compatibility only; no real-system monitoring, security target or Wine reference was involved.

## Repair and tests

Implement the exact read-only, share-deny-none, open-existing request. Copy the checked DS:SI path to private scratch, open a real VFS handle, map it to a DOS handle, and return AX/CF plus CX=1 on success. Preserve other registers, upper halves, segments and non-carry flags. Return actual filesystem errors; close a provisional handle if DOS mapping is exhausted. Unsupported access, sharing, alias and creation requests retain the existing explicit diagnostic.

A synchronous raw-VFS import prevents DOS opens from invoking Win32 RTF stylesheet transformations or asynchronous open-time materialization. Normal DOS reads retain their existing lazy-read behavior. Scratch is freed on normal/error paths; no callback, yield or invocation-ownership behavior changes. The callback review anchors the modified producer. Five union-gate line anchors move by 38 lines; the referenced metafile function is byte-identical and no GDI semantics changed.

The authored NE regression is discovered in the **unit** tier. It makes 28 public calls through INT21 and KERNEL.102, checking real read/close, missing file/path, directory and invalid name errors, register/flags/stack preservation, unchanged readonly contents, active handle lifetime and unsupported combinations. Separate host assertions prove raw RTF bytes, lazy opening without reads/pending work, and guarded result output.

RED: the original baseline traps on 716Ch. A final in-memory semantic deletion control removes just this implementation and reproduces RuntimeError: unreachable in the same authored NE test. GREEN: the test passes with both normal and compatibility modules. DOS directory/attributes, boot drive, seek, 84-call filesystem and lazy RTF neighboring tests also pass. Required full `flock /tmp/wine-build.lock bash tools/build.sh` passes with Node 24.18.1, all existing gates and budgets unchanged.

Final normal module SHA-256: `4d58408f4694842b60b55902c9205e1e080a117b14059e409190cafc3c47903f`; compatibility module: `9699543b59a5f376f1fb7e7b075b611d2dcec73e1f668caa0a385b2746a4ed84`.

## Original progress and remaining blocker

All original attempts use ordinary CLI defaults, maintained traces, normal weighted emulator locks, original --max-batches=20000000 / --max-seconds=600, and the native process-group supervisor. An initial unavailable-lock attempt created no guest scope.

The baseline diagnostic exits 1 with a complete supervisor receipt, no leaks, and the exact missing API above. A precursor implementation using the existing Win32 result import opens the original and reads 0x5366 bytes. It reaches a real, visibly captured WinZip error dialog and finishes the 20-million-batch bound, native exit 0, no leaks. This is a batch-limit finish, not guest Quit. Its selected screenshot is `fixed-original.png` in the evidence run.

A fresh run with the final full-build raw-DOS module again logs a real self-read and the same error MessageBox. However, its launcher ends 143 before producing an exit/supervisor receipt or screenshot. Completion is **UNKNOWN**, not a pass; all matching processes were checked absent and that scope is permanently closed. No stale endpoint was contacted. The precursor screenshot must not be attributed to this final run.

The trace shows LocalAlloc(0x0d6a, 0x0040) returning zero immediately before the header-error path. Whether that allocation failure causes the error is unproved; no heap or archive-corruption repair is claimed. No speculative follow-up code was added. This task repairs a concrete installer API blocker but does not meet the playable-game outcome.

## Evidence and recovery

Evidence is ignored under `scratch/runs/game-compatibility-fix-9520-20261219/`: original command/log/receipts, focused and semantic-deletion results, locked build receipt, source identity audit, selected screenshot, exact owned Git patch and publication receipts. Source-read audits are losslessly gzip-compressed. Git plus the owned patch is the source archive; no source-tree snapshot or media bundle was made. Recover the final module with the recorded Node version and locked build at the published commit. The retained unique precursor module uses the same base with the initial 716Ch implementation and the existing Win32 open-result import; it is diagnostic evidence only.

Disk stayed above 1.5 GB; no disk guard fired, no downloads or foreign cleanup occurred. No remote boxes were created: box ID/state/expiry/stop receipt are all null. All excluded games, held repairs and foreign WIP were preserved.
