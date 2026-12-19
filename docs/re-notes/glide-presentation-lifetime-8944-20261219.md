# Glide presentation and context retirement, bounded8944 — 2026-12-19

Evidence: `scratch/runs/glide-presentation-lifetime-8944-20261219/`.
Related open tasks: `RENDER-SHARED-IMPLEMENT` and
`GLD3D-CORPUS-27-20261006` in TODOS.md. This closes a bounded executor lifetime
defect, not either corpus/unification task.

## Baseline and demonstrated correction

Both inherited failures reproduce on canonical Git
`677da9ef20574c9a5355856c02d87f080dd3952f`, with Node 24.22.1 and explicitly
owned files. These are existing failures recorded by
[Frogger8864](frogger-glide-texture-mask-8864-20261219.md), not Frogger
regressions. They were not accepted as passing.

`gpu-stream-webgl.js` checked only the current `isContextLost()` state at
record admission. After restoration, an old executor could accept a valid
MARK, resume queued draws against invalid resource names, and delete those
names during delayed close. The inherited malformed late DRAW exposed this
as a `vbuf` TypeError. The expanded valid-MARK oracle also fails on the
unchanged runtime, independently of exception text or malformed fields.

The executor now makes observed context loss terminal: at entry, during link
failure, at PRESENT's CONTEXT_LOST_WEBGL error, or on its canvas loss event.
It refuses later records before decoding or calling GL, invalidates the
reusable picture, and forgets invalidated backend names without GL deletion.
Close removes its canvas listener. Ordinary link failure, resource deletion,
queued draw completion, borrowed-backend ownership and independent contexts
retain their existing behavior. The backend's existing
`destroy({contextLost:true})` supplies the loss cleanup; no backend change is
needed.

## Presentation contract finding

Tracing the actual `gpu-stream-host.js` and `gpu-stream-render-worker.js`
shows intentional `reusePresentation:true` on nonjournal endpoints without
an acceptance predicate. The real WebGL executor reuses only an unchanged
eligible whole picture; the endpoint requires its successfully transferred
base sequence and a nonstale stamp. The Presenter owns the pixel copy and
rejects a missing base. Retirement resets it and fences old endpoint epochs.
No presentation reuse or close-order production discrepancy was demonstrated
by the bounded controls. Those two production files remain unchanged.

The old Glide transport fixture rejected the OPEN options before testing any
of this behavior. Its options assertion now includes the existing field,
supported by independent literal-pixel and lifetime controls rather than an
object-text update alone. The older isolated reuse test also expected a
restored context to revive its old executor; it now verifies terminal refusal
and no publication after restoration.

## Validation and limits

`test-glide-presentation-lifetime.js` runs the production bridge, manager,
Worker dispatcher, endpoint, executor and backend. Six routes cover direct
endpoint execution and actual Node Worker transport, each with reuse enabled,
an acceptance predicate, or a snapshot journal. A small authored GL model
stores uniform-color framebuffer/texture pixels following backend calls;
native initialization is inert. Literal RGBA oracles verify unchanged-frame
equivalence and changed-target transfers. These are command/transfer-plane
pixels, not a physical GPU or native software rasterizer comparison.

The tests cover duplicate/no-copy presentation, stale stamps, duplicate close,
post-close refusal, late bitmap disposal, same-ring reopen, old endpoint frames,
pixel-copy ownership and missing-base refusal. The context test covers ten
owned/borrowed entry/link/frame-error/close/event cases, valid post-retirement
MARK and late DRAW admission, queued-draw isolation, deliberately reused numeric
names, independent owners and no restored-context teardown calls. It runs on
both the main thread and an actual Worker. The new standalone test and the
previously untracked context fixture are discovered in the normal unit tier.

The two requested neighbors and twelve other focused checks were run: thirteen
pass. The additional, unchanged **untracked** shader-retirement neighbor fails
on both baseline and candidate at `backend retained handle count: 1 !== 2`.
It assumes two programs where the existing source-sharing cache retains one.
It was not modified, and the complete selected suite is not reported as passing.
This separate fixture issue does not weaken the new context lifetime oracles.

The full locked build passes on current origin/main
`b7d81f176419d6aa7bae41a4594861aad3cbb16a` plus owned sources, with
canonical directory enumeration. Module, map, compiler facts and all 163 input
hashes are captured and verified inside `/tmp/wine-build.lock`. Its module SHA
is `30b9b2fa7c5506ada901380a248fe5bfccb39aed3ff516f629543b1d3b5da6a7`.
The earlier `dc40567b8` build also passes (module `531f5e997748…`); subsequent
upstream CPU commits change the module independently of this JavaScript-only
correction. See `build-coherence.json`, discovery receipts,
baseline logs, focused results and explicit owned patches in the evidence run.
The first publication pull was refused because those upstream CPU commits
overlap foreign WIP in `src/07d-uop-engine.wat` and `src/07e-uop-compiler.wat`.
Their owner was notified; no foreign-file conflict resolution was attempted.

This is emulator rendering compatibility work. No guest disassembly, memory
patching, original game replay, browser/game run, media/source acquisition,
CPU change, deployment or foreign WIP modification occurred. Fury8936's app
registration, frozen actions, recovery maps/patches and RAW donors are preserved.
No performance optimization or measurement is claimed: preparation is UNREADY,
with no fixed-work replay or CPU measurements. No benchmark box was created;
box ID, state, expiry and stop receipt are all null.
