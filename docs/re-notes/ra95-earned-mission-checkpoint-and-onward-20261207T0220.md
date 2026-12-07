# Red Alert earned mission recovery: termination before checkpoint

This single-worker Windows 98 emulator compatibility investigation used one original launch, no recorder/WARP, and only ordinary guest controls. Evidence: `scratch/runs/ra95-earned-mission-checkpoint-and-onward-20261207T0220/`. The requested earned save and fresh objective were **not completed**.

The retained canonical185852 **S32290** snapshot was usable: SHA-256 `ab9224a7501181f7545c970ec13a4fc8cd13534257191b3a0aab0b35212f7f49`. The original module remained `1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`, with snapshot twin `bb1ea90e3bfe2327cb5b49668a1db13cd2abfd358b76db22498fab39f4c94fea`. All 275 authenticated host source records reconstructed from Git and retained patches. Exact absolute Node24.18.1, original settings, media and batch clock were retained. Three unused ancestor snapshots are absent; `unavailable-ancestors.json` explicitly excludes only those unrelated inputs from this fresh recipe. No historical pin, recipe or failure was rewritten. The fresh recipe has 57 available input pins, including the selected checkpoint.

Offline production snapshot parsing proved the requested S35600+40 bound. A task-local synthetic pipe fixture passed nonce handshake, sequential ACKs, normal quit, both EOFs, PID absence and completed/fsynced gzip. The first preparation's missing ancestor error is preserved in `preparation-errors.json`; it was an offline assertion/preparation issue, not automatic review rejection. The sole original admission used a finite 900-second any-single-slot queue, fixed 512 MiB and a 2700-second native runtime bound. The actual slot number is unknown because closure receipts were not produced.

Before game input, immediate `restored.wasnap` matched S32290 **MEMM, every GLOB, all 19 HOST chunks and DIGS exactly**; META differed only in `savedAt`. The baseline PNG also matched the retained canonical PNG byte-for-byte (`2a4d6120baa15d6a4976f77f284b1cf5cc401faf668f5dc6a06d613e01452b69`). This qualifies this retained runtime's restore, not today's build.

Personally reviewed ordinary recovery:

| Batch | Action and visible result |
|---|---|
| 32290 | Restored canonical scene, burning barracks and second structure standing |
| 33190 | `click:292:91`, then three 300-batch advances; barracks absent |
| 35590 | `click:190:94`, five 300-batch advances; repeated `click:190:94`, three 300-batch advances; second structure's roof/sprite absent, rubble visible |

These destructions repeat previously credited progress and earn **no new credit**. All three inspected boundaries had mouse mask 0, no held physical keys and an empty renderer input queue. Total original work was **3300 advances, three inherited choices, three PNGs**.

The foreground tool session subsequently returned **143**. The signal sender and native exit are unknown. No driver/native closure receipt, ordinary quit, observed pipe EOF or completed runtime gzip exists. The original gzip is a preserved incomplete ten-byte header; it contains no recoverable diagnostic bytes. `closure-journal.log.gz` separately retains the command/ACK journal and closure observations in a valid finished/fsynced gzip; it does not replace missing stdout. Known driver/runtime PIDs 665406/668439 are independently absent, as are named controller/driver processes. Process exit released their slot descriptors. No stale control channel was contacted and no original retry occurred. A separate fresh synthetic signal-drain fixture then passed forwarded SIGTERM, child join, both EOFs and finished/fsynced gzip. It demonstrates a corrected closure pattern only; it does not fix or explain the original termination, or establish survival of whole-process-group termination/SIGKILL. The reconstructible temporary authenticated source transfer was removed after its record hashes were checked; no source tree/media copy remains.

Pending request 4 (pointer hover, advance, status and fourth PNG) was **not consumed**. S35600 was never reached, `earned.wasnap` does not exist, and **zero fresh orders** ran. The task therefore does not preserve the recovered destruction in a new checkpoint. No current emulator defect was proved; no maintained code changed or build was required. Foreign WIP, shared recorder/qualifier files, historical recorder timeout and every rejected action and its parts remain unchanged.

Concrete recovery is `recovery.json` plus `recipe.json` and `runtime.json`: use retained canonical S32290 with the exact authenticated module/host/settings and the listed ordinary 3300-batch prefix. `restored.wasnap` is an exact-state resave of S32290, not an earned destruction checkpoint. A future authorized scope needs a foreground lifetime that allows the native supervisor/controller to drain; the cause of this scope's termination is not established. Inspect the recovered scene before the bounded save and any new objective. No fresh restore or further original launch was attempted here.

The per-app preparation entry is `scratch/perf-suite/red_alert_95_demo/earned-mission-checkpoint-and-onward-20261207T0220.json`. CPU and FPS remain null. No Boat box was created: box ID/state/expiry/stop receipt are null. Final closure, publication and ownership release precede `result.json`, written last.
