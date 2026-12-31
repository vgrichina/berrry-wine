# Elasto Mania 1.0

[2026-12-31 fresh public regression preparation](elasto-fresh-public-20261231.md):
49 byte-identical caller files plus seven identity changes; 22 affected
entry, guard and host-binding cases pass with qualified proofs reused.
ROOT accepts the bounded preparation disposition: current original UNRUN,
no host or runtime phase admitted, no current gameplay/audio/Quit/ACK/closure
credit. Perf and fixedwork remain parked.

[2026-12-31 durable current public regression preparation](elasto-durable-current-public-20261231.md):
49 byte-identical caller files plus seven identity changes; ten fresh affected
entry cases pass and qualified proofs are reused. ROOT closes this lane with
current original UNRUN: no eligible new host before its fixed start limit.
No current gameplay, advancing audio, Quit, final ACK or closure credit.

[2026-12-30 current-source public regression preparation](elasto-current-source-preparation-20261230.md):
current IRC release authenticated; omitted static-probe dependency repaired;
actual extracted package and current caller controls pass. Light preparation
only: no current original/runtime grant, box or gameplay/closure claim.

[2026-12-12 browser first-acceleration attempt: primary SIGTERM at level menu](elasto-mania-browser-first-acceleration-20261212.md).

Registered executable: `test/binaries/candidates/elasto-mania/Elma/Elma.exe`,
app id `elasto_mania`, image base `0x400000`. Imports `DSOUND.dll!DirectSoundCreate`.

## Browser recording and sound (2026-09-10)

The game presents a 4:3 image. A user recording begun before fullscreen had
2528×1534 encoded dimensions and horizontally stretched gameplay. The recorder
resized its capture canvas on source transitions; it now fixes the session
dimensions and contains new sources proportionally. Safari retaining initial
encoder dimensions is the leading explanation, not a directly reproduced
Safari result. `test/test-recorder-aspect.js` fails against the old code and
passes with the fix.

Audio is lazy: at launch the WineAssembly instance has no `_audioCtx`. After
the guest requests audio, a 44100 Hz context appears. The old recorder checked
only once and therefore made a permanently video-only file when started early.
The recorder now owns a stable audio track from the start and attaches newly
created guest contexts during recording. Browser regression:
`node test/test-recorder-late-audio-web.js`.

Actual game verification used `/private/tmp/elasto-audio-probe.js`: start
recording immediately after launch, navigate through player/menu/level screens,
hold Up to accelerate in Level 16 (New Wave), then reach the failure screen.
The saved `/private/tmp/elasto-audio-real-game.mp4` contains real guest sound
(no injected tone): stereo AAC, mean −40.8 dB, peak −14.9 dB measured by ffmpeg
volumedetect. Sampling the result menu alone gives silence and is insufficient
to decide whether the game produces sound. Hold menu keys for about 250 ms in
automated probes; instant presses can be missed by this game's polled input
under load. The original user recording has no audio stream to recover.

Video repair details and cut points:
`downloads/elasto-mania-recording-notes.md`. Recorder fixes are local source
changes; this investigation did not deploy them.

## Acceleration and a qualified frame counter (2026-10-10)

`test/test-elasto-mania-candidate.js`'s Enter route (200,000-block batches,
16 ms tick, `--copy-superops`) reaches Level 16 New Wave at batch 1050. Holding
Up from 1060 to 1160, after the load has settled, drives the bike (rider facing
left) along the clifftop and off the edge; by 1250 it is airborne and tumbling
and the minimap marker has moved. Evidence:
`scratch/runs/20261010T0600Z-elasto-mania-control-frames`.

One present is one frame: over batches 1050-1300 the game flipped the primary
(`0x08011018`) 921 times from one site (return `0x437e38`), each after one
back-buffer (`0x08011020`) Lock/Unlock, and all 921 presents changed the
picture. Elasto renders unthrottled (~3.7 frames per 200,000-block batch,
~54k guest blocks per frame), so a per-guest-second rate only reflects the
batch budget. `--frame-stats` records each Flip twice; halve its raw series.

## Neutral service-clock return: original collision/death path (2026-12-11)

The named unresolved return from `0x41ef30` is locally explained by the
original game's collision/death condition. Fresh current-main execution
reached New Wave through its menus, ran neutral physics, and returned `-1`
to `0x42c23b`. No emulator API or x86 contract defect was demonstrated.
This establishes the local cause, **not Windows parity** of the physics or
the abstract service clock. The established 2168 palette finding was not
repeated, and no palette/rendering change was made.

