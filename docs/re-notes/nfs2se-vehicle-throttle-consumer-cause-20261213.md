# NFS II SE: downstream vehicle-consumer audit, 2026-12-13

The downstream runtime cause remains **UNKNOWN**. One fresh original reached
the post-GO player race, but passive car/physics discovery failed before any
Up input. Static analysis now connects the proven command record to the real
car-control, filter, force and integration stages.
No emulator code changed. Evidence is in
`scratch/runs/nfs2se-vehicle-throttle-consumer-cause-20261213T4656/`.
The [previous stack-qualified chain](nfs2se-stack-qualified-throttle-chain-20261213.md)
proves the keyboard command consumer under diagnostic timing; its sealed run
4632 and all indexed predecessors remain immutable.

All disassembly and guest input/memory inspection concern Windows 98 emulator
compatibility. The diagnostic only reads guest state through public `g2w`;
it does not capture host input, write guest RAM/registers, invoke callbacks,
or patch game control/physics state.

## Byte-audited downstream contract

The original EXE SHA-256 remains
`7e357542a3f7a3a67f6fac06c299e6bdc23529f0b9a16d9e7639079e56c039d9`.
Twenty-two exact executable-byte checks and 22 aligned disassembly ranges,
with independent `objdump` checks and executable-section xrefs, establish:

| Stage | Original contract |
| --- | --- |
| General command producer | `454c50` calls reader `4701e0`; `454cd0` stores AL at actual `EDI+1`. The previously observed target was `50c70d`, not an emulator-region address. This is not yet a vehicle update. |
| Transfer queue | `454bd0` selects streams and calls `46c4e4`. The queue has 128 slots; accepted input copies **four bytes**, not sixteen, into `53ac64 + stream*512 + slot*4`. Phase `50bef0`, gate `4d34e4`, mode `50bee4`, occupancy and capacity can reject or divert transfer. |
| Current selected input | `46c300` copies a slot to `53ac40 + stream*4`; `46c2d0`/`454ba0` copies it to `50c714..717`. `468f20` selects recording/current input or playback according to `53aa5c`; phase 3 can clear those four bytes. Static reachability does not prove which branch the original took. |
| Input-backed car control | Installation at `44a662` gives car callbacks `+370=468f20`, `+374=4531e0`, `+37c=4607d0`. Other flag-dependent installations replace callbacks. At `45320d` the car calls its input callback. At `453213`, ECX is the actual car and EDX is zero; DL reads `50c715`. `453231` stores `(source >> 3) << 3` at car `+2d4`: **FF becomes F8 (248)**. Real RET restores ECX/EDX, so the car pointer must be saved independently. |
| Scheduling and physics gate | `469f40` dispatches registered callbacks with EAX holding their car. `46afc0` runs the control list on alternating ticks and the other list each tick. `4607d0` takes an early path if signed car `+100 < 199a`; the field's semantic name is unproved. Route `50bee0=0` calls `460860`; the alternate route uses `45dd30` and is not qualified by this observer. |
| Filter and normalization | `463270` reads raw car `+2d4`, smooths filtered `+2d7`, and stores `min(65536, floor((filtered+1)*65536/248))` at `4d236c`. Numeric gates at car `+280`/`+284` can clear filtered throttle. Filtered zero still yields scalar **264**, not zero. |
| Force consumption | `462470` reads scalar `4d236c` at `46253b`, multiplies by the parameter at actual ESI `+f0`, and rounds the signed Q16 result into EDI. Successors `46255e`/`4625b5` preserve the required ECX car and ESI parameter pointer. The branch tests internal gear byte `+2da == 1`; this is not assumed to mean HUD gear 1. Its actual RET returns a force result to the integration caller. |
| Executed integration | Normal physics stores car velocity at `+ac` (`461375`), `+a8` (`4613c4`), and `+b0` (`4613e5`). Observations at `46140d` or `4615ea` occur after those stores. The observer then requires the actual saved physics RET and ESP, not a nearby instruction labeled “physics.” |

This proves that the producer's throttle byte has a genuine input-backed car
consumer. It also exposes queue, selection, replay, scheduling, filter and
physics gates. It does not prove a particular original held command traversed
them, name an unidentified flag, or establish native Windows parity.

## Run-only observer qualification

