# UT348 current original MorpheusDEMO: input blocker

Task `T-c2cdfca7`; run `scratch/runs/20261202-ut348-current-gameplay/`.
The original textured DM-MorpheusDEMO world renders, but this task does **not**
establish a started match, player movement or firing. The personally inspected
last frame still says **Tournament DeathMatch / 30 frags wins the match /
Press Fire to start** after balanced ordinary Fire and Up input. This is the
current blocker, `UT348-READY-FIRE-NO-TRANSITION-20261202`; its API-level cause
is unknown. No compatibility or controller source fix was justified or made.

## Original media and closure

All **600 original archive files** were already present and match the original
`UTDEMO348.EXE` by extracted size, CRC and SHA-256. Archive SHA-256 is
`59e65276c67af7859935d79001b93934928b3e1c3a8cc300807cdfa95208f708`.
The registered local manifest was stale: only **143 sidecars**, omitting
the original Help bitmap. The first ordinary run reached
`Assertion failed: Bitmap.LoadFile(Filename)` before the world. That scope
was closed, without further endpoint contact. No original file was replaced
or recovered; the supported `tools/gen-tree-manifest.js` command with
`--exe=System/UnrealTournament.exe --flatten=System` regenerated **598
sidecars**, plus the separately registered EXE. The generator excludes Logs.
Both manifest versions, complete original hashes and the exact recovery/check
script are retained. The final generator `--check` and INI-merge regression pass.

Before runtime the original MorpheusDEMO serialized import-root graph closed
at **28 packages, 83 edges, 15,928 names and 2,500 imports**. All name and import
tables reconstruct byte-for-byte; import indices and outer chains validate;
every edge has one visited target. The original map SHA-256 is
`dcab79239c5cfc2783d2dfb40553af40e6d8de9f95cb7c631632ed2396132594`.

The historical `UnrealI` missing-root stop omitted the **stock** remap.
Original Core.dll initializes `GObjPackageRemap` at preferred code
`1015157c..101515ea`: FName `UnrealI` is the key and `UnrealShare` its value.
The loader consults that map at `10153b48..10153bda`. The unchanged shipped
INI also says `[PackageRemap] UnrealShare=UnrealI`. This resolves the map's
UnrealI root to original `System/UnrealShare.u`, without an alias file or
configuration edit. Runtime logs show failed UnrealI lookups followed by
successful map startup; these warnings are not a missing-media blocker.

Original `Music/saveMe.umx` is version **62**. The reused bounded parser was
extended in the run folder for its heritage header and legacy NUL-terminated
names, following original Core's `<64` name serializer at
`1014cf2c..1014cf75`. Existing v66/v68 decoding remains in use for the other
packages. This establishes serialized import-root closure only: export/object,
dynamic, configuration and native loads are outside that static proof.

## Supported route and observed input

The route is registered `ut348_demo`, ordinary
`--args="DM-MorpheusDEMO -window"`, cooperative execution, 100000 blocks per
batch, 20 ms guest ticks and entropy seed 42. The registry's existing
FirstRun=348 and OpenGL renderer settings are unchanged. The shipped
StartupFullscreen=True is unchanged. Glide was not selected; its documented
Voodoo Graphics fullscreen requirement remains applicable if selected later.
OpenGL uses the supported CLI software GPU-stream executor at 640×480.
These are emulated Windows input operations for the original demo, not input
capture from a real user. No game/INI/registry/memory patch, cheat or console
command was used.

`terminal/world-670.png` was personally inspected: textured interior,
animated sign and the ready prompt. The earned snapshot
`terminal/world.wasnap` saves at **671**, four instances and 19 host parts,
with 512 MiB fixed shared memory. One common weighted emulator slot was held
for each scope. A startup checkpoint at 551 is also retained.

Ordinary renderer mouse down/up and DirectInput mouse down/up were tried
with both short and ten-batch holds. The ready prompt remained. Snapshot
state at 683 identifies live focus/main/capture **65539**, thread 1, and no
modal dialog. Logs record WM_LBUTTONDOWN/UP delivered to that HWND; they do
not establish completed guest Fire processing. The final mouse-held frame
`terminal/fire-held-693.png` still shows the prompt.

Two fresh finite continuations then restored the earned 671 snapshot through
ordinary `test/run.js`, without a live controller:

- `scheduled-fire`: stock `Alt=Fire`, key down at 672, up at 682, stop at 690.
- `scheduled-di-actions`: DirectInput Alt down/up at 672/682, then the stock
  Up movement binding down/up at 683/693, stop at 695.

Both native supervisors report exit **0**, no termination and `leaked:false`.
Both final PNGs were personally inspected and retain the same ready prompt
and camera position, with sign animation advancing. No player HUD, weapon,
ammo reduction or movement is claimed. These finite reproductions establish
the visible input blocker without resolving its cause.

## Scope failures, identity and preparation

The first full-manifest interactive scope (`fresh`, port 18542) received an
unexpected **SIGTERM at its native supervisor**, before its finite deadline;
a requested 500→700 step ended at 678. The source of that signal is unknown.
It closed with exit 0 and no leaks; the 21 reported GL presentations do not
qualify gameplay. A detached launcher attempt exited before creating a
runtime or endpoint; its empty log and PID observation are retained.

A separate terminal-backed scope (port 18546) reached and saved the world.
Its later `ctl.js` release command process ended **143** with an empty ACK,
after the preceding 705→715 step had acknowledged. That UNKNOWN controller
scope was immediately closed with an author SIGINT to the native supervisor,
which terminated the guest and reported exit 0, `leaked:false`. No later
request was sent to either closed endpoint. The two successful scheduled
continuations above are distinct fresh scopes. No risk-filter rejection
occurred; old rejected GetCaps work was neither retried nor investigated.

Full `flock /tmp/wine-build.lock bash tools/build.sh` passed. Tested base WASM
SHA-256 is
`c7d901a17a2c9f4ab013cce07ea00e6e36ee6aab7f5cced0df803414a40eee95`.
The recorded compiler facts' **152 input hashes** match the launch source
manifest. Terminal launch HEAD was
`6ff1d7af473aea4f9359b4084a1b299d028147b5`; the retained source manifests and
binary dirty patches describe the shared WIP separately from that commit.
Source, module, archive, all originals, input schedules and checkpoints are
pinned in the run and preparation entry. Git plus the relevant dirty patch
is the source recovery archive; no source-tree or media snapshot was made.
The host source was observed at interactive launch, not frozen across the
later scheduled continuations; those continuations are input reproductions,
not an immutable host equivalence proof.

Historical October 6, November 14, November 18, November 21 and November 24
runtime evidence directories referenced by the notes are **LOST locally**;
their absence is not a regression. The current evidence does not promote
their historical gameplay claims.

`scratch/perf-suite/ut348_demo/game-preparation.json` records this preparation
and blocker. **No gameplay A/C/R verdict, approximately ten-guest-second
complete-END strict fullhash WARP, all-instance presentation denominator or
quiet benchmark queue entry is qualified.** Exit graphics counters include
restored state and are not a window denominator. No CPU/FPS performance
measurement, optimization, Wine reference, worker, benchmark box or public
deployment was performed. Box ID/state/expiry/stop receipt are all null.

All owned native scopes are closed and checked for leaks. `result.json` is
written last after publication, artifact verification and ownership release.
Next work starts from the pinned 671 snapshot with the recorded execution
configuration and investigates ordinary input consumption at the ready prompt;
it must establish match entry before building a gameplay benchmark capsule.