Evidence: `scratch/runs/elasto-mania-neutral-return-20261211T2952/`.
Runtime HEAD was `5f41194dd4b1381781c8e23b95432c5a131af9ef`; the canonical
module checked before launch and during execution was
`c68a2157c2fd170488fdbfa549087182bf85c7ec00c5902bfea0f7fb7490e8cd`.
Node 24.18.1, original registered EXE/manifest/settings, cooperative 512 MiB,
640x480, default service 5000 and **unchanged default 1000-block budget**.
No clock/rate/budget/RAM/feature adjustment, snapshot, replay, guest-state
patch, riding input, collection, finish or new checkpoint was used.
Disassembly and input inspection concern the Win98 x86 guest emulator only.

The fresh route used balanced Enter presses: title, existing player `san`,
Play, selected `16 New Wave`; no arrow or Space input was sent. The initial
one-batch title pulse was consumed but missed by the game's polling; a longer
Enter hold advanced normally. Initial level loading ended in the failure
menu after one physics catch-up pass. One ordinary **Play again on the same
track** supplied the finer branch/key/clock diagnosis below. Commands and
actual replies are retained in `scope2/`.

The decisive second-loop chain is:

| Original site | Actual observation |
| --- | --- |
| `0x422874` calls `0x435ae0` for actor point `actor+0x138` | Batch 292233: collision result 1; `0x422880` executes and returns status 0. Point coordinates are `(-43.94539958640204, 23.931824247226153)`. |
| `0x41f96d` receives `0x422810`'s result | 1693 statuses of 2, then one 0 at physics time `9.302451199997698`. |
| `0x41fb8a` | Original instruction writes 1 through done-output pointer `0x074ff88c`, the caller's local at `esp+0x14`. |
| `0x41f363` → `0x41f610` | Single-player mode 1; `ecx=1` is the first actor's done flag, `eax=0` the other actor's flag. Both finish-time locals are 0. |
| `0x41f631`, then `0x41f6fa`…`0x41f722` | Clear outcome flag `0x45e4f0`, take the no-finish return, return `eax=0xffffffff`. |
| `0x42c23b`, batch 292239 | Caller receives `-1`, outcome flags `0x45e4f0=0`, `0x45e4f4=0`. Original menu says **You Failed to Finish!** |

The six actual game control-return sites `0x41f878`, `0x41f891`,
`0x41f8d8`, `0x41f8f1`, `0x41f93e`, `0x41f94a` each returned **0 on all
1694 calls**. Their configured DirectInput scan codes were `cd/cb/d0/c8`.
The separate Escape exit at `0x41f723` had zero hits. All 12 host key edges
were Enter; all were actually dequeued/routed/dispatched. At closure the
observed input queues were empty, physical keys released, the same live
focused HWND `0x10001`/thread 1 remained, and there were no guest child
threads. Unknown guest-post-queue coverage stays unknown. The positive
collision/done branch identifies this exit without requiring absence claims
about every possible API or message.

The apparently static picture does not describe the physics state. The
original timer helper `0x43ad70` saves `timeGetTime * 0.182`; `0x43ad40`
subtracts that baseline, and `0x41f1ad` multiplies by `0.0024`. Actual baseline
`58005244` ms and later timeGetTime returns `58005248`, `58017903`,
`58287647` give target physics times `0.001747200000286102`,
`5.529451199997961`, `123.35363039999753`. These are **game physics units**,
not seconds inferred from batches. The original loop advances in at most
`0.0055` increments until its target, checking collision each increment.
The small collision circle (radius `0.238`, consistent with the rider)
started at `(-33.357740140604314, 53.45781023598107)` and moved to the
terminal coordinates above with all control reads zero. Death occurs during
catch-up, before the next draw section at `0x41f3c0`. An earlier upright
render can therefore remain visible while the guest advances its physics
and takes its death return. The first entry separately returned `-1`
at physics time `9.305999999999658`, with catch-up target
`58.01708640000074`, corroborating the same status path.

ValueProbe disables uop/chaining while armed, so these batch placements and
service-clock samples are specific to this traced execution. Sparse
synchronous observer records preserve the terminal branch after the built-in
256 ordered-record allowance was spent; complete per-site histograms retain
all control returns. No historical capture was loaded and no equivalence to
historical batch 2526 is claimed. No real Windows reference is needed to name
this local branch; claiming a neutral real-Windows run must die identically
would require one.

