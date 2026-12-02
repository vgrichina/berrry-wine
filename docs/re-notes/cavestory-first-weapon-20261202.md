# Cave Story: bounded first-weapon route attempt, 2026-12-02

**Weapon acquisition remains unproved.** One fresh original-game process reached
First Cave, crossed both lower floor-spike obstacles alive, and reached the lower
water barrier. Six ordinary deaths and normal menu resets/retries exhausted this
bounded attempt. The last attempt died while returning toward the water's launch
shore. The weapon room was not reached; no weapon pickup, firing, or player-caused
enemy/object consequence was observed. This is a route/survival blocker for this
attempt, without evidence establishing an emulator defect. No source repair is
proposed and the first-weapon goal remains open.

Task `T-c2cdfca7`; evidence: `scratch/runs/20261202-cavestory-first-weapon/`.
Guest input and inspection serve compatibility engineering for the Windows 98
emulator. This was nonpublic original gameplay using arrows, Z, Down, and normal
Esc/F2 menus. No guest patch, cheat, forced scene/state, save import, synthetic
acknowledgement, historical module/capsule, snapshot restoration, or WARP replay
was used. X was released during cleanup but never pressed to claim firing.

## Original inputs and fresh build

All 435 registered media entries were present before execution; none was fetched
or copied. `registered-media.json` retains their sizes and SHA-256 values, and the
postflight media check found no changes. Original executable:

`test/binaries/candidates/cave-story/doukutsu/Doukutsu.exe`, 1,478,656 bytes,
SHA-256 `e02cc98f5914ec80abe2b6190cf158b889db08ae3fa3eb8074283495e8ad770b`.

The fresh locked build passed:

```sh
flock /tmp/wine-build.lock bash tools/build.sh > scratch/runs/20261202-cavestory-first-weapon/build.log 2>&1
```

The build's wall-budget warning was nonfatal; no performance conclusion is drawn.
The executed run-local `current.wasm` is 2,624,624 bytes, SHA-256
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
`build-source-check.json` verified all 152 compiler input hashes before guest
launch, with no mismatch. Compiler fingerprint:
`559b8fe961a0f3060e460b51099f9cc8f3eeb4d5ebae1f1dd01c5448dc3e313a`.
The allowed current DirectX source hash is
`cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7`;
the retired GetCaps source was never recreated or executed.

Admission HEAD was `e3f985b8c51d1dfbc8eb56d2569b65d55df1b3d0` on shared
`main`, with pre-existing foreign changes. Recovery uses that Git revision,
`source.patch`, `runtime-new.patch`, `source-pins.json`, compiler facts and the
retained exact module. These are provenance records, not changes authored by
this task. No source-tree or media archive was made. This run did not install a
fail-closed actual-read preload and does not claim the stronger actual-load
qualification of the earlier clean-record task. Its shared-source postflight
comparison found all 384 pinned files unchanged (`postflight.json`).

## Actual execution and controls

`command.json` holds the complete original launch argv, including the initial
balanced Z dialogue pulses in `initial-input.txt`. The maintained runner used:

```sh
node test/run.js --app=cave_story --no-build \
  --wasm=/home/user/wine-assembly/scratch/runs/20261202-cavestory-first-weapon/current.wasm \
  --screen=800x600 --batch-size=100000 --clock=batch --tick-ms-per-batch=20 \
  --seed=42 --quiet-api --quiet-blocks --repaint-every=2000 \
  --control-stdin --frozen --max-seconds=1800 --max-batches=30000 \
  --input='<exact comma-separated schedule in command.json>'
```

The run-owned JavaScript `driver.cjs` placed that command beneath nonblocking
`flock -n -E 75 /tmp/wine-emu-slot-N.lock`, trying the three maintained slots
and waiting finitely for one free slot. It acquired slot 1, weight 1 (512 MB
guest). Finite native supervision used `tools/native-supervise.cjs` with grace
5 seconds, deadline `1796232338.089`, cleanup deadline `1796232368.089`,
receipt directory `native-route`, and command `node
scratch/runs/20261202-cavestory-first-weapon/driver.cjs`. Native receipts retain
the exact wrapped argv. No external control endpoint was used.

`commands.jsonl` is the exact interactive stdin transcript, and `guest.log`
retains runner acknowledgements and observed input delivery. A command such as
`[{"cmd":"keydown:37"},{"cmd":"keydown:90"},{"action":"step","n":30},
{"cmd":"keyup:37"},{"cmd":"keyup:90"},{"action":"step","n":16}]`
means ordinary Left+Z followed by release and settling. Installed Japanese
`Manual/KeyControl.html` supplied the controls (arrows, Down to examine, Z jump,
X fire, A/S weapon selection, Esc menu); no binary disassembly was needed.

