# Default-off selected USER diagnostic overhead (5552)

No optimization was made. This bounded investigation captured matching x86-64
native code from V8 TurboFan and SpiderMonkey Ion, but the remote execution
scope failed before qualifying the planned repeated CPU measurements and
profiles. There is no measured diagnostic-cost or performance-gain conclusion.
All workloads are authored guest x86 inside the Windows emulator; none capture
physical input or intercept a real system. Authored results are not game results.

The [5508 implementation](native-user-selected-message-mode-5508-20261214.md)
uses `nsm_ret` for the callback-leave hook. Threaded `th_ret`, `th_ret_imm`,
cached/folded returns and the uop RETX/service seams add `nsm_depth` to the
existing pending/Dispatch observer conditions. `pending_pop` invokes `nsm_ret`
only with nonzero depth. Consequently ordinary inactive guest returns do not
unconditionally call the selected diagnostic helper. Its additional mutable
global check must be assessed in the actual caller, rather than priced as a
presumed function call. Public retrieval and callback entry have their separate
`nsm_active` guards.

The exact snapshot twin was
`3556e1cdb5e59d128a3ea078d13c90a8c5dc0fe058cfd37db2d2b0a1addf02e9`, derived
from built module
`c9a82e42ad1e74968ea4bd356b1f4ebcae1de9d5531e751f666806b757d95958`.
The module matched its compiler facts artifact hash; the three hot source files
matched the facts' input hashes. Function indices were pinned before the shared
build changed, and the snapshot wrapper appends without moving existing indices.
This is a pinned shared-tree artifact, not a clean-module assertion.

Current jsvu installed V8 16.1.152 and SpiderMonkey 163.0b3 (shell reports
JavaScript-C163.0). Both captures use the measured module and the forced tiers
used by the replay commands. In `nsm_enter`, TurboFan emits the active-state
loads/test and an early return without an intervening call. Ion retains a call
before testing the result and returning. Both `pending_pop` captures have a
depth test guarding the selected return call and the combined pending-observer
test. Captures also cover threaded RET/RET-immediate, `uop_run`, `uop_fast`,
`uop_cold_op`, retrieval, selected return and DispatchMessage entry. Static code
does not quantify their dynamic CPU cost, and these observations do not justify
a portable optimization by themselves.

No compatible authored replay was identified in the existing inventory search;
game and parked-route captures were excluded. Preparation instead made three
10-million-iteration authored profiles: three CALL/RET pairs per iteration,
nested CALLs with a public GetLastError return, and mixed integer work. Each
completed with the exact loop count, zero remaining iterations, expected guest
result, EIP/yield zero, exact ESP cleanup and inactive diagnostic status. WARP
records export/import crossings and the full final memory hash. Corresponding
WASNAP containers retain module-only memory/globals, not a CLI host-session
snapshot or a claim of CLI restore compatibility. These profiles exercise return
checks; they are not a dynamic coverage claim for USER retrieval or callback
entry. An initial GetTickCount corpus encountered the emulator's polling yield
14 and failed qualification; that process exited and was not a benchmark input.

The complete identical-module null-A/null-B plan was queued before box creation:
three profiles, both engines, seven repetitions per arm, 84 engine processes,
wait4 whole-process user+system CPU including compilation, restore and checking.
One fresh AMD EPYC box with four cores was used. The existing Boat client was
invoked with its repository .env fallback disabled so the key was read only from
the owner's configured key file. Full pagination found zero running benchmark
boxes before creation. Only the permitted module, WARP/WASNAP inputs and replay
helpers were transferred; native capture and CPU-counter mechanics were taken
from the existing local tools and pinned in the queue manifest.

The command API reported timeout/SIGTERM/143 after 30 seconds despite the
existing client's requested 620000 ms. Evidence recovery found the timeout
wrapper and driver still running as orphans. Primary runtime closure is therefore
UNKNOWN; no retry, timeout extension, alternative measurement run or optimization
variant followed. The immutable recovery archive contained both native captures
and 16 successful, strict full-hash replay rows, with only one or two observations
per profile/engine/arm. That is insufficient for the planned medians/null spread.
No CPU profiles or completed batch receipt were present. Raw rows remain
diagnostic observations and are excluded from performance acceptance. Work done
by the surviving driver after the recovery archive was taken is unqualified.

The partial archive's SHA-256 was verified locally before stop. Owned box
`bx_t5x3wp6p`, name `wine-bench-traceoff-202612140252`, was created at
2026-12-14T02:50:24.976Z with TTL 3600 and initial expiry
2026-12-14T03:50:24.993Z. Stop was requested at 02:54:18.954Z and verified
**archived** at 02:54:22.636Z, receipt `stop_e36e3ec70a546a26` completed,
forced=false. It was not deleted; no deletion was attempted. The independent
finite watchdog subsequently verified the archived state and exited. This box
closure does not retroactively prove the failed command's process custody.

The maintained 5536 extracted default diagnostic test passes all 70 cases;
selected observer contract checks pass, including 20,000 omitted polls,
unsupported configuration rejection, overflow and late-publication fences.
No production code changed. Armed Worker/mode-102, full build and broader
Dispatch gates were not rerun as optimization qualification because there is no
candidate. Foreign active 5544/5548 work, automatic freezes, retired ownership
and publication blockers were preserved.

Evidence is `scratch/runs/selected-user-trace-off-overhead-20261214T5552/`:
source/module/corpus/native pins, preparation failures and process receipts,
queued commands, partial CPU rows, transport verification, stop receipt and
`result.json` written last. Recovery recipes live in its JavaScript helpers;
Git remains the source archive. Publication outcome is recorded in that result.