The retained published source is `3a3ecf0d6ae1e2f6e62c4103958fb462d30266cd`;
module SHA-256 is
`0174c9325564cb5284c1f4f546eb3178edf7a8175c6da219f0f68a87315d345c`.
The final adapter is `b060ec79a912022a7f7511421d716d0ead6506506ebdd661548c1550215fc3ec`.
A full Node 24 locked build passed, with 160 compiler inputs and 140 runtime
Git pins retained. The server serves those Git blobs, the retained module and
the exact diagnostic adapter; current foreign WIP is not served. Focused input,
queue, launch-progress tests and `tools/check-load-pe-callers.js` passed.

Only final `proved-*` scopes admit the original. Independently authored checked
PEs use genuine `CreateThread` TIDs 1–16 and actual trusted browser input,
including creator/consumer role reversal. Twenty-one scopes prove complete
updates through FF→248, normalization, live EDI multiply result, real force
RET, executed velocity stores and actual physics RET strictly before UP entry.
They include both gear branches, a nontrivial rounded multiply, both filter
gates and a completed zero-force update. Another proves a gated physics RET
without full integration. An after-UP-only case counts functional updates
while held, observes no selected physics entry before release, and rejects the
stale post-release command. A missing-transfer case reaches the unchanged
record cap and rejects proof; it is not a successful vehicle update.

All five false proofs reject: RET before store, irrelevant table, window-owner
only, FF normalized to 1, and stale consumer. Six numeric controls pass for
TOTAL 256 across Workers, pending 8, 200,000 trace callbacks, nonwrapping
ordinals, immutable disarm and cancellation. The dedicated 16-byte host SAB
uses atomic observation intervals; overlapping intervals are not ordered by
assumption. The closed bit preserves the retained count. No old shared HIT
bank, reset, overwrite or cap increase is used. Discovery includes the window
owner but selects the actual car/physics endpoint from execution; there is no
historical-TID or constant-heap assumption. The known keyboard path narrows
after its first completed DOWN callback.

Earlier development and `final-*` matrices are excluded from final admission.
They exposed a nested-callback range/ESP defect in the observer, fixed only in
the run-only observer, and include mixed adapter revisions. Qualification
summary utility assumptions were corrected to classify expected stale/overflow
rejections separately from successful update chains. None is an emulator RED.

## Single original scope

All 73 original asset pins and the manifest matched before and after the
run, as did the current EXE. The fresh registered `nfs2se_glide_demo` used
THRASH_DRIVER=1, default threads, clock, CPU capacity, optimizers, audio and
Glide. There were no launch overrides, replacement DLLs, guest writes,
steering, shifting or option changes. The two selected fixed-camera views
show gear 1 and speed 0 at timers **0:03.45** and **0:08.67**, after GO.

Public metadata found eight actual Workers, TIDs 1–8, with endpoint identities
1/2/4/5/6/7/9/10. Passive discovery covered all of them, including the window
owner. During the configured **1400 ms** neutral discovery window every
observer retained zero records and reported **zero trace callbacks** at
car-control entry `4531e0`. None identified a car pointer or a completed
neutral vehicle/physics path. The controller therefore rejected the unique
consumer qualification; it never transitioned a creator, targeted a car or
issued Up. There were **zero physical pulses and no DOM input events**.

This scope cannot distinguish physics not running during held input from
physics consuming nonzero throttle without acceleration: there was no held
input or actual vehicle chain. Nor does zero entry observations establish
that all game physics stopped, select an AI/human flag, or prove an emulator
CPU defect. The bounded window may be insufficient for natural execution;
it was not lengthened or retried. The prior 4632 command-byte proof stands.
There is no original force/filter/velocity observation, released car sample,
post-pulse view or acceleration acceptance in this run.

The controller's qualification exit was 1; the browser child exited 0 with
stdout/stderr EOF. No fatal page or Worker errors were reported. Normal Stop
reported memory released, zero voices, all keys up and input queue 0; the old
HIT bank remained unchanged. Individual renderer/audio/Worker retirement ACKs
are unknown. The native supervisor reported no leak. There was no actual
primary cancellation signal, deadline extension, second scope, private patch,
snapshot, WARP/capture recording, performance benchmark or deployment.
No Boat box was created (ID/state/expiry/stop receipt are null).

The next investigation needs a byte-audited observation of the original's
actually executing car-control/scheduler path before drawing a runtime
conclusion. This task makes no production fix from an unobserved chain.
