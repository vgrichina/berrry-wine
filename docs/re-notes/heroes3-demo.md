# Heroes of Might and Magic III Demo

## Natural-retirement ordering and native qualification (2026-12-31)

[Bounded ordering preparation and actual native qualification](heroes3-natural-retirement-20261231.md):
nine affected ordering groups, 24 actor/phase groups and explicitly authored
32 composed/six census groups pass. Actual native normal and retained-memory
refusal cases preserve both full RAW16host7alias/input censuses, maintained
finish behavior and later joins. All 107 unique files / 308 source pins and
16 recorded remote PIDs verify with exact seven-lock release. The fresh original
was never admitted before its full-window start limit: attempts0/finish0.
The prior premature original audit and current local refusals remain preserved;
no emulator defect or production-code fix was established. ROOT bounded the task
and retained the clean host for SimCity; performance remains PARKED.

## After-Cave native prerequisite failure (2026-12-31)

[Current stage and failed native boundary](heroes3-after-cave-window-20261231.md):
current P0/source/original assets authenticate; affected phase24/binder14 pass
with exact current proof reuse. Cold staging and readback pass, but the native
fixture exits1 at an evidence-existence check. All three possible files exist
in final custody; the exact missing runtime path remains unproved. The scope
is closed without replay. Original gameplay/audio/input/Quit/censuses/finish
remain UNRUN (attempts0/finish0). All unique evidence is retained and ROOT
verified physical release and normal archive. Performance remains PARKED.

## Current public caller and cold stage (2026-12-31)

[Fresh current preparation and verified cold stage](heroes3-durable-current-public-20261231.md):
affected phase24/binder14 pass with authenticated current proof reuse;
308 staged pins and eight unique metadata files verify with complete RAW
custody. Cave's release and native/original grants missed the strict11:20Z
start limit, so gameplay/audio/input/Quit/censuses/finish/whole remain UNRUN.
ROOT archived the prepared box; performance remains PARKED.

## Local caller preparation (2026-12-30)

[Fresh post-cleanup caller controls](heroes3-after-owner-cleanup-preparation-20261230.md):
current release and original assets authenticate; 59 fresh caller/support sources
compose the reader and cancellation-inventory repairs. Callback33, reader7,
inventory10, local persistent-queue finish2, phase-contract24 and transport8 pass.
Distinct ROOT box/phase grants remain prerequisites; original gameplay is UNRUN.

[Fresh light scope closed before allocation](heroes3-light-original-after-irc-20261230.md):
current 167 compiler inputs, 196 static files and 30 local media pins authenticate.
Historical CLI disk admission fails; maintained remote caller lacks fresh
worker/run guard context and phase handoffs. Gameplay/audio/input/Quit are unrun.

[Direct-owner reader repair](heroes3-owner-read-fix-20261230.md) passes seven local checks on the production host class. It fixes the operator expression from the closed startup attempt; original startup and gameplay still need a fresh runtime.
[Cancellation-marker inventory repair](heroes3-cancel-inventory-fix-20261230.md) passes ten local filesystem checks while retaining the existing caps, symlink rejection and unrelated unknown-file errors.

## Current published-source battle attempt (2026-12-22)

[Fresh battle preview and actual storage blocker](heroes3-current-battle-20261222.md):
current-source reader benefit verified; newly earned 200-batch AutoCombat window
shows enemy movement. Full capture fails admission, then the ordinary run hits
the live 8 GB disk guard before normal Quit. Fresh sound, participating DD, full
record/END/exact replay and a fixed-work entry remain unproved.

## Fresh public regression and normal Quit repair (2026-12-20)

[Fresh original gameplay and causal repair](heroes3-public-regression-20261220.md):
Tyris moves to the chest, equips Breastplate of Petrified Wood (defense 1→2),
and emits nonzero audio. Normal Quit exposed speculative compiler reads of
an unmapped untaken successor; a byte-probe decline plus immediate formation
exit repairs it. Fresh original CLI and default-Worker browser routes then
exit with guest code 0; the final browser also releases guest memory and
closes with native exit 0 and no tracked leaks. The interrupted browser
scope's missing native receipt remains explicitly unknown in the report.
The maintained perf measurement entry validates; current quiet-box performance
and physical audio quality remain unqualified.

## Frozen adventure-map recording (2026-12-16)

The original 20 ms per batch capture had 76 distinct RGB images in 1,121
samples. The map often held an image for 15–16 batches (300–320 ms).
The [walk loop](heroes3-walk-clock-dependency-diagnosis-20261203.md)
starts a fresh deadline on each substep, so charging an entire tick for
every early yield can stretch the walk.

