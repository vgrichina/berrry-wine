# NFS II SE: stack-qualified throttle chain, 2026-12-13

The original now proves the complete callback-to-command-byte chain. One trusted
1120.635 ms Up pulse reached the separate creator, returned through RET24,
produced reader return/direct store **255**, and released back to zero. The
post-pulse view still shows **gear 1, speed 0 MPH**. Input delivery and this
command consumer work under diagnostic timing; the downstream throttle/physics
root cause remains **unknown**. No emulator code changed.

Evidence: `scratch/runs/nfs2se-stack-qualified-throttle-chain-20261213T4632/`.
This continues the [bounded transition diagnostic](nfs2se-bounded-throttle-transition-20261213.md)
at `3c7d36d62`. Sealed runs 4612/4596/4572/4556/4540 are immutable.
All disassembly, input and memory inspection concern the x86 Win98 guest's
emulator compatibility; there is no host input capture or external target.

## Original contract, audited before admission

The exact original EXE SHA-256 is
`7e357542a3f7a3a67f6fac06c299e6bdc23529f0b9a16d9e7639079e56c039d9`.
At `479d98`, the caller invokes the registered action through `[ebx+4]`.
The six callback-entry stack arguments, at offsets 4/8/12/16/20/24, are context,
HWND, message, wParam, lParam and output pointer. DOWN `47a020` reads argument
five after saving three registers; UP `479fd0` reads it directly. Both use
`RET 24`, giving actual return ESP = entry ESP + 28. The enclosing WNDPROC
uses `RET 16`. EAX at callback entry is volatile, unrelated to the scan code.
The correct scan predicate is `w[esp+22]&0x7f`; masking excludes the extended
key flag from scan 0x48. There are no invented equality guards on unused args.

A second inherited fixture assumption was also wrong. When the held-table byte
is nonzero, reader `4701e0` reaches `47023a: MOV EAX,0xff` and returns
255. The caller at `454cd0` executes `MOV [EDI+1],AL`, storing 255 directly.
Thus held-table **1**, raw reader/store **255**, and normalized Boolean **1**
are distinct. Release returns/stores zero. The earlier authored RET/store-1
results do not qualify this original contract and are retained as development
history, not emulator failures. Address `4544dd` is not a gameplay-update proof.

## Diagnostic qualification

The run-only observer uses a dedicated 16-byte host SAB and atomic begin/end
observation intervals. It reads genuine guest memory through current `g2w` and
derives every command target from actual EDI+1. It never writes guest RAM or
registers, invokes a guest callback, or modifies the old shared HIT bank.
Exactly 256 retained events includes pre-predicate argument audits; the first
matching callback aliases an audited event. Eight pending calls, 200,000 trace
callbacks and saturating nonwrapping ordinals remain unchanged. No reset,
overwrite, rearm or required-record loss is admitted.

Passive discovery proves the actual neutral reader, independently identifies
the separate public-window creator, rechecks fresh endpoint identities, and
disarms irrelevant Workers. Only the desired first completed sample per phase
is retained. Phase-filtered scans are explicitly counted and are not called
neutral samples. A held observation must begin after the actual DOWN return
interval ends. Overlap is deferred; RPC order and timestamps do not prove
causality. A direct after-store read requires execution of the store block and
an independently expected successor PC, not merely arrival at its return EIP.

Twenty-seven same-module actual-browser controls passed; ten false-proof
mutants failed as expected. The original and authored controls use the same
serialized callback config,
adapter and trusted input controller. Authored PE controls use checked loading,
genuine public CreateThread TIDs 1..16 and separate creator/consumer roles.
They audit all six literal arguments, deliberately wrong volatile DOWN/UP EAX,
extended ArrowUp lParam, wrong-stack/right-EAX decoys at all six positions,
other-key input, actual RET24 stack pop, raw reader FF and EAX-driven stores.
The full 256-byte HIT bank remains unchanged. Negative controls cover the old
EAX predicate, wrong stack words, owner-only attribution, prefix filtering and
RET-as-poststore (also with freshly separated ordinals). Terminal limits and
actual cross-Worker interval overlap are exercised independently.

