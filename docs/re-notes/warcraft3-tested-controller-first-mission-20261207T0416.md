# Warcraft III tested controller and incomplete input qualification, 7 December 2026

The first mission remains **unreached**. The corrected controller overcomes
0392's block-scope ReferenceError and executes its complete original-stage
loop on a native authored guest. The sole original then reaches its readable
main menu at batch 580 and quits normally with zero gestures. I discovered
that the native fixture had tested mouse coordinates (80,80), but omitted the
exact original menu coordinate strings. I stopped before sending an
unqualified menu gesture. This is my qualification-plan omission; it provides
no evidence of an emulator defect. No original responding control is proved.

Evidence: `scratch/runs/warcraft3-tested-controller-first-mission-20261207T0416/`.
Original-game inspection and ordinary guest input are Windows 98 emulator
compatibility/performance engineering only. One worker ran without delegation.
Historical failures, closed endpoints, LF20320 rejected bundle **and parts**,
protected UT input WIP and peer-owned sources remained untouched. No original
retry, guest write, forced call, Wine, Python, worktree, WARP, profile, Boat,
benchmark, heavy capture or deployment occurred.

## Controller and native evidence

The 0392 note/recovery, corrected future template and Sleep(50) preparer were
read along with applicable game, input, CLI, snapshot, perf and evidence docs.
The task-local controller uses maintained `tools/bounded-control-driver.cjs`
for both emulator scopes and the outer queue/supervisor process. Original
operations share the exact same `gameStage` function with the native fixture.
The executed controller is frozen as `controller.cjs`.

Twelve deterministic offline cases exercise the full inner orchestration,
including original first query, advance, input, PNG, save and finish, plus
fixture/original transport closures, invalid operations/bounds, fifth PNG,
quiet-save refusal and qualification-only completion. Every success operation
is consumed; no local inbox assumption masks the original-stage path. These
are mock responses, not native evidence. A copied historical observer script
failed at its old PE raw offset before interpreting the subclass; that failure
is preserved. NEW `offline-observer-v2` uses 0392's corrected offset and passes
the exact subclass forwarding/parser test without native execution.

One finite 900-second queue admits weighted slot 1. The native Sleep(50) EDIT
subclass runs the full corrected original-stage branch with the safe authored
PE: compact sample and window-content queries, advances, balanced left and
right mouse, `keytext:65:97` / `keyup:65`, balanced raw Space, quiet save,
actual PNG and normal quit. Seventeen advances produce exactly one WM_CHAR
entry, one completion after CallWindowProcA, last character 97, a nonzero old
procedure and GetWindowTextA `a`. I personally reviewed the PNG showing `a`.
The quiet save succeeds at batch 17. Actual serialized reply validation,
both EOFs, gzip finish/fsync and normal exit zero pass. This qualifies the
orchestration and tested inputs; it does **not** qualify the omitted original
mouse coordinate strings.

## Sole original and current boundary

The original uses exact retained module
`ae53031bfa42c3c98c7ad392ad1204c80c9a5ca4054dbe08586816f90fcc6f0c`,
153 compiler inputs and twelve pinned media files. `original-command.json`
retains the 0392 full argv with only the task module path changed: absolute
Node 24.18.1, software GL/GPS, cooperative threads, seed 12189, frozen
stdin/snapshot control and one-million-block batches. Bounds remain 45 minutes,
3,000 advances, ten balanced choices and four original PNGs.

Strict provenance passes at task start. A later current-tree recheck detects
peer-owned `src/03-registers.wat` changing. The retained module is unchanged;
its original compiler input hash matches that file's immutable Git blob at
the recorded base commit. All other compiler inputs and all twelve media
verify. The failed strict recheck and NEW read-only immutable recovery check
are recorded separately. No compiler source is changed or repinned. Postflight
also records peer perf-consumer source drift; all 146 observed loaded source
files still match their actual-read hashes. Read-audit coverage is synchronous
readFileSync only.

The original answers at batch zero, completes all 580 requested advances,
and reports the visible 640x480 `Warcraft III Demo` window/class `Warcraft III`,
five GL presents and physical input up. I personally reviewed
`original/main-menu-580.png`: Single Player, Battle.net, Local Area Network,
Options, Credits and Quit are readable. Queries and the normal control-quit
respond; no guest menu response is claimed because no gesture was sent.
Totals are 580 advances, zero choices and one PNG. Profile input, the batch
902 profile panel, campaign and mission were not reached. No original snapshot
exists. The four local inbox operations are consumed, with no pending request.

Both native guest scopes, native supervisor and outer process exit zero.
Both streams reach EOF and their gzip logs finish/fsync. The board watcher is
awaited. All six recorded runtime/watcher PIDs are absent and their slot
descriptors are released. Minimum monitored home free space is 11,237,134,336
bytes. Performance CPU/FPS and box ID/state/expiry/create/delete/stop receipt
are null. No maintained emulator source changed, so no production build or
regression-test claim is made; only this note is committed.

`recovery.json` records the base Git commit, binary diffs, loaded-source pins,
owned script patches, exact retained module/facts and unique authored PE/save.
It also states the next correction concretely: in a NEW explicitly authorized
task, serialize every planned original input, exercise those exact strings on
the native fixture before original launch, and enforce native coverage at
original admission. Keep 580 Single Player held 120 advances to 902 profile,
printable name/Create/select, then visually grounded campaign controls and
an immediate first-useful-mission quiet save with at most 40 slide advances.
The current closed original and historical 0392 endpoints must never be
contacted again. The per-app perf entry records the unmet goal with null
metrics; `result.json` is written last.
