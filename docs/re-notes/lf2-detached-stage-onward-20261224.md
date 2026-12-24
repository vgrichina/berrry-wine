# LF2 v1.9 detached Stage attempt, 2026-12-24

The single authorized stock original reached natural defeat, then exited through the game's normal Quit menu. **Enemy defeat and onward wave/section remain open. True memory retirement and separate `client.finish` also remain open:** a queued final Enter release retained the guest's 512 MiB WebAssembly memory after the host reported retirement. No emulator change is proposed or accepted by this report.

Evidence: `scratch/runs/P1-lf2-detached-stage-onward-20261224/` (ignored). This work used guest controls and reads to test Windows 98 emulator compatibility, with no real-user input capture or security work. No guest state, configuration, media, roster or snapshot was patched; no Wine reference, external/generated audio, benchmark or deployment was used.

## Admission and changed runtime custody

ROOT admitted worker 2295652/start196193872 at 18:11:39.491 UTC, with a whole-assignment deadline of 19:11:39.491. ROOT guardian 2285714/start196159337 remained foreign and untouched, with expiry 21:05:54.253. Higher P1 Claw2286778 handed off the heavy runtime explicitly at 18:26:34, acknowledged by ROOT at 18:26:58. The original began at 18:31:20.701, with an absolute 19:01:20.701 runtime deadline and 19:01:40.701 cleanup deadline. Admission and running guards retained disk floor 6,000,000,000 bytes, RAM thresholds, registered model limit and the existing runtime/emulator locks. No manual disk recovery occurred.

The final entry detached the outer capture owner, returned exit 0 immediately, and left no persistent tool session holding runtime custody. Its independent identity was PID2337419/start196311974, UID1000, PGID2337419, subsequently parent1. It supervised launch2337433/start196311987 through maintained `native-supervise.cjs`. A separate detached client custodian2337662/start196312614 supervised the single maintained queue client, fed through a private FIFO. Short observation tools wrote that existing client's stdin; tool observation expiry was never treated as runtime termination or a reason to restart.

Before the original, a harmless 315-second fixture traversed this actual final detached entry, leases, launch and native supervision. The heartbeat reached314366 ms; native completion was natural exit0 after317506 ms, with no leak, BOTH EOF and verified gzip/fsync receipts. Success, source mismatch, cancellation, deadline and known native/outer signal-sender controls passed, as did lease contention/release, private socket, locked PNG and maintained `client.finish` protocol fixtures. Input-release tests exercised the actual caller's attack/movement/defend cancellation edges, including EOF and unknown transport failure without retry. These host fixtures do not establish original-game success.

Spent authored failures remain preserved: a PNG preflight/freeze-order refusal before Chrome; an initial client FIFO fixture that needed explicit stdin destruction and reached its deadline; and offline audit attempt1 that incorrectly required a live review command for the post-Quit screenshot. Fresh diagnostic namespaces retained their corrections and successful controls. A late manual liveness observation did not establish its live-identity assertion; its correction explicitly preserves that uncertainty. No game was restarted for these diagnostics.

The earlier original scope remains immutable. Its initiating sender was registered worker2256697, not ROOT. The cause inside that sender remains **UNKNOWN**; the successful changed fixture does not prove a transport timeout caused that earlier SIGTERM.

## Published source and original assets

The source pin base was published `6c1b4cbc4eaaf03cc5c228a4498d03ddccd2e4e7`. The admission receipt recorded then-current main `581c6500cf94ab4d992947582e1c87baac2e7955` with every runtime input OID equal to the pinned base. Later main documentation changes were not substituted into the running scope. Published Git readers excluded all foreign physical WIP.

The canonical 2,950,067-byte module has SHA-256 `2d63a97ac8e12a138dea741a934e680a7a5ffd9d77a485bfcbfaf2efcd5b1628`; its build/input equivalence and exact runtime bytes are retained. The source manifest contains7,789 pinned entries. All524 registered media entries were verified before admission and again offline. Authentic v1.9 `lf2.exe` is3,829,760 bytes, SHA-256 `41ee2d29f41eb8e6975d14b42922fe40481d40c6b11eb7a2c6b239fbc578f251`; stock3,445-byte `data/data.txt` is `e8775f08ba8b98e521ee2482ef187f4f73c6fcf602e560037d678107ffa53a70`.

The final offline audit verified402 served responses including11 reconstructed bundles,111 exact completed request/response exchanges, and24 full1280×900 PNGs with CRC checks using locked pngjs7.0.0. Optional denied HTTP requests remain recorded. All40 foreign WIP file hashes and their exact binary diff were unchanged. This publication changes only this note; there is no maintained-code build/FULL claim or adoption of foreign changes.

## Actual game outcome

