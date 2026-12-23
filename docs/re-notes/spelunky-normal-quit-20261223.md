# Spelunky Classic: fresh tutorial and original Quit

**Normal guest Quit is proved on published main `56477d96a`.** A fresh
tutorial run reached the original 4-heart HUD, moved, jumped and produced
advancing nonzero mixed audio. Escape opened the original pause screen:
`ESC-RETURN  F1-DIE  F10-QUIT`. F10 reached **ExitProcess(0)** and returned
to the emulated desktop. No separate confirmation appeared.

The entire owned process scope subsequently closed, with all 31 recorded
PIDs absent, all four leases free, both queue pipes at EOF with gzip/fsync
complete, Chrome's actual wait returning 0 with both EOFs, and the private
workspace removed. **The final controller completion failed:** the caller
sent browser cleanup as an ordinary `action:quit` command instead of calling
the queue client's `finish()`. This produced `stderr EOF before normal quit;
completion UNKNOWN`, native exit 1 and client exit 1. That failure occurred
after the independently retained guest-exit and retirement receipts. It is
not a clean driver pass and does not invalidate the earlier original Quit.
The failed caller is frozen; no endpoint was retried and no second scope ran.

Evidence: `scratch/runs/P1-spelunky-normal-quit-20261223/`.
[Closed route and future caller guidance](../perf/recipes/spelunky_classic/normal-quit-20261223/README.md).
This exercises Windows 98 emulator guest input and read-only compatibility;
it does not capture real-user input.

## Fresh route and outcome

| Selected capture | Reviewed observation |
|---|---|
| `08-tutorial-entry.png` | Tutorial cave, player, 4 hearts, 0 bombs, 2 ropes, $0 |
| `09-tutorial-movement.png` | Right moves the player from the entry ledge, approximately (233,302), to the lower floor at (365,397); welcome sign text remains visible |
| `10-tutorial-jump.png` | Z lifts the player to approximately (365,350), above the floor |
| `11-escape-menu.png` | Original pause overlay identifies F10 as Quit |
| `12-quit-confirmation.png` | Despite this anticipatory filename, the actual image is the desktop **after guest exit**, not a confirmation dialog |

Entry audio time is 86.831020408 seconds, with master RMS 0.0997882; after the
jump it is 100.136054422 seconds, with RMS 0.0683499. The retained JSON records
the exact samples, 44,100 Hz running context and playing stereo AudioWorklet
voice. This proves progressing mixed output, not physical speaker quality.

The finite keyboard helper supported Escape but did not enumerate F10. The
existing generic queue evaluation sent a normal F10 down/up pair through
the published window keyboard handlers (`KeyboardEvent`, VK 121), with a
120 ms hold. No input guard, binding, game state or clock was changed. The
original host input log records both `WM_KEYDOWN` and `WM_KEYUP`, wParam
`0x79`, followed by the guest's `ExitProcess` code 0 at
2026-12-23 01:33:35.728 UTC. The 27 durable completed exchanges retain the
exact commands and responses; the final cleanup request is separate and its
client completion is UNKNOWN.

Before browser close, the retained guest object reports process/main-thread
exit code 0, `running:false`, `stopped:true`, guest runtime and renderer
retired, memory released, no forced retirement, no memory pin and no yield
failure. `responses/025.json`, `026.json` and `027.json` retain these states;
`browser-events.jsonl` retains the actual guest exit. Browser close was only
subsequent owned cleanup.

## Published inputs and bounds

Main was pulled first. Tested commit:
`56477d96a4e46cc26eafad154d0bbbadc696e94b`. The source configuration pins
7,758 published runtime/compiler entries. Actual canonical compiler input
equivalence passed: 188 reads, 176 unique paths, 165 WAT facts and the
compiler inventory. Canonical 2,950,067-byte Wasm SHA-256
`2d63a97ac8e12a138dea741a934e680a7a5ffd9d77a485bfcbfaf2efcd5b1628`
was used **by reference** from the earlier retained Diablo compile; the
browser's actual compile returned that hash. Shared build and held14 WIP
were untouched. Their exact binary diff remained unchanged.

Node 24.18.1, Chrome, native signal receiver, 18-file published helper closure
and all 82 original/shared-media pins were reauthenticated. The narrow
17-response handler preflight passed; no broad source/HTTP sweep was repeated.
The offline audit verified all 483 actual served responses, including four
WAB1 bundles. Normal main/spawned Workers, audio, guest clocks and registry
policy ran; page/main/spawned read-only policy observations all returned
strikeRegime 64.

Admission at 01:30:23.371 UTC had 7,525,801,984 free disk bytes,
4,394,475,520 available RAM bytes and all four actual FLOCK leases.
The normal 1,800-second original, 15-second startup and 1,900-second outer
bounds were preserved. A real bind/connect/close preflight exercised an
85-byte Unix socket under a private mode-0700 disk-backed short TMPDIR on
the same device/filesystem as `/home`.

The real output guard imported published
`tools/allocated-output.cjs:allocatedOutputBytes` and counted **both** evidence
and external workspace from before child startup, with root type/device/inode
checks, an actual 64 MiB = 67,108,864-byte combined cap and exact
6,000,000,000-byte free-space floor every 250 ms. Missing roots and unexpected
I/O errors remain fatal. Sampling stopped after the actual native join and
before removing its roots. There was no resource trigger: minimum free disk
7,428,395,008 bytes, maximum allocated output 14,569,472 bytes and maximum
descendant RSS 2,847,571,968 bytes. No authored deadline expired and the
incoming signal receiver recorded zero signals.

## Closure and remaining work

Native tool 86447 and persistent client 10930 actually joined with exit 1;
native `leaked:false`. The ordinary browser cleanup itself completed with
Browser.close ACK, no close signals, actual Chrome exit 0 and both EOFs.
Both controller streams reached EOF, finished gzip and fsynced. The receiver
was disposed/fsynced. All 31 known PIDs were absent and all four locks free
before positive runtime release to ROOT/current Cave at 01:35:01 UTC
(the immediately following board correction fixes a templated count of 30).
The maintained workspace cleanup and private-base removal completed.

The previous tutorial's parent TERM/upstream trigger remains **UNKNOWN** and
its failed scope stays closed. Its 18.964249 steps/s remains descriptive,
not full speed. This run adds no sustained cadence measurement, busy-scene
30-step/s acceptance or full perf-suite entry. Those release requirements
remain open. CPU7992, CopyRecord and software COPY stay closed; laptop work,
held14, old callers and the rejected Cave temporary cleanup were untouched.
No maintained code change, new FULL, worker spawn, benchmark box, deployment,
manual disk recovery or recording chase occurred. Box ID/state/expiry/stop
receipt are all null. `result.json` is written last.