No production change or synthetic regression/build claim was warranted.
Run-local assertions check the positive collision/status/caller chain,
control returns, timer arithmetic and actual input/closure records. The
guest acknowledged CLI Quit and exited 0; controller PASS, both pipe EOFs
and gzip fsyncs, inner native supervisor exit 0 with `leaked:false`.
The outer launch command returned 143 without its terminal receipt; its
cause is unknown and it is **not** reported as a successful outer wrapper.
All recorded own runtime/controller/supervisor identities were subsequently
absent and the emulator lock released; no closed endpoint was reused.
An earlier controller require-path setup error launched no guest and has
separate exit-1/no-leak receipts. Box ID/state/expiry/stop receipt are null.

2026-12-14 browser fps (M1 Chrome 158 headful, Threads, origin/main 9d8fe856b, 1-min load < 10; median/p10 over 2 s intervals of 30-60 s play, run scratch/runs/20261214T2040Z-fps-sweep): median 59.0 fps, p10 35 (Enter restarts); guest 3.5 ms/present; in-game timer ~real time. Level 16 New Wave, holding Up. Enter needs a held key (down, 300 ms, up); a same-POST tap was dropped. Ready for desktop.

## 1.11a shareware build, app `elasto_mania_sw` (2026-12-14)

The redistributable build: Moposite's `elma111a_share.exe` (Wise installer,
SHA-256 `b52e556e…b43a78`; provenance and verbatim terms in
`test/binaries/SOURCES.md`). Fetch with
`node tools/fetch-candidate-corpus.js --id=elasto-mania-sw`; the installer is
unpacked by `tools/wise-extract.js` (never run) into
`test/binaries/candidates/elasto-mania-sw/Elma/`. Same size `Elma.exe`
(348,160 bytes) as registered 1.0 but a different build (title screen reads
"Shareware version 1.11a"); 18 internal levels plus `Lev/Tutor1.lev`,
`Lev/Tutor2.lev`. No `state.dat` ships, so a first launch asks for a name.

Headless route (current main + this registration, `--batch-size=200000
--tick-ms-per-batch=16 --copy-superops --entropy-seed=42 --screen=640x480
--no-close`, evidence `scratch/runs/20261214T1906-elma1-sw/`, `r9`-`r12`):

- Title waits for a key; Enter is polled and a short hold can be missed, so
  the route presses Enter at 120 and again at 250.
- "Please enter your name:" takes **WM_CHAR**, not DirectInput: send
  `keydown` + `keypress:CHARCODE` (e.g. `500:keydown:83,500:keypress:115`).
  Plain CLI `keydown` only queues WM_KEYDOWN; our TranslateMessage posts
  WM_CHAR only for Backspace (the browser delivers printable characters as
  keypress events), so headless keydowns alone leave the name empty. Not an
  emulator bug for the browser path.
- Enter → Main Menu (Play/Replay/Demo/Options/Help/Best Times/Editor) →
  Enter → Select Level lists "External File" and "1 Warm Up" only (fresh
  player) → Enter → Loading → Warm Up.
- Riding: Up alone drives the bike left into the start flag/wall
  (`r10/d-ride1.png`, `e-ride2.png`, timer 2.10 → 4.10 s). Space then Up
  turns and rides right over the hills, then the rider tumbles
  (`r11/a-start.png` → `d-right3.png`, timer 0.27 → 5.37 s). In-game timer
  advances with guest time.
- Escape in the main menu → "Do you want to quit?" → Yes exits with code 0.
  No order/nag screen appeared on quit.

Versus the registered 1.0 fixture: same menus, renderer and physics; the
shareware has fewer levels, no saved player (name prompt first) and the
shareware title. No crash, unimplemented API or emulator fix was needed.
Browser fps not measured (browser lock held by another agent).

## 2026-12-15: static `_ftol` stack/flags exactness (6384)

The default decoder's recognized static MSVC `_ftol` shortcut omitted the
original body's stack stores and integer flags. A gate/default discrepancy
at guest `0x43c77c` exposed this: the compiled original wrote 16 stack bytes
which default execution left stale. The native shortcut now performs the
original frame/control-word/FISTP stores and loads and ADD/OR flags. The
regression compares every scratch byte and EFLAGS against an instructionwise
page-straddling copy; the old module fails, the correction passes. The full
build, imported `_ftol`, caller check and uop case in both clocks pass.

Historical full-memory causal controls preserve all inequalities and show
all 241 corrected stack/register/FP boundaries equal. The 12-MiB translator
arena still allocates guest VA and adds 3,072 PTEs, so this is **not** an exact
app-gate win. No gate is enabled and no qualifying instruction matrix or
speedup is claimed. A fresh corrected CLI route earns gameplay and a batch
1051 snapshot. Fresh native END1291 D/N match all 512 MiB, 5,149 saved
mutable globals and host parts; G matches stack/register/FP and all 375
existing pages but retains its 12-MiB guest mapping. All host backing bytes
match, with two gate setup commands retained as run-loop bookkeeping
differences. The heavy WARP misses END and remains failed data. See
[the detailed result](../perf/elasto-gate-exact-6384-20261215.md) and
`scratch/runs/elasto-gate-exact-20261215T6384/` for source/module pins,
negative controls, recovery and final endpoint/publication receipts.

