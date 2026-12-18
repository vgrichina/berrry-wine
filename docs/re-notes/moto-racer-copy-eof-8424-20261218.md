# Moto Racer original installer: Win16 copy count isolation (8424)

2026-12-18, MOTO-8424. Emulator compatibility engineering; no guest, package,
payload, geometry or read-count patch. Prior directory, broadcast and 128 MB
geometry fixes remain intact. Evidence: `scratch/runs/moto-racer-copy-eof-8424-20261218/`.

The generic repair gives standalone NE call32 bridges task-owned scratch space
instead of the fixed shared main-stack top. The original post-fix installer
copied the complete uninstaller and advanced past Error101 to 96%. Installation,
solo race, owned driving, progress and normal Quit remain **UNREADY**: that
reserved second run received an external SIGTERM before installation completed.
There is no established next emulator blocker from that interrupted run.

## Actual mismatch and producer

Fresh baseline source `c:\motoset\uninst16.exe` was entry 1/data 2, 246784
bytes, FNV-1a `439dbbf9`, attrs 32, no provider. Destination
`c:\windows\uninst16.exe` was distinct entry 16. HFILE 8/host 1879048253
and HFILE 9/host 1879048254 retained separate records and cursors. Canonical
paths, resolution, source entry/data identity and bytes stayed stable through
open/create/read/write. No source truncation, alias or first-write cursor
cross-talk occurred. `browser1/vfs-rows.json` retains before/after states.

This baseline copied four 16384-byte chunks. The fifth VFS read (seq 38)
advanced source 65536 -> 81920 and returned 16384. Owning TID 2 host seq 506
returned BOOL 1/transferred 16384; the same public KERNEL.82 return, seq 507,
returned AX 0 with correct 12-byte FAR Pascal cleanup and unchanged DS/SS.
The guest then closed both handles (508..513); the retained destination was
65536 bytes and Error101 appeared. Earlier 8400 stopped after one chunk:
this boundary is timing dependent, not a literal EOF or space calculation.

The output count address was 118562796 in this admitted module, the shared
main-stack top minus 20. A standalone three-argument call32 sets ESP to
top minus 16; `_lread` uses ESP minus 4 for its output count. A sibling
four-argument call32 sets ESP to top minus 20 and `$win16_call32_begin`
stores its zero return address there. That is a real zero producer.

The authored regression deterministically executes a genuine sibling NE
KERNEL.127 GetPrivateProfileInt at that boundary, through the normal call32
bridge, after the real host read. Baseline count changes 16384 -> 0 and the
public read returns zero. Fixed count stays 16384. The test does not write
the count, replace file bytes, or fabricate an API result. The exact sibling
ordinal responsible for the original baseline overwrite was not captured;
the original same-call mismatch, deterministic producer and exact post-fix
original copy are the evidence for the repair, not a claimed original
instruction-time writer capture.

## Repair and regression

`src/09e-win16-api.wat` uses the top of the existing per-task USER scratch
selector for standalone call32. Existing USER structs occupy its low bytes.
The existing argument bound reserves the low 1 KB. First allocation takes
the DLL loader's allocator lock so siblings cannot publish the same selector.
Win32 NE invocation-frame scratch remains on its existing private path. The
new helper is appended so frozen line-based review references do not move.
No host/VFS workaround or production diagnostic was added.

`test/test-win16-interleaved-file-copy.js` is discovered in the unit tier. It
loads authored NE code using exact public ordinal signatures: KERNEL.74
OpenFile (read and OF_CREATE), .82 `_lread`, .86 `_lwrite`, .81 `_lclose`.
Two same-basename/different-directory handles copy 246784 bytes in fifteen
16384-byte chunks plus 1024, then perform a genuine EOF read and both closes.
It checks all 37 return values and argument cleanups, DS/SS, source bytes and
provider identity, exact destination, independent cursors and closed handles.
Four eager/lazy x normal/read-only cases pass; eager and lazy/read-only
sibling-overlap variants reproduce baseline FAIL and fixed PASS. Lazy reads
use the actual async provider fill/retry path.

