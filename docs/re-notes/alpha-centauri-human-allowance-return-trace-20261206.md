# Alpha Centauri human allowance return, 2026-12-06

Evidence: `scratch/runs/alpha-centauri-human-allowance-return-trace-20261206T034046/`.
This is compatibility engineering for the original Windows game inside the
emulator. Passive synchronous copies learn required guest behavior; there is
no real-system/security target, guest patch, or Wine reference run.

**Unit9 passes the missing allowance/eligibility gate.** In ONE strict normal
S5756 restore and ONE ordinary End Turn → Yes → OK route, two calls to
59e6f0(9,0) return actual EAX=3 at59ed3f. Spent is0; subtraction leaves3;
actual successors are59ed4e →59ed55 →59ed5f. The predicate then returns1 to
**selector5033ce**, not selected-unit processor506180. This closes the
previous missing decision without proving selection, work dispatch, or mine
completion. No maintained emulator defect/fix is established.

## Paired decisions

`analysis.json` verifies exact contiguous records against live stack/frame,
instance, nesting, unit and registers. VA addresses are guest executable VAs.
No interior-instruction hook is assumed.

| Live clock batch | Records | Instance/depth | Allowance entry ESP | Eligibility EBP | Return / subtraction / predicate |
|---|---|---|---|---|---|
|5865|74–80|0 /0|122682948|122682968|3 /3 /1|
|5876|104–110|0 /0|122682976|122682996|3 /3 /1|

At each allowance entry the actual stack begins `[59ed3f,9,0]`; EAX there
is65542, **not the returned allowance**. The return's ESP is entryESP+4 and
EBP is unchanged. Caller `[EBP+4]` is5033ce and `[EBP+8]` is9. The later
5033ce has EAX=1, top stack argument9, restored caller EBP and the expected
post-RET ESP. All three signed successors keep EAX3 and the same frame/unit.
The recorded subtraction flags are a3,b0,res3,shift31; the following comparison
is a3,b999,res-996, followed by the positive nonzero path. No59ed59 zero-return
successor belongs to either pair.

The full52-byte unit record at91e9cc is copied at these points: position46,22,
prototype1, owner1, order6, flags0x00010000, work2, spent0. CurrentOwner907c9c
is1, masks93a050/51 are `[2,255]`, network90be1c is0. The copies agree with
the strict restored record. Thus network dispatch is not indicated at these
observations. Conditional network2404/4404, direct4cdc30, mode1 work increment
and4c9d3a/5e remain dynamically unproved for unit9. Neither the AI-owner
mismatch nor a nonpositive allowance explains these two selection checks.

The next unresolved human decision is selection/ranking after successful
5033ce and eventual attribution to selected-unit processing506180/51d890.
Eligibility alone does not force the selector to choose this unit. The prior
offline route note identifies the subsequent selector tests. No missing
interior block hook or unsampled absence is evidence of a skipped call.

## Coverage and truthful work outcome

The shared4096-record cap filled at live clock batch5884, retaining many
other-candidate successor records. Final suppression count is604210; this is
a hook-attempt count, not missed unit9 calls. Raw `eligibilityPair` annotations
can survive frame reuse by later candidates; only the two exact contiguous
sequences above, verified with frame argument9, ESI468/EDI9 and matching
selector return, are used as paired evidence. The observer was not modified
or replenished after gameplay started. Subsequent execution is **UNKNOWN**.

The trace range armed at5757. The first queued mouse-down was injected at5756,
so that first input batch is outside observation. Live clock tags can also
name the preceding batch during between-batch callbacks; commanded step bounds
are retained independently. The paired checks follow confirmation input in
the retained stream; no exact mouse-edge causation is inferred.

All covered unit9 copies keep work2/spent0. No work increment, completed mine,
final post-route counter, or unchanged final endpoint is claimed. Four named
captures were inspected: restored map, unmoved-units prompt, visible Yes
selection, and dismissed map at acknowledged S5926. Bottom year2110→2111 and
energy45→46 are supporting UI changes, not independent completed-turn proof.

At03:49:19.954Z an **incoming supervisor SIGTERM** closed the original scope;
initial sender is UNKNOWN. Native receipt reports no deadline/disk trigger,
child/controller exit0 and both EOFs, no leaks. This was not an ordinary Quit.
The later final-read/save/Quit helper was refused locally by the closed-scope
guard before publishing any request. There is NO new checkpoint. The original
S5756 and its exact recipe remain the recovery point. No resend, stale endpoint
contact, second original, or second restore occurred. Historical UNKNOWN128 and
all predecessor interrupted evidence are untouched.

## Qualification and recovery

Explicit Node24.18.1, executable SHA f3432a45…, and native zstd round trip were
checked in emulator/controller/qualification children. Final pretransport pin
set has418 paths, including actual runtime, MIDI write-set, historical facts
and153source inputs, compiler stages, watx-facts/closure, region-layout-hash,
and **tools/build-compile-wat.js**. All176 actual original load records and postflight
pins/media match. Historical full host byte identity is not claimed.

Three harmless fixture runtimes quit ordinarily with exit0/bothEOF. The first
passed305 paired returns; after adding readiness receipts/live batch tags,
final fixture again passed305 returns/2136 records and every requested signed
successor across main, synchronous callback and both cooperative instances.
It compiled/executed the exact planned read query and exercised numeric13/39,
held/released state, balanced mouse, snapshot/PNG, normal save DONE and Quit.
The second fixture reused first-fixture output paths for its PNG/save/status;
raw first logs/requests/proof survive. Final fixture uses distinct paths.
An attempted queue cancellation found both second-fixture processes already
finished (ESRCH); the earlier local cancellation assumption is retracted in
`fixture2-queue-cancel.json`. No fixture assertion failed. Final readiness
receipt precedes first request; both transport timers remain55000ms.
Only eligibility/selection sites received positive fixture coverage; downstream
sites were armed but not positively qualified by the authored fixture.

Strict original restore compares full512MiB memory, all three instances'
4411 mutable globals and all19 host parts before diagnostic rearm. Module
613b8a3e…, snapshot8d7bf7e3…, all512media and every original fingerprint argument
are unchanged. Each runtime held TWO global emulator slots. The original used
170advances, three gameplay choices and44 matched immutable nonce/id/digest
requests, at most5 TOTAL advances per command, within the600/8/15-minute caps.

`recovery.json` and `restore-recipe.json` retain exact original paths/args;
`source.patch.gz`, `untracked-source.patch.gz`, source pins, recorded Git and
owned new-file patches retain recovery provenance without source-tree or
module/media copies. The only snapshot saves were harmless fixtures; the
original was never restored again. All12 tracked runtime/launcher PIDs are
absent and own slots released. Minimum sampled /home free space2741121024bytes.
No workers, WARP, full dumps, boxes, guest writes, public deployment or maintained
code change/build. Box ID/state/expiry/stop receipt are null. Result metadata
is written last after publication and release.
