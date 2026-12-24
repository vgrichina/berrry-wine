# LF2 v1.9 Stage: enemy damage earned; wave and Quit interrupted

One fresh stock **v1.9 Stage 1/Difficult** browser original visibly reduced the
single enemy's HP **50 → 11**. Henry P3 then lost the fight. **Enemy defeat,
onward wave/section, normal guest Quit, unforced retirement and separate
client.finish remain unproved.** Incoming SIGTERM closed the process before
further commands. This time the actual outer receiver identifies the initiating
sender: **registered Codex worker PID 2256697**, not ROOT guardian 2111588.
The reason that worker sent SIGTERM remains UNKNOWN; no emulator defect is
established by the interruption.

Evidence: `scratch/runs/P1-lf2-stage-attack-wave-20261224/`.
`RECOVERY.md`, `signal-chain.json`, `combat-analysis.json`, `closed-scope.json`
and `final-audit.json` describe the permanently closed scope. All observations
and guest input serve Windows 98 emulator compatibility, never real-user input
capture. No original executable, data, settings or guest state was patched.
Existing local game audio was observed, never generated or reconstructed.

## Visible route and consequences

Seventeen selected complete 1280×900 images were personally reviewed; all are
retained unchanged and CRC-decoded offline. `02-title.png` visibly says
**Ver 1.9**. `03-controls.png` shows P3's actual shipped arrows, **Enter attack,
Shift jump, Ctrl defend**. Cancel returned without editing any binding.
Ordinary Game Start/loading, Down/Enter Stage Mode, Enter join and right-arrow
fighter selection produced **Henry, player 3, Team 1**. The normal zero-computer-
teammate default was accepted; no stock enemy roster/data was reduced.
`13-stage-settings.png` confirms **Stage 1 / Difficult**, unchanged.

`14-stage-entry.png` shows Stage 1-1, player HP 500 and enemy HP 50. Henry
stands left, facing right. Review delays allowed the enemy to reach him.
The first short right-facing movement and 150 ms Enter attack left enemy HP 50;
`15-first-shot.png` shows Henry at x≈338, bandit behind him at x≈282 on the
same floor plane, and player HP 297. An individually released 80 ms Left turn
then 120 ms Enter attack produced `16-left-attack.png`: **enemy HP 11**, player
HP 52, both still alive. This is actual enemy damage, not just key dispatch or
player damage. The next similarly balanced turn/attack was preceded by that
review, but Henry died during the intervening live review tail.
`17-enemy-consequence.png` already shows the natural Fight/selection menu.
Death is inferred from low health and the natural return; its death frame was
not captured. No enemy death or stage advancement is claimed.

Only short attack/movement holds completed. Shift and Ctrl were verified in
the UI but **jump/defend gameplay was not exercised**. A subsequent tool write
intending a reviewed next Fight and defend found the client already closed:
no next-round, phase, Control-down or review command was accepted. No second
round or replacement cadence window ran. The review-idle damage is a limitation
of this play attempt, not a demonstrated input or combat-emulation fault.

The blue forest regions remain consistent with the existing
[floor-context boundary](lf2-floor-context-20261224.md). Color alone establishes
no new transparency defect; no graphics WIP was adopted or altered.

## One declared interval, including its failed tail

`window-declaration.json` predates launch and specifies one contiguous Stage
interval beginning at the first reviewed Stage entry, ending at first onward
section or natural defeat/menu. Its phase command is 18:01:27.039 UTC.
The first/last passive brackets are **18:01:27.426–18:01:54.005 UTC**,
**26.56452 page-seconds**, including the death/return tail. All 54 observations
remain: **35 ordinary-combat samples**, followed by death/end-age/transition
samples and the ending menu observation. This is not a continuous ≥25 s
ordinary-combat acceptance window. All **593** passive samples, including
startup, loading, review, quiet, slow and menu tails outside this interval,
remain available; no passing subwindow replaces it.

Across those full brackets, the owning endpoint 1/slot 0 conditional marker
and round timer advance 570→1189: **619 conditional advances, 23.302/s**.
The separate page presentation total increases by 772: **29.061 presentations/s**.
These asynchronously observed quantities do not prove completed simulation
steps, the game's universal cap, busy qualification or full speed. The
[completed-update contract](lf2-completed-update-observer-20261223.md) stays
unresolved; original 33 ms scheduler eligibility does not resolve it.
No observer matrix, loading-path hunt, full200/WARP capture, unchanged graphics
profile, final CPU benchmark or perf-entry retry occurred.

Audio context time advances strictly **123.297959→149.861587 s**, running in
all 54 samples; **27** have nonzero peak and RMS. Silent samples remain.
This proves advancing nonzero original mixed output, not subjective fidelity
or attribution of every sound to a particular hit.

## Fresh caller qualification and identified cancellation boundary

The new task-owned caller derives from the recent Claw native-entry/lease-queue
recovery and the prior LF2 stock browser route. It rechecks the authentic
worker/launcher roster, ROOT guardian **2111588/start 195436204**, guardian expiry
**19:05:22.924 UTC**, and assignment deadline **18:51:45.472 UTC**.
Claw explicitly handed off heavy ownership at 17:54:24. Its files, MDK2's
unsupported snapshot/RPC/render WIP and held graphics/performance work were
untouched. No agents/workers were spawned.