The original title visibly identified Ver1.9. Its controls UI confirmed P3 arrows, Enter attack, Shift jump and Ctrl defend; Cancel preserved them. The normal route selected Stage, P3 Henry/Team1, default zero computer teammates, Stage1 and Difficult. Enemy roster and assets stayed stock. Selected screenshots and personal observations are retained, including all quiet, loading and defeat tails.

The declared interval began with the personally reviewed `13-stage-entry.png` at18:35:30.552: Stage1-1, Henry HP500 and enemy HP50. Brief facing and attack gestures did not damage the enemy. At `14-first-attack.png`, Henry was prone near the left edge, HP285, enemy still50. Subsequent attack input crossed a natural end/menu during image-review latency and unintentionally entered another round in the same original. `15-jump-attack.png` showed Stage1-1 again with HP500. This was **not onward progress**, and the intermediate end/menu was not reviewed before that restart. The first failed interval and all its tails remain intact; the second interval does not replace it.

After personally reviewing that new entry, short attacks, Shift and ordinary Ctrl edges were tried, including the shipped Henry D-Up-J sequence. Normal facing, range and plane were not established reliably enough for an enemy consequence. `18-recovery-or-end.png` visibly showed the actual Summary: **Kill0, Attack0, HP Lost629, MP Usage182, Lose(Dead), time00:58**. The guest observation still had enemy HP50. No third round was started. Jump and defend inputs were exercised, but their independent gameplay effects were not proved; neither is marked passed.

All842 passive samples remain: boot459, declared interval122, reviewed second interval121, defeat/menu140. Original mixed audio advanced and contained nonzero samples in both combat intervals (66/122 and48/121 samples respectively). This establishes original signal activity, not an aural quality judgment. Match clock, page presentations and the retained conditional marker are not universal simulation FPS; completed-update semantics and the busy gate remain unresolved. No passing subwindow, final CPU number, new counter matrix or rendering defect inferred from blue forest color is claimed.

## Normal Quit and the retirement blocker

After natural defeat, one Shift continued to the Stage menu. Up clamped at Fight; five ordinary Down edges selected Exit. Enter returned to the mode menu; five Down edges selected visible **Quit** (`23-quit-highlight.png`). All held inputs were released, passive guest getters were stopped and drained, then a balanced Enter100 ms gesture activated that normal game item. `24-after-normal-quit.png` shows the desktop with the game window gone.

`responses/108.json` and110 record normal guest exit0, stopped/not running, host memory/instance null, no guest/render retirement errors, no worker/thread manager/render manager and no forced-retirement flag. The retained worker link reported retirement complete. A render manager had never been created, so no running render worker retirement is inferred.

However, pending input remained1. A page-object-only read, `responses/111.json`, identified the exact retained reference, without calling the retired guest endpoint:

- Event type `key`, WM_KEYUP257, virtual key13, HWND0; all physical keys false.
- `keyboardProcess` absent; `keyboardOwner` retained a native WebAssembly instance.
- Both owner exports and native-instance exports still referenced a536,870,912-byte WebAssembly.Memory.
- Host memory/instance were null and the shell had no running app.

Thus the host flags did **not** prove actual memory retirement. Published `lib/renderer-input.js` stamps queued keyboard events with `keyboardOwner: this.wasm`; published `host.js` stop cleanup filters process-owned events, while this observed late key-up had no keyboardProcess. This is a source lead for a fresh lifecycle repair, not a tested fix. The memory was retained through the queued owner, not two independently measured allocations.

The same client's retirement guard correctly stayed closed. `client.finish` was not submitted; there is no finish receipt or surrogate success. The queue was not cleared and no page/guest state was changed to satisfy the guard.

## Closure and remaining gates

With physical keys confirmed released, this worker deliberately signaled only identity-verified owned launch2337433. `intentional-host-close.json` records sender, target and reason; actual SA_SIGINFO confirms that initiating sender. This known cleanup signal is separate from the earlier unexplained sender event. Host closure was forced after the normal guest Quit and is not an unforced lifecycle pass.

The original and client custodians completed at18:42:11 with actual native receipts, no leaked scope, BOTH EOF, full gzip verification/fsync and Chrome joined after SIGTERM. All201 retained PIDs and their process groups were absent in the final audit;79 native receipts were checked. Temporary runtime roots were removed. The runtime handoff to Claw2340094/ROOT was posted at18:42; no closed endpoint was contacted and no second original was launched. No Boat box was created: box ID/state/expiry/stop receipt are all null.

Open gates: actual enemy defeat; onward wave/section; reliable normal combat geometry; independent jump/defend gameplay effects; fully reviewed natural-restart route; true unforced memory retirement; separate maintained `client.finish`; unforced whole-process completion. The normal game-menu Quit itself was observed. Evidence and recovery instructions remain in the owned run directory, with `result.json` written last.