The retained module is
`57f5f0a1ad0ea2263d324edd245e4399df3e2c3ac8685f6dbbc00a1e2f6a414d`,
built with locked Node 24.22.1 from published `39a7a6a7a`. All 160 compiler
inputs and compiler/build fingerprints are pinned to that Git source; later
foreign WIP is excluded. The full build, load-PE caller check and four focused
input/launch tests passed. Runtime files are served from pinned Git blobs and
the retained module; requested bundles are independently reconstructed/hashed.

## Original observation

All 73 original asset pins and the manifest remained exact before and after the
sole actual original run. THRASH_DRIVER=1, readme Up, threads, audio, Glide,
clock, CPU capacity and optimizers stayed at their registered defaults. Two
post-GO neutral views showed gear 1/speed 0 before discovery. Fresh actual
metadata identified **consumer TID 8, endpoint 9/slot 7**, separately from
**public creator TID 2, endpoint 2/slot 1**, without a historical-TID assumption.
The neutral reader/store directly established zero at dynamically derived
EDI+1 = `0x50c70d`; this happens to equal the predecessor's target, but was
never supplied to the observer as an address.

At actual DOWN and UP callback entry, EAX was **0x26**, not scan 0x48. The six
DOWN arguments were `5555c0, 18001, 100, 26, 01480001, 7effff88` (hex).
UP used the same context/HWND/wParam/output pointer, message `101`, and
lParam `c1480001`. Both actual returns popped 24 argument bytes, giving ESP
+28. These tuples were read before predicate evaluation. The serialized
candidate configuration hash matched original admission exactly.

| Actual event | Host observation interval | Observed value |
| --- | --- | --- |
| DOWN callback completed return | 59–60 | callback EAX 1; ESP +28 |
| Held reader begin/sample | 63–64 | scan 72; held table byte 1 |
| Held reader return, before store | 65–66 | EAX 255; old target byte 0 |
| After actual store execution | 67–68 | direct target byte 255 |
| UP callback entry | 625–626 | actual six-argument tuple |
| UP callback completed return | 631–632 | callback EAX 0; ESP +28 |
| Released reader begin/sample | 635–636 | held table byte 0 |
| Released reader return, before store | 637–638 | EAX 0; old target byte 255 |
| After actual store execution | 639–640 | direct target byte 0 |

Every required interval is disjoint and ordered. The store is at `454cd0`;
its after-execution samples occur at the next actual `4701e0` reader block,
where current EAX is already 80 for another key. Stored bytes were therefore
read directly, not inferred from that later EAX. Only the desired samples were
retained; phase-filtered scans are not relabeled neutral. No required loss,
overflow, trace exhaustion or cancellation occurred in this original scope.

The independently paired release deadline yielded a single trusted DOM pulse
of 1120.635 ms. The retained post-pulse image reads gear 1, speed 0, position
8/8, lap 1/2 and timer 0:17.76. It preserves the literal beach-road/ground view;
forward ground response is not established by the selected images. There was
no second pulse, steering, shift, option change, rearm or subsequent race run.
This is a timing-perturbed diagnostic, with no normal-timing or performance
claim. The proved command-byte transition does not establish a physics update.

Stop acknowledged memory release, physical-down empty and input queue zero.
The actual primary and browser exited zero, with both browser streams at EOF;
the server closed and the temporary profile was removed. Individual renderer
and audio retirement acknowledgements remain unknown. Native scope/PID closure
and sealed predecessor hashes are recorded in the run's final audit.

One launcher setup error is preserved separately: shell redirection precreated
the supervisor's exclusively opened log. It failed before native scope, child,
browser, PE or endpoint creation. The first actual original used a distinct
log/scope; no guest was retried and no closed endpoint was reused. Earlier
fixture argument-order, RET/store-1 and mixed-adapter development results are
retained, clearly excluded from the final 27-control admission. No artifact in
sealed 4612/4596/4572/4556/4540 was repaired.

Served-source verification covers 475 requests/239 unique paths and three
reconstructed bundles. Adapter SHA-256 is
`d3f42665fce142429ab8eab272a9a3c6b24546f2e239452a1b13746c409afc1e`.
The primary evidence is `original-contract-audit.json`, `original-analysis.json`,
`original-pin-audit.json`, `qualified-matrix.json`, `qualified-fault-controls.json`
and the named neutral/post-pulse images. CI status is recorded separately; a
local build and authored controls do not imply hosted CI acceptance.
