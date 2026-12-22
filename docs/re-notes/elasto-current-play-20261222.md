# Public Elasto Shareware current play, 2026-12-22

Fresh public Shareware 1.11a (`elasto_mania_sw`) reaches live Warm Up,
accepts riding input and produces nonzero original PCM on published current
main. **The live disk guard terminates this run before normal Quit.** No
gameplay snapshot, full capture or accepted fixed-work entry is earned here;
P1 release remains open. Registered 1.0 and Elasto 2 supply no evidence.

Evidence: `scratch/runs/P1-elasto-current-play-20261222/`. The prior
[Shareware route](elasto-shareware-gameplay-seed-20261221.md) supplied route
knowledge only. No historical snapshot was loaded. This is original Win98
guest input and read-only emulator compatibility observation, with no real
input capture, private gameplay calls, guest writes, patches or teleports.

## Source and original media

Tested source is published main
`af84939a3f48796089af8dc4ee290d411ff25695`, equal to fetched `origin/main`
before startup. Node 24.18.1 uses the existing published
`tools/h3-scoped-git-source.cjs` reader, with no candidate helper, registry or
runtime overlay. All 369 maintained runtime-manifest files match the Git and
locked-dependency inventory; actual reads are audited. The pngjs 7.0.0 archive
passes the current lockfile's SHA-512 integrity before supplying its members.

All 188 actual reads of the successful published `09d4273660` compiler,
covering 176 unique files, match current main by Git object ID, size and
SHA-256. The retained canonical module is 2,947,228 bytes, SHA-256
`e7a40f19847154d498d3b90bb15c37b0453c61db1bb173af18b67561d9a90400`.
Its recovery path and successful original compile receipt are recorded in
`compiler-compatibility.json`. It is used directly, without copying or
recompiling it. The shared dirty build and held WAT edits are excluded.
The older c543/53ea module is not current authority.

All twelve original payloads match pinned sizes and hashes before startup.
`Elma.exe` is SHA-256
`6781a4e1af27760086ae3e5b1e8e689824694483c715b51b3e5335c905d44737`.
Recovery remains `node tools/fetch-candidate-corpus.js --id=elasto-mania-sw`;
no fetch or original-media modification was needed.

## Actual live riding and original sound

The retained `base-args.json` and `input.txt` specify the ordinary title →
name `box` → Play → Warm Up route. Space is pressed at 1085 and released at
1100; Up is pressed at 1110 and released at 1140. Actual dequeue/dispatch
receipts include the throttle release consumed at batch 1140. There are no
further gameplay inputs through 1340. This is brief throttle followed by
coasting near the starting tree, not level completion.

Personally reviewed complete 640×480 images show live riding throughout:

| Image | Visual timer | Observed consequence |
| --- | --- | --- |
| `01-live-warmup-1140.png` | 12.57 | Rider near starting tree, front wheel raised |
| `02-live-warmup-1240.png` | 15.90 | Changed rider/wheel pose and camera, tree shifted left |
| `03-live-warmup-1340.png` | 19.24 | Rider settled by tree, camera returned |

These are not title, menu or failure images. The timer advances 6.67 seconds;
no performance rate is inferred from batch count or shared-host elapsed time.
Original physics, quality, clock and options remain unchanged: batch clock,
16 ms per batch, budget 200,000, entropy seed 42, original sound enabled,
`--live-present`, emulator presentCap 60. That cap is emulator policy, not a
native cap or physical FPS.

Supported frozen control `record on`/`record off` surrounds batches
1140..1340. It finalizes `riding-audio.mp4`: 200 samples, 200 audio chunks,
147,006 PCM bytes, peak 0.1668934226. The tap handles the original guest
audio backends; a raw WinMM-only sink is not used as sound authority.
Independent ffprobe/ffmpeg inspection finds H.264 640×480 and stereo AAC
44,100 Hz with nonzero decoded audio (overall peak −15.665826 dB,
RMS −35.444569 dB). This proves generated recorded sound, not physical
speakers, listening quality or synchronization. The artificial recorder
cadence is 62.5 samples/s and its video duration is 3.2 seconds; neither is
native game FPS or physical FPS.

## Resource failure and closure

H3's terminal release at 06:11:22Z preceded admission. A nonblocking lease
held all three emulator locks. The fail-closed JavaScript branch checks free
space and RAM before spawning: at 06:12:12Z free space is 8,205,365,248 bytes
and available RAM 5,090,746,368 bytes. The ordinary-only plan reserves
67,108,864 bytes above the unchanged 8,000,000,000-byte floor. It covers
source/evidence, bounded logs, selected PNGs, streaming-video mux/PCM and
temporary margin; no fullcaps, WARP or PNG series is created. The retained
run occupies approximately 3.2 MB at failure. This was an Elasto phase plan,
not another game's boot/snapshot allowance.

At **06:13:25.622Z**, the live native guard observes **7,995,400,192 bytes**
free, 4,599,808 bytes below the owner floor, and terminates the scope. The
native receipt records disk-guard cause, SIGTERM and `leaked:false`. The
controller's later attempted Quit command encounters an already terminal
session and receives no runtime acknowledgement. No post-failure guest
endpoint is contacted. The scope is closed permanently.

Subsequent free space returns above 8.20 GB; the cause of the transient
global decrease is unknown. That observation does not reopen admission or
authorize another original run. No manual recovery, RAM/remote-disk storage,
floor waiver or unchanged retry is performed. The 900-second runtime and
930-second cleanup deadlines, Node heap caps and process-tree memory guard
remain in force. Only disk-backed task-owned temporary storage is used.

Normal Quit was **not reached**: no Quit/Yes image, guest exit 0, runtime
exit/pipe-EOF receipt or graceful Worker-join receipt exists. Native tracked
PID absence is checked separately; it proves retirement, not normal guest
Quit. Finalization fsyncs retained files; it does not invent the missing
graceful runtime closure. The own temporary directory is removed after the
native terminal receipt, and the emulator lease ends. No benchmark box is
created: ID, state, expiry and stop receipt are all null.

Final checks authenticate 991 actual source/dependency reads across 396
distinct files; all 7 tracked/source-owner PIDs are absent. All three emulator
locks are independently free, the temporary directory is absent, all twelve
payloads retain their hashes and all nineteen protected dirty files remain
unchanged. These retirement checks do not replace the missing guest exit
and pipe-EOF receipts.

## Remaining acceptance

Fresh riding/input and recorded nonzero original sound are partial evidence.
Normal Quit, a freshly earned gameplay snapshot and its exact continuation,
actual preSTEP, full-original capture, independent recording, END, exact WARP
replay and accepted perf-suite entry are **UNRUN**. No smaller substitute
entry, recipe promotion, Tier A checkbox, release claim, noisy-ops CPU number
or deployment is made. Historical Quit/snapshot proof is not promoted.

All fullcapture requirements remain: all 512 MiB including zeros, every
actual instance/global, current canonical host parts, crossings/input,
host-write/revert, source and actual preSTEP, then original/independent-record/
END/exact-replay and unchanged entry gates. Capture storage is not assessed
from an unearned current snapshot. The concrete blocker is the actual
ordinary-phase storage-guard termination, before the later stages.

Only this documentation is published. No tracked emulator/tool/test code
changes, full build, worker launch or separate acceptance task is involved.