The clean tracked context test now includes the real standalone helper and
asserts private scratch, shared-stack canary and restored SP, replacing its
obsolete assertion that standalone scratch must alias the shared stack.

## Original post-fix and limits

Only two original scopes were launched: baseline and post-fix. Both used the
same original sixteen members recovered by `stage.cjs` from retained RAR
SHA-256 `1bf14dcf7ceb162a18ba5944ddaeef084437fef844af59e6dcd9906021c9dc33`.
Every member hash and the RAR were reverified. Ordinary visible Chrome
`/opt/google/chrome/chrome`, normal Auto threading, default clocks/quality,
512 MB guest, weighted locks, >=2.5 GB admission RAM and 1.55 GB disk guard.
Module and map were independently fetched over HTTP and hash checked before
each launch. Source view is pinned Git 6f73ec1ee plus only the owned repair
and context test; later peer commits through 286604a35 change no production
source. Foreign host 96-line WIP is byte-for-byte preserved and excluded.

Post-fix TID 2 host/public returns match for every chunk: 15 x 16384 + 1024,
with independent source/destination cursors ending at 246784. Both public
closes succeed. VFS seq 61 destination FNV equals the unchanged source;
the exported destination SHA-256 is
`725f6cf4a3e5c59a7a55042ce7638e48998b28ebb6a44db13f82c02a76fb85c6`,
exactly the staged original. No Error101 appeared before interruption.
`copy-proof.json` checks these facts and retains same-call ABI records.

At 20:39:03.374Z the native supervisor recorded incoming SIGTERM (sender
unknown). Chrome/frame teardown then caused a detached-frame controller error
at 20:39:04.305Z. Last healthy state was running, no crash/renderer/yield
failure; latest screenshot shows preparation at 96%. Scope exit 1 is an
interrupted qualification, not a game pass or an emulator diagnosis. Both
native scopes report no leaks and every tracked PID is absent. Baseline has
explicit guest retirement and Chrome close/EOF receipts. Post-fix has process
cleanup and profile removal, but no guest-memory-release or Chrome close/EOF
receipt; neither scope proves normal game Quit. No stale endpoint was reused,
and the two-original cap was respected. No external box was created (box ID,
state, expiry and stop receipt all null).

## Validation and recovery

Final canonical `flock /tmp/wine-build.lock bash tools/build.sh` passes.
Module SHA-256:
`c532f3efc70bd29489c92ed07cae14ca7b520cd99f5f8532ceb9ab89136aa2f5`.
Final twelve focused controls pass: full interleaved copy, NE context,
cross-task broadcast (including real Workers), lazy reads, DOS directories,
temporary files, OpenFile/create, legacy seek, Win32 seek/write gap, output
boundaries, trailing dots/spaces and shared disk-free outputs. Existing lazy
VFS 54 checks, scoped yields and LZ/DDE pass. CopyFile input/path/alias audit
with `--quick` passes 3,357,483 checks/17,299 queries across TIDs 1..16.

Retained failed attempts are not passes: first baseline build exceeded RSS;
retry passed. First helper placement moved frozen union review lines; moving
the helper to EOF restored the gate without editing reviews. The old context
fixture initially failed and was updated as described. Existing LZcreate-copy
fixture still throws pre-guest `hostCtx.kernelHandleInformation` TypeError,
as in prior tasks. Full CopyFile mapping audit exceeded its 120-second bound;
the subsequent explicit `--quick` audit passed. Missing guessed test names
are recorded as missing, not counted as controls.

Unique baseline/candidate modules, map, selected screenshots, source manifests,
original member hashes, owned patches and native receipts remain in the run.
Recover original setup with `node <run>/stage.cjs` from the retained RAR;
disposable staging is retired after verification. Browser1's initially served
observer is recovered as `vfs-observer-browser1.js`; its exact served hash is
verified in `browser1-observer-recovery.json`. Original entries were eager;
browser2 observer uses property descriptors to avoid touching lazy getters.
No raw donor, recovery map, source snapshot or extracted game payload is
retired/adopted. The perf-suite entry is preparation only: zero runnable
recipes, no gameplay snapshot, WARP or timing claim. Follow-up needs a newly
authorized original scope to finish the genuine installer and gameplay route.
