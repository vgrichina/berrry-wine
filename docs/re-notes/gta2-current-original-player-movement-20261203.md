# GTA2 current original player movement — 2026-12-03

One bounded current-build CLI route reached Wild Demo gameplay and visible
player-directed walking. This is Windows 98 emulator compatibility work;
ordinary guest DirectInput keys controlled the original demo. No emulator
defect was demonstrated and no production code was changed.

Evidence: `scratch/runs/20261203-gta2-current-original-player-movement/`.
The actual command is in `command.json`, requests and ACKs in `lifecycle.json`,
and the complete output in `cli.log`. The canonical module is retained as
`tested.wasm`; `build-identity.json`, `source.diff.gz`, `new-source.patch.gz`
and `source-pins.json` identify the observed shared checkout. Source pins were
collected after launch, not under an exclusive source lease; they do not prove
every transitive runtime read. No historical module was used.

## Fixture and validation

The maintained `node tools/fetch-fixture.js gta2_demo --plan` ran first.
All 71 registered inputs were present, missing/invalid lists empty. Exit 2
means incomplete historical installer provenance, not missing gameplay files.
The EXE matches `97ad743b6ec9ea1be95282053c3127084acd764a7f37a3e57e2268af52d02ae3`
and Miles matches `0974b244354a5d13e0711db15430c05f7949dc279b63897146f304d1401153fc`.
The surviving registered closure does not establish all 73 authentic payloads
or fresh original-chain installer acceptance. No installer, download, media
search or laptop symlink traversal was performed.

`flock /tmp/wine-build.lock bash tools/build.sh` passed and released its lock
before gameplay. The maintained
`test/test-cli-gta2-dllmain-sleep-clock.js` passed all five checks, including
at least 500 ms guest advancement across DllMain Sleep(500), no divide error,
returned initializers and clean exit. The earlier clock bug is fixed.
**Workflow deviation:** that focused runtime test was invoked before taking
an emulator slot. It completed before the gameplay scope; the omission is
retained rather than claimed as correct admission. It was not a second
gameplay-route attempt.

The gameplay scope used qualified Node 24.18.1 / libuv 1.52.1, the maintained
actual CLI-mounted standard-input inventory, cooperative guest threads,
640×480 rendering and weighted slot 1 (this app has no `bigMemory` flag).
The 71 input identities/hashes and standard inputs were rechecked afterward.
The native supervisor guarded free disk at 6,000,000,000 bytes; the initial
7.29 GB free exceeded a 30 MB owned-evidence forecast plus that floor.
The native receipt preserves the sampled minimum, not a continuous guarantee.

## Route and personal screen review

Flags: `--app=gta2_demo --no-build --batch-size=10000 --branch-clock
--dx-slot=7 --quiet-api --quiet-blocks --stuck-after=0 --no-close
--max-batches=1201 --max-seconds=1200 --control-stdin --frozen`.
The scheduled Enter press/release ran at batches 300/310.

- `before-b500.png`: actual gameplay, player centered on the circular brick
  pad under FRUITBAT, five red hearts, $0, opening tutorial portrait/text.
- At 520, hold Up for 80 batches; release, hold Left for 20; release and step
  once. `after-b621.png` still shows the starting pad. HUD/banner changes
  alone were not accepted as movement.
- At 630/740/850, hold Up for 80, release, turn Right/Left/Right for 20,
  release. `after-b951.png`: player centered at the broad staircase;
  starting pad is now near the top edge. This establishes world-relative
  movement despite the following camera keeping the player near (320,240).
- At 960/1070, hold Up for 80, release, turn Left/Right for 20, release.
  Advance to 1200. `final-b1200.png`: player has descended to the bottom
  of the staircase above the pedestrian-filled alley between buildings.
  Five red hearts and $0 remain visible. Captures 500, 621, 951 and 1200
  were personally inspected before progression or quit.

All keys had balanced releases that actually executed. These observations
establish this short on-foot route only; no combat, completion, audio,
browser-input or performance qualification is claimed. No CPU window,
timing experiment, replay, snapshot/save editing, guest memory modification,
forced call or synthetic progress was used.

## Closure

The controller enforced a maximum single step of 2000, 180-second action/ACK
deadlines and 90-second quit/CLI closure deadlines. The native scope had a
finite 1500-second runtime deadline, 30-second cleanup allowance and
10-second termination grace; the CLI independently had its 1200-second guard.
The route stopped at exactly batch 1200, before the 1201 hard batch cap.

All 53 requests received successful ACKs, including actual `quitting:true`.
Stdin finished; stdout and stderr each reached EOF; CLI exit and child close
were both code 0 with no signal. Native supervisor exit was 0, with no
termination reason or leaked processes; its two tracked PIDs were absent.
Slot 1 was subsequently available. No remote box was created: box ID, state,
expiry, create/delete time and stop receipt are all null. Evidence publication
uses `result.json` last. Only this owned note is committed and published;
run artifacts remain ignored.