The repeatable start-room route was Left 14, Left+Z 30, release both/settle 16;
Left+Z 12, release Left/step 28, release Z/step 10; Right+Z 32, release
both/step 20; Down 5, release Down/step 100. This reached First Cave through
the original door. Ordinary resets and Yes retries repeated that route.
An attempted save interaction did not establish a saved game.

On the final life, First Cave was reached at batch 17579. Holding Left 55,
then Z 30, releasing Z/step 15, and releasing Left/step 1 crossed the first
floor spike. Right 15 followed by neutral 40 braked the descent. Left 48,
release/Right 15, then neutral 60 placed the player below the hanging spikes
at 17858. Left+Z 40 crossed the second floor spike alive at 17898. Subsequent
ordinary movement reached the water with health 1. Right+Z from within the
water failed to clear the vertical pillar; air still read 100 at 18406.
Returning left and jumping toward the shore ended in the final death at
18537. Bats were present; this record does not isolate the final damage source.

## Personally inspected retained captures

All 60 navigation PNGs were personally viewed during execution. Fourteen named
checkpoints remain; 46 intermediate images were removed. `capture-ledger.json`
retains hashes, sizes and retention decisions, without a frame series.

| Capture | Batch | Observation |
| --- | ---: | --- |
| `cave-start.png` | 2700 | Original start platform, health 3. |
| `door-platform.png` | 6125 | Original exit platform reached. |
| `first-cave.png` | 6230 | First Cave entered through its door. |
| `lower-cave.png` | 6361 | First floor-spike death, visible -5. |
| `ordinary-pause.png` | 3418 | Original pause/reset menu. |
| `cave-pulsed-lower.png` | 15894 | Ordinary death/retry prompt. |
| `retry-result.png` | 16204 | Original retry returns to start platform. |
| `second-jump-mid.png` | 16802 | Hanging-spike death on an earlier attempt. |
| `below-ceiling-safe.png` | 17858 | Final life below hanging spikes, health 3. |
| `second-spike-clear-now.png` | 17898 | Second floor spike crossed, health 3. |
| `bottom-right-route.png` | 18136 | Lower route, health 2. |
| `water-approach.png` | 18277 | Near water, health 1. |
| `pillar-jump-close.png` | 18406 | Against pillar after water jump, health 1/air 100. |
| `shore-launch.png` | 18537 | Final death animation near water shore. |

## Harness limits and closure

Two preliminary supervisors (`native`, `native-game`) exited 1 without a guest
because all emulator slots were occupied; both report no leaks. The later
finite slot wait launched the only game process. An initial preflight pin
collector incorrectly named nonexistent root `api_table.json`; a postflight
read-only collector initially misspelled the DirectX path. Both were corrected
without launching a guest or changing source.

At batch 3723 a long JSON input array exceeded the terminal line capacity and
the maintained parser returned one `unknown input action` error. It did not
execute the intended pulses. The next state check remained live at 3723 with
physical input released; shorter ordinary command lines then worked. This was
a harness formatting failure, not an automatic review rejection or an emulator
defect. No automatic review rejection occurred in this task.

The independent one-second disk guard never triggered: minimum observed free
space during the supervised scope was 1,705,345,024 bytes (guard 1.7 billion).
After closure, shared-disk free space had fallen below the game guard, still
above the hard 1.5-billion-byte floor; no further guest was launched.

At batch 18538 all eight used/cleanup keys were released; the maintained state
reported `physicalUp: true`, no mouse capture, and a live original guest.
Normal quit acknowledged `quitting: true`. Driver and native supervisor exited
0 with null signal, no termination request and no leaked processes. All four
tracked runtime PIDs, both preliminary supervisor PIDs and the task's board
watcher were independently confirmed absent. Slot 1 was released. No failed
runtime endpoint was contacted. Native evidence ends at 17:08:06 UTC.

No emulator defect was demonstrated, so no focused failing test or source
repair was justified. Only this new note is committed. `result.json` is written
last after publication and artifact checks. There was no benchmark, timing/FPS
claim, public deployment or box creation: box ID/state/expiry/create/delete/
stop receipt are all null. Japanese dialogue correctness, distribution review,
weapon acquisition, firing and player-caused combat consequences remain unproved.
