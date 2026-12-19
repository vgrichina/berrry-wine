# Recovered original Motocross Madness race, 9184

December 19, 2026. **MCM-ORIGINAL-RACE-20261107 gameplay criterion proved:**
the registered original trial renders its rider/bike race, sustained ordinary
Up displaces the bike through the quarry, and Up+Right produces a distinct
moving turn. Normal Quit Event → Exit then ends the guest and native host.
No emulator repair, game patch, clock/configuration change or second original
scope was needed. Performance preparation remains **UNREADY**.

Evidence: `scratch/runs/mcm-recovered-original-race-9184-20261219/`.
The shared, already modified `TODOS.md` was preserved; this note and the board
provide the closure evidence for its owner. Historical browser ACKs and the
November renderer-latency result are not used as current steering evidence.

## Original media recovery

The coordinator supplied the new public Archive item
`https://archive.org/download/MotocrossMadnessDemo/MotocrossMadnessDemo.zip`:
19,711,156 bytes, SHA-256
`57489edca8a2e25c96fd64056950b7e531d39bc9719747379550f2876d309756`.
Publisher authentication remains **UNKNOWN**. Its original `msmcm.exe` member
is 19,928,112 bytes, SHA-256
`28bdaf2ca25312dc8ebd52947c37ceebacc77dfbe681d25c460141f596f12ed2`.
The complete 311-member cabinet test passed, totaling 45,460,823 expanded bytes.
The ZIP, download/member identities, cabinet listing/test and EXE identity are
referenced in `scratch/runs/coordinator-mcm-media-20261219T0728Z/`; no package
copy was added to this run.

This worker decoded all 311 members in RAM, checked the complete output length
and each member's SHA-256, then wrote those exact bytes directly into the
existing `test/binaries/shareware/mcm/mcm_ex/` hierarchy. The resulting tree
exactly matches the registered 310 assets plus EXE. EULA and README remain
intact. MCM.EXE is 1,029,632 bytes, SHA-256
`f0370d1d526be46eaf6ea5f941f185a393a8432baec695e1529f8672a314a71b`,
the exact historical registered executable. All 311 hashes match after play.
`expected-payload.json` and `original-media.json` retain the complete inventory.

