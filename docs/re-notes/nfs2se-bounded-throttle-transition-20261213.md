# NFS II SE: bounded transition observation, 2026-12-13

Throttle root cause remains **unknown**. A run-only diagnostic retained a fresh
neutral scan-72 reader return and directly read its command target after the
store. The sole original run then failed to capture a completed held transition.
Its callback-entry scan predicate was incorrectly configured as EAX. This is a
diagnostic configuration defect, not evidence of an emulator input defect.

Evidence: `scratch/runs/nfs2se-bounded-throttle-transition-20261213T4612/`.
This continues the [shared observation investigation](nfs2se-cross-worker-observation-order-20261212.md)
at `2fd5c0425` and its immediate predecessor. Sealed runs 4596/4572/4556/4540
were not edited or repaired. Guest inspection here concerns Win98 emulator
compatibility, with no host input capture or external security target.

## Bounded run-only protocol

The adapter extends the qualified `18548aa1` approach at actual `host.log_eip`:
a dedicated 16-byte host SAB assigns atomic begin/end observation intervals;
existing read-only `g2w` maps genuine guest addresses. It never writes guest
registers or RAM and leaves the complete 256-byte HIT bank byte-identical.
Limits remain 256 records, eight pending calls, 200,000 trace callbacks and a
saturating, nonwrapping shared ordinal. There is no mid-experiment reset,
overwrite, ignored overflow or terminal rearm.

Passive discovery uses current real Worker identities, a proved scan-72 entry,
actual stack return/callsite, matching return ESP and a subsequent executed
block. Public USER window ownership identifies the separate callback creator.
Ambiguous readers refuse input. Discovery pauses after three completed neutral
records; irrelevant Workers are disarmed. The selected reader and creator then
continue the same bounded lifetime through short phases. Host gates coordinate
observations only; they neither generate input nor call guest callbacks.

The required chain is completed DOWN callback return, held reader entry/return
with EAX=1, directly observed post-store byte 1, UP callback entry/return,
released reader entry/return with EAX=0, and post-store byte 0. Every adjacent
required interval must end before the next begins. An authored overlapping
interval RED exposed insufficient gating; publishing the callback end before
the phase, and deferring overlapping observations, qualified strict ordering.
Actual return EIP is a before-store sample. A one-shot next-block observation
reads the saved genuine EDI+1 target after executing that block; collection
order and timestamps do not substitute for either condition.

Twenty-seven same-module actual-browser controls passed, including real public
CreateThread TIDs 1..16, creator/consumer role reversals, same-EIP decoys,
multiple readers, independent literal-store/PC oracles, and the actual trusted
balanced input controller. Repeated neutral traffic cannot fill the essential
record budget. DOWN+UP before a consumer read cannot prove a held chain.
Required-record overflow, pending overflow, trace/ordinal exhaustion, closed
endpoint, cancellation and immutable disarm remain terminal. Independent
unfiltered-prefix, probe-owner-only and RET-as-poststore false proofs failed.

Full locked Node 24 build, load-PE caller check and four focused input/launch
tests passed. The retained module is
`e6ad6ab58a173a702a2a256cd2659ab6f6d5923efabc858a16a9395bb8092439`;
adapter SHA-256 is
`d1bbf25e2cc329d19a3d3e6b9b11479562c01a17ccc13e496052f857448ec794`.
The source interval records `a11c14194` plus three exact WriteProfile4608 WIP
hashes subsequently published as `6e29f51af`; 158 compiler and 248 runtime
hashes matched that publication. Later workers' WIP was not adopted. Every
actually served original source, module, adapter and bundle was audited.

## One original run and its limits

All 73 original assets and the manifest were pinned before and after the run;
EXE SHA-256 remains
`7e357542a3f7a3a67f6fac06c299e6bdc23529f0b9a16d9e7639079e56c039d9`.
Default direct race, THRASH_DRIVER=1, readme Up binding, threads, audio, Glide,
clock, CPU capacity and optimizers were unchanged. Chromium used the Worker
Glide route with WebGL backend. Two reviewed post-GO views showed gear 1,
0 MPH and departed rivals, at race times 0:05.34 and 0:12.25.

Fresh passive discovery proved TID 8 / endpoint 9 / slot 7 as reader and
TID 2 / endpoint 2 / slot 1 as public-window creator. This was measured, not
inherited from historical TID 8. The neutral evidence is:

| Shared interval | Executed site | Observation |
| --- | --- | --- |
| 3..4 | `4701e0` reader entry | scan 72, held 0, EDI=5293836 |
| 5..6 | actual RET `454cd0` | EAX=0, matching ESP; target byte 0 before store |
| 7..8 | next executed block `4701e0` | saved EDI+1=5293837 reads 0 after store |

The original `454cd0` block contains `MOV [EDI+1],AL`; subsequent reader sites
include `454cf8/454cfb`. The new observation directly samples the target after
that store. Because it remains zero, it does not independently prove a changed
write, held input, downstream physics or speed. Old `4544dd` is unrelated table
processing and is not called a gameplay update.

Exactly one trusted ArrowUp down/up pair lasted 1422.615 ms. The controller
could not retain held proof, released in its bounded finally path, then issued
Stop. There was no second pulse, steering, shift, option change or retry.
The last reader snapshot had 741 trace callbacks and only the three neutral
records; the creator had one discarded callback-range hit and no records.
Neither record nor trace budget exhausted. The counter named
`deliberateNeutral` counted 46 phase-filtered scans whose values were not
sampled; those are **not proved neutral samples**. Zero `requiredLost` means
no record-storage overflow, not complete essential-event coverage.

Post-run static inspection found that the six-argument callbacks at `47a020`
and `479fd0` derive scan from their fifth stack argument, LPARAM, rather than
entry EAX. The correct entry predicate is `w[esp+22]&0x7f`, with RET pop 24.
The discarded hit retained no exact EIP/argument tuple, so its delivery and
disposition remain unknown. Supplemental actual-browser six-argument controls
deliberately supplied entry EAX=`deadbeef`: the old predicate failed, while
the corrected stack predicate passed for consumer TIDs 1 and 16 through the
shared controller and independent store oracle. This correction was never
tried on the original: its one-run allowance was already used.

No post-pulse speed view, held/released original chain or physics proof was
obtained. No causal emulator RED was established, so no production fix was
invented. Earlier authored fixture, pin-server and interval failures are kept
as closed scopes in the run, not counted as game regressions.

Stop reported memory released, no held physical keys and an empty input queue.
The browser exited 0 with both output EOFs, its temporary profile and server
closed; the primary controller exited 1 for the bounded assertion failure,
without an incoming cancellation signal or leaked native processes. Individual
renderer/audio retirement ACKs remain unknown. No Boat box, capture/WARP,
benchmark, snapshot, public deployment or Windows reference run was created.
