# Drakan surface producer investigation — 2026-12-19, task 9320

**No original was launched and no emulator repair was demonstrated.** The
fresh diagnostic's disk preflight refused before creating its command file,
native scope, process, endpoint or lock holder. After WinQuake 9312's explicit
HEAVY-CLOSED, `/home` had 1,504,129,024 bytes available at the preceding
measurement, below this task's unchanged 1,504,194,304-byte admission threshold
(owner floor plus complete 4 MiB output reserve). Subsequent observations fell
further. No foreign files were cleaned and no guard was reduced.

Evidence: `scratch/runs/drakan-surface-producer-9320-20261219/`.
[Performance preparation](../perf/recipes/drakan_demo/surface-producer-9320/README.md)
is **UNREADY**. World, controllable movement/attack and normal Quit remain
unproved. There are zero new game runs, builds, production edits or game-byte
patches. No remote box was created; box ID/state/create/delete/expiry/stop
receipt are all null.

## What remains unresolved

The [9168 correction](drakan-loading-api-9168-20261219.md) remains authoritative:
the earlier attempted GetPalette call receives a **NULL surface this pointer**.
It does not demonstrate a valid surface with a missing vtable. Its handler
was not reached. The 9152/9168 processes and endpoints remain permanently
closed; this task did not contact or signal them.

Targeted inspection of the authenticated original EXE shows these distinct
producer/lifetime paths, without identifying which ran for the failed object:

* Original code `0043113a` calls CreateSurface with output address
  `texture + 0x44`. Return block `0043113d` distinguishes the two allocation
  errors from other failures; the success branch requires EAX zero.
* For an 8-bit texture with a supplied palette, SetPalette returns at
  `00431184`. Failure releases the surface, then clears its output field at
  `00431190`.
* The following texture QueryInterface returns at `004311be`. Failure also
  releases the surface and clears the field, at `004311ca`.
* Release/clear block `00431936` and three conversion/copy paths can change
  field ownership. The copy paths enter after releasing the destination at
  `00433683`, `004337f1` and `00433965`, then copy the source's surface field.
  These are block entries; the field stores inside those blocks are not
  assumed to be callable probe entries.

These are static original-code observations for Windows 98 emulator API
compatibility, not evidence that any of those paths caused the prior failure.
No actual failed texture address, creation HRESULT/output, ownership chain or
first failed upstream obligation was obtained here. Earlier successful clone
outputs in 9168 are not substituted for that missing observation. No native
contract repair is proposed; essential unknown native semantics still require
an owner-provided real Windows VM reference, never a Wine oracle.

## Prepared diagnostic and checks

Five compact task-local JavaScript helpers preserve the intended finite route
and observer. They use the maintained CLI, ValueProbe and native supervisor.
The observer records bounded scalar texture fields and actual surface-wrapper
slot, reference count, caps and owner metadata at selected block entries.
CreateSurface, palette, QueryInterface and Release API tracing is selective
and batch-bounded. Metadata and logs each have a 1 MiB compressed ceiling.
The proposed scope is 600 seconds with a finite 620-second cleanup deadline;
normal guest clock, audio and first-run settings are retained.

The isolated observer control passes: NULL detection retains its scalar event
and requests termination before the indirect call; healthy and disarmed
callbacks delegate normally. JavaScript syntax checks pass. These controls
use mocked callbacks and do not qualify actual-WASM probe delivery, runtime
address resolution, performance or gameplay. The unlaunched route still
needs runtime module/site validation before arming probes. It is not a
completed harness correction authorizing an additional original run.

Fresh pulled Git was `67fbbc087d2dec4d9a807fb83c1b3ae2aa129b0e`.
`baseline.json` verifies all 163 canonical compiler-input hashes against the
existing build facts and records an empty owned production overlay. The
preserved production module is 2,917,240 bytes, SHA-256
`d03daa3de54a27fd06faaf67ee8773b16ed41adba81c43d7db95a7d39c61f9f6`.
No new module or source-tree copy was made and no fresh build is claimed.

All 62 existing original cabinet member sizes/hashes were verified against
9152/9168's complete mapping, including the original EXE, dragon.rfl and
readme. No download, copy, extraction, INI/save/registry seed or manifest
generation occurred. The historical registered 64-path closure remains
unrecovered, with the missing companion unidentified and the producer's
2 GiB guard unchanged. The prepared explicit 62-file VFS route is a distinct
original investigation, not registered-app or installer acceptance.

No snapshot, exact resume, WARP, replay or CPU/FPS measurement exists for this
task. Source analysis cannot supply them. Foreign WIP, WinQuake ownership,
frozen holds, recovery helpers and RAW donors were preserved. The task ends
with the intended diagnostic unperformed because its complete output peak
could not be admitted above the disk floor. At 10:54:33 UTC the coordinator
explicitly directed source-only closure for the owner's cleanup priority,
with no new native/original/build stage. `task-closed.json` permanently closes
these task-local launch helpers; a later investigation needs fresh authority
and a fresh scope.
