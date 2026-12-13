# NFS II SE: anchored execution discovery, 2026-12-13

Investigation evidence is in
`scratch/runs/nfs2se-anchored-vehicle-discovery-20261213T4672/`.
The immutable [downstream audit](nfs2se-vehicle-throttle-consumer-cause-20261213.md)
remains the source of the original 22 byte checks and 22 disassembly ranges.
The earlier actual keyboard/command chain remains established; this task
investigates the downstream observation gap rather than repeating that chain.

This is Windows 98 emulator compatibility work. Disassembly and guest state
reads establish what the emulator executes. The observer never writes guest
RAM/registers, invokes guest callbacks, captures host input, or targets another
system. No production emulator change is justified by the calibration.

## Trace calibration

An independently authored checked PE creates genuine guest TIDs 1–16 through
public CreateThread. Each thread repeatedly calls a function that increments
its own counter and returns. Tracing is armed only after thousands of actual
calls, with normal production optimizer defaults. The observer checks actual
EIP, the exact configured range, saved return address and post-RET ESP. Guest
counter increments independently prove that the observed instruction executed.
A second function remains cold until trusted browser input reaches the guest
window procedure, then supplies the same entry/store/RET checks.

Both the predecessor module `0174c932…` and the current published module
`3cf5d7a22376d25f77d8145015908ed66e0b2025655ee0dd71b6bcb4502d3b92`
pass all 64 observations across the 16 TIDs. The current module was built under
the Node 24 locked full build from published `8e6f9dac0134395707cd7e52eb317fffc40191f7`;
160 compiler inputs and the served runtime Git blobs are pinned. The server
uses those blobs and the retained module, independently of later shared-tree
work. Focused input/queue/launch tests and check-load-pe-callers pass.

Independent negative controls arm both a non-instruction address and a valid
RET inside the warmed block. All 16 body and post-return counters continue
advancing while trace callbacks remain zero. Qualification correctly rejects
the missing observation. The documented interface observes block entries;
it does not promise interior instruction callbacks. Thus zero callbacks alone
cannot establish zero guest execution. Neither positive calibration demonstrates an
emulator trace implementation defect, so there is no core fix or core
RED/GREEN/reversion claim. The standard trace setter itself imposes its
documented diagnostic guards; no optimizer setting is changed to obtain proof.

## Additional static contract

Ten new exact byte checks establish the alternate wrapper call, filter/force
calls, scalar multiplication and signed result conversion, and three velocity
stores. The alternate route is `4607d0 → 45dd30 → 45f8a0`.
At `45f926`, the parameter is shifted before the signed Q16 multiply; the
result is subsequently truncated toward zero into EBP. Branch successors
`45f954` and `45fca3` retain that actual result. This differs from the normal
route's EDI result. The observer computes the expected value from copied live
operands with explicit signed 32-bit wrapping.

Alternate velocity stores occur at `45e317`, `45e325` and `45e333`.
Successors `45e341`/`45e59b` are after all three stores with ECX holding the
car. Qualification also requires the saved physics return address and ESP.
It never labels a generic next block as a completed update.

The requested `45a370` anchor is invalid for this exact original EXE:
independent disassembly places it inside `MOV EDX,1` at `45a36e`, and executable
xrefs find no target there. It is not admitted as a physics entry.

The bounded discovery adapter retains the first actual EIP record at each
audited command reader, queue/current selection, scheduler, car control,
filter and both force/integration routes, then counts later hits. Its shared
host-only SAB supplies atomic begin/end observation intervals. TOTAL 256
records, pending 8, 200,000 trace callbacks and nonwrapping ordinals remain
fixed; essential loss is terminal. API log callbacks have an explicit finite
4096 limit, separately exercised with a lower-cap authored control. Original
API logging settings are unchanged.

## Sole original: execution found, force proof refused

Twenty-four final authored browser cases exercised distinct and combined
callback/vehicle roles, role reversal, nonplayer decoys, normal/alternate
conversion, stale input and missing transfer guards, five false-proof
rejections and seven numeric/lifecycle caps. These passed their expected
outcomes. However, the alternate fixture introduced a JMP to its scalar load.
It therefore did **not** qualify coverage of the original interior scalar-read
instruction. The original admission claim was too broad; its retained bytes
and all earlier evidence remain unchanged.

The one fresh original used exact 73 asset pins, manifest, EXE
`7e357542a3f7a3a67f6fac06c299e6bdc23529f0b9a16d9e7639079e56c039d9`,
THRASH_DRIVER=1 and normal threads, audio, Glide, clock, CPU and optimizer
defaults. Two accepted post-GO views show gear 1, 0 MPH at 0:06.18 and
0:08.23. The earlier neutral screenshot still showing starting lights is
explicitly excluded. Passive observation was configured for 4500 ms including
arming; first arm through last sample measured 4703 ms, below the 5000 ms cap.
Diagnostic tracing perturbs timing; this is not a performance result or a
claim that extra time fixes the game.

Actual TID 1, endpoint 1, owns dynamically identified car `08464670`, with
stream/index 0 and callback/control pointers `468f20`/`4531e0`. It executed:

| Actual observation | Result |
| --- | --- |
| `4531e0`, read `453213`, real RET `469f6f` | command 0, car raw 0 |
| wrapper `4607d0`, filter `463270`, real filter RET `45e027` | route 1, scalar 264 |
| alternate force `45f8a0`, real RET `45e030` | EAX 0; scalar-read/result proof incomplete |
| `45e341` after all three velocity stores, physics RET `469f6f` | velocities [0,0,0]; complete-update predicate false |

TID 8, endpoint 9, executed known reader `4701e0` 2080 times, producer return
`454cd0` 130 times and queue producer `46c4e4` 130 times. TID 2 owns the public
window. All eight real Worker identities and exact ranges are retained. The
bounded prefix contains 20 records, with no overflow or observer errors.
Other Workers' zero in-range callbacks do not establish lack of execution.

Post-close independent disassembly identifies the missing proof: scalar read
`45f926` is inside the straight-line block beginning at `45f903`, without an
intervening transfer or executable target xref. The normal route's read
`46253b` is a branch target. The valid-interior calibration reproduces the
observer limitation independently. This is **diagnostic contract RED**, not
emulator or physics RED. A separate prospective config observes actual
`45f903`, copies operands read-only and requires the actual postmultiply
branch/result and RET. It was not run on an original and is not qualified.

The neutral qualification guard refused before any creator transition or Up.
There were zero trusted DOM inputs and zero Up pulses. No held/released car
sample or acceleration claim is available. The prior ZEROcar entry cannot
establish absent physics: this run observes the downstream alternate path.
Why the earlier window missed car entry, and the acceleration root cause,
remain unknown. There is no core change, retry or second original.

Stop acknowledged memory release, all keys up and queue zero; the old HIT
bank was unchanged. Browser exit 0 has both EOFs, the server closed and its
temporary directory was removed. Native exit 1 is the qualification refusal,
with no primary signal or leak. Individual Worker/render/audio acknowledgments
remain unknown. Closure, PID absence, predecessor seals and publication are
recorded in the run audits; no Boat box was created.