## 2026-12-20 public shareware regression

Fresh Shareware 1.11a CLI and normal Worker browser reach Warm Up, respond to
riding input and emit nonzero audio. CLI ordinary Quit exits 0 without leaks.
Browser Quit reaches the shareware registration page; a fresh route waits
12 seconds, then Escape/Enter yields guest exit 0, Worker retirement and
memory release. The historical claim that no order page appears must not be
generalized to this run. Source pins, failed closure
checks and remaining performance gaps are in
[the public regression report](elasto-public-regression-20261220.md).

## 2026-12-31 current-module light CLI regression

Run `scratch/runs/P1-elasto-current-light-cli-regression-20261231T2110/`
passes a bounded rendering/input check of the existing original Shareware
1.11a files (`elasto_mania_sw`), using maintained `test/run.js`, Node24.18.1
and module `bb0377163d548463016d8f07a5c66a18a4b114618de1885ed62dbb38a7688c29`.
All167 compiler and196 canonical input hashes match the retained published
P0 build receipt. Runtime HEAD is `fea9968ecabdca80f28de3ce13ba11448a6981ba`.
No verified current-module hermetic Elasto snapshot was identified in the
relevant maintained notes; the historical current-entry seed uses an older
module. This run uses a small fresh boot and never rewrites snapshot identity.

Personally reviewed640x480 frames show Shareware1.11a title, empty name
prompt at350, actual `box` text at394 after balanced guest key/WM_CHAR
input, and Main Menu at440. Warm Up at1075 shows the rider beside the
starting tree and timer `00:10:40`; at1160 the rider faces the other way,
the tree/camera position has changed and the timer reads `00:13:24`.
Ordinary Space1085–1100 and Up1110–1140 inputs precede that later frame.
The name pair proves a direct ordinary input consequence; the gameplay pair
also shows visible progress, without claiming a neutral control comparison
or level completion. All input is emulated Windows guest API compatibility.

Separate ROOT CLI authority allowed exactly one run. Nonblocking emulator
slot1 and `tools/native-supervise.cjs` bounded it to55seconds with60seconds
for cleanup; actual whole invocation took5.188seconds. CLI stopped at the
1170-batch bound, exit0/null signal. Supervisor reports `leaked:false`,
completed output pipes and a released slot; disk sampling stayed above
9.49GB, with the existing memory/disk guards preserved. Command, exact
input, six selected frames, module, source/media pins, exits and cleanup
evidence are retained in the run. No production change or rebuild occurred.

This establishes only the named CLI rendering/input route. It supplies no
browser, audio, normal Quit, speed/performance or whole-P1 qualification.
Earlier public-browser results and all closed scopes remain unchanged.

## 2026-12-31 published menu-repair build: ordinary CLI input and bounded Quit attempt

Run `scratch/runs/P1-elasto-current-build-ordinary-cli-20261231T2250/`
uses actual published `0b876299c5973fa6ac6899772f77bbebc9366c81` and normal
module `238e520f9562de85eb90bb458a07ba13eaa29f43f4203c964059899f9d33426f`.
The SimCity repair author's normal locked Node24 FULL and affected checks
pass, with actual zero exits and publication confirmed. All167 compiler
and196 canonical physical hashes match Git and that author's source binding;
only `src/09c5-menu.wat` changed from the previous Elasto CLI build. Both
shipped modules and compiler facts match the FULL receipt. Candidate6889
and historicalBB are not presented as this new build. Relevant production
working-tree diff is empty. This worker changes only this note.

The maintained Shareware1.11a route and13 existing media pins authenticate.
ROOT's distinct local native grant admits exactly one original. Personally
reviewed current640x480 frames show title, empty name, typed `box`, Main Menu
and Warm Up. Space1085–1100 and Up1110–1140 are actually dequeued/dispatched;
the1075/1160 pair shows rider reversal, shifted tree/camera and timer
`00:10:40`→`00:13:24`. These exercise emulated Windows guest-input
compatibility. No level completion or controlled physics comparison is claimed.

