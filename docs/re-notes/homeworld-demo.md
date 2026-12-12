# Homeworld demo

2026-12-12 default-browser first-selection attempt: [mission loading reached; primary SIGTERM before fleet/selection](homeworld-browser-first-owned-ship-selection-20261212.md).

Relic's 1999 3D space RTS, the downloadable demo ("Homeworld Downloadable
Version", menu shows `Version DLD_05.1`). Registered as `homeworld_demo`.

## Payload and licence

`test/candidate-corpus/manifest.json`, id `homeworld-demo`: archive.org
`HomeworldDemo/HWDemo.exe` (65.7 MB, SHA-1 `27fd4faf...`), a **Wise**
installer (`WiseMain` in its strings; 7z cannot open it). The tree comes from
running that installer in the emulator, `tools/install-homeworld-demo.js`
(fetcher step `installHomeworldDemo`): Welcome, licence, destination
(`C:\Sierra\Homeworld Downloadable`), program group, start -- Next is at
(366,382) on every page at `--batch-size=10000` from about batch 2050, and the
copy is done by about batch 3500. It installs 16 entries, 75 MB:
`homeworld.exe`, `homeworlddl.big`, `dl_music.wxd`, `dl_demo.vce`, the
renderers `rgl.dll` / `rglsw.dll` / `rgld3d.dll` / `3dfx\`, `binkw32.dll`,
`movies\`.

Licence: Sierra's demo EULA (`eula.txt`) -- one copy for personal use, no
copying or reproduction, **no reverse engineering or disassembly**. Kept
`localOnly`; investigate with API traces only.

## Launch: the "insert CD" box is a working-directory problem

`Invalid or missing Homeworld CD. Please insert valid CD.` means the game did
not find `DL_Music.wxd`. It looks in the working directory first
(`FindFirstFileA("DL_Music.wxd")`), then on `D:\`. With `--vfs-tree` the tree
is mounted at `C:\`, so the CLI needs `--exe-guest-path=C:\homeworld.exe
--cwd=C:\`; a cwd of `C:\Sierra\Homeworld Downloadable` reproduces the box.

## Route to gameplay (CLI, `--batch-size=100000`)

| Batch | Action | Screen |
|---|---|---|
| ~1400 | | main menu (Training / Single Player / ...) |
| 1000 | click (320,221) Single Player | fleet picker (Kushan / Taiidan) |
| 1300 | click (554,448) START! | "Training alert" |
| 1600 | click (322,267) START! | mission load screen, progress bar |
| ~4000 | | bar full |
| 4600 | | in-engine intro: the Mothership in its shipyard |
| 4710 | Esc | intro skipped |
| 5600 | | Kharak, the fleet, HUD "MOTHERSHIP" |
| 5700 | click (320,240) | "1 x MOTHERSHIP" selected |

Evidence: `scratch/runs/20261011T1810Z-homeworld-demo-w6` (game6-s4600, game7-*).

## Renderer

The registry has no renderer choice yet, and the game starts on its software
renderer `rglsw.dll` (loaded through `rgl.dll`), 640x480.

## Ordinary Scout movement verified (2026-11-01)

Run `scratch/runs/20261101-homeworld-original-fleet-control/` establishes
movement control beyond the earlier Mothership selection. The historical
`20261011T1810Z-homeworld-demo-w6` directory was absent; no retained accepted
movement result was found to reuse. The fresh run used the existing registered
`homeworld_demo`, original installed files and defaults, with native CLI only.
No installer, download, EULA replay, guest disassembly or game-state probe was
used. The installed quick-reference card documents **M**, then left-clicking
the movement disk, as the ordinary horizontal movement order.

After the DarkReign worker's fresh final/result and explicit runtime/source/build
release, actual main was pinned at `3e2c521ff7c02e4a8e0e5d077b2e4a041c38153a`.
The accepted locked build from `d86935e8274cd5d70a53bcc50c5d8bf5632d95c3`
was reused only after all 4,392 accepted inputs and 141 prior reads matched.
Actual runtime compilation loaded WASM SHA-256
`dd43e4a6624d2449d7133b731d687c32530f7fcf0041a69ba71a09f78c09aaf4`;
all 129 observed file reads matched their retained identities. Before/after
checks matched 4,444 source/module inputs and 17 installed-file/manifest pins.
The executable SHA-256 was
`84b4f03bdb06a6639f26ae527084754b1aec2aa0b6d93b283863d87c6bb55796`.
The observer passed actual sync/async execution, whole-512-MB read-only and
clock-identity checks, including emitted late-event retention after 10,001
events. It observes file/module identity, not game memory.

Use `node --require <run>/observe.cjs test/run.js --app=homeworld_demo
--no-build --wasm=build/wine-assembly.wasm --quiet-api --quiet-blocks
--batch-size=100000 --control-stdin --frozen --no-close
--trace-input-dispatch --max-seconds=1200 --max-batches=10000`;
`command.json` preserves the exact invocation and output path. Batch numbers
below identify capture/input boundaries, not frame rate or real-time speed.

| Batch | Ordinary input / reviewed capture |
|---|---|
| 1400 | Main menu; Single Player at (320,221), down/up 1400/1410 |
| 1510 | Default Kushan selected; START (554,448), down/up 1510/1520 |
| 1620 | Training alert; START (322,267), down/up 1620/1630 |
| 2630 / 4630 | Loading / in-engine intro; Escape down/up 4630/4640, dispatched 4634/4655 |
| 5540 / 5640 | Mission before / neutral comparison: fleet beside Kharak |
| 5640 / 5650 | Click Scout at (260,207), down/up dispatched 5643/5652 |
| 5680 | `ship-selected.png`: **7 x SCOUT**, seven health bars |
| 5680 / 5690 | M down/up, dispatched 5682/5691 |
| 5710 / 5720 | Movement disk, then pointer at (450,350); `order-before.png` |
| 5720 / 5730 | Destination down/up at (450,350), dispatched 5722/5731 |
| 5750 / 5850 | `order-after-20.png` / `order-after-120.png`: turning, trails, displacement |
| 6150 / 6300 | Later / settled captures: Scouts remain in their new formation |

The reviewed sequence shows input-caused ship displacement. Before the order,
the upper Scout's health bar spans x=253–273 at y=195–196; after movement it
spans x=331–355 at y=218–219 (batch 5850). The group changes orientation and
position relative to Kharak's disk, moving from its left side to its lower/right
area. Later captures preserve the new arrangement. The neutral comparison
shows small ambient changes, and background patches are **not pixel-identical**;
the conclusion uses relative ship/planet positions, turning and trails, not a
claim of perfectly static camera pixels. No camera-control input was issued
during the movement comparison. The `7 x SCOUT` label persists after the order.
Input dequeue and DispatchMessage traces support delivery; matching tuples are
not treated as unique schedule-to-dispatch correlation IDs.

One original execution ran 256.983 seconds and exited 0 after an explicit CLI
quit. Startup free disk was 2,357,993,472 bytes; observed minimum was
2,300,223,488 bytes. Own runtime/driver/observer/watchers, runtime group and new
temporary directories were checked absent. Box ID/state/expiry: N/A (local CLI).
`review.json`, `input-consumption.json`, `pixel-comparison.json`,
`verification.json`, `exit.json`, `final.txt` and `result.json` retain the
bounded evidence. This establishes ordinary Scout selection and movement;
it makes no mission-completion, audio, FPS or broad-playability claim.

2026-12-04 checkpoint/recovery and bounded mission-continuation admission:
[homeworld-mission-progress-20261204.md](homeworld-mission-progress-20261204.md).

2026-12-05 new fleet-order scope: retained recovery identities verified;
ordinary restore refused before guest startup by the explicit disk reserve:
[homeworld-fleet-order-20261205.md](homeworld-fleet-order-20261205.md).

2026-12-05 serialized ordinary progress: S5541 normally restored, one Resource
Collector H harvest order visibly acted, S6482 saved and normally restored
with an identical 20-batch continuation image; harvest objective incomplete:
[homeworld-fleet-action-20261205T001430.md](homeworld-fleet-action-20261205T001430.md).

2026-12-05 Research Ship constructed through original Build Manager, RU1350
to650 and Construct a Research Ship COMPLETE; authentic `hw0046` game save,
new S8844 normal checkpoint restored to S8864 with a byte-identical image:
[homeworld-next-objective-20261205T0046.md](homeworld-next-objective-20261205T0046.md).

2026-12-05 drone formation objective COMPLETE through original Scout formation
and attack controls; authentic `hw0123` save and S11285 normal checkpoint,
restored +20 to S11305 with a byte-identical image; tactics remains incomplete:
[homeworld-progress-20261205T0123.md](homeworld-progress-20261205T0123.md).

2026-12-05 seven Scouts set to Aggressive tactics (original menu selection
verified) and moved on a forward search; tactics objective still INCOMPLETE,
no drone contact claimed. Authentic `hw0156`, new S14636 normal checkpoint
restored +20 to S14656 with byte-identical image:
[homeworld-progress-20261205T0156.md](homeworld-progress-20261205T0156.md).

2026-12-05 original hw1022 restored and personally viewed; one Resource Collector
selected and one ordinary H press/release delivered. A new visible consequence
remains unproved; inherited RU650/completed harvest is not new progress:
[homeworld-original-collector-gameplay-20261205.md](homeworld-original-collector-gameplay-20261205.md).

## Fresh current-main first fleet control (2026-12-11)

`scratch/runs/homeworld-current-first-gameplay-runtime-fix-20261211T3576/`
records one fresh original-media boot on main `54ecf70c5`. Node 24.18.1
locked full build passed; the prelaunch module SHA-256 was
`7c4477ae03f996c6ea0865f5c08aeba61a5c2497539dfb9b43174d8c6c1c08e5`.
The registered installed payload was already complete: no fetch, reinstall,
guest patch, registry override, old module or snapshot was used. All 17 pinned
installed/manifest files remained unchanged. Investigation was limited to
ordinary play, public emulator metadata and API tracing; no Homeworld code
inspection, disassembly or memory dump was performed.

The command used `--app=homeworld_demo --no-build --quiet-api --quiet-blocks
--control-stdin --frozen --no-close --trace-input-dispatch`, with the default
1000-block quantum, service clock/5000 blocks per second, cooperative threads,
audio and renderer settings. Main menu appeared by batch 50000. Ordinary
Single Player (320,221), default Kushan START (554,448), and training-alert
START (322,267) reached the rendered Mothership intro by 336200. Escape
skipped it; Home selected the documented Mothership camera view before the
movement comparison. A short Scout click did not select; a subsequent
1500-batch down / 5000-batch post-release window did. This is not evidence
of an input API fault.

At 405000, `selected-before-order.png` shows **7 x SCOUT** and seven health
bars. M down/up and pointer (450,350) produced the ordinary movement disk
(`move-disk.png`, 410500, displayed distance 300 m). Exactly one destination
click, down at 410500 and up at 412000, followed by 10000 batches produced
`move-response.png` at 422000: the selected Scouts turned and displaced from
an arc left/below Kharak into a lower/right arrangement. The planet remains
in approximately the same screen region and `7 x SCOUT` persists. No camera
input occurred during this comparison. The run stopped there; no runtime
repair, deeper mission, construction, combat, performance or audio claim is
made.

Shutdown is **FAILED/UNKNOWN**: after the controller's finish request, the
outer tool returned 143 before either a native-supervisor terminal receipt
or controller close receipt was written. Both gzip logs are incomplete, so
their API/input trace output is unavailable. The input commands, successful
step/capture replies and personally reviewed PNGs survive separately; they
support the visible gameplay observation, not a clean-exit claim. The known
guest PID and matching runtime/controller commands were absent afterwards;
no endpoint was reused and no further guest was launched. No Boat box was
created. A different worker rebuilt the shared module later; the run records
the prelaunch identities and subsequent source/module differences explicitly.

## Bounded host close-path investigation (2026-12-11, 3584)

`scratch/runs/homeworld-finish-lifecycle-runtime-fix-20261211T3584/` tests
the maintained `runControlled` / `native-supervise` path with literal finite
Node children. This is host lifecycle work only: no Homeworld binary inspection,
guest launch, state patch, renderer/audio change or additional gameplay.
All 32 files in the closed 3576 run were hashed before investigation and checked
unchanged afterwards. Its two 10-byte runtime gzip files fail ordinary
`gunzipSync` with `Z_BUF_ERROR`; neither was repaired or recompressed. The old
scope remains **FAILED/UNKNOWN**, with no new receipt or endpoint contact.

The original session record adds a timing limit to the preceding account:
tool session `33687`, command `exec-596640f1-bbab-4291-a87c-ac2b0060d989`,
records completion with status 143 at **19:53:35.116 UTC**, duration
356.536312333 seconds. A successful runtime snapshot reply is timestamped
19:54:44.993, and the tool call appending `finish:true` is timestamped
**19:55:07.639**. The worker retrieved the already completed tool result in
that later call. These are retained session/reply timestamps, not OS signal
delivery observations. They do not establish finish as the cause of outer143,
or establish when the controller/guest died. No supervisor receiver identity,
incoming-signal event, outgoing signal audit or terminal receipt survives for
3576. Status143 alone does not identify a signal sender, receiver or delivery.

The fresh stub returns from the same file-queue `finish:true` callback, then
lets the maintained driver send quit. The actual child asynchronously emits
its matching quit ACK, closes its input, writes distinct final stdout/stderr
markers and exits. Both marker strings are checked after full gzip
decompression; actual EOF, compression finish/fsync, child close status,
controller result, native terminal receipt and outer `runJoined` result are
checked independently. Cases in `stub-summary.json`:

| Literal child behavior | Observed result |
|---|---|
| Ordinary finish/quit | ACK true; child exit0/no signal; both EOF/gzip/fsync; controller/native/outer success; no termination request |
| Quit ACK followed by exit7 | Both logs finalize; controller/native/outer fail; child exit7 retained |
| Pending request, native deadline cancellation | Controller records incoming SIGTERM and fails; actual child SIGTERM; both logs finalize; native deadline cause and failure retained |
| Quit ACK and exit0, descendant keeps both pipes open | Controller deadline fails; forced pipe closure stays EOF=false/gzipFinished=false; native sweeps the owned writer; outer fails |

Every native case has a terminal receipt with `leaked:false`, and tracked
fixture identities were checked absent or non-running zombies. The fixtures
have independent 4/5-second self-bounds. Controller limits are 3000 ms total,
2000 ms ACK and 100 ms grace; inherited-writer total is 600 ms. Native limits
are 6 seconds runtime / 8 seconds cleanup / 0.5 seconds grace; cancellation
uses a 0.6-second runtime deadline. The outer join is bounded at 10 seconds.
The disk guard is `/home`, 1610612736 free bytes. No guest slots or Boat boxes
were needed. These are functional controls, not performance measurements.

Existing `test/test-bounded-control-driver.cjs`,
`test/test-native-supervise-lifetime.cjs` and `test/test-native-supervise.js`
also pass under Node24. No normal-close fault, private-controller finish
error or causal maintained-source defect was demonstrated; no runtime edit
or RED/GREEN repair claim is justified, and no new original launch was needed
to validate a code change. To attribute the old failure, the missing input is
the execution service's termination audit for session33687 / the command above:
the actual receiver PID/start identity, signal or termination operation and
sender identity (`siginfo` or equivalent), around the recorded completion
time. Node's signal callbacks do not supply sender `siginfo`; a new game run
cannot reconstruct that lost event.
