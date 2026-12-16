# Registered NFS II SE demo: bounded default-browser acceleration attempt

The single fresh default-browser run reached the player race, but **did not
meet the requested first-acceleration criterion**. One balanced physical Up
press lasted 1805.435 ms. The HUD remained at 0 after release and persistence.
No second pulse, original retry, guest patch or emulator repair was made.
The cause of the missing increased-MPH response remains unknown.

Evidence: `scratch/runs/nfs2se-default-browser-first-driving-runtime-fix-20261212T4392/`.
This is the registered `nfs2se_glide_demo`, original `build/nfs2se-demo/NFS2SEA.EXE`
SHA-256 `7e357542a3f7a3a67f6fac06c299e6bdc23529f0b9a16d9e7639079e56c039d9`.
All 73 payload files and the registered manifest match the earlier
`nfs2se-current-first-driving-runtime-fix-20261211T3692` pins; the requested
`20261212T3692` directory does not exist. No missing files, fetch, alternate
media, candidate mutation or retail-recovery substitution was needed.
The recorded public source ZIP SHA-256 is
`614875b33de12565fa395bc05070c0bb83b5905acf4eb8b39f7bed060d0b4d2e`;
its archive was not available/revalidated in this task. Matching extracted
payloads do not establish native installer acceptance.

The run used the registered environment `THRASH_DRIVER=1`, fresh temporary
browser storage and the ordinary browser launch API. Audio, threads, clock,
CPU and optimization settings were unchanged. There was no snapshot, imported
save, global optimization disable, or generated configuration written back to
the fixture. The demo entered its opening camera directly; no Race/Go menus
were visible or clicked. A settled rear player view had race clock `0:02.53`,
position 8/8 and HUD 0. Post-start qualification follows the advancing race
clock and opponents departing; the actual countdown/GO frame was not captured.
Two subsequent neutral views show `0:05.95` and `0:08.48`, both at 0, with
identical near-road pixels and the player car stationary while opponents
move away. This distinguishes the neutral player view from autonomous rivals
and the opening camera.

The sole trusted DOM ArrowUp down/up pair reached the actual guest input trace
as `WM_KEYDOWN`/`WM_KEYUP`, VK `0x26`. After release and a further 400 ms wait,
the physical-key enumeration was empty and the input queue drained. The
released/persistent screenshots show `0:13.34`/`0:13.53` and still HUD 0.
Near-road pixels change after the pulse, including after release; that may
include a response below the displayed speed unit or camera settling. It is
not sufficient to claim increased MPH. There is no selected screenshot at
the exact pre-pulse instant, no held-state sample inside the pulse, and no
receipt of the game's keyboard polling result. The collected `asyncDown`
array is not used as evidence: its collector applied `Array.from` to a host
object. Physical-state enumeration and the consumed guest UP are separate
release evidence. No closed endpoint was queried again.

Actual loading and input-delivery traces do not establish a generic emulator
fault. Focused production controls pass for ArrowUp scan/extended/release
message identity, owning-Worker message transport, public GetKeyState/
GetKeyboardState/GetAsyncKeyState queue ordering, and immediate DirectInput
physical state through direct and RPC paths. These controls do not establish
what this game sampled during the pulse. No causal production RED/GREEN was
found, so no speculative code or regression test was committed.

The controller derives from the proven PocketConsole4380 browser driver.
Before the original, its actual adapter passed benign-404/loading/running,
genuine launch/PE/Worker/page/crash/close, deadline, cancellation, collector
failure and duplicate-collector controls. An authored real-Chrome page proved
trusted balanced key delivery, release on cancellation, capture and actual
Worker-exception propagation. The init observer preserved receiver, arguments
and return value. The production 29 launch-progress controls and LoadPE caller
gate also pass. One initially mistyped focused-test filename was missing;
the correct existing test was then run. This notes-only task did not run a
new full build.

Actual renderer: WebGL was requested, but the render Worker explicitly logged
an OffscreenCanvas context failure and selected the **native software
executor**. Software counters confirm native draws. Chrome system information
reports ANGLE/Mesa llvmpipe; no hardware-GPU, FPS, performance or audio-quality
claim is made.

The tested WASM SHA-256 is
`f959b398f85cdaa01fe5ce84bb5bf5b288838846bcb98c40608b5c8d5714ccc5`
(2,797,924 bytes). Preflight pinned 158 compiler inputs and 295 HTTP bodies;
all overlapping pins match the 143 successful actual server response bodies.
The source base is `244688dd684f7f759fc445c3fb442a9fd644f8d7`, with the
concurrent SetFileTime4384 filesystem-setter diff retained verbatim in
`compiler-diff.patch`. That foreign change was neither edited nor adopted by
this task. Source responses, original-media responses and the executed module
are pinned separately; a successful dynamic HTTP response is not proof of
guest consumption.

Browser exit 0 has both stdout/stderr EOFs. The native supervisor and outer
launcher also exited 0 without incoming cancellation or tracked leaks. Normal
stop reports guest memory released, no pinned memory and zero voices. Nested
guest/render retirement ACK details remain unknown; the final memory-release
receipt does not replace them. The collector reports no write error, but
complete event coverage is not independently proven. Both original and
authored native scopes closed and their recorded process IDs were absent.
Temporary profile/server and slot 2 were released. No Boat box was created:
box ID, state, expiry, creation/deletion time and stop receipt are all null.
Publication CI status is recorded separately as unverified, never inferred
from these local checks. This attempt does not alter the earlier CLI result
or resolve the separate NFS3 outer-143 investigation.

The [follow-up consumer investigation](nfs2se-browser-throttle-consumer-20261212.md)
identifies the shipped Up binding and a WM scan-code-maintained key-state
path. Authored Worker controls pass on numeric CLI and trusted DOM routes,
including a control showing both callbacks can precede a zero held-state
sample. The original race's table-read timing remains unobserved; no new
original run or production fix was made.

## Update 2026-12-15: the car drives on the live site

A headless Chrome run of `https://berrry.wine/?app=nfs2se_glide_demo` waited at
HUD 0 until `0:44.82`, then held ArrowUp: 63 mph in gear 3 at `0:55.03`, and
still 64 at `1:10.14`. The release included `db32b6ae2` (process-wide
`WH_KEYBOARD` hooks). The run did not test whether that commit is what changed
the result. Evidence: `scratch/runs/20261215-site-search-titles/`.