The maintained working directory and every asset mount remain
`c:\program files\microsoft games\motocross madness trial\`.
Nothing was duplicated at C root; no scene, save, registry seed, quality option,
configuration or executable was fabricated or edited. The game created its
ordinary profile through Enter Name. Manifest-path validation passes.

Disk initially prevented simultaneous storage of the installer copy and full
fixture. After the archive reader closed, the derived raw SFX was retired only
after complete cold ZIP-member equality, stable inode/size/time, privileged
all-process FD inspection with zero readers/errors, and a durable recovery map.
The first unprivileged FD inspection refused on permission errors and made no
retirement. Preserve the source ZIP and coordinator `recover-sfx.cjs`; restore
the raw SFX with that helper before another raw-file consumer. This run's
`sfx-retirement-map.json`, `recover.cjs` and payload hashes record the recovery.
No foreign artifact, recovery donor, frozen path or ownership was changed.

## Current execution and reviewed input

Initial strict pull passed. The run pinned canonical Git
`331d27f4bd144a6f16ade26689f5d5b7abdbd30a` with no owned runtime overlay;
foreign working-tree changes were excluded by the existing source-view loader.
All 163 compiler inputs match the recorded module/facts/map closure. The base
module SHA-256 is
`90891bc0609bac33acb4b7fe6189310f0e302a06f5470d47ea456a6d46919cf0`;
map SHA-256 is
`2542d634fe4214d76ef28ec2658d18a0cc6fd38d3bce051bf253a8de40d69179`.
The unchanged full Node 24 build evidence is
`scratch/runs/disciples2-map-encounter-9128-20261219/build.log`.
No new full build is claimed for this documentation-only task.

`--snapshot-control` prepares the maintained state-export twin. The actual
compiled 3,006,859-byte module was observed as SHA-256
`d8bcf0086801fbefe67d762308428ea60c017101110b8f5526d9d3879b342d27`;
independent canonical preparation produces identical bytes, retained as
`executed.snapshot.wasm`. All 144 observed runtime source reads match pinned
Git. The subsequent Quake publication changed only the registry and generated
sizes in the relevant runtime closure; its diff is retained, and the complete
MCM registration is semantically identical on that published main.

One fresh local CLI original ran under `tools/native-supervise.cjs` and slot 2
flock, with explicit batch size 1,000, maximum 1,000,000 batches, 590-second CLI
guard and independent 600-second native deadline. It used the registered default
service clock, default audio/settings, 640×480 and default D3DIM software GPS
rendering. No browser, remote box or performance benchmark ran. Guest tracing
and keyboard/DirectInput input served Windows 98 emulator compatibility only.

Personally reviewed the actual menus: video-memory OK → Enter Name → Single
Player Event → Stunt Quarry → Practice/two opponents → T-rific → default
rider/yellow bike → Start. Loading remained visible at 178,890 with execution
in the terrain setup region; the race is visible at **228,890**, rather than
being inferred from an old loading threshold.

| Observation | Actual batches | Selected reviewed evidence |
|---|---:|---|
| Initial rider, yellow bike, quarry and HUD | 228890 | `race1.png` |
| Up held, approach ravine, pass near ridge and continue across changing ground | 234990, 237990, 240990 | `forward-hold1.png`, `forward-hold2.png`, `forward-hold3.png` |
| Longer Left response while moving, bank and turn toward side wall | 260990, 263990 | `leftlong-hold2.png`, `leftlong-hold3.png` |
| Ordinary pause-menu Restart returns to visible rider/bike | 281510 | `restarted.png` |
| Up-only movement toward the ridge, nonzero speed gauge | 284510 | `flat-forward-hold3.png` |
| Up+Right banks rider/bike right and rotates the quarry view away from that ridge | 285610, 286610, 287610 | `flat-right-hold1.png`, `flat-right-hold2.png`, `flat-right-hold3.png` |
| Quit Event returns to event selection | 297530 | `final-pause-menu.png`, `quit-event.png` |

Every listed driving capture was taken **before release during its stated
hold**, in the same frozen CLI instance. The control ledger records completed
steps and captures; `recorded-full-route.json` retains the exact batch/input
sequence. The driving conclusion comes from inspected bike/terrain progression
and the visible turn, not command ACKs, opponent movement or HUD arrows.
Earlier Up+Right frames after a jump obscure the rider and are excluded from
the decisive steering comparison. Later riding includes tumbles; no clean lap,
player stunt score, event completion or physical-realism claim is made.
All 21 WM keydown/up pairs and all DirectInput pairs balance, including the
final Escape. The complete original log remains losslessly gzip recoverable.

## Normal game exit and cleanup

Escape opens the real menu. Quit Event returns to event selection. The Exit
button's ordinary down/up at `(40,438)` is dispatched at batches 297531/297550;
the guest subsequently calls the host exit import with **code 1**, ending at
batch **297774**. This is the observed menu-exit code, not guest code zero.
There is no guest-fatal marker, harness Quit, cancellation or outgoing signal.

The final step request loses its socket during this normal game exit. The
controller records failure; later planned step/capture commands fail the local
closed-scope guard before endpoint contact. No Exit confirmation capture exists,
and none is invented. No retry, stale-endpoint contact or second original was
made. An earlier misspelled local controller path failed before any contact and
was corrected within this same process; it did not consume another scope.

Actual native receipt: **07:39:21.779–07:46:08.157 UTC**, 406.378 seconds,
**exit 0, signal null, termination null, tracked leaks false**. The disk guard
sampled 1,624 times; minimum free space was **1,519,226,880 bytes**, above the
unchanged 1.5 GB owner floor. Native PID 1400790, supervisor 1400779 and flock
launcher 1400778 are absent; port 19184 is absent and slot 2 is free. Regular
stdout/stderr writers closed, terminal statistics and native receipt were read
to EOF, and retained compressed logs roundtrip exactly. Box ID/state/create/
delete/expiry/stop receipt are all **null**.

## Performance preparation

[The perf entry](../perf/recipes/mcm/recovered-race-9184/README.md) is deliberately
excluded as a runnable measurement. The pre-run ordinary route and complete
retrospective batch/input route are retained, but no exact future continuation
was bound to an earned snapshot. No seed, full-memory snapshot verification,
complete WARP, replay or CPU/FPS measurement exists. At exit, remaining disk
margin was about 19 MB; no measured full compressed capsule size or safe bounded
save was established. Reference/compressed storage permission was not used to
weaken any full-state check. There was no qualifying repair/error requiring a
second original scope. Gameplay closure does not make this a perf result.