For this demo, use [guest present recording](../design-frozen-recording.md#headless-cli-recording-at-guest-presents)
with `--clock=service --cpu-blocks-per-second=50000000 --batch-size=150000
--thread-slices=1`. At 50 million blocks/s, the two-target walk from the
castle captured 45 presentations in 2.193 guest seconds. The file has 47
frames including the initial and terminal screens, with 40 distinct RGB
hashes. Walking substeps recur around 50 ms apart. There are also same-ms
bursts and idle map updates around 180 ms apart.

Replaying the same batch inputs from the same scenario snapshot at 150
million blocks/s reached the same destination with 40 presentations in
1.457 guest seconds. The walking intervals still include 49–51 ms gaps.
The different CPU rates also change the guest duration of a button hold
scheduled in batches. These are recording checks, not host FPS benchmarks.

Local evidence lives in `scratch/runs/20261216-heroes3-video/` (old take),
`scratch/runs/20261216-heroes3-service/` (scenario.wasnap, short.ndjson,
short-lossless.mp4) and `scratch/runs/20261216-h3-clock/` (rate150.mp4).

- [2026-12-12 default browser: owned Christian selected; primary SIGTERM before destination input](heroes3-browser-first-hero-movement-20261212.md).

## Browser audio delivery: graph output and repeated menu refill observed (2026-12-11)

Run `scratch/runs/heroes3-browser-audio-20261211T2984/` reaches the visible
original main menu in headful Chrome 151.0.7922.108 on this Linux box. **The observed
browser graph delivers nonzero post-gain output and repeatedly refills the
original menu ring; no sink/API fault was demonstrated, and no production
repair was made.** This extends the CLI source/tap result below without
qualifying physical speakers, sample-perfect continuity, tempo, sync or
Windows parity. No decoder proof was repeated.

The registered app is selected through a restored cosmetic launcher option
(the existing browser tools use the same remedy for apps removed from the
desktop picker), then Launch receives trusted pointerdown/click events.
No guest menu button, New Scenario or gameplay input is sent. Original
media, INI/registry defaults, gains, clock, caps, driver and browser thread
selection remain in use. The default Skip intro checkbox has no applicable
`skipIntro` entry for this app. Scope 4 observes the original 45056-byte
stereo intro ring before the menu. Node is 24.18.1, guest memory 512 MiB;
the page has real guest Workers and shared memory. There is no mute flag,
forced resume/Play/gain, microphone access, graph replacement or recording.
Only the existing generated-game master analyser is sampled (256 floats,
once per second); retained output is small numeric summaries, not PCM media.

- In scope 2, the running AudioContext advances 45.371791 seconds across 46
  observed menu samples. Its existing master analyser, downstream of the
  voice, pan, wave bus and master gain and connected to `ac.destination`,
  has RMS 0.015842..0.151349. Wave/master/voice gains are 1. This is actual
  browser graph output before the device, distinct from the earlier
  synthetic pre-gain/pre-device tap and from physical sound.
- The original 22050 Hz mono s16 menu ring is 8832 bytes (0.200272 seconds).
  Scope 2 records 460 changing, nonzero ring fingerprints at 4416-byte
  refreshes over 45.957355 seconds. Offsets strictly alternate 0/4416;
  refresh gaps are 64.310..135.125 ms, median 99.830 ms. Worklet progress
  advances from 851968 to 2852864 bytes in one epoch, at 44100 bytes per
  AudioContext second. That is a consumption-domain check, not a game-speed
  or music-tempo claim. Cursor values remain aligned and inside the ring.
- Fresh scope 4 independently observes 219 worklet menu refreshes, the
  BufferSource-to-worklet promotion and continued graph output. The first
  promoted descriptor has cursor 0 with **null progress** before its first
  render acknowledgement; it is not an audible position. Subsequent
  acknowledged observations have monotonic consumption and no refreshed
  half containing the sampled play cursor. Separate reads can straddle an
  audio quantum; this is not sample-perfect underrun detection.

The loaded DirectSound code connects Unlock's written offset/length to
`voice_refresh_ring` and then `playRing(..., loop=2, write)`. Routed refreshes
update the descriptor rather than restarting a BufferSource. The browser
observations cover that refill boundary and host/worklet play cursors.
**Browser Lock/Unlock EAX returns and guest write-cursor outputs were not
captured:** the attempted Worker import observer attached after instantiate
(`instances=0`). The loaded WAT computes the write cursor as an aligned
15 ms lead, 660 bytes for this format, modulo the ring; this is source
inspection, not a measured browser return or a Windows hardware oracle.
Earlier CLI paired Lock/Unlock evidence remains separately qualified below.
No lost-refill, cursor-wrap, retired-callback or gain fault is demonstrated
by the retained browser observations. Gapless delivery and protected service
calibration remain unqualified; no clock/service-price tuning was attempted.

Identity is pinned at actual page `WebAssembly.compile` and instantiate:
scope 2 SHA-256 `157013e6bf75e986861bef210af1d0340f18e4fc1369959d654cec9951d4e3b5`,
scope 4 `0285018077c86703387793fd7993c84b154fe3f15888b9bd824903a44dda0998`.
Both source-compile from the shared checkout at Git `621d276f9`, with another
worker's pending message-queue edits; **neither is claimed as clean main**.
Actual page source-response hashes and relevant diffs are retained. The
AudioWorklet script body is absent from the page response observer, so its
exact executed source hash is unknown; page/module pins do not close that gap.

Scope 1 failed the pre-guest region-layout guard (old artifact versus pending
generated mirror); it also lacked the cosmetic H3 option and proves no H3
execution. Scope 2's constructor observer missed a cached function and was
attached live at 53.516 seconds; earlier audio is unobserved. Scope 3 closed
UNKNOWN when an authored polling diagnostic contacted a naturally retired
intro Worker; its partial graph data is excluded. No stale endpoint was reused.
The later scope-3 helper stopped at its dead-PID check before any connection.
Scopes 2/4 close normally; all four browser exits are 0/drained, all local
servers are stopped/drained, and tracked PIDs are absent. The run-local audit
checks the bounded evidence. Its initial assertion incorrectly treated the
unacknowledged seed cursor as audible; the retained first-render record and
router source justify the corrected distinction. No tracked tests/build
claim accompanies this documentation-only result. No Boat box was created;
box ID/state/expiry/stop receipt are null.

## Original startup audio: initial PCM verified, pacing unqualified (2026-12-11)

Run `scratch/runs/heroes3-original-audio-20261211T2976/` starts the registered
original demo with unchanged EXE/native DLLs, media, INI and registry defaults.
No input, New Scenario, gameplay, snapshot, capture/replay recovery, audio
override or clock/rate/batch change occurs. The verdict is **nonzero initial
intro and menu PCM reaches the passive host output boundary; no demonstrated
guest API/resource/PCM corruption fault and no production fix**. This does
not establish Windows decoder parity, physical audibility, tempo or sync.

The actual main `WebAssembly.compile` and `instantiate` bytes are SHA-256
`92b07e9c316302287fd6cbd248c762a8cb3730016cae55bafa8d11bb8f3aba9f`.
Both successful scopes compile the 157 Git WAT/WATX inputs at published
`2b3485b0c3049fd06eba8351a502d4cab0cde83f` in RAM, excluding another worker's
pending message-handler edits. No module or source-tree copy is retained.
The 141 runtime read pins recorded after compiler preload match that commit;
this is not an exhaustive compiler/host read-closure claim. All 28 regular
files in the original demo directory match before/after hashes. Four unrelated
dangling, non-manifest symlinks are recorded separately and left untouched.
Node is 24.18.1; cooperative threads, 512 MiB guest memory, default 1000-block
batches and service clock at 5000 blocks/s remain unchanged.

Observed paths, rather than a presumed Miles path:

- The guest first tries `open D: type cdaudio alias CD` twice (MCI return 276)
  and absent `D:\hEroEs3\daTa\HeROeS3.VId`, then successfully opens the
  registered `data\Video.vid` and `data\heroes3.snd`. The VID directory and
  actual reads identify `3DOLOGO.SMK` at `0x88b510`, followed by
  `NWCLOGO.SMK` at `0x33b218`; both have `SMK2` headers. Native
  `SMACKW32.DLL` at runtime `0x998000` calls the DirectSound bridge. The
  intro secondary buffers are PCM tag 1, 22050 Hz, stereo, 16-bit, alignment
  4, 45056 bytes, flags `0x18080`. First nonzero guest ring SHA-256 is
  `c183ee16ad9344a5ec19ebc59e24c26ad8ab436dc369828e0ddb7713f855dac0`
  (7828 nonzero samples); the original voice gain is 0.5514422023817437.
- Original `MSS32.DLL` loads at `0x840000`, requests `DSOUND.DLL` and its
  `DirectSoundCreate`/`DirectSoundEnumerateA` entry points, and creates the
  service thread at `0x8414a0`. It discovers and loads native `MP3DEC.ASI`;
  its DllMain is `0xcbafc0`, locating the image at `0xcb3000` from original
  entry RVA `0x7fc0`. Loading alone is not decode proof: at the intentional
  stop the service thread's actual EIP is `0xcb6aad`, inside that image.
- The original music loader opens `mp3\MainMenu.mp3`, handle `0x7000000a`,
  and successful reads name `c:\mp3\mainmenu.mp3`, including offsets 0,
  `0x4800`, `0x9000`, `0xd800`, `0x12000` and `0x16800`. Its Miles output
  is the original secondary buffer `0x08222050`: PCM tag 1, 22050 Hz,
  mono, 16-bit, alignment 2, 8832 bytes, flags `0x180e0`, looping Play,
  original voice gain 1. This is separate from the stereo intro rings.

The run-local observer forwards every original import argument/return and
records all eight native Lock arguments (the generic trace's metadata prints
only five). Main and cooperative instance returns are paired. The audit finds
779 successful Locks, 778 successful matching Unlocks (123 wrapping Locks),
and 249 successful Plays. One final 4416-byte Lock has returned successfully;
the guest is still filling it when the run is deliberately stopped, so no
following Unlock is claimed. Every observed API entry has its return. The
three `DSERR_CONTROLUNAVAIL` results are SetVolume on a primary buffer without
volume control and SetPan on intro buffers without pan control; subsequent
playback proceeds. No `waveOutOpen`/Write/completion or WinMM codec request is
observed on this path; the enabled callback-lifecycle ring reports zero events.
DirectSound streaming uses cursor/Lock/Unlock refills rather than WOM_DONE.

All 100 retained early passive output spans match their corresponding source
ring snapshots byte for byte. The separately retained first-menu boundary
observation matches the mono ring snapshot for all 818276 output bytes:
SHA-256 `2b5fe96c508f22f13d2b236fe73538ac3d7abe0448b0e55846a3915834ab0817`,
307901 nonzero samples, range -6754..7391. This boundary is before gain/device
rendering, and its source is the host-maintained snapshot of guest ring bytes,
not an independent Windows decode oracle. The output window represents
18.555011 abstract seconds while the entire ring holds only 0.200272 seconds
(each 4416-byte refill holds 0.100136 seconds). Thus the unchanged service
clock permits many ring laps between refills; this run cannot qualify continuous
or correctly paced playback. A laptop browser/device run measuring actual
consumption against refill times is the next condition for tempo/continuity
acceptance. No service-price or gain workaround is applied.

Scope 1 failed before guest startup because the authored inventory followed a
dangling symlink, leaving the preload without its identity file; native exit 1,
no leaks. It supplies no runtime proof. Fresh scope 2 stops after initial intro
PCM at batch 7500; fresh scope 3 stops after first menu PCM at batch 28500.
Both Quit/native exits are 0 with no tracked leaks. Their two selected PNGs
are black surfaces with a cursor and do not prove a visibly presented menu.
`verify.cjs` audits the retained API/PCM/module/media evidence successfully.
No maintained code/tests changed, so no repair regression or full-build claim
is made. No Boat box was created; box ID/state/expiry/stop receipt are null.

## Sealed2297 publication path repair; new integration closed (2026-12-10)

[Run2588](heroes3-sealed2297-recovery-publication-fix-20261210T2588.md) publishes
`1ee26deea`: explicit run-anchored evidence paths with unrelated-cwd/decoy/
hostile-name fixtures; five Node24 focused checks and locked build pass.
ONE fresh file-only integration CLOSED before staging/selection on ordinary
missing2580 `part-101.tar`, reached through the new stopReceipt/prearchive-seal/
transport-batches dependency. No retry, reclassification or weakened checks.
Exact failed sources/drafts/logs remain; unselected inherited nextSegment32
fields are also recorded as stale. Separate preparation names index44/OWN2297,
696b/87segments each, with continuationReady=false. No CURRENT/generation in
unique2588; selected authority remains unique2556/v1-proved-sealed2265.
All1940final2580/1512protected older files and old generations pass before/after
SHA/length/fsync checks (3456unique); all1942parent/986original/721inputs988objects
and53historical-container-byte UNVERIFIED caveat remain. Actual44segment pair2297
and retained full-state proofs unchanged. No guest/capture/CPU rerun, box/contact,
workers or guest/input-state edits; no new performance/full2993/native5+5/corpus
claim. Bounded partial result; closed helper never retried.

## Actual paired capture through 2297; recovery publication blocked (2026-12-10)

[Run2580](heroes3-exact-capture-suffix-through2297-20261210T2580.md) seals actual ORIGINAL and independent RECORD each from
own2265 through2273/2281/2289/2297, indices40–43 only. Joined1945–2297:
49 genuine publications/522120 crossings/13878504 abstract guestms each;
44 segments, new4pub/45598cross/1193008ms each (interval publications0,1,1,2).
All eight native closures0/null/noleaks, full512zeros/8instances/live4469vs4468
plusdepth0/19HOST23chunks/alljoins/inputcoverage/pixels/genuinecanonical+
layercopy/exactheldmouse1queues and complete independent RECORD gzip audits pass.
All16 endpoint schemas and joined chains pass. Frozen3c/419runtime/ad3073dd+
twin4841/map0004/Node24.22.1 unchanged; no prefix/numericalrerun/deeperachievement.
The local pre-archive finalizer CLOSED on a relative-path ENOENT; a mandatory
cleanup helper then CLOSED on idle!==running. Neither was retried. Existing
Boat client performed the first stop: bx_q8gc5f8x verified ARCHIVED unforced
AFTER twiceSHA/fsync evidence retention. All owned tar/object and eight evidence
tar+gzip byte recovery proofs pass. NEWunique2580 has PARTIAL.json only:
continuationReady=false, no candidate/integration/staging/CURRENT selection.
The successful selected recovery remains unique2556/v1-proved-sealed2265.
Unselected inventory preserves all1942parent/986original pins/721installed2504
inputs/988objects;53 historical deleted container bytes remain UNVERIFIED.
Prepared136pub/fiveUSER/sourceabstractclock/40diagnosticFAIL/priorwatchdogGAP
unchanged; captureCPU is not prepared performance. Full2993/100pub/native5d8+
5SM/corpus remain incomplete;696b/87segments each remain. Single bounded task stops.

## Frozen-runtime actual paired capture through 2265 (2026-12-10)

[Run2556](heroes3-exact-capture-suffix-through2265-20261210T2556.md) advances actual ORIGINAL and independent RECORD from their
own2233 through2241/2249/2257/2265, indices36–39 only. Joined1945–2265:
45 genuine publications/476522 crossings/12685496 abstract guestms each;
40 segments and new6pub/56594cross/1374926ms per phase. All eight native guest
closures0/null/noleaks; full512zeros/8instances/live4469vs4468+depth0/19HOST/
23chunks/alljoins/crossings/inputcoverage/pixel+genuinecanonical/layercopy/
exactheldmouse1+queues pass. Frozen3c/419runtime/ad3073dd+twin4841/map0004/
Node24.22.1 unchanged; no recent expanded-worker/code-cache runtime migration.
NEWunique2556 atomically selects v1-proved-sealed2265 AFTER executable candidate
recovery and full staged schema proof; selected verify/resume pass. All986
original pins/1680parent pins/721installed2504inputs/988objects remain;
53 historical deleted container bytes remain explicitly UNVERIFIED. Owned box
bx_v26dznxq archived after SHA/fsync retention; exact owned transport/header
recovery precedes duplicate cleanup. Prepared136pub/fiveUSER/sourceabstractclock/
40diagnosticFAIL/priorwatchdogGAP unchanged; captureCPU is not prepared timing.
728b/91segments each remain; full2993/100pub/native5d8+5SM/corpus incomplete.
No completedprefix/numericalrerun/deeperachievement/workers/oldfailedscope retry;
Diablo2552/2532 and shared historical evidence untouched. Bounded task stops here.

## Frozen-runtime actual paired capture through 2233 (2026-12-10)

[Run2548](heroes3-exact-capture-suffix-through2233-20261210T2548.md) advances actual ORIGINAL and independent RECORD from their
own2201 through2209/2217/2225/2233, indices32–35 only. Joined1945–2233:
39 genuine publications/419928 crossings/11310570 abstract guestms each;
36 segments and new4pub/45498cross/1231812ms per phase. All eight native guest
closures0/null/noleaks; full512zeros/8instances/live4469vs4468+depth0/19HOST/
23chunks/alljoins/crossings/inputcoverage/pixel+genuinecanonical/layercopy/
exactheldmouse1+queues pass. Frozen3c/419runtime/ad3073dd+twin4841/map0004/
Node24.22.1 unchanged; no recent expanded-worker/code-cache runtime migration.
NEWunique2548 atomically selects v1-proved-sealed2233 AFTER executable candidate
recovery and full staged schema proof; selected verify/resume pass. All986
original pins/1417parent pins/721installed2504inputs/988objects remain;
53 historical deleted container bytes remain explicitly UNVERIFIED. Owned box
bx_xe2zgguq archived after SHA/fsync retention; exact owned transport/header
recovery precedes duplicate cleanup. Prepared136pub/fiveUSER/sourceabstractclock/
40diagnosticFAIL/priorwatchdogGAP unchanged; captureCPU is not prepared timing.
760b/95segments each remain; full2993/100pub/native5d8+5SM/corpus incomplete.
No completedprefix/numericalrerun/deeperachievement/workers/oldfailedscope retry;
Diablo2532 and shared historical evidence untouched. Bounded task stops here.

## Disposable transport dependency fixed; 2540 integration partial (2026-12-10)

[Run2540](heroes3-disposable-transport-dependency-fix-20261210T2540.md) publishes
`ec3cbed2f`: explicit historical transport evidence retains original declarations
and verifies all721 installed inputs/all988 reconstructed gzip objects; absent
tars are honestly NOT verified. Full graph audit distinguishes closed finalizer
custody inventories from required inputs. Required closure1389/all986 original
map pins pass; Node20/24 focused fixtures and locked build pass.
The single NEWunique2540 candidate1413-file integration CLOSED during staged
inspection: an unvalidated `MEM` chunk lookup fails (frozen format uses `MEMM`).
No retry, selected generation or full staged proof; PARTIAL readiness is false.
Exact failed source/drafts/logs and prior2524/2528/2536 scopes remain unchanged.
Byte-only recovery proof precedes owned duplicate cleanup. All capture criteria,
frozen419 runtime pins and inherited numerical caveats remain. No replay,
new gameplay/timing/box/endpoint contact/workers; Diablo2532 untouched.

## Diagnostic-reference builder fixed; 2536 integration partial (2026-12-10)

[Run2536](heroes3-diagnostic-reference-builder-fix-20261210T2536.md) publishes
`f5c4ca953`: one reusable builder gives suite and resume identical explicit
diagnostic references, verifies and retains each diagnostic's own exact bytes,
and leaves ordinary runtime-pin traversal/conflict rejection unchanged.
Node20/retained Node24 fixtures and locked build pass. The single NEW2536
integration CLOSED before publication on a missing ordinary inherited pin:
2504 `part-052.tar`, 7659520 bytes, SHA256 `d58f817e…0e7a6bc`.
No pin was discarded or reclassified after failure; no retry, selected atomic
generation, recovery map, staging or full-state inspection occurred.
`unique2536/PARTIAL.json` explicitly says continuationReady=false; draft flags
have no authority. All460 files in the prior2524/2528 scopes were checked
unchanged twice by SHA/length and fsynced. Their failures and the sealed2201
pair remain intact. Full recoverability is not proved. No guest/native replay,
timing, new box, source/runtime migration or workers; Diablo2532 untouched.

## Atomic recovery metadata writer; 2528 integration incomplete (2026-12-10)

[Run2528](heroes3-atomic-recovery-metadata-writer-20261210T2528.md) adds a
bounded deduplicated pin-closure writer and fsynced atomic metadata generations,
with interruption/conflict fixtures. Static2524 analysis finds 57,024 Git reads
for297 unique Git paths and20.86GB implied hashing before deduplication.
The one2528 integration attempt rejected conflicting historical2524 resume
pins reached through a mistakenly traversable timeout diagnostic in its suite
draft. It CLOSED before any generation became visible and was never retried.
No new recovery/staging proof or continuation readiness is claimed. Exact drafts
and blocker are retained; original2524 failure/metadata/prearchive copies and
sealed2201 pair remain unchanged. No guest/native replay, timing, box or workers.

## Fixed-runtime actual paired capture through 2201 (2026-12-10)

[Run2524](heroes3-exact-capture-suffix-through2201-20261210T2524.md) advances actual ORIGINAL and independent RECORD from their
own2169 through2177/2185/2193/2201, indices28–31 only. Joined1945–2201:
35 genuine publications/374430 crossings/10078758 abstract guestms each.
All512MiB zeros/8instances/live4469vs4468+depth0/19HOST/23chunks/joins/
crossings/inputcoverage/pixel+genuinecanonical/layercopy/exactheldmouse1+queues
pass; all8newguestnative0/null/noleaks. Frozen3c/ad3073dd/twin4841/map0004/
Node24.22.1/419runtime and136pub/fiveUSER numbers, source/abstractclock,
40diagnosticFAIL/priorwatchdogGAP unchanged; captureCPU is not prepared timing.
Exact deduplicated transport 723545634B/77 boundedSHAparts; no historical
WARPs or source-tree copy. Unique2524 retains own2201
phase pins; recovery is incomplete after a CLOSED900000ms postarchive writer
timeout (never retried), with continuationReady=false; verify/staging not attempted. Box bx_fgymptn7 archived after SHA/fsync retention. Full2993/
100pub/native5d8+5SM/corpus incomplete;792b/99segments each remain.
Closed2516/2508/2504 diagnostics+1989origin audit preserved; initial2524 local
planner closed on current-source mismatch, separate exact Git-origin recovery
passed unchanged pins. Failed2484/Diablo2520 untouched; no prefix/numerical
rerun or workers.

## Fixed-runtime actual paired capture through 2169 (2026-12-10)

[Run2516](heroes3-exact-capture-suffix-through2169-20261210T2516.md) advances actual ORIGINAL and independent RECORD from their
own2137 through2145/2153/2161/2169, indices24–27 only. Joined1945–2169:
31 genuine publications/329438 crossings/8688501 abstract guestms each.
All512MiB zeros/8instances/live4469vs4468+depth0/19HOST/23chunks/joins/
crossings/inputcoverage/pixel+genuinecanonical/layercopy/exactheldmouse1+queues
pass; all8newguestnative0/null/noleaks. Frozen3c/ad3073dd/twin4841/map0004/
Node24.22.1/419runtime and136pub/fiveUSER numbers, source/abstractclock,
40diagnosticFAIL/priorwatchdogGAP unchanged; captureCPU is not prepared timing.
Exact deduplicated transport 645779092B/69 boundedSHAparts; no historical
WARPs or source-tree copy. Unique2516 has executable recovery and own2169
phase pins. Box bx_rmpptr5z archived after SHA/fsync retention. Full2993/
100pub/native5d8+5SM/corpus incomplete;824b/103segments each remain.
Failed2484/Diablo2512 untouched; no prefix/numerical rerun or workers.

## Fixed-runtime actual paired capture through 2137 (2026-12-09)

[Run2508](heroes3-exact-capture-suffix-through2137-20261209T2508.md) advances actual ORIGINAL and independent RECORD from their
own2105 through2113/2121/2129/2137, indices20–23 only. Joined1945–2137:
26 genuine publications/282520 crossings/7454780 abstract guestms each.
All512MiB zeros/8instances/live4469vs4468+depth0/19HOST/23chunks/joins/
crossings/inputcoverage/pixel+genuinecanonical/layercopy/exactheldmouse1+queues
pass; all8newguestnative0/null/noleaks. Frozen3c/ad3073dd/twin4841/map0004/
Node24.22.1/419runtime and136pub/fiveUSER numbers, source/abstractclock,
40diagnosticFAIL/priorwatchdogGAP unchanged; captureCPU is not prepared timing.
Exact deduplicated transport 568151986B/61 boundedSHAparts; no historical
WARPs or source-tree copy. Unique2508 has executable recovery and own2137
phase pins. Box bx_gxvcg48s archived after SHA/fsync retention. Full2993/
100pub/native5d8+5SM/corpus incomplete;856b/107segments each remain.
Failed2484/Diablo2500 untouched; no prefix/numerical rerun or workers.

## Fixed-runtime actual paired capture through 2105 (2026-12-09)

[Run2504](heroes3-exact-capture-suffix-through2105-20261209T2504.md) advances actual ORIGINAL and independent RECORD from their
own2073 through2081/2089/2097/2105, indices16–19 only. Joined1945–2105:
22 genuine publications/227886 crossings/6198771 abstract guestms each.
All512MiB zeros/8instances/live4469vs4468+depth0/19HOST/23chunks/joins/
crossings/inputcoverage/pixel+genuinecanonical/layercopy/exactheldmouse1+queues
pass; all8newguestnative0/null/noleaks. Frozen3c/ad3073dd/twin4841/map0004/
Node24.22.1/419runtime and136pub/fiveUSER numbers, source/abstractclock,
40diagnosticFAIL/priorwatchdogGAP unchanged; captureCPU is not prepared timing.
Exact deduplicated transport 489962407B/53 boundedSHAparts; no historical
WARPs or source-tree copy. Unique2504 has executable recovery and own2105
phase pins. Box bx_t2rg4fcp archived after SHA/fsync retention. Full2993/
100pub/native5d8+5SM/corpus incomplete;888b/111segments each remain.
Failed2484/Diablo2500 untouched; no prefix/numerical rerun or workers.

## Fixed-runtime actual paired capture through 2073 (2026-12-09)

[Run2496](heroes3-exact-capture-suffix-through2073-20261209T2496.md) advances actual ORIGINAL and independent RECORD from their
own2041 through2049/2057/2065/2073, indices12–15 only. Joined1945–2073:
17 genuine publications/182022 crossings/4993435 abstract guestms each.
All512MiB zeros/8instances/live4469vs4468+depth0/19HOST/23chunks/joins/
crossings/inputcoverage/pixel+genuinecanonical/layercopy/exactheldmouse1+queues
pass; all8newguestnative0/null/noleaks. Frozen3c/ad3073dd/twin4841/map0004/
Node24.22.1/419runtime and136pub/fiveUSER numbers, source/abstractclock,
40diagnosticFAIL/priorwatchdogGAP unchanged; captureCPU is not prepared timing.
Exact deduplicated transport 412294229B/44 boundedSHAparts; no historical
WARPs or source-tree copy. Unique2496 has executable recovery and own2073
phase pins. Box bx_u58cq393 archived after SHA/fsync retention.
Initial60s archive wait expired; the same unforced stop completed after69.809s,
confirmed by control-plane GET only; no stop or guest retry. Full2993/
100pub/native5d8+5SM/corpus incomplete;920b/115segments each remain.
Failed2484/Diablo2492 untouched; no prefix/numerical rerun or workers.

## Slim transfer and fixed-runtime paired capture through 2041 (2026-12-09)

[Run2488](heroes3-slim-transfer-and-capture-through2041-20261209T2488.md)
actually advances ORIGINAL and independent RECORD from their own2009 through
2017/2025/2033/2041, indices8–11 only. Joined1945–2041 has 12 authentic
publications/136454 crossings/3704551 abstract guestms per phase.
All512MiB zeros/8instances/live4469vs4468+depth0/19HOST/23chunks/joins/
crossings/inputcoverage/pixel+genuinecanonical/layercopy/exactheldmouse1+queues
pass; all8newguestnative0/null/noleaks. Slim exact334572974B payload (335400960B
tar transport) in36
boundedparts replaces the failed2484 wholearchive approach in a separately
authorized new scope; failed2484 was untouched. Runtime3c/ad3073dd/twin4841/
map0004/Node24.22.1 and136pub/fiveUSER numbers, abstractclock,40diagnosticFAIL
and priorwatchdogGAP stay unchanged; captureCPU is not prepared performance.
Unique2488 has executable slim recovery and phase-specific2041 ends. Ownedbox
archived after SHA/fsync retention. Full2993/100pub/native5d8+5SM/corpus remain
incomplete;952b/119segments each remain.

## 2041 suffix attempt: upload blocker, paired2009 unchanged (2026-12-09)

[Run2484](heroes3-fixed-runtime-capture-suffix-through2041-20261209T2484.md)
verified/staged unique2480 minimal recovery and prepared own2009 indices8–11
helper drafts. The finite180s archive upload failed; independent file inspection
found no archive. No initialization or guest ran, and the closed upload was not
retried. Paired boundary stays2009; no new publication/performance qualification.
Unique2484 retains executable recovery and the precise blocker. Owned box archived
after SHA/fsync diagnostics retrieval. Prepared136pub/fiveUSER numbers and caveats
stay unchanged; full2993/100pub/native5d8+5SM/corpus remain incomplete.

## Fixed-runtime paired suffix through 2009 (2026-12-09)

[Run2480](heroes3-fixed-runtime-capture-suffix-through2009-20261209T2480.md)
extends each phase's own 1977 state through 1985/1993/2001/2009, indices 4–7 only.
Joined paired 1945–2009 has 8 authentic publications/91656 crossings;
all 512 MiB zeros/8 instances/19 hosts/23 chunks/queues/input/pixel+genuine
canonical/layer-copy checks pass. No completed prefix or numerical window
was rerun. Runtime 3c/ad3073dd/twin4841/map0004/Node24.22.1 and 136-publication
five USER numbers/caveats remain unchanged; capture CPU is not prepared timing.
Unique2480 retains executable recovery and separate 2009 phase ends. The sole
owned box is archived after SHA/fsync evidence retrieval. Through 2993/native
five d8+five SM/corpus remain incomplete; 984 batches per phase remain.

## Fixed published-main active numbers and corrected prefix (2026-12-09)

[Run2472](heroes3-fixed-transfer-order-active-numbers-and-capture-20261209T2472.md)
earns fresh original-control seeds on published3c265875b with the actual
upload-order fix. Five independently prepared200k-batch active minimap windows
each complete136 publications: median18583.298ms USER, or136.6418971
USERms/publication; abstract guest duration40484635ms gives
fps=guestFps0.003359299151394103. Separate full23-chunk endpoint and complete
pixel/actual-transfer checks match. Actual coverage is34 large terrain changes,
38 terrain hashes; the inherited40-change diagnostic remains a caveat.
Paired ORIGINAL/independent RECORD1945..1977 seals four eight-batch segments
per phase,4 publications/46040 crossings, including large pan1958 and canonical
provenance on post-restore publication1963. Full512MiB/8 instances/19 hosts/
23 chunks/queues/input checks pass. Unique2472 retains executable phase-specific
recovery;1016 batches per phase and actual native d8/SM remain open. The owned
box is archived after evidence verification. A watchdog continuity gap is
explicitly retained; historical numbers and chains remain unchanged.

## Canonical transfer order after restore: cause and fix (2026-12-09)

[Run2468](heroes3-canonical-transfer-identity-restore-cause-and-fix-20261209T2468.md)
identifies2464's missing canonical transfer as a compositor ordering error.
Restoring dirties every derived cache; flushing the unused shared GDI backing
overwrote the window's real upload order with0. The maintained host now leaves
that order with actual guest uploads. A production host/restore/compositor
regression fails before and passes after, preserving transfer identities,
pixels, complete host-state digests and all guest bytes. Acceptance is unchanged.
No historical save is repaired or qualified: fixed capture needs a fresh seed
on published fixed main. ORIGINAL1905/diagnostic1913/paired1897 remain distinct;
2456 numbers and caveats remain unchanged. Full3001/native d8+SM remain open.

## Current-main2456 suffix: canonical provenance blocker (2026-12-09)

[Run2464](heroes3-current-main-capture-suffix-through1913-20261209T2464.md)
seals ORIGINAL1897..1905..1913, but the complete passive provenance check
fails at publication288: pixels and genuine frame-layer copy278 match,
while the canonical-directdraw entry is absent. First large pan1906/pub287
itself matches exactly. ORIGINAL is qualified through1905;1913 is diagnostic.
No new RECORD was launched, and the accepted paired boundary remains1897.
All unique evidence is retained and the owned box is archived. Frozen c844/
419 runtime pins and final2456 numbers/two advisory failures are unchanged.
Unique2464 pins the distinct endpoints and precise blocker; full3001 and
actual native d8/SpiderMonkey obligations remain pending.

## Fresh current-main active numbers and new capture series (2026-12-09)

[Run2456](heroes3-fixed-current-main-active-numbers-and-capture-20261209T2456.md)
earns fresh gameplay on published c84476383, canonical ad3073dd / twin4841eeee,
with genuine layer-copy receipts. Final200k-batch ordinary minimap scrolling
completes146 publications in each of five quiet-box prepared USER windows:
median15048.282ms, or103.0704247 USERms/publication. The abstract service5000
clock advances43470139ms, giving fps=guestFps0.003358627401674515; this is not
physical monitor FPS. Exact23-chunk endpoints and complete pixel/provenance
chains match. Actual mouse release is verified;34 large terrain changes and one
queued pointer move remain explicit diagnostic-gate caveats. The run note and
unique2456 recipe retain the sealed paired16-batch1881..1897 full-state prefix
(three publications; first large pan1906 is later) and remaining native/
whole-route obligations. Preliminary2m109-publication numbers and unpaired
ORIGINAL16 remain separate. Frozen paired1966 and diagnostic1974 are untouched,
incomplete historical data.

## Restored layer provenance cause and maintained fix (2026-12-09)

[Run2452](heroes3-restored-layer-provenance-cause-and-capture-fix-20261209T2452.md)
reproduces2448's missing frame-layer entry: the observer's canvas-keyed copy
WeakMap is lost while the layer's pixels survive snapshot restore. Maintained
code now persists actual copy receipts with layers and retires them on empty
clip clears. Frozen/current baseline fixtures fail and the fixed fixture passes
with identical guest memory/pixels and only receipt metadata added to renderer
state. Legacy1966 saves lack that association and remain unknown; no corrected
game capture or source-compatible historical recovery proof was established.
The paired prefix remains1966, sealed1974 stays diagnostic, and the frozen
source chain is unchanged. Unique2452 records the precise runtime blocker.

## Final capture attempt: provenance mismatch at 1974 (2026-12-09)

[Run 2448](heroes3-final-active-capture-suffix-through1985-20261209T2448.md)
sealed actual ORIGINAL1966..1974 with normal native closure and an exact
23-chunk join to its own1966 predecessor. Its separate unchanged verifier
failed: the first new publication has the same pixels and sequence as passive2396,
but lacks the latter's additional frame-layer provenance entry. The failed
check remains unresolved. No ORIGINAL14/15 or independent RECORD was launched;
the accepted paired prefix remains1966. The retained1974 endpoint still holds
the mouse button and its exact future input queue. Full capture and native
replay remain incomplete; see unique2448/resume.json for the distinct endpoints.

## Fresh independent full-state RECORD through 1966 (2026-12-09)

[Run 2440](heroes3-fresh-independent-record-through1966-20261209T2440.md)
seals fresh independent RECORD 1950..1958..1966 against existing ORIGINAL2432,
with full state, exact input joins and WARP transport/grammar equality.
Both phase chains now end at1966; the full corpus still needs1966..1985 and
actual d8/SpiderMonkey replay receipts. This uses frozen39f host plus the2396
patch, canonical7c3d, twin2666 and the old region map, differing from current
main; no source migration or new timing claim is made. Failed archived2432 RECORD
bytes remain untouched and unqualified. Phase-specific recovery is in
`scratch/perf-suite/heroes3_demo/unique2440/resume.json`.

## Local payload

The local-only candidate is the March 1999 demo. `h3demo.exe` is a PE32 image
based at `0x00400000`; its three native middleware DLLs are loaded from the
same candidate directory:

- `BINKW32.DLL`
- `MSS32.DLL`
- `SMACKW32.DLL`

The game also needs the `Data`, `Maps`, and `MP3` payload listed by
`heroes3DemoFiles` in `lib/apps.js`. The large archives are intentionally local
and gitignored.

The downloaded package is an outer InstallShield wrapper. The runnable setup
entry is the extracted `installer-engine/_ins5576._mp`, with the Disk1 cabinet
files mounted beside it. Starting the outer `Setup.exe` only tries to spawn a
second process, which this runtime does not yet support.

## Reproductions

Game startup:

```sh
node test/run.js --app=heroes3_demo --screen=800x600 \
  --max-seconds=45 --max-batches=10000000 --stuck-after=1000000 \
  --quiet-api --quiet-blocks --repaint-every=500 \
  --reg-export=/tmp/heroes3-game-registry.json
```

Installer Welcome (startup can take roughly 13,500 small batches):

```sh
node test/run.js --app=heroes3_demo_installer --screen=800x600 \
  --max-seconds=150 --max-batches=25000 --stuck-after=1000000 \
  --quiet-api --quiet-blocks --no-close \
  --input=1:wait-dlg-control:1:25000,2:dlg-dump:welcome
```

Record and inspect installer registry changes with:

```sh
node tools/registry-snapshot-diff.js defaults /tmp/heroes3-installer-registry.json
node tools/registry-snapshot-diff.js defaults /tmp/heroes3-installer-registry.json --manifest
```

The second form produces candidate `startupRegistry` records. Treat them as a
review list, not something to paste blindly: shell/MRU/uninstall values may be
installer bookkeeping rather than game launch requirements.

## Named addresses

Addresses below are original image VAs, obtained with `objdump -d -Mintel`.

- `0x004d1880`: WinMain wrapper. Creates the 800x600 window and calls the main
  initialization/game routine at `0x004c92d0`.
- `0x004c92d0`: main initialization and message/game loop.
- `0x004c9480`: calls the first virtual method on the object in `0x005fc828`.
- `0x0052f200`: that first virtual method. It initializes/tests the Miles
  digital driver using real `MSS32.DLL` exports (`_AIL_startup`, preferences,
  `waveOutOpen`, digital configuration, and sample allocation).
- `0x00505d90`: DirectPlay lobby initialization/registration helper. The byte
  at `0x005fcb0c` is the "launched by lobby" flag.
- `0x0059a7c2`: CRT `ExitProcess` call after WinMain has returned.

At the current DLL load order the native modules are normally relocated to
approximately `BINKW32=0x00617000`, `MSS32=0x00643000`, and
`SMACKW32=0x0069c000`. Re-check the loader log before using those runtime bases.

## Current result and ruled-out hypotheses

The game loads all three real middleware DLLs, patches their imports, reads the
LOD/SND/VID/MP3 assets, creates the Heroes III window, loads `mp3dec.asi`, and
initializes DirectSound buffers. It then returns through the CRT and calls
`ExitProcess`; the CLI canvas remains blank.

- This is not a missing `_AIL_startup@0` shim. The real decorated MSS export is
  found and patched.
- The DirectPlay lobby flag at `0x005fcb0c` remains zero under a byte watch.
  Pre-seeding a DirectPlay Applications registry key does not change the exit.
- Importing the complete registry snapshot written by a first game run does not
  change the second launch.
- Pre-seeding `First Time=0` and `Show Intro=0` does not change the exit.

The first game run adds the settings key
`HKLM\SOFTWARE\New World Computing\Heroes of Might and Magic® III Demo\1.0`.
The installer writes no game-specific registry values before the Welcome page.
A registry snapshot taken only at Welcome is therefore not an installed-state
snapshot.

The completed installer snapshot adds exactly six values across three keys:

- the default value and `Path` under
  `HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\h3demo.exe`;
- `DisplayName` and `UninstallString` under the matching Uninstall key;
- `AppPath=C:\Program Files\3DO\Heroes III Demo\` and `CDDrive=C:` under the
  New World Computing `1.0` key.

Importing this completed installer snapshot still produces the same clean
early game exit, so missing installer registry state is ruled out as the game
launch blocker.

## Audio callback and intro progress

The later startup stall was an audio-completion callback gap, not a Smacker
decoder failure. MSS opens wave output with `CALLBACK_FUNCTION` and callback
runtime address `0x651300` (MSS original VA `0x2100e300`). Before the fix,
`waveOutWrite` recycled 34,635 buffers while that callback had zero hits;
Smacker advanced only 13-22 frames before its audio-position cap stopped and
`SmackWait` spun indefinitely.

The browser audio host now queues `WOM_DONE` function callbacks when buffers
finish. A cooperative guest entry between slices invokes the callback through
the existing `CACA000A` save/restore continuation, so it never re-enters x86
on top of a live guest frame. The focused waveOut test covers that contract.

With the fix, a 15-second run recorded 17,081 callback entries, 162 Smacker
draws and 160 next-frame advances. A 45-second run crossed both post-video
returns (`0x4c96af` and `0x4c96dd`) and rendered the full Heroes III main menu:
`/private/tmp/h3-after-45s.png`. This proves middleware startup and intro/menu
progress, not adventure-map or combat gameplay; that stronger acceptance is
still open.

The browser needs the same cooperative completion pump as the CLI harness.
`lib/host-audio.js` deliberately queues `WOM_DONE` rather than re-entering x86
from an AudioContext timeout, but the page's `WineAssembly.run` loop originally
never called `hostCtx.pumpAudioCompletions()`. The result was a valid but frozen
3DO frame for at least 95 seconds. Pumping at the slice boundary makes the
startup movies advance and a normal dropdown launch reaches the main menu. In
page fullscreen the 800x600 guest surface is scaled to 1024x768, so the New
Game centre at guest `(650,80)` maps to page `(832,102)`. That click produces
the authentic Heroes III loading screen; the browser capture is
`/private/tmp/h3-browser-drive/after-new-game.png`.

The suspected 750ms last-window teardown is not involved on that successful
path. Instrumentation from startup through New Game found one live top-level
`Heroes of Might and Magic III` window throughout and `_lastWindowStopAt == 0`.
Do not add an H3-specific `windowlessGraceMs` without a different trace that
actually observes a windowless transition.

For deterministic CLI input, do not use the `click` action to skip these
movies: it queues mouse-down and mouse-up in the same synchronous harness
batch, while the successful browser gesture holds the button for about 120ms.
Use paired `mousedown`/`mouseup` actions in separate batches. With
`--batch-size=200000 --thread-slices=1 --tick-ms-per-batch=100`, held centre
clicks around batches 700, 1300, 1900, and 2500 cross the 3DO/NWC segments and
the menu is visible around batch 3050 (`/private/tmp/h3-path-3050.png`). A
500000-block slice is not an equivalent shortcut: it starves the completion
cadence, leaves a blank surface, and retires only 172 MMX instructions instead
of the codec's millions. Likewise `--thread-slices=0` prevents the Miles worker
from advancing startup. These are invalid acceptance/performance recipes.

Startup-video MMX counts and intro frame rates are not evidence about the
reported slow adventure map. The later replay below now reaches and interacts
with the map; keep profiling windows after the objective dialog is gone.

### Direct adventure-map replay and fixed blocker

A root-owned replay on 2026-08-25 used the valid held-input path rather than
same-batch `click` events:

```sh
node test/run.js --app=heroes3_demo --screen=800x600 \
  --max-batches=5205 --batch-size=200000 --thread-slices=1 \
  --tick-ms-per-batch=100 --quiet-api --quiet-blocks --no-close --no-build \
  --input=700:mousedown:400:300,702:mouseup:400:300,\
1300:mousedown:400:300,1302:mouseup:400:300,\
1900:mousedown:400:300,1902:mouseup:400:300,\
2500:mousedown:400:300,2502:mouseup:400:300,\
3050:png:/tmp/h3-menu.png,\
3500:mousedown:650:80,3502:mouseup:650:80
```

The menu capture is valid. New Game also registers: later frames move the H3
hourglass cursor onto the New Game artwork and the guest remains busy in its
map-loading path. This rules out a missed CLI click, frozen input queue, and
last-window teardown as the reason the map was never captured.

The first concrete post-click blocker occurs at batch 5161. Execution is in
the game's inflate-style decode routine at original VA `0x00597780`; the last
batch enters at `0x005979c9`, then the decoder reports an impossible next EIP
of `0x00000018` (previous decoded block `0x005977dc`) and traps on the zero page.
The last visible frame is still the main menu with the busy cursor. Treat this
as an emulator correctness failure during map loading, not as adventure-map
FPS evidence.

The exact stack-relative branch tail from `0x005979c9` has a focused synthetic
regression in `test/test-cmp-memory-jb.js`. It correctly exits when an unsigned
remaining count falls from 258 to 257, including the normal page-chain path.
Therefore the basic `CMP dword [ESP+14h],102h` / `JB` semantics are ruled out;
the remaining failure is not the guest decompressor's unsigned exit test.

The decisive comparison completed with a single passive hit counter at
`0x005979c9`. Arming any counter sets the generic debug-boundary flag, which
preserves guest state but makes both decoded-page fast paths return through the
main dispatch loop. Under otherwise identical input and batch timing, this run
survived batch 5161, hit the loop tail 6,460,520 times, and reached the authentic
adventure map by batch 4000. Captures at batches 4000 and 5150 show the complete
map UI and the demo's Welcome objective dialog:
`/private/tmp/h3-root-count-{4000,5150}.png`.

This A/B localizes the impossible `EIP=0x18` transfer to the decoded-page
fast-chain family rather than CPU flags, input, registry state, middleware, or
the game data.

The fast path exposed a run-loop boundary bug, not a bad page index. `$next`
parks a decoded-stream pointer in `resume_ip` when its 1,000-handler quantum
expires mid-block. If the enclosing fast chain had also spent the final block
budget, `$run` checked the exhausted budget first and returned to the host with
that non-architectural pointer still armed. The slice boundary then injected a
queued Miles `WOM_DONE` callback by saving registers and replacing EIP/ESP. On
the next `$run`, `resume_ip` took priority over the callback's EIP, so the
decompressor resumed on the callback stack and eventually returned through the
garbage value `0x18`.

The run loop now drains an already-started block before honoring an exhausted
block budget. `test/test-run-budget-completes-resume.js` directly seeds the
zero-budget/partial-block state and verifies no resume pointer escapes the call.
The existing multimedia callback and browser WOM_DONE-pump regressions still
pass.

The final uninstrumented replay, with both page fast paths enabled, reached the
adventure map by batch 4000 and completed batch 5165 without a crash. At exit it
reported 112,961,938 indexed desk trips skipped, 23,690,412 free adjacent
fall-throughs, 117,375,119 page-index hits, and only four full cache clears.
Captures were `/private/tmp/h3-resume-fix-{4000,4800,5150}.png`; the first and
last contained the full adventure-map Welcome dialog. The middle CLI capture
contained the H3 frame chrome but a blank play area. The same isolated frame
appeared in the debug-boundary A/B, so it was separate from the fixed crash.

A fresh uninstrumented focused acceptance after the host reboot reproduced the
strong result: 5,166 batches completed with 112,620,349 fast desk trips, 3,270
colors in the objective frame, and no crash. The strengthened acceptance then
clicks the real check button at guest `(400,414)`, captures the unobstructed
map, parks the pointer at the left edge, and captures the resulting normal H3
map pan. In the driven sample, 64.236% of the 600x560 map region changed while
only 0.303% of the fixed 190x600 right UI changed. Artifacts are under
`/private/tmp/heroes3-map-sample/` (`objective.png`, `map-idle.png`,
`after-left-edge.png`, and `settled.png`). This is real adventure-map input,
not loading or first-dialog validation.

The same driven run supplies a load-independent presentation/work sample for
batches 4100 through 4400. It recorded 101 guest `dx_present` events over 301
batches: one per 2.98 batches overall, with interval p50 2, p90 8, p99/max 14,
and 26/100 intervals at least 1.75x the median. The main thread retired
369,686,117 handlers and 40,930,916 blocks in the window; 178/301 batches spent
the full 200,000-block budget and 123 yielded. Treat those as deterministic
CLI cadence/work measurements, not browser FPS: the host load average was
16.39 at the end, the run was not headful, and its host flush cadence was
artificially gated by `--repaint-every=50`. No FPS number is supportable from
that sample.

### RGB565 LUT renderer loops

Adventure-map profiling identified a counted `src8 -> LUT16 -> dst16` family.
Six direct-table sites processed 2,509,014 pixels in a 4,250-batch replay. The
largest variant starts at `0x004714bc` and prefixes the same nine-op pixel body
with `mov ecx,[esp+0x40]`; with H418 disabled it entered about 3.25 million
times in gameplay batches 4100..4250.

H418 descriptor bits 1/2 now cover the 16-bit output and optional stack-loaded
table pointer. The stack value and its 512-byte table mapping are resolved once
per page/budget chunk; a destination that can alias the stack page is limited
to one pixel per reload. On the exact `0x004714bc` shape, a 16 MiB same-process
alternating benchmark measured 38.7 ms median enabled versus 1,317.9 ms with
all LUT super-ops disabled (+97.0% paired median). An unrelated RECT_RUN toggle
was +3.6% in the same session. The real replay processed 8,229,384 RGB565
pixels in 533,773 H418 chunks; `0x004714bc` fell to 448,144 chunk entries.
These are primitive-local and deterministic-work results, not browser FPS.

The 32-pixel arm selected by `0x47227c` is a different shape. It takes the
`0x47229d` arm and runs four groups of seven unrolled pixels plus one tested
pixel before the row tail at `0x472320`. An isolated uop prototype at
`648a6b87c` kept that tail in the compiled trace and folded 360,693 spans on
the 30-guest-second walk and pan replay. It preserved the guest-state hash,
301 markers, 900 run calls, and all replay import and export crossings.

Median paired process CPU fell 4.8% in V8 and 4.0% in SpiderMonkey on the
ARM64 Mac, and 8.3% in V8 and 2.7% in SpiderMonkey on the x86-64 bench box.
The SpiderMonkey x86 change fell within the spread of the three duplicate
control pairs. Both engines' native code was captured on both architectures.
The prototype uses the exact demo instruction bytes and remains outside the
shared runtime. These measurements cover replay CPU. Evidence and patch were
in `/private/tmp/h3-span32-20261205` (since lost, see the note below).

The follow-up matcher recognizes the decoded register, memory, and branch
pattern without using executable addresses. It found the forward arms at
`0x47229d` and `0x4726d6` and the reverse destination arms at `0x4724b6` and
`0x4728ef`. The three siblings added 33,558, 26,398, and 20,111 successful
folds in jump-table order, for 440,760 total on the same replay. Separate
fixtures exercised relocated code, alternate registers and palette offsets,
cross-page destinations, overlap, short budgets, and a changed branch.

The generic fold preserved the replay hash and every crossing. In three
paired Mac rounds, median CPU fell 6.4% in V8 and 5.6% in SpiderMonkey versus
the unoptimized control, and 1.3% and 1.4% versus the address-specific fold.
The x86-64 duplicate controls varied enough that the incremental gain there
remains inconclusive. Patches, replay results, and native captures from both
architectures were in `/private/tmp/h3-palette-matcher-20261205`.

A second recognizer matched the counted literal loop around `0x4714bc` and
reused the 32-pixel kernel when the remaining count was 32. It also accepted
counts from 16 through 31 with a bounded scalar loop. It guards the stack slot
that supplies the palette and falls back when the output could overwrite
that slot. This added 261,726 folds with the same guest-state hash and replay
crossings. With the four-arm fold active in both arms, the Mac CPU median fell
another 4.9% in V8 and 2.2% in SpiderMonkey. One SpiderMonkey pair was slower.
The counted extension was measured on the Mac.

The combined matcher and counted fold also ran in headful Chrome 158 on the
M1's ANGLE Metal WebGL backend with FSR1. Four 23-second samples used the
same authentic save and a fixed walk, left-edge pan, and recenter sequence.
Run order was control, folds, folds, control. The final captured frames
matched pixel-for-pixel in both pairs. Browser animation cadence averaged
60.1 FPS in both arms. Guest DirectDraw updates averaged 11.08/s for control
and 12.06/s with the folds. During the pan they averaged 27.11/s and 31.02/s.
The main guest Worker's `$uop_fast` sample share fell from 31.6% to 24.1%,
while its total busy fraction stayed near 97%. The test used an isolated
prototype with the option mask and guest counters read back from the Worker.
Raw profiles, captures and summary were in `/private/tmp/h3-browser-generic-20261206`.

**Status (2026-12-10):** none of these span/counted folds is on main; the
`0x47227c` switch loop is still listed as H3's largest head-unsupported case
in `docs/uop-tier-design.md`. The `/private/tmp/*-2026120[5-7]` evidence and
patch directories cited here and in "Palette span fold in the browser" below
no longer exist (tmp was cleared), so the prototypes must be rebuilt from
this description; only `scratch/runs/20261203-heroes3-local-webgl-codex/`
survives.

The earlier isolated blank middle frame did not recur spontaneously. Deliberate
left-edge panning can produce a mostly starfield/shroud map view with intact
chrome, but that transition was input-driven and stable after the cursor moved
back to the center. Do not attribute the old one-off frame to a primary/back
buffer bug without a new spontaneous reproduction.

InstallShield's Welcome handler yields for much longer than the synchronous
host `dlg-cmd` bridge permits. Repeated synchronous commands eventually corrupt
its in-flight stack and crash near `0x0040902e`. A `dlg-post-cmd` message remains
queued because this InstallShield loop is polling host input rather than the WAT
post queue; a raw command is polled but defaults to the top-level window instead
of the child dialog. Giving the command the dialog HWND explicitly is also not
enough. A real button notification also supplies the live button HWND in
`lParam`. The `dlg-input-click` action now finds that child and injects the full
`WM_COMMAND` through `check_input`; it deterministically advances Welcome to the
License page. Do not increase the synchronous round limit merely to force the
click through.

After accepting the license, `chkreqs.dll` imports COMCTL32 ordinal 17. The
Win98 COMCTL32 export table identifies that ordinal as `InitCommonControls`.
Before the ordinal resolver knew this mapping the generic unresolved-ordinal
diagnostic mislabeled it as `KERNEL32.#00017`; the import table in `chkreqs.dll`
is the authoritative module assignment.

The requirements helper then calls `ImageList_ReplaceIcon` and
`ImageList_GetIcon`; the runtime now retains per-entry icon handles and supports
the API's `i=-1` append behavior. With those paths implemented, setup reports
that the machine meets its requirements, accepts the default destination,
copies the complete game payload, and reaches the final shortcut/readme page.
The installer-produced tree contains `h3demo.exe`, the four middleware files,
the map, all 14 MP3s, and the complete SND/LOD/VID data set. No runtime crash or
unimplemented API occurs along that path.

## Where gameplay's x87 runs (2026-09-28)

On the adventure map (the `h3` route in `tools/uop-game-ab.js`, batches
4100-5101), the game thread T0 retires no x87: 585 of 1.19G dispatches. All of
it is on guest thread T1, the first thread created (start `0x8414a0`,
presumably the Miles mixer worker; not yet confirmed from its module). There
it is 47% of dispatches: 66.6M of 141M over batches 4100-4300 (`$th_fpu_mem_ro`
31.8%, `$th_fpu_reg` 10.8%, `$th_fpu_mem` 4.5%). T2 and T3 do nothing there.
Read it per thread: `--handler-hist --handler-hist-thread=1,3,2
--handler-hist-start=4100 --handler-hist-stop=4700` splits that window three
ways, one thread each.

`--x87-fusion` absorbs 79% of T1's x87 dispatches (66.6M raw down to 14.1M
raw plus 4.2M fused) and is off for this app by default. Numbers and the time
A/B are in docs/uop-tier-design.md §8.

Time, measured on the idle bench box (x86_64 V8, 2026-09-28): turning on
`--x87-fusion` with `--uop` already on cuts whole-run user CPU by 4.3%
(86.6 s vs 90.5 s; repeats agree to 0.03%), and the frames are identical.
The main-thread gameplay slice does not change, as expected, since the saving
is all on T1.

## The gameplay test's 2026-10 failure was the capture clock, not the game

`test/test-heroes3-demo-gameplay.js` began failing ("batch 4000 still resembles
the sky main menu") with nothing wrong in the game: on main the objective dialog
comes up between batch 4000 and 4050, and the test photographed it at 4000. The
map load is counted in batches, which are block budgets, so its end moves with
every change to block formation -- up by 4000 on 2026-08-26 (0610459e), still on
the loading screen at 4000 on 2026-09-25 (2b1e1bb0), map without dialog at 4000
on 2026-09-29 and on main. `--no-uop` does not move it. A plain bisect cannot
name one commit: 2026-09-02..09-21 stall in the 3DO intro on this route instead
(4001 batches in under a second). The test now photographs the dialog at 4600,
which it holds until clicked, and runs dismissal and the pan after that
(claude:65967384, `scratch/runs/20261006T0930Z-heroes3_demo-w4-testfail`).

## Threads mode: "sound stuck on repeat" under lazy-file latency (2026-10-06)

The user's report was audio looping while the game waited on file loads. Two
separate causes, both fixed:

- **Cooperative:** a main-thread lazy `ReadFile` park held the whole host step
  for the fetch, so the Miles thread stopped refilling DirectSound
  (537fa2a6; the Worker twin is e909298e).
- **Threads (the browser default):** with 150 ms or more of HTTP Range latency
  the 3DO/NWC intro audio repeats one ring lap (511 ms: 22 kHz 16-bit
  *stereo*, 45,056 bytes) for 20-30 s, and at 400 ms the video freezes on the
  3DO clip's first frame. It was not the park mechanics: an injected 400 ms
  main stall with eager files played fine, while any real `io_wait` park
  reproduced it. The cause was `07-decoder.wat` ignoring `LOCK`, so the
  guest's own lock-prefixed RMW and `xchg [mem]` were not atomic across
  Workers; a park shifts when Miles' service thread starts relative to
  Smacker's setup on main, which is what exposed the race. 2805fe86 makes
  them atomic under Worker threads only.

Ruled out on the way (so nobody redoes them): the AudioWorklet cursor (it is
right; b0003 is stereo), Miles' service re-entrancy counter at
`MSS32+0x4aee0` (idle at 0 throughout), VFS read data (VIDEO.VID directory
count 9 in both arms; the EOF polling at 0x96c130 is normal Smacker read-ahead,
the cooperative arm does it too), the guest clock (1:1 with the wall), and
`timeSetEvent` (the demo never calls it; its only `CreateThread` is Miles'
service loop at `MSS32+0x14a0`, a `WaitForSingleObject(event, timeout)` loop).

Measure it on the output, not on counters: `tools/record-probe.js --threads
--before-load=<delay Range fetches>` plus `tools/audio-loop-check.js` (STUCK-LOOP
vs OK). `tools/page-probes/arm-dsound-underrun.js` miscounted worklet-routed
rings as stale until 79d82607. Evidence:
`scratch/runs/20261006T1500Z-heroes3_demo-threads-lazy-audio-{before,after}`.

## Adventure-map control and a qualified present counter (2026-10-10)

On main 3fc7a885c the `test-heroes3-demo-gameplay.js` route still reaches the
playable map at batch 4700 (800x600, 200,000-block batches, 100 ms tick,
`--thread-slices=1`). Ordinary control works end to end: a click on the
Treasure Chest at guest (368,312) plots the path, a second click walks Orrin
there, the Chest dialog offers 1000 gold / 500 experience, and taking the gold
(336,365 then OK 400,477) moves the gold readout 20500 -> 21500. A
non-interactive `--input` replay at the same batches reproduces the gold frame
byte-identically. Evidence:
`scratch/runs/20261010T0430Z-heroes3-demo-control-frames`.

**What a present is here.** Over batches 4700-5100, `--present-distinct`
counted 62 presents on slot 1 and `--trace-api` saw exactly 62
`IDirectDrawSurface_Blt` calls to the primary (`0x08011008`), all from one site
(return `0x58dd8c`, in the presenter that the screen-update code calls at
`0x58dd20`). Every other Blt and all Lock/Unlock pairs target offscreen
surfaces; there is no Flip. H3 presents **on demand** (dirty rectangles): the
idle map presents once per 11-12 batches (its idle animation), motion and
dialogs come in bursts, and a static open dialog presents nothing (a 142-batch
gap). The present count is therefore screen updates, not a fixed-rate FPS.

Trace with `--trace-from` only: a `--trace-to` also windows the present
counting itself (RCT counted 80 of 36,866).

## Benchmark gameplay route (branch clock, 2026-11-30)

- Args: `--app=heroes3_demo --screen=800x600 --batch-size=200000
  --thread-slices=1 --tick-ms-per-batch=100 --branch-clock`, b=6000, window
  4790:6000 (adventure map). The `h3` entry of
  `scratch/runs/20261130-bench-more-apps/scripts/routes-A.json` has the inputs.
- Do not press Enter around 5300: it opens the hero screen. Scrolling at the
  left map edge scrolls into the black void; the route pans other edges.
- Frames: hero walking on the adventure map with edge pans in the window.
- Box E-core: window about 21 s user, whole run about 147 s. Every arm gives
  87813823 API calls, 6000 batches and the same end frame.

## Palette span fold in the browser (2026-12-04..07)

Prototype measurements of the span fold described under "RGB565 LUT renderer
loops"; that fold is not on main.

### Headful Chrome movement and hardware WebGL presentation (2026-12-04 UTC)

On an Apple M1, Chrome 158 reached the real 800x600 adventure map with the
guest in a Worker. The driver checked the menu, objective dialog and map
against their captured pixels. It dismissed the objective and clicked
`(400,340)` twice to plot and walk. Both optimization arms reached the same
visible map location. Starting army and gold differed after New Game.

Nearest used Canvas2D. FSR1 opened hardware WebGL through ANGLE Metal on the
M1 and scaled the output of the same DirectDraw renderer. In the repeated
walk diagnostic, the main guest Worker was busy for 92% of wall time and
`$uop_fast` accounted for 64% of its sampled busy time. The browser page
was busy for 14%. This profile points at the guest redraw as the hot path
for the tested scene. It includes early WebGL shader compilation and several
different walk destinations.

On the exact `648a6b87c` module, both browser comparison arms used FSR1 and
the same input. The HUD's steady guest-present samples read 5.11/s with
`0x26ffdb7` and 5.53/s with all four candidate bits (`0x3e6ffdb7`). Across
the full 12 s captures, which include path plotting, motion and idle screen
updates, the main DirectDraw slot recorded 72 and 93 presents, respectively.
The 1-minute host load also fell from 12.0 to 9.9 between sample starts.
These single laptop runs establish browser compatibility for both arms.
They leave the size of any walk-speed gain unresolved.

Evidence: `scratch/runs/20261203-heroes3-local-webgl-codex/`.

### Walk and edge-pan split, 2026-12-07

Five headful M1 hardware WebGL runs used the same authenticated save, FSR1,
and Wasm module with the mask verified in the Worker. The two initial
control passes produced 27.15 and 29.39 guest redraws/s on the repeated
left pan. In the four-run control/fold/fold/control bracket the means were
28.58 and 33.06/s for that pan, 31.07 and 32.06/s for the initial pan, and
7.68 and 7.66/s walking. The two candidate end frames and the duplicate
control end frame matched their controls exactly. The 32-pixel fold alone
was enabled. This supports a pan-specific gain with no walking win.

The exact guest replay showed 224,661 span folds through 151 marks and
450 calls. At the sampled 0x47229d trace, control has 1,104 words, while
the fold prefixes four words (opcode 151 plus operands) and retains the
fallback. ARM64 TurboFan and Ion both lower the pixel body to byte index,
halfword palette load, XOR for direction, scaled address, and halfword
store. Resolve direction once per span before testing paired stores. The
span guards and guest final flags/registers still need to agree exactly.
Measurements, raw uops and both native dumps were in
`/private/tmp/wa-perf-followup-20261206/` (lost).

A separate fixed-work CPU replay used the same diagnostic Wasm for both
arms, with the counted matcher omitted at build time to isolate the span
fold. Candidate runs each recorded 224,661 span folds and zero counted
folds. All ten runs matched the recorded guest hash with no mismatches.
In the four-run bracket, V8 process CPU fell 4.7% while walking and 4.6%
while panning. SpiderMonkey fell 6.7% and 13.0%, respectively, with walking
inside baseline variation. Both engines still emit the per-pixel direction
XOR in the diagnostic build. Raw CPU samples and native dumps were under
`/private/tmp/wa-perf-followup-20261206/h3/` (lost).

## Spin park (2026-12-08, run 20261208-h3-spin-park)

Before this change the clock-spin park never fired in Heroes III. The game waits by polling, and three things kept the detector from seeing it:

1. **The poll calls counted as work.** Each pass calls IsIconic, GetCursorPos, ScreenToClient, Enter/LeaveCriticalSection (and GetCurrentThreadId / GetWindowThreadProcessId). Each of those bumped `$spin_nonpoll_seq`, so no two reads ever matched.
2. **Too many read sites.** The adventure-map loop reads timeGetTime from 6 (ret, ESP) contexts per pass, and combat's `WaitUntil` 0x4d2290 from 5. The old 4-entry MRU missed on every read.
3. **Too much work between reads.** About 2,250 blocks pass between two reads of one context, against `$spin_work_max` = 64.

The loops:

- **Adventure-map main loop.** PeekMessageA at 0x4d1e25, timeGetTime at 0x418b4a and 0x407ab4, and a 180 ms animation deadline at 0x407aa8. Each pass runs the idle hook 0x4c8650, which calls 0x4e38f0: cursor timers, timeGetTime at 0x4e397d and 0x4e3a71, and a null event broadcast to every widget (about 70 virtual calls).
- **Combat `WaitUntil` 0x4d2290.** PeekMessage at 0x4d22d6, IsIconic, 0x52d8a0, the idle tick, and timeGetTime at 0x4d2355 until the deadline.

The trap to avoid: the AI's path search (0x4995f6-0x499bc9) calls the same idle hook every few blocks. The hook has identical registers and stack each time, because the search's progress is held further up the stack. Widening the detector without a pump requirement parked during End Turn, and Day 2 arrived 16-18 batches later.

The fix is general, not keyed to Heroes III addresses. A context counts as a polling loop only if a Win32-dispatched PeekMessage took the empty path since that context's previous read. Only polling loops get the two relaxations:
- the poll queries are not counted as work (`$spin_work_seq`);
- up to 4096 blocks may pass between reads, provided the guest stack in [ESP, ESP+256) and the callee-saved registers are bit-identical.

The MRU now holds 8 entries.

Headless results, from the batch-4700 adventure-map snapshot. The "off" arm is `4701:spin-park-k:0`. Frames are identical between the two arms.

| Phase | Parks | Blocks, park on | Blocks, park off | Change |
|---|---|---|---|---|
| Idle map (tick-ms:7) | 54 | 9.51M | 18.14M | -48% |
| Walk | 68 | 25.36M | 36.70M | -31% |
| Combat window | — | 3.97M | 5.31M | -25% |

- **End Turn:** no parks during the turn; the only parks are in the confirmation dialog. Day 2 arrives at batch 4860 in both arms, and the deflate/AI hit counts are equal.
- **Save/load:** parks only inside the save/load dialogs, and none during the load itself.

Browser results, Threads mode, ABBA, M1 laptop (smoke only):

- **Walk:** main guest Worker busy 61.5/61.4% with the patch vs 94.0/94.4% on base. guestFps is 5.31/5.56 vs 5.10/5.31, and the walk passes 18/18 in every arm.
- **End Turn turns 1/2/3:** patch 5.51/5.84/7.46 s and 5.45/5.81/7.61 s; base 5.49/6.02/7.78 s and 5.51/5.63/7.70 s. Save load takes about 4.2 s in all four runs.

To see where a run parks, use `--trace-spin-park`. To A/B one snapshot with parks on and off, add `B:spin-park-k:0` to `--input`.

## Heap miss summary (2026-12-08, run 20261208-heap-bins)

The in-game save load (`load-inputs.txt` of run 20261208-h3-phase-perf, from the batch-4700 map snapshot) makes 626 first-fit misses in `$heap_alloc`. Before this change each miss walked the whole ordinary free list, about 8.5K blocks, for 5.34M walk steps in the load. About 400 of those misses were a 32776-byte request against a list whose largest block was 32768, 8 bytes short. Every miss walked to the end, found nothing, and fell through to the bump path.

`$heap_alloc` now keeps a summary of the free list. It holds the four largest distinct block sizes with their counts, and a floor that bounds every other block. A request above both is a certain miss and goes straight to the bump path. Anything else walks exactly as before. Only misses are skipped, so first fit, every returned address and every list write are unchanged.

- A miss walk sets the summary exactly.
- Frees and allocations from the list keep it current.
- Every other writer of `$free_list` forgets it, and a head check catches the rest. Forgetting only costs one more walk.

Design and invariants are in the comment above `$heap_fl_known` in `src/10-helpers.wat`. `test/test-heap-miss-index.js` runs 30K random alloc/free/realloc/shrink/compact operations on two images, one with skipping and one walking every miss, and requires identical addresses.

Headless results. Load window = batches 5239..5580, 67,154,822 blocks in both arms:

| | Control eb3d51490 | Patch |
|---|---|---|
| Load misses | 626 | 626, of which 617 skipped |
| Miss walk steps | 5.34M | 72K |
| `$heap_alloc` self time, `--cpu-prof-window=5320:5540` | 181 ms (10.4%) | 4 ms (0.3%) |
| `--cpu-window` user, ABBA | 2.413 / 2.455 s | 2.267 / 2.241 s |

The ABBA timings were taken on a loaded laptop (load average about 7).

Final `heap_ptr`, `free_list` and size census are identical between the arms, and so is the frame at batch 5580. Sol, Pinball, MSPaint and the Heroes II demo also give identical frames and heap state.

In the browser (Threads mode, hardware WebGL), the load completes and the map is verified in both arms. The timings (control 8.1/8.6 s, patch 15.7/8.2 s) came at load averages of 14–38 from other agents, so they are smoke only.

## Where the adventure-map CPU goes (2026-12-10, run 20261210T0500Z-h3-profile)

Window: the Boat's fixed adventure-map window (held minimap drag from batch
1873, `--cpu-window=1945:2993`, `--batch-size=200000 --thread-slices=1
--screen=800x600 --live-present --repaint-every=1`), reproduced from a batch-1945
snapshot on main 1980763f2, box bx_4g8duhhn (Zen 5, Node v24.22.1). Default
clock: 143 publications, 67.6–70.1 ms user CPU per publication (the Boat's
136.6 ms/pub over 136 publications was a Zen 4c E-core box; the scripts that
drive it are in the run directory).

`--cpu-prof-window=1945:2993`, 9405 ms sampled, bucketed by function name:

| Rank | Bucket | Share | Notes |
|---|---|---|---|
| 1 | µop tier (`$uop_*`), game thread T0 | 37.5% | default on; the biggest single lever, owned by the µop-tier work |
| 2 | x87 threaded handlers, Miles thread T1 | 19.2% | `$th_fpu_mem_ro` 8.3%, `$fpu_exec_mem_plain` 4.8%, `$fpu_exec_reg` 2.6%; x87 is 58% of T1 handler executions and **0 are fused**: `$x87_fuse_pass` has been `(return)` since d1c848083 |
| 3 | threaded x86 handlers + memory helpers | 15.3% | |
| 4 | headless JS renderer / present | 14.6% | `drawImage` 8.6%, `fillRect` 3.1%, `putImageData` 1.6%; harness-only |
| 5 | other JS (host imports, run loop, threads) | 6.2% | |
| 6 | other wasm (Win32, GDI, DirectDraw, audio) | 3.6% | |
| 7 | decode / page cache / SMC watch | 3.3% | `$decode_block` 1.3%; almost all of it T1 re-decoding, see below |

T1 (MSS32's mixer at 0x840000 plus MP3DEC.ASI at 0xcb0000) executes 21
distinct code pages per audio tick: 0x841, 0x842, 0x844, 0x84d-0x84f,
0x857-0x859, 0x85c, 0x85e, 0x86e, 0x86f, 0xcb4-0xcba, 0xcbc. A worker gets 16
page indexes by default, so every tick evicted live pages and re-decoded them.
Over the branch-clock run that is 950,323 T1 block decodes and 40,127 live
evictions; with `expandedWorkerCodeCache: true` (layout 2, 32 worker indexes,
already Warcraft III's setting for the same Miles worker) it is 4,667 decodes
and 0 evictions. The re-decode cost is spread over decode, page publish, SMC
watch and the cold first run of every fresh block, which is why it is bigger
than the 3.3% decode bucket.

A/B, same box, same module (sha256 bd223f3e…, byte-identical between arms;
only the per-app layout differs), arms A / B (fix) / A2 (A again) alternating:

| Clock | Reps | A median | B median | A2 median | B vs A | A2 vs A (null) | Paired B/A median |
|---|---|---|---|---|---|---|---|
| `--branch-clock` (identical work: 174 pubs every arm, one end-frame md5 across all 26 A/B frames) | 13 | 12628 ms | 11688 ms | 12645 ms | **−7.44%** | +0.13% | −5.99% (12 of 13 reps negative) |
| default block-budget clock | 5 | 9692 ms (143 pubs) | 9183 ms (140 pubs) | 9969 ms | −5.25% | +2.86% | −5.25% |

Per-pair A2/A spreads from −6.8% to +26% on this box, so the call rests on the
medians and the 12-of-13 sign, not a single pair. Under the default clock the
publication count moves (143 → 140) because block boundaries follow decode
history; per publication that is 67.8 → 65.6 ms (−3.2%).

`test/test-miles-worker-page-index.js` replays the measured 21-page set through
`$page_create`'s clock eviction in a worker instance (layout 0: about 1,000
evictions per 50 ticks; layout 2: none) and pins the policy for both Miles
apps.

Next levers, in order: the µop tier on T0 (owned elsewhere); re-enabling the
x87 fold for T1's FMUL/FADD chains, which needs `$x87_fuse_pass` to keep the
per-instruction phys80 payload and fault boundaries that d1c848083 requires.

The layout is applied before any decode, so it changes cache behaviour from
boot onward. Captures and snapshots recorded before this change reproduce the
old cache with `--no-expanded-worker-code-cache`.

## File-only staged snapshot schema recovery (2026-12-10, 2544)

The maintained schema inspector fixes the closed 2540 inspector's unvalidated
MEM lookup and other serialization assumptions. Real-serializer small fixtures,
Node 20/24 checks and a locked build passed; code is published as `f5733c7bd`.
NEWunique2544 atomically selected its immutable sealed2201 generation only
after executable staged recovery and full-state inspection passed. All 986
original pins, 721 installed inputs and 988 recoverable objects remain required;
53 absent disposable tar containers remain explicitly unverified. Frozen
source419/3c, module/twin/map/Node and every original criterion remain intact.
No gameplay, guest/native replay, new performance numbers, boxes or endpoint
contact occurred. Prior failed scopes stay immutable and unready. Full2993,
native5+5 and corpus completion remain incomplete. See
[the schema audit and recovery note](heroes3-staged-snapshot-schema-inspector-fix-20261210T2544.md).

## x87 folds restored, fault-exact, measured neutral (2026-12-10)

The x87 fold families (H449 pipeline4/short, H450 tree4, H451 island, H452/453
affine) are back, made fault-exact by probing every access of a run before
folding it (`$fold_probe` in `src/07b-loop-match.wat`) and publishing through
the canonical image helpers. On T1 they fire hard: in the 1945..2993 window,
**31.6M pipeline4 runs and 12.4M island runs, 0 probe fallbacks** (`--x87-folds
--loopmatch-stats`). They are still not faster. Box bx_4g8duhhn (Zen 5, node
v24.22.1), main 4e3174346 against main+folds, alternating A/B/N/A2, identical
pubs and end frame in every rep:

| clock | reps | B vs A (paired median) | A2 vs A (null) | N = B without probe |
|---|---|---|---|---|
| `--branch-clock` | 7 | +2.48% | -0.69% (medians +4.18%) | +0.35% |
| default | 5 | +3.04% | -2.70% | +6.47% (noise) |

So the probe costs nothing measurable, and the folds themselves do not pay
on this route: with exact image publication every folded op still calls the
same `$fpu_*`/phys80 helpers, so only the dispatch is saved, and the larger
fold bodies spill more (arm64 TurboFan capture; no x86-64 capture was taken). **The x87 folds are therefore opt-in**
(`--x87-folds`, `x87Folds: true`); Heroes III does not opt in. Evidence:
`scratch/runs/20261210T0630Z-x87-refold/`. A win here needs the helpers
themselves cheaper (a direct FMUL/FDIV path in `$fpu_exec_mem` was not added:
the 20261129-slowdowns split shows inlined multiply/divide bodies cost H3
+3.4%, so it needs its own A/B), not another fold.

## x87 folds deleted: the µop tier owns the loops they could matter for (2026-12-10)

Same build, folds on vs off, window 1945..2445, `--branch-clock`: every µop
counter identical (905 installs, 20,973,509 enters; T1 10,470,482), same
12,944,125 API calls and end frame. The folds ran only in T1 loops the tier
refuses for non-x87 reasons (mp3dec `bswap` heads, mss32's one-operand
`imul [0x210414e0+ebx*4]` resampler at 0x210192bf..0x210192f9, `lock`
inc/dec, no-backedge/poor heads), and cost +2.5% instructions:u there (perf
suite, reps 3, null band 0.4%). Deleted with the recognizers. The lever left on
this route is 07e lowering `bswap` and one-operand `imul m32` (or
`--uop-muldiv`), so the Miles loops enter the tier. Evidence: `scratch/runs/20261210T0745Z-fold-vs-uop/`, docs/uop-tier-design.md §35.

## Miles loops in the µop tier: bswap, imul m32 (2026-12-10)

07e now lowers `bswap r32` (kind 36), `shld/shrd imm` (37), `rol/ror r32`
(38) and one-operand `mul/imul r/m32` (kind 25, default on; div stays
opt-in). On the 1945..2445 route T1 dispatches fell 229.7 M → 138.4 M,
threaded block entries 16.97 M → 4.30 M, H470 enters 8.67 M → 2.49 M; the
mss32 resampler (`0x210192bf..0x210192f9`) and the mp3dec bswap heads
(`0x220039f9`, `0x22003b34`, `0x22003bd7`, `0x22003cca`, ...) compile. The
no-backedge/poor heads listed before were side effects of those two
refusals (poor programs exiting at the refused imul/bswap) and went with
them. Left declined: `lock inc/dec` at `mss32+0x2100e174/e2af/e2e6`,
~17 k entries per window. Whole route, commit A/B vs 47aa4a602, 5 reps:
instructions:u −5.83% (null −0.06%), cycles −6.0%, same frame and
12,944,125 API calls. Evidence `scratch/runs/20261210T1240Z-uop-int-forms/`,
docs/uop-tier-design.md §36.

## Exact2580 transport origins and current boundary (2026-12-10, 2592)

Maintained `2e692a1bf` preserves ordinary pin identities across explicitly mapped
permanent origins and derives phase continuation fields from the actual latest
sealed chain. All102 missing2580 tar parts and8evidence gzip archives were
reconstructed and SHA/length/fsync verified before one NEW strict integration.
Both new drafts accurately name index44/OWN2297..2305 and696b/87segments to2993.
Integration then CLOSED on a distinct contradictory MSS32.DLL SHA in retained
identity.json, before staging or selection, and was never retried. All old
receipts/pins remain unchanged; unique2592 is explicitly PARTIAL/unready and
selected authority remains unique2556/sealed2265. Seven focused tests and locked
build pass; no guest, boxes, CPU reruns or new performance claims. See
[the exact-origin repair and blocker note](heroes3-exact-transport-origin-and-current-boundary-repair-20261210T2592.md).

## Observed-media contract and sealed2297 recovery (2026-12-10, 2596)

Maintained `35f59f8a4` separates explicitly pinned immutable observations and
diagnostic evidence from strict runtime inputs. The erroneous2580 MSS32 SHA
was caused by the producer's global `728`→`696` text substitution; its receipt
bytes/declarations remain unchanged and explicitly invalid. The whole-reference
audit found that single observation conflict; authoritative inputs stay strict.
ONE NEW file-only integration proved all44 segments per phase/full512MiB zeros/
8instances/4469 live vs4468 saved globals+depth0/19HOST23chunks/all joins,
crossings, input, genuine publication pixels/layer copies and heldmouse1 queues
before atomically selecting NEWunique2596/sealed2297. Selected bytes and
index44/OWN2297..2305 were verified without a guest. All prior pins/evidence,
110 verified permanent origins and53 historical UNVERIFIED containers remain
separate and unchanged. Seven Node24 focused checks and locked build pass.
No guest, box, CPU replay, new performance or full2993/native5+5/corpus claim.
See [the observed-media contract and recovery note](heroes3-observed-media-identity-contract-and-recovery-20261210T2596.md).

### Intro skip (2026-12-10)

No `skipIntro` entry. Headless on the box (evidence `scratch/runs/20261210T1230Z-skip-intro/`), the 3DO and
NWC logos run from about 3 s to 7 s, and the main menu is up at **~8 s**
(batch ~32k). Neither candidate lever changed that:

- `Show Intro=0` under `HKLM\SOFTWARE\New World Computing\Heroes of Might
  and Magic® III Demo\1.0` (registry, as the options screen writes it):
  menu at 8 s.
- Held clicks at present #1 + 30 and #1 + 400: menu at 8 s. Present #1 is at
  batch ~5.6k, before the logos, so a press would need a later trigger.

## Suffix2329 preparation stopped at finite planner guard (2026-12-10, 2604)

[Run2604](heroes3-exact-capture-suffix-through2329-20261210T2604.md) starts from
selected2596/sealed2297/index44 but its ONE NEW file-only planner hits1200s:
statusnull/SIGTERM/ETIMEDOUT before authoritative plan or tar batches.
The helper is CLOSED, immutable and never retried. No box/guest/capture/native
replay/integration/generation selection occurred; NEWunique2604 is PARTIAL,
and selected2596 remains authority. Static review finds byte reads/Git calls
precede the visited check; JSON parsing is memoized and no causal timing or
optimization is claimed. Typed identity avoids serialized numeric replacement.
All frozen pins,2357 strict map entries, old invalid receipt/contracts,
110 exact permanent origins and53 historical UNVERIFIED containers remain.
All3772 protected paths including3677 older+92final2596 are preserved.
Eight Node24 focused checks, hostile quoting/actualstdoutstderr fixtures and
locked build pass. All1623 partial duplicate objects926620725B were removed
AFTER independent byte-exact recovery proof and executable recovery tests; recipes remain and
no closed helper is retried. Actual paired2297, prepared136pub/fiveUSER/sourceabstractclock/40diagnosticFAIL/priorwatchdogGAP
and full2993/native5+5/corpus incompleteness remain unchanged. No new timing;
new box ID/state/expiry/stop receipt null; no archived contact/workers.

## Software cursor latency in the browser (2026-12-10, run 20261210T1600Z-h3-cursor)

**The cursor is software.** h3demo.exe imports only LoadCursorA, SetCursor, ShowCursor and GetCursorPos. It calls LoadCursorA(0, IDC_ARROW) and SetCursor, then ShowCursor(FALSE) (ret 0x4e2de8), so the page shows `cursor: none` and the arrow is blitted into the primary. It is **not** driven by WM_MOUSEMOVE:
- The idle hook 0x4c8650 calls the cursor manager tick 0x4e38f0.
- That tick keeps a 33 ms deadline: `[0x5ff6a4]`, `add eax,0x21`, `max(now, deadline+33)`.
- When the deadline passes, the tick calls 0x4e2f60. That function reads the live position with GetCursorPos (call at 0x4e2fc8 through `[0x5b41c8]`, then ScreenToClient through `[0x5b41c4]`) and Blts the cursor rect to the primary (0x58dd20).
- The cursor object keeps x/y at `[esi+0x6c]`/`[esi+0x70]` (clamped against 800/600). The object is on the heap.

So the game's redraw cadence is a 0–33 ms floor, mean about 16 ms, and moving the cursor presents nothing in between. The CLI shows the same: input → blit was p50 6 batches / max 14 batches at 2 ms per batch.

**Ruled out:**
- *GetCursorPos in Worker mode.* It is answered locally from SLOT.MOUSE_X/Y, which the page publishes on every pointer move (renderer `_setMousePoint` → broker). It needs no round trip and is never stale; bab608167 does not touch it.
- *The clock spin park.* It parks for about 1 ms.
- *The per-present cost.* Each upload converts the full 800×600 surface, but that takes 2–3 ms and runs at most once per display frame. It is not where the latency is.

**Where the time went before the fix** (`tools/web-mouse-latency.js`, menu, 40 moves, headful):
- *DIB change → page upload: 21–24 ms p50.* The present waited out the rest of its ~12 ms Worker slice, because the page composites only between slices. It then waited for a rAF. That rAF usually landed inside the next slice, so it also waited for the next slice boundary.

**The fix:**
- *Worker.* After a present (gdi_surface_upload or dx_trace 5/6), the guest's next *empty* local check_input ends the slice through the new WAT export `end_run_slice`. That is the point where the game is back in its message loop and the frame is finished. The cut runs at most once per 16 ms and only inside a plain slice run().
- *Page.* `host._presentAtBoundary` publishes a waiting frame immediately when nothing has been uploaded for 20 ms (`PRESENT_IDLE_DISPLAY_MS`). A guest presenting every display frame stays on the rAF path.

The result: d2 dropped to 1–3 ms.

| Engine (Playwright, headful) | Load (1 min) | Base p50 / p90 / mean (ms) | Fix p50 / p90 / mean (ms) |
|---|---|---|---|
| WebKit r1 | 71 / 81 | 47.2 / 66.9 / 55.6 | 35.7 / 47.0 / 36.4 |
| WebKit r2 | 23 / 20 | 53.8 / 72.2 / 61.4 | 27.2 / 37.3 / 29.5 |
| Chromium r1 | 15 / 16 | 66.6 / 82.1 / 65.5 | 38.7 / 57.4 / 38.1 |
| Chromium r2 | 18 / 18 | 66.2 / 80.0 / 63.2 | 44.4 / 60.2 / 41.1 |

The figures are pointer event to the first rAF after the composite that shows the new cursor position.

**What remains after the fix:**
- *The game's 33 ms timer.* This is the floor. Do not fake the cursor in the page.
- *The upload and composite.* About 4 ms.
- *Waiting for the next vsync.* Up to one display frame.
- *Chromium's own pointermove delivery.* Chromium aligns pointermove to frames, about 9–12 ms from event timestamp to the handler; WebKit takes 0.2 ms.

Main Worker slices went from 64–68 to 66–94 per second, with slice p50 unchanged at about 11 ms.

Real Safari was not driven. The owner's Safari was left alone, so the WebKit numbers come from Playwright's WebKit 26 build.

2026-12-14 browser fps (M1 Chrome 158 headful, Threads, origin/main 9d8fe856b, 1-min load < 10; median/p10 over 2 s intervals of 30-60 s play, run scratch/runs/20261214T2040Z-fps-sweep): adventure map, hero walking: median 6.2 fps, p10 5.2; guest 91 ms/present, rpcWait 146 ms/s, main only 556 ms/s, so game/RPC-paced rather than interpreter-bound. Not ready.

## Adventure-map pacing: what the 6 fps is (2026-12-14, h3-pacing)

Run: `scratch/runs/20261214T2205Z-h3-pacing` (disasm/, box/, browser-*/). M1 Chrome 158 headful, Threads.

