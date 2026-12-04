# Listener GetPosition shared output — 2026-12-04

No defect reproduced in this narrow Windows 98 emulator API compatibility case.
Production remained read-only. The new fixture remains uncommitted because this
task's mandatory locked build was interrupted by its disk guard; this note can
stand independently of that fixture.

Coverage inspection preceded authoring. `test-directsound-listener-deferred-position.js`
reads listener slot 7 through ordinary guest allocations, with a secondary source
and deferred/commit behavior. `test-directsound3d-listener-allparams-shared.js`
checks the exact position through slot 3, not slot 7. The existing buffer-position
fixture checks IDirectSound3DBuffer, a different interface. None is equivalent to
the requested primary-listener-only shared GetPosition case.

`test/test-ds3d-listener-position-shared-output.js` creates one primary CTRL3D
buffer, queries IDirectSound3DListener, and calls slot 14 once with immediate
literal FLOAT arguments `0x3fa00000`, `0xc0200000`, `0x40700000`.
Slot 7 then writes into an ordinary linear allocation and an actual
HeapCreate(HEAP_SHARED)/HeapAlloc allocation, once each. Both independently
match the three-FLOAT literal `0000a03f000020c000007040` (1.25, -2.5, 3.75),
with DS_OK. There is no Play, secondary buffer, audio clock, game execution,
real-user input capture, or native Windows reference.

Both finite focused scopes passed 36 public compiled-x86 calls and two queries:
the retained normal module and a retained committed-WAT/committed-host isolation
at `b066b8b2694a9d76981a2d02c0d66a5cc091a1aa`. The getter and vector helper
match that commit exactly. The setter differs for foreign deferred-position work;
the immediate branch is independently exercised by both scopes. The original
shared listener AllParams test also passed (16 calls). Deferred behavior was
inspected, not executed or qualified by this task.

Checks cover complete active/inactive 64-byte allocations, an unrelated 73-byte
shared allocation, full descriptor/IID/COM-output guards, all 4096 stack bytes,
all 128 code bytes, stdcall cleanup, EBX/EBP/ESI/EDI, zero borrowed-span cursor
and overflow, shared heap validity, and COM/heap/DLL/guest cleanup. Playback and
clock traps observed zero calls. Every supervised scope closed without tracked
process leaks; no bench box was created.

The mandatory `flock /tmp/wine-build.lock bash tools/build.sh` scope was terminated
by the 6 GiB disk guard at 6,439,915,520 free bytes. It did not complete and is
not a build PASS. Shared activity violated the requested global free-space floor;
the supervisor stopped the scope. No unrelated cleanup or build retry was made.
Consequently the tested new fixture is left uncommitted, with a reverse-checked
new-file patch, while this independent note is published. Foreign WIP is preserved.

Evidence: `scratch/runs/20261204-refill-1235-ds3d-listener-position-shared/`.
It records exact source identities/diff, tested module references and SHA-256s,
the 152-input retained-module verification, logs, native supervision receipts,
and owned-file patches; `result.json` is written last. Existing modules are
referenced without redundant copies. Normal module SHA-256:
`c1abf93ab10944755006926280aa768c1badbd80369b5682df1f55ef56a321d6`;
committed isolation SHA-256:
`a594d25dd5138ecbe5cba232c5b5035742978f859d752a646f9596cb75005509`.
Recovery of the latter uses the retained orientation run's `compile-head.cjs`,
`head-isolation-commit.txt`, compiler diff and host-isolation loader. This is
limited byte-output compatibility evidence, not audio or broader DirectSound
qualification.
