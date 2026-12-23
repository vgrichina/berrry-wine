# Spelunky Classic: fresh tutorial play, cancelled before Quit

**Partial gameplay success; normal guest Quit remains unproved.** One fresh
ordinary browser scope reached the original tutorial cave and HUD on published
main. Reviewed captures demonstrate movement, Z jump, X whip and reading the
tutorial sign. The normal master audio mix was nonzero and its clock advanced.
An incoming SIGTERM ended the scope before the Quit route. No second original
was started, and no stopped endpoint was contacted.

Evidence: `scratch/runs/P1-spelunky-current-capacity-route-20261223/`.
[Closed recipe and remaining requirements](../perf/recipes/spelunky_classic/current-capacity-route-20261223/README.md).
Guest input and read-only inspection implement and exercise Windows 98 emulator
compatibility; they do not capture real-user input.

## Current inputs and bounded admission

Main was pulled first. The tested published commit is
`4059b053572783834528662403d10505bcfb9aa8`. All 7,756 runtime/compiler source
entries were authenticated. The actual successful compiler's 188 reads,
176 unique paths, 165 WAT facts and relevant compiler inventory remain
equivalent to canonical module SHA-256
`2d63a97ac8e12a138dea741a934e680a7a5ffd9d77a485bfcbfaf2efcd5b1628`.
That 2,950,067-byte module was used **by reference** at
`scratch/runs/P1-diablo-published-queue-gameplay-20261222/current.wasm`;
the browser's actual compile returned the same hash. Shared build and the 14
held worktree files were untouched; their exact binary diff remained unchanged.

Actual Node 24.18.1, Chrome executable, signal receiver, 17-file published
helper closure and 82 original/shared-media pins were authenticated. Current
source/API/shared-media pin contracts were used. A narrow maintained-handler
HTTP check served the required `src/api_table.json` as exact JSON: 804,231
bytes, 5,094 entries, SHA-256
`122d053313cf7f9364082862dd477a919ffadbf62253832469960d0466b444b8`.
Only 17 preflight HTTP responses were requested; the unchanged 1,598-path
sweep was not repeated. Deployment-only `build-info.js` and absent optional
original DLL/system-data paths stayed recorded as absent, without substitutes.
The original's 238 responses, including four WAB1 bundles, were hash-verified
again offline after closure.

A real Unix socket bound, connected and closed at an 85-byte UTF-8 pathname
inside a private mode-0700 disk-backed `/tmp/sc23-*` workspace on `/home`'s
device and filesystem. The actual runtime workspace used the same short path
shape. No `/dev/shm` scratch was used. External allocation and hardlink
deduplication were exercised before the original.

Admission at 01:13:03.174 UTC recorded 8,330,661,888 free disk bytes and
4,463,337,472 available RAM bytes, all four actual FLOCK leases and a live
watchdog. No other original was observed in the admission fleet. The prior
Classic and Cave closure receipts and PID absence were checked read-only.
The **64 MiB = 67,108,864-byte combined evidence plus external-workspace cap**
was active before child startup, along with the exact 6,000,000,000-byte disk
floor sampled every 250 ms, RAM checks and descendant RSS limit. Ordinary
1,800-second original, 15-second browser startup, 40-second cleanup and
1,900-second outer bounds were retained. No timing or renderer substitution,
debug mode, browser-snapshot prerequisite, perf recording or GPU tuning was
introduced. Normal main/spawned Workers, audio, clock and registry policy ran.
Read-only getters returned strikeRegime 64 in the page, main guest Worker and
the spawned Worker present at that observation.

## Reviewed original progress

The route used Enter through the intro, Left/Right to align with START, and
Up to enter the tutorial. The exact serialized commands and 29 completed
zero-based queue exchanges are retained.

| Capture | Observed consequence |
|---|---|
| `09-tutorial-entry.png` | Original cave, player and HUD: 4 hearts, 0 bombs, 2 ropes, $0 |
| `10-tutorial-sign.png` | Up displays “WELCOME TO THE TUTORIAL CAVE!” and the first-time-player message |
| `11-cave-movement.png` | Right moves the player from the entry ledge to the lower floor, approximately (418,397) |
| `12-cave-jump.png` | Z lifts the player to approximately (418,352), visibly above the floor |
| `13-cave-whip.png` | X produces the visible curled whip behind the player |

The last three captures bracket advancing, running 44,100 Hz audio and
nonzero master-mix RMS. Movement after-state audio time is 116.227482993 s;
whip after-state is 131.041814059 s, RMS 0.0600922409. The final state contains
both a playing stereo AudioWorklet voice with progressing counters and a
playing mono voice. This proves progressing mixed output, not physical speaker
quality or a retained audio recording.

The retained existing GM STEP counter supplies a descriptive tutorial window:
page time 169132.394999981 to 218646.615000010 ms, count 2079 to 3018:
**939 completed GM steps / 49.514220 s = 18.964249 steps/s**. The interval
includes ordinary input and idle time. It is below the 30-step/s target and
does not qualify a busy scene, sustained full speed or a quiet CPU benchmark.
Presents and browser/video frame rates are not substituted for game steps.

## Cancellation and complete owned closure

At 01:17:20.212682361 UTC, Linux SA_SIGINFO observed signal 15 from UID 1000,
PID **3695811**, to receiver **3695816**, start token **181442137**. The sender
matches the receiver's observed immediate parent. **The upstream trigger is
UNKNOWN.** This is not the predecessor's self-signalled disk stop: the caller
and independent native disk guards both record no trigger; their minima are
7,971,799,040 and 7,953,469,440 bytes. Combined output peaked at 14,241,792
bytes and descendant RSS at 2,796,773,376 bytes. No authored deadline expired.
No historical cancellation cause or emulator defect is inferred.

Native tool 44364 joined with exit 1, signal null and `leaked:false`. The single
persistent client, tool 78678, joined with exit 1 after the next batch was
refused by the closed queue before dispatch. None of that proposed batch was
completed; its planned later gameplay/counter requests supply no evidence.
An initial no-TTY client had exited 0 before sending or claiming a queue;
only the later persistent client actually claimed and used it.

Chrome's own child wait reports code 0, signal null, and both EOFs. The failed
scope refused stale close-request traffic; `closeRequest: UNKNOWN` and the
close helper's terminal `normal:true` do **not** mean normal guest Quit.
The controller's stdout/stderr EOF, gzip finish and fsync receipts pass, and
the receiver was disposed and fsynced with one signal record. Offline closure
verified all 26 known PIDs absent, all four locks free, and maintained
native-owned removal of the workspace and private base. Positive whole-scope
runtime release to ROOT/current fresh Cave was posted at 01:18:39 UTC.

Normal guest Quit, busy-scene 30 completed steps/s and the complete perf-suite
entry remain open. Full-state/active-state coverage, actual restoring-process
preSTEP and independent END, globals/hosts/crossings/input, both exact native
engines and projection requirements remain unchanged. CPU7992, CopyRecord fold
and software COPY stay closed; laptop GPU/Diablo II/Braid work, held14, old
scopes and the rejected Cave temporary cleanup were untouched. No code change,
new FULL, deployment, worker spawn, benchmark box or manual disk recovery.

`result.json` is written last after notes publication and evidence validation.
Box ID, state, expiry and stop receipt are all null.