The adventure map's frame rate is set by the game, in three separate loops. Rates for real Win98 come from the disassembly.

| state | game loop | designed rate | browser, base (load < 10) |
|---|---|---|---|
| idle | anim tick 0x407aa8: `timeGetTime - [0x5fbcc8]`, then a full redraw (0x40e090 + blit 0x5903d0). The deadline moves by `max(180, late)` (`cmp eax,0xb4` at 0x407b49). | 5.55 fps | 5.71 fps; 2.83M blocks and 111 ms of guest slice per present |
| walk | 0x474805: speed index [0x5fbb3c] (forced to 2), step S=[0x5b68e0+i*4]=10 px, delay D=[0x5b68f4+i*4]=50 ms, 32/S=3 substeps a tile. The deadline is set *before* the redraw (0x47484b), so a substep takes max(50 ms, draw). | 20 fps | substep about 68 ms median (15 fps): draw-bound |
| pan | 0x418a99: steps every 70 ms (0x46) through [0x5ef7f0] | 14 steps/s | 70 ms steps; 30 presents/s, 25 uploads/s |

- **The sweep's 6.2 fps was the idle tick.** The fps-sweep play was a click every 4.5 s, so most of it was the 180 ms idle animation, which is correct. Real Win98 draws the idle map at 5.5 fps too.
- **Walking is the only state below design.** It runs at about 15 fps instead of 20, so a walk takes about 1.35x as long as on a fast PC. That is interpreter draw cost (0x40e4e0 map traverse + blit), not a wait.
- **PALF (`?uop-opt2=0x39`, §56 bit on top of the default 0x19) does not touch the walk.** On the box the walk window reported `palette-span32=0 palette-counted=0`. Pan is already game-paced (30 fps on the PALF arm too), so PALF cannot raise it either. PALF numbers were taken at load 20-50, so they show behaviour only, not timing.
- **Host overhead found and fixed.** In Threads mode each final LeaveCriticalSection made a synchronous `cs_released` round trip to the page. H3's wait loop takes the cursor-manager section every poll (0x4e390e), so that was about 3,000 RPCs a second, 125 ms/s of rpcWait, and every answer was 0. A worker-backed ThreadManager never hands off a section (`criticalSectionReleased` returns 0). GuestThreadHost now marks `cs_released` constant 0, so the Worker answers it without a round trip. Idle results: rpcSync 3,277 → 217 /s, rpcWait 125 → 23 ms/s, idle fps unchanged at 5.65 (it is game-paced). This saves CPU on the main thread and the page thread, not frames.
- **What would move walk fps:** cheaper map redraw (µop tier on 0x40e4e0's traverse and the 608x544 blit). No timer, wait or Win32 pacing fix applies: the deadline and wait loop behave as on Win98.

## Walk redraw and early sound loads (2026-12-15)

From the same adventure-map snapshot, two chest approach runs hit three
`0x474850` substep entries, two completed screen updates, and produced the
same final frame. A main-thread count probe put the two complete substep
intervals at approximately 2.205M and 2.170M blocks, with 503 and 428 block
cache stores. These are diagnostic counts at slice granularity. The traversal
return, screen update, primary Blt return and following substep sometimes
shared one slice. A separate µop census charged 5.754M tier blocks and
156,138 threaded entries in its startup-and-first-substep window. Both
`0x4714bc` and the jump-table arm at `0x47229d` installed in that census.
The legacy zero-PALF result does not test those paths with the branch-clock
gate open.

The local archive has 898 RIFF/WAVE entries, all with format tag 17 (IMA
ADPCM). Headful Threads mode read the hoof set before the first walk. At map
entry, first reads of `HORSE00`, `LOOPFALL` and `NEWDAY` parked T0 while
the corresponding chunks filled. Adding 80 ms per Range request increased
the first-pass browser miss-to-retry intervals from 11.5/6.0/14.2 ms to
93.0/85.6/89.9 ms. Headless replay of the same map-load snapshot isolated
~79 ms extra fill time on each of the three. The first local sample on a
resident chunk can be cheap: the browser's first observed `LOOPLUMB`
read during a walk returned 33,764 bytes without parking in every arm,
and headless `CHEST` returned 47,620 bytes without parking before Miles
sample setup. The 80 ms condition demonstrated the cold-read pause during
map setup. The tested walking route did not reproduce a new-sound I/O pause.

Run evidence and limitations are in `scratch/runs/20261215-h3-walk-sound/`.

### Explicit background warmup

The manifest now schedules the full 13,215,944-byte sound archive after the
guest starts on Range-capable hosts. The four chunks identified by the map-entry,
walking and chest reads go first, then the rest of the archive, one low-priority
request at a time. The measured route previously fetched 11,118,792 distinct
archive bytes, so a complete warmup adds 2,097,152 bytes of transfer and
chunk residency for that route. The map-entry reads were parkable and are
eligible to join a warmup if they arrive before it completes. See
[manifest loading](../manifest-loading.md) for declaration and sizing rules.

The matched Chrome Threads A/B/B/A capture from the same saved tile route
found worst intervals of 59.43/50.78/50.02/50.26 ms. Each arm supplied only
two intervals. The branch-clock arm always reported 50 guest ms between
deadline-start markers, while the first block-clock arm reported 51/59 ms.
Every interval advanced the detected main Worker frame-end counter once.
The two clock settings charge different boundary units, so their raw
budget counts are not directly comparable. No clock default changed.
Evidence is in `scratch/runs/20261215-h3-walk-sound/followup-abba.json`.

On the static Berrry deployment a two-byte request returned HTTP 200 instead
of 206. Because the list includes the exact whole archive, the static loader
can start one low-priority GET after guest start. Foreground reads share it.
An early read can still wait for completion. MP3s keep their existing policy.


## Fresh branch-clock gameplay corpus, 7200 (2026-12-17)

The [7200 recipe and recovery](../perf/recipes/heroes3_demo/branch-clock-7200/README.md) retain one genuinely fresh current-main gameplay set from canonical Git b9e4a2f2fa92284855885d66dbde3697530996f8, with a new named build and no production overlays or foreign WIP. All 24 registered media inputs were present, but no earlier H3 snapshot/WARP recovery bytes were found. This entry does not adopt historical performance prose as evidence.

The maintained ordinary frozen-control route selected Tyris, dismissed the objective and visibly moved the owned hero away from the castle; reviewed camera/pan displacement is retained. The actual first save was 2025. Maintained A/C/R verification passes 2025..2160. Original WARP 2025..2145 covers 12000 actual guest milliseconds and 13 actual presentation events. Strict FULL/GHASH, all 121 marks, complete 512MiB, all 7003 raw globals in 8 actual instances, FP/raw80 at actual crossings, independent complete native HOST/API/GPS/PNG/fixed work and actual exit/await proofs pass. Maintained perf-suite validation counts 1 measurement/0 preparations.

The initial wrong-batch verifier and preSTART Worker-log filename collision remain preserved closed failures; corrected invocation/helper outputs passed without checker waivers or a replacement failed gameplay window. Source and exact native/recorded module identities are catalogued separately. No production code change, local timing/FPS, CPU adoption, quiet box, deployment or parent Tier-A sweep-complete claim. Box ID/state/expiry/stop receipt are all null.

## uopGate7408: complete-observer capture deadline (2026-12-17)

The [7408 follow-up](heroes3-uopgate-7408-20261217.md) authenticates retained7200 and independently passes original FULL/GHASH, full512MiB/all7003 globals in8instances and FP99/raw80 crossing checks. Fresh canonical task-start312d2d3f9 compilation independently reproduces native225c6d bytes; original sourceb9e4a2f2 and recorded771222 identities stay separate. Current default cold-retranslated capture under the maintained complete crossing observer hit its unchanged2400s deadline, then required SIGKILL after5s grace: outer137/BOTH_EOF/noLeaks/all10 tracked PIDs absent. Native END/FP/PNG/recorder-close and four actual Worker exit/awaited-join proofs are missing. Neither memory nor disk floor fired.

Current exactness is not established. Null/gate remain unstarted; no concrete gate counterexample, policy/performance/regression/adoption or full-build claim. Original121marks/12000actualguestms/13presentations/360timedruns remain original denominators, not current work or FPS. Partial inputs and all old/failed/recovery reports are preserved in `scratch/runs/heroes3-uopgate-20261217T7408/`. Parent sweep stays open. No PMU or box; box ID/state/expiry/stop receipt null.

## Complete-effects observer repair, 7724 (2026-12-17)

The [7724 repair](heroes3-observer-corpus-repair-7724-20261217.md) removes repeated immutable proof/export-table reflection and redundant recorder return absorbs only for a privately bound read-only body under actual exclusive cooperative writer custody. Every entry remains fully synchronized; unknown/reentrant bodies, traps, foreign Modules and Worker configurations keep full synchronization. Node24 authored actual Host/GDI controls, full512MiB recorder equality, independent same-engine V8/SM controls and the locked full build pass. An extra cross-engine fixture-proof hash comparison failed; observed raw trap-message differences remain unnormalized and preserved.

A genuine new 2025..2145 original is NOT STARTED because the complete-root storage reservation does not fit the unchanged disk floor/current task cap. No current-source corpus, new perf-suite measurement or performance gain is claimed. The [7724 prerequisite recipe](../perf/recipes/heroes3_demo/branch-clock-7724/README.md) preserves the exact requested route. Old7200 and failed7408 remain unchanged; all owned heavy scopes actually closed and released. Box ID/state/expiry/stop receipt null.

## Refusal publication ordering and fresh gameplay, 2026-12-31

The [ordering follow-up](heroes3-refusal-order-20261231.md) moves unchanged refusal-fixture final-file checks after actual producer/queue/desktop joins. Maintained Node24 controls and a separately admitted native desktop fixture pass; deliberate retained memory still refuses. Historical native38776 remains failed with its complete evidence. No emulator source changed.

One fresh original reached New Game, moved Valeska to a treasure chest and earned1500 gold (20000→21500), with advancing original audio and released input. Ordinary Quit to Desktop was selected, but the worker invoked the retirement audit while the guest still ran; the maintained readiness guard refused before forwarding the audit to the queue and transport stopped whole23312 with143/SIGTERM. Finish calls0; final audits are absent and normal retirement/whole closure are unproved. Four incomplete owner/watchdog gzip streams remain unchanged. Complete failure custody and ROOT physical/box disposition are recorded in the follow-up. Performance/fixedwork remain PARKED.

## Cached fresh original, 1900 (2026-12-31)

The [cached-original follow-up](heroes3-natural-retirement-20261231.md#cached-fresh-original-1900-2026-12-31)
records one original from the frozen admission-time 83c4/22ec source and e5c5cf85
module after a successful small byte-only stage on a fresh host/boot. Ordinary
public-picker launch and the current module/Worker binding passed; retained
intro frames and advancing nonzero original audio were observed with released
input. The first title-image retrieval's status request aborted, closing the
scope UNKNOWN. ROOT stopped actual 18325 with 143/SIGTERM, retained all 126
unique files and 286 RAW responses, and verified 442 pins/all 57 task PIDs absent,
the task workspace/display gone and all seven locks free. Four incomplete
whole-owner/watchdog gzip streams and absent parent join receipts remain failures.
Movement, reward, ordinary Quit, both full censuses and normal closure are
unproved; actual finish calls are zero and P1 remains open. Separate subsequent
Win16 source work is outside this frozen run's qualification.