Fresh real lease controls cover contention/release, inherited four FLOCK
leases, a single child, partial timeout, cancellation and spawn failure with
joins. Actual final outer/native entry controls cover successful published
preloading despite dirty physical imports, wrong-source refusal, cancellation,
deadline and independently sent known-sender SIGTERM at both receiver levels.
The final browser/preloader's locked pngjs 7.0.0 path made 22 attributed reads
and passed actual PNG encode/decode/capture-store roundtrip. The private
85-byte Unix socket bound, exchanged data and closed on disk. Maintained
client.finish controls pass with archive off/on, actual joins, BOTH EOF and
whole gzip/fsync. These host-only controls are not original-game Quit proof.

One test assertion initially looked for the intentional wrong-source diagnostic
in the outer console, after the new custody wrapper had archived it elsewhere.
The original negative had correctly refused. Its spent scope was preserved;
an offline assertion against its actual archive passed. The corrected v2 test
ran only the remaining, previously unexecuted controls. No original runtime
retry followed this test-authoring error. The final closure audit also removed
an accidentally included, unproven PID from its absence list; the final list
contains only retained receipt identities and the recorded board watcher.

The single original's actual outer lifetime is **17:57:01.338–18:02:09.589 UTC**.
Outer, lease and native owners share one launch-time **1800 s + 20 s cleanup**
absolute budget; the original deadline was 18:27:01.311 UTC, never raised.
At **18:02:09.372221977 UTC**, Linux SA_SIGINFO on outer **2275317/start
196106030** records SIGTERM from **2256697/uid1000**, the registered worker
and actual outer parent. The native receiver then records forwarding from
2275317 and lease owner 2275339. All three native receiving audits disposed
and fsynced without lost records. Outgoing supervisor audit records are retained.
The signal arrived **308.034 s** after outer start, well before its declared
deadline. A tool/transport lifetime is only a hypothesis: neither the native
receipts nor the inspected local logs establish the initiating callback/reason.
No authored signal command to this original exists in the retained command log.
The earlier run's unknown SIGTERM is not retroactively explained.

No local resource guard fired. Native disk custody's sampled minimum was
**7,379,886,080 B**; the independent lease guard saw at least **7,372,931,072 B**
disk and **3,236,651,008 B** available RAM. Combined evidence/TMP allocation
peaked at **31,842,304 B**, descendant RSS at **2,635,653,120 B**. Exact 6 GB
free-disk, 2.5 GB available-RAM and 64 MiB combined-output bounds were retained.
No manual recovery, budget increase or retry occurred.

This is the precise remaining external caller/cancellation blocker: the worker
sent SIGTERM before normal Quit, with its initiating reason still unidentified.
A future separately admitted original needs that actual execution-transport
lifetime explained and qualified first. This task makes no implementation or
production edits and identifies no genuine emulator fault to repair.

## Published inputs and physical closure

Runtime source base is published **c892b36a71908853984d2d7fc40e3870714fc7fa**.
Current compiler inventory, all **188 actual compiler reads / 176 distinct
inputs / 165 WAT facts inputs**, retained successful compile receipt and exact
Node 24.18.1 binary requalify canonical module SHA-256
**2d63a97ac8e12a138dea741a934e680a7a5ffd9d77a485bfcbfaf2efcd5b1628**.
Its unique bytes are retained as a hard link at `runtime.wasm`; actual browser
compilation matches. No new compile/FULL build or dirty physical module is
claimed. Runtime/source loading used the maintained published Git view.

All **524** media/shared pins, including all 518 parent stock pins, were
rehashed. The registered stock v1.9 PE SHA-256 is
**41ee2d29f41eb8e6975d14b42922fe40481d40c6b11eb7a2c6b239fbc578f251**;
original `data/data.txt` is 3445 bytes, SHA-256
**e8775f08ba8b98e521ee2482ef187f4f73c6fcf602e560037d678107ffa53a70**.
Both mounted byte identities were checked before the first guest slice.
No 2.0 demand, media recovery, VS substitution or Wine reference run occurred.

Offline audit passes **402 served responses / 11 bundles**, all **60 exact
durable request/reply exchanges**, all 17 PNGs and published/locked source reads.
The exact binary diff of **40 foreign modified files** remains unchanged.
Outer, native and lease child actually join exit 1/signal null/leaked false;
the controller joins 1 after parent cancellation. Controller and outer BOTH
EOF/whole gzip/fsync pass. Chrome actually joins SIGTERM with both EOFs.
This is forced closure, never normal guest exit or successful client.finish.

Across controls and original, **61 native receipts, 162 recorded PIDs absent,
65 groups empty**, five observed-free build/heavy/emulator locks, removed
disk-backed workspace and no scoped process/orphan are independently checked.
Launcher tool 89838 and client tool 15887 join 1; finite board watcher tool
58431 joins 143. Client/board inherited tool EOF is independently UNKNOWN.
The attempted post-closure write submitted no commands; no stale endpoint was
contacted. ROOT guardian remains live and untouched. No external box exists:
box ID/state/expiry/stop receipt are all **null**.

Enemy damage/input/mixed-audio evidence has advanced. Enemy defeat, wave/section,
normal Quit/finish, completed-update semantics, busy speed and perf-entry gates
remain OPEN. This report is documentation-only; no failed caller or unsupported
production work is published as an emulator fix.