Four balanced ordinary Escape presses at1170,1210,1250,1290 are dispatched.
Personally reviewed screens show “You Failed to Finish”, Select Level,
Main Menu and “Do you want to quit?” with Yes selected at1330. **Normal Quit
remains unproved.** Enter was only queued while frozen at23:01:51.359UTC.
The180-second controller deadline fired at23:01:52.893 before another guest
batch, sending SIGTERM. The subsequent outer tool attempt to resume was not
admitted: neither the command journal nor CLI log contains frozen-off or
delivery of that final Enter. There is no guest `[Exit]` record. The CLI's
process code0 follows its logged orderly SIGTERM handler, so it is not
evidence of guest Quit. Controller, native supervisor and whole invocation
exit1/null; this failed scope is closed and was not repeated.

The author spent the finite lifetime reviewing frames and issuing separate
commands; no emulator defect or production fix follows from this shortfall.
Whole invocation was180.512seconds including frozen review, not a performance
measurement. Maintained `runControlled` inside `tools/native-supervise.cjs`
retains both actual EOFs, gzip completion and fsync. Native receipt reports
no tracked leaks; all four recorded local processes are subsequently absent
and the nonblocking emulator slot is free. Disk sampled minimum7.932GB
exceeds the unchanged6GB floor. Fresh2218 guards and finite185/195-second
native runtime/cleanup bounds remain unchanged. Ten selected named frames,
exact22 command exchanges, tested module, source/media proof and honest
terminal receipts remain ignored in the run; `result.json` is written last.

The prior2110 run remains a5.188-second max-batches stop, not normal Quit.
This new run proves the named current-build rendering/input/menu path only;
the requested whole Quit check is **incomplete**. Browser, audio, performance,
earned completion and final guest retirement are not established. No API,
remote host, box, lifecycle operation, download or media generation occurs.
Box ID, state, expiry and stop receipt are all null.

## 2026-12-31: reserved ordinary Quit, delivered Enter and guest Exit 0

Run `scratch/runs/P1-elasto-quit-queue-resume-20261231T2314/` fixes the
run-local operator procedure from the closed2250 failure. No shipped emulator
source changed. The operator reserves gameplay review before60seconds, the
Escape route before100seconds and final confirmation before120seconds.
One confirmation action serially awaits queued Enter and immediately resumes
through the existing bounded driver, removing the separate operator/tool gap.
These are two existing protocol commands; an intervening failure still closes
the scope without delivery credit. Controller180/native185/cleanup195 limits
and the2218 resource guards remain unchanged.

Five in-process cases execute the maintained driver and control-session
framing/serialization with stream transport doubles: queued-only completion,
the combined delivery sequence, serialization crossing the driver deadline,
late gameplay review and late final confirmation. They pass without native
fixtures or game runs. The proof parser also rejects the actual2250 SIGTERM
log, missing delivery, nonzero guest exit and incomplete EOF. Its positive
trace is only a parser test vector. A first test clock-double error was
corrected and its output retained before the passing tests.

ROOT separately admitted exactly one fresh local original. Actual normal
module `238e520f9562de85eb90bb458a07ba13eaa29f43f4203c964059899f9d33426f`
and the published0b876 engine authenticate against the existing author's
locked FULL and focused receipts, all167 compiler/196 canonical inputs and
the13 media files. Runtime HEAD23bcade changes only documentation. The
maintained seed supplies ordinary emulated Windows guest input. No rebuild,
snapshot, media download or earlier endpoint reuse occurred.

The same author personally reviewed Warm Up1075/1160 before starting Quit:
rider reversal, shifted tree/camera and timer `00:10:40`→`00:13:24` follow
Space/Up delivery. Empty name→`box` also shows an ordinary input consequence.
Four balanced Escapes reach failed-finish results, Select Level, Main Menu
and Quit Yes. The author personally reviewed Yes before confirming.
Final Enter's queued ACK at23:22:45.907UTC is followed by the resume request
at23:22:45.910 and frozen-off ACK at23:22:45.913. The actual CLI log then
records batch1330 Enter injection, dequeue32, focus routing and
DispatchMessageA, followed by **`[Exit] code=0`**. No signal shutdown appears.
Matching MSG fields are observations, not a claimed cross-stage event ID.

The whole invocation completes in38,219ms, exit0/null signal; controller
passes, both pipes reach real EOF, gzip/fsync complete, and the native owner
joins0/null with `leaked:false`. All four recorded process identities are
absent, the nonblocking slot is free and sampled disk stays above8.816GB.
The prior2250 queued-only/deadline failure remains failed and closed. This
fresh run establishes the named CLI gameplay/input and ordinary guest Quit
route; it adds no level-completion, audio, browser, performance or whole-P1
qualification claim. Box ID/state/expiry/stop receipt are all null.
