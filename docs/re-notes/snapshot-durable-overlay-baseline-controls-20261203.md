# Durable overlay baseline and fresh-restore controls — 2026-12-03

**Reproduced at the current registry/VFS boundary: a restored dirty byte passes
admission and digest equality, but an otherwise successful final overlay flush
does not publish it; fresh journal hydration returns the later byte.** The
unchanged effective hydrated-baseline control passes first. This establishes a
bounded lifecycle defect, not whole-session admission or a game failure.
This is Windows 98 emulator filesystem compatibility engineering, with authored
one-byte data and no game data modification or Windows reference claim.

Evidence: `scratch/runs/20261203-snapshot-durable-overlay-baseline-controls/`.
Production and maintained tests were read-only; only this note is published.

## Corrected baseline and actual controls

`control.cjs` uses actual `VirtualFS`, `VfsOverlay.attach`, `nodeDirStore`,
snapshot registry, VFS part and codec. Each boot mounts `c:\slot.sav` with byte
`0`, then hydrates the journal before `registry.boot()`. Every loader is a new
VFS, overlay, store and registry; exactly one registry restore occurs per case.
There are no providers, deletions, whiteouts, truncations or path changes.

| Check | Unchanged hydrated baseline | Saved dirty byte, advanced journal |
| --- | --- | --- |
| Initial journal / producer effective boot byte | `1` / `1` | `1` / `1` |
| Saved state | Clean file; no data blob; empty `gone` | Open existing file, overwrite with `2`; data blob `[2]`; empty `gone` |
| Producer advance before loader boot | None | Same handle overwrites with `3`; awaited flush writes one record, zero failures |
| Fresh loader effective boot byte | `1` | `3` |
| Actual registry restore | Success | Success, including current admission hook |
| Saved and restored VFS digest | `ae51d4812ea0d26b` | `c1f05cf25a11bc45` |
| Restored resident byte | `1` | `2` |
| Overlay dirty paths after restore | Empty | Empty |
| Awaited final flush | Zero written, zero failed, no errors | Zero written, zero failed, no errors |
| Fresh third-VFS hydration / direct store read | `1` / `1` | `3` / `3` |

The baseline case separately asserts equal **pre-restore boot digests**, then
equal post-restore digests. It therefore fixes the earlier combined control's
whiteout/baseline mistake. In the advanced case the changed path is explicitly
saved dirty, so loader boot content is replaced rather than required to be a
clean identity match. The fixture checks the saved decoded blob is still `[2]`
after the producer advances to `[3]`, excluding an authored snapshot-aliasing
mistake. It also checks the restored open handle refers to the installed entry;
no write is made through that restored handle.

Both finite scopes exited 0 with null signal and `leaked:false`. Exit 0 means
the observations and controls completed; the advanced lifecycle's desired
restored/reloaded equality is explicitly **false**, not PASS. No failed fixture
or corrected rerun occurred in this task. Investigation stopped at this first
established defect: the third, post-restore handle-write case and separate
deletion case were not run.

## Exact repair seam and limits

The VFS part restores dirty bytes through `vfs.files.set(f.p, e)`
(`lib/snapshot/vfs-part.js:260`), bypassing overlay mutation wrappers. The
overlay's closure-owned dirty map is empty after hydration; `flush()`
(`lib/vfs-overlay.js:270`) consumes only those marks, and returns success with
no store write when there are none. Run wiring registers the VFS part without
an overlay publication hook (`lib/snapshot/run-wiring.js:21`). The observed
byte difference is therefore unmarked restored state, not a failed store write.

The precise repair boundary is successful fresh VFS restoration to overlay
checkpoint bookkeeping: restored writable dirty entries differing from the
hydrated journal need a publication obligation before the final flush. The
existing queue and failure latch must continue to represent publication
success/failure. This task implements no repair and does not establish how to
handle whiteouts, directories, sparse/provider state or pending publications.
Restoring an old closure, editing journal bytes directly, or marking every
mounted input is not justified by this one-byte reproduction.

Current `session.js:339` calls registry admission before memory hooks and
`:353` restores the registry, then compares per-part digests. Those source
facts explain relevance, but this fixture registers **only the VFS part**.
It does not run session container/module/config checks, memory, other parts,
process trees, CLI startup/finalization, or the one-load run-loop gate. Registry
admission plus equal VFS digest is not proof of whole-session admission. No
silent whole-session persistence defect is claimed.

Maintained tests inspected, not executed: `test/test-vfs-overlay.js`,
`test/test-vfs-overlay-flush-race.cjs`, and
`test/test-vfs-overlay-open-rename.cjs`. Only the two authored controls above
were executed. No build was needed or run for this documentation-only change.

## Identity, resources and publication

Both controls ran at Git `0801ec11bb54f9ca56a379ff21729747c3e5c716`, which
already includes worker3410558's clean eager-byte admission fix. That fix was
neither duplicated nor edited. `source-pins-before.json` and
`source-pins-after.json` record 21 source/document/test hashes; all matched,
including fixture-level readbacks around both scopes. Initial exploratory reads
preceded pins. Relevant foreign overlay/supervisor WIP is recoverable from
`relevant-source.diff` (6,120 bytes), never edited or adopted. Git is the source
archive; no source copies were retained.

Each `run.cjs MODE` awaits `native-supervise.cjs` with a 15-second runtime,
23-second cleanup deadline, one-second grace and a 6,005,000,000-byte disk
guard. Fixture store, settle, restore, flush and detach promises are awaited;
detach flushes all report zero failures. Both tracked child PIDs were absent
after joins. Admission free space was above 6 GB plus the 5 MB reserve; sampled
scope minima were 6,120,026,112 and 6,119,972,864 bytes. Retained journals are
tiny task-owned evidence, not temporary cleanup targets. Evidence stays below
2 MB. No emulator/browser/game/replay/WASM/download/Boat/media/source copy,
cleanup mutation, workers, locks or emulator slots were used. All box identity,
state, expiry, creation/deletion and stop-receipt fields are null.

The note-only commit names the run and actual tests; publication uses immediate
strict-SSH pull/push. Exact publication receipts, own new-file patch, resource
joins, final source readbacks and artifact SHA-256 readbacks are recorded in the
run directory, with `result.json` written last after board RELEASE. If
publication encounters a resource blocker, receipts take precedence over this
intended publication procedure. Reproduction requires only Git plus the
recorded relevant diff and the authored retained JS; no binaries are needed.
