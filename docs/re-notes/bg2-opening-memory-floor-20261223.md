# BG II opening load: memory-floor interruption, 2026-12-23

Two fresh original browser runs reached manual character creation and Accept,
then were interrupted during opening-area loading by the owner's fleet memory
rule. Neither establishes quest progress, advancing game audio or normal Quit.
This is a resource-admission blocker, not a demonstrated emulator regression,
leak, full-window timeout or performance result.

| Arrangement | Guard observation | Action |
| --- | --- | --- |
| BGII worker245205 plus LIGHT CivII preparer277795 | 12:15:47 UTC; 2,425,290,752 B available | Both model launchers received SIGTERM |
| Sole BGII worker284527, no second preparer | 12:27:57 UTC; 2,352,275,456 B available | Sole model launcher received SIGTERM |

The threshold remains 2,500,000,000 B. Registered six Workers, 512 MiB guest
memory, rendering, clocks, original media and other defaults were unchanged.
Running one model did not provide enough headroom in the second attempt.
These observations do not identify which consumer caused the memory peak.
No further identical original is admitted without a demonstrated remedy.

Evidence: scratch/runs/P1-bg2-current-dungeon-progress-20261223/ and
scratch/runs/P1-bg2-single-worker-dungeon-20261223/. Exact identity/signal
observations: scratch/runs/coordinator-fleet-memory-20261223-1215/events.jsonl.
The old guard retired normally after the new guard became ready; renewal did
not change thresholds. These were actual below-floor samples.

After model cancellation each native owner caught SIGHUP, its direct stage
joined with SIGKILL, and its client joined with code1. Chrome separately joined
with code0 and both output EOFs. Native receipts report no tracked leaks.
Independent coordinator checks prove recorded PIDs and process groups absent
and owned temporary workspaces removed. The first combined closure checks29
PIDs/two groups; the sole-worker closure checks25 PIDs/two groups. Physical
retirement does not replace missing completion evidence: outer tool joins are
unavailable, queue reports are absent and controller gzip streams are incomplete.
They are preserved, not repaired or counted as successful.

Closure records: scratch/runs/coordinator-bg2-civ2-memory-stop-20261223/closure.json
and scratch/runs/coordinator-bg2-single-memory-stop-20261223/closure.json.
The earlier no-Chrome/no-PE stdin setup failure is a separate closed scope.
No failed endpoint, session, character or input acknowledgment is reused.

Remaining work needs a concrete memory-footprint diagnosis/remedy while keeping
the registered workload and owner guards. Any production fix still requires
focused regression tests, the normal locked full build, publication and its
affected original. No such fix, new build, perf entry, benchmark box or deployment
was produced by this coordinator finding. The next ready P1 game can proceed.
