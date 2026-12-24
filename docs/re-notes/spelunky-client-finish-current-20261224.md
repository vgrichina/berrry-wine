# Spelunky Classic: fresh guest Quit and full client finish

**PASS on published main `4aba6a31fe22f4f4c74f3228a5e9fc87508de9ef`: fresh
tutorial movement, jump, advancing nonzero mixed audio, original guest
ExitProcess(0), retirement and successful whole-client completion.** The new
caller used `await client.finish()` only after retaining the guest's exit,
runtime/render retirement and memory-release receipts. Native, controller,
client and Chrome all exited 0. No ordinary `action:quit` was submitted by
the client. The maintained driver issued its own cleanup Quit after finish.

Evidence: `scratch/runs/P1-spelunky-client-finish-current-20261224/`.
Read `result.json`, `gameplay-observations.json`, `closed-scope.json` and
`RECOVERY.md`. The [previous caller failure](spelunky-normal-quit-20261223.md)
and its closed endpoints remain unchanged. Guest input and read-only state
inspection here serve Windows 98 emulator compatibility, never real-user capture.

## Observed original

I personally inspected the current captures before gestures. Enter advanced
the original intro; Left/Right aligned the player with START, and Up entered
the fresh tutorial. No save, snapshot, capsule, cheat, installer, media write
or private guest-state write was used.

| Capture | Observation |
|---|---|
| `10-tutorial-entry.png` | Player approximately (233,302); 4 hearts, 0 bombs, 2 ropes, $0 |
| `11-tutorial-movement.png` | Right moves to approximately (287,302); original welcome text appears |
| `12-tutorial-lower-floor.png` | Further Right and gravity reach approximately (447,397); PRESS Z TO JUMP |
| `13-tutorial-jump.png` | Z visibly lifts the player: head approximately y367 versus grounded y379; feet above floor y422 |
| `14-escape-menu.png` | Original PAUSED overlay: ESC-RETURN / F1-DIE / F10-QUIT; SAVES: 0 |
| `15-after-guest-quit.png` | Emulated desktop after guest exit; no confirmation dialog |

The selected entry and jump observations have running 44,100-Hz audio contexts,
times 108.425578231 and 169.540498866 seconds, master RMS 0.0378696561 and
0.0618918484, and an active stereo 16-bit AudioWorklet voice. These establish
advancing nonzero original mixed output; physical speaker quality is UNKNOWN.

F10 used a balanced normal browser key pair (VK121), held 120ms. The original
host logged `[ExitProcess] code: 0` at 2026-12-24T13:57:18.526Z. Response042
retains process exit0, stopped/nonrunning state, runtime/render retirement,
released memory, absent guest Worker, no forced retirement, no pin, no yield
failure and no retirement errors. Browser cleanup followed these receipts.

## Caller and published-input qualification

Main was pulled first. Eight final caller files passed Node24.18.1 syntax
and wiring checks with NODE_OPTIONS unset before the launcher. A finite
host-only maintained queue test passed archive-off/on cases: premature
ordinary Quit rejection, normal finish, child exit0, both EOFs, gzip and fsync.
A private mode0700 disk-backed short TMP completed actual Unix-socket
bind/connect/close at 85 UTF-8 bytes, below107.

Canonical 2,950,067-byte Wasm SHA256
`2d63a97ac8e12a138dea741a934e680a7a5ffd9d77a485bfcbfaf2efcd5b1628`
was used by reference from the retained Diablo compile. The browser's actual
compile matched. All188 retained actual compiler reads/176distinct inputs,
165 WAT input hashes and the complete published compiler inventory match
current main. The old top-level facts sidecar/ledger paths are absent; the
retained Pharaoh equivalence receipt contains the complete actual read ledger
and successful compile receipt. No sidecar was reconstructed. Actual module
inspection records326 imports/2605 exports. All7785 runtime source pins and
the selected18-file published helper closure were qualified.

All76 parent app-media pins plus6 available shared files were rehashed;
the74 external-manifest members include supersound.dll. Required declared
and shared DLLs resolve to supersound.dll, msvcrt.dll and oleaut32.dll. Missing
optional original OLE32/COMCTL32/SHELL32 files retain the published browser's
system-handler fallback, explicitly recorded rather than replaced. All483
actual served responses, including4 WAB1 bundles, passed offline hash checks.
Unpinned optional/deck probes received404; the audit retains their names and
does not claim those unavailable originals were served.
Normal Workers/audio/clocks remained unchanged; page, main and spawned
instance policy reads returned strikeRegime64. Dirty physical module,
untracked static-pins helper and all17 tracked foreign changes were excluded
and preserved byte-for-byte, including their exact binary diff.

Authored host-only preparation errors were corrected before the original:
asymmetric Markdown inventory filtering, an unused missing pngjs archive
reference, a CommonJS identifier collision, and overly strict treatment of
optional system originals. `preparation-corrections.json` records them.
No maintained code change or new FULL build is claimed; this publishes a
repository report and retains the fresh corrected scratch caller.

## Closure and bounds

ROOT registration13:44:30.954Z, guardian1913876/start194588982/actualROOT81748,
and whole-assignment deadline14:29:30.954Z were checked at admission.
ROOT subsequently disclosed that guardian received SIGTERM at13:54:05 from
sender1646881, cause UNKNOWN, and stopped13:54:05.604Z. Uninterrupted ROOT
coverage is therefore not established. ROOT's replacement guardian
1940068/start194711869/actualROOT94099 started14:04:39.638Z, after the original
had closed; it cannot repair that gap. `root-coverage.json` retains the exact
observed receipts. No original restart occurred. Admission retained
the1800s original/15s startup/1900s outer bounds, exact6,000,000,000-byte disk
and2,500,000,000-byte available-RAM floors, and actual physical runtime leases.
Published `allocatedOutputBytes` counted both evidence and external workspace,
with device/inode/type/owner root checks, every250ms, under64MiB combined.
Maximum allocated output was15,560,704B; maximum descendant RSS2,689,253,376B.
Native disk guards sampled a minimum7,855,984,640B. No guard/deadline/signal
trigger occurred in the worker's original scope; its incoming receiver retained
zero signals. The separate ROOT guardian signal is disclosed above.

All42 completed exchanges are durably archived. Finish is queue ID42;
it has no success reply by design. Joined `queue/report.json` instead proves
pass/quitAcknowledged, controller exit0, both true EOFs and gzip/fsync.
Client tool9510 and launcher tool75960 actually joined0; both native layers
joined0 without leaks. Chrome Browser.close ACK, no close signals, actual
wait0 and both EOFs are retained. All63 recorded runtime/client PIDs and
three recorded process groups are absent; all five leases are free.
Sampling stopped after actual joins and before workspace/base removal.

The earlier board watcher tool56601 joined143; its PID and sender were not
recorded and remain UNKNOWN. It was outside the successful runtime scope.
The separately identified publication watcher is closed before final release.
Both ROOT guardians remain ROOT-owned and untouched by this worker. No Boat box was created:
box ID/state/expiry/stop receipt are null. Result metadata is written last.

This closes the assigned guest-Quit → whole-client-finish prerequisite.
Sustained busy-scene30-step/s/full-speed and perf-suite release requirements
remain open. GPU speed remains laptop-owned; CPU7992, CopyRecord, software
COPY, held14 and LF2 WIP remain closed or foreign as assigned.
