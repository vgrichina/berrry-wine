# BG2 qualified runtime: opening cutscene, 2026-12-02

**The runtime configuration mismatch was corrected for this one cohort.** The
fresh original reached the main menu, completed ordinary character creation,
and progressed through the opening dungeon cutscene. **Minsc recruitment was
not reached.** The predeclared 340-second controller guard closed the runtime
at batch 10200, before player control. This is a bounded observation timeout,
not an established new emulator defect or a gameplay acceptance.

Evidence: `scratch/runs/20261202-bg2-qualified-runtime-recruitment/`.
Dashboard parent: `T-c2cdfca7-6fdf-4927-aa08-823742849143`.
The prior `040536461` runtime remains permanently closed and failed; the
`519af448c` explanation of its metadata rejection remains a static deduction.
No live metadata dump is claimed for either runtime.

## Exact runtime prerequisite

Before any original launch, task-local `qualify.cjs` called the maintained
`callerClockDomain()` under
`/home/user/.nvm/versions/node/v24.18.1/bin/node`. It passed with Linux,
Node **24.18.1**, libuv **1.52.1**, null `NODE_OPTIONS`, real procfs, valid boot
ID, and stable calling-thread time namespace `time:[4026531834]`.
The executable SHA-256 is
`f3432a45b03b2da0d270095fdd8813dc34cbea73f5fc8b18c7a384b7cf9b333a`,
matching the previously documented qualified binary.

The launcher, locked owner, controller, CLI and Node subprocess commands use
that absolute executable. The ordinary full build inherits its bin directory
first in `PATH`; build.sh retains its own maintained read-counter preload.
The controller independently checked its actual runtime. Before the first
guest step, `/proc/<CLI pid>/exe`, executable SHA-256, command line,
`NODE_OPTIONS` and time namespace confirmed the CLI used the same environment.
Changing `PATH` was not treated as changing an existing process's `execPath`.
No clock guard, version, namespace, deadline or guest-clock substitution was
modified to obtain qualification.

## Reviewed original route

One fresh registered `baldurs_gate2_demo` runtime used the latest ordinary2
character/opening route only as a discovery reference. Current captures were
reviewed before choosing controls. All mouse/key controls were balanced.

The menu appeared at batch 2100. Ordinary creation produced name `a`, male,
human, Fighter, lawful good, rolled attributes 10/13/14/11/12/17, and two
proficiency points each in long sword, short sword and two-handed sword.
Default appearance and sound were retained; audio is unqualified.

Accept entered the opening dungeon. Reviewed batches 5200, 6200, 7200, 9200
and 10200 show the cutscene, including actor/golem changes and new subtitles.
The final capture reads “No matter, they will only prove a slight delay.”
There was no player HUD or selectable dialogue at the final capture. No cage
exit, player-directed movement, Imoen recruitment, Minsc portrait or recruitment
XP is evidenced. Further progression is **UNKNOWN** because the finite allowance
ended. No guest crash or named-wait error appeared in this run's retained logs;
this does not establish that every later wait or gameplay path works.

Four selected captures remain; reviewed creation intermediates were removed,
with hashes and descriptions retained in `image-review.json`. No imported
save, cheat, forced call, guest write or binary patch was used. The existing
BG1 compatibility byte checks both refused this executable, so neither profile
patch applied. Ordinary controls and original investigation served Windows
emulator compatibility only.

## Build identity and closure

The shared runner owner had released at `87ce88931`. A full ordinary build
passed under `/tmp/wine-build.lock`, held through the route, descendant closure,
postflight and watcher join. Strict module/facts provenance passed for 152
inputs. Runtime Git was `2ecc1dc9e59b9c580e5944d22f2ba0b30d5b6a32`;
6,091 source/dependency pins and Git plus relevant binary diff/new-file patches
preserve the dirty cohort without a source archive.

- Module SHA-256: `f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
- Facts SHA-256: `2c2708c214fec9eafe9dcc72bb39d31ab010aa690060f2dbc6b8553aa10fed25`.
- All 645 originals (850,839,386 bytes) matched unchanged before and after.
  BGMain.exe: `944db091d82c6144db8c9a21c085e4504bdc549fca8003c31e309646567bb98b`.

The 512 MiB CLI used weighted slot 1. Bounds were CLI 350 seconds, 25,000
batches, individual command ACK 45 seconds, native deadline 380 seconds and
cleanup 390 seconds, chosen before launch. The fixed 340-second orderly guard
received actual matching `ctl-233` quit ACK, then the normally completed
controller path called `stdin.end()`. A separate stdin `finish` event was not
instrumented. All 233 commands have sequential matching successful ACKs.
CLI exit was 0 with both streams at EOF; controller, slot, both native wrappers
and locked outer launcher closed normally. Both native receipts report no
leaks. Recorded owned process identities are absent; slot-release probe passed.
The owning build-flock process closed; a later build-lock probe was occupied
by the next owner, so global lock availability is not claimed. Source, original
media and support drift were empty.

Evidence remains below 60 MB and sampled free disk above 6 GB. No second
runtime, shared source/test/config edit, install/download, snapshot, WARP,
browser, replay, benchmark, worker, timing measurement or deployment occurred.
There is no promotion or general FPS claim. No box was created: box ID, state,
expiry, creation/deletion times and stop receipt are all null.
