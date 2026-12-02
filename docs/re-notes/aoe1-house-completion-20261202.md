# AoE Trial house-completion attempt, 2026-12-02

Task T-5c9f3a19. Evidence: `scratch/runs/20261202-aoe1-house-completion/`.
The requested completed house and subsequent economic consequence remain
**unproved**. This attempt ended on an UNKNOWN control-client interruption,
before the scheduled villager selection or house placement. No emulator defect
was established, and no compatibility code was changed.

This is Windows 98 emulator compatibility work on original guest input and game
binaries. Only ordinary game-menu controls were executed. Historical notes and
the previous run's input list supplied route text; no historical module,
snapshot, WARP, guest patch, cheat, forced state or synthetic acknowledgement
was executed. Rejected actions and the retired GetCaps patch were untouched.

## Fresh source and original media

All 129 present registered media files matched the size and SHA-256 values
previously verified against the retained authorized Microsoft trial installer.
`media.json` contains this attempt's actual readback hashes. No fetch was needed.

The source archive is Git `cfc335769b95221c45049faa1efd8dceebe1931e`, plus
`source.patch` and `untracked-source.patch`. The retained `source-before.json`
and actual compiler-read log show 163 compiler/source reads, with no checked
source changes during compilation and no read/hash mismatch. Compilation used
the maintained vendored compiler directly:

```sh
AOE_AUDIT="$RUN/compiler-reads.jsonl" NODE_OPTIONS="--require=$RUN/audit.cjs" \
  node --max-old-space-size=384 tools/build-compile-wat.js \
  --out="$RUN/current.wasm" --names --no-facts
```

Here `RUN` is the absolute evidence-directory path above. The executed fresh
named module SHA-256 is
`d2b1ca7eaf689fb7a6a40a8fdb5fa1497c68eff77e699a709d358b07eb5d44b3`.
`runtime-reads.jsonl` separately records actual host/media reads. This was a
compiler-only build, not a full build-gate qualification. No source was edited.

## Commands, observation and interruption

`command.json` and `native/receipt.json` retain the exact literal command and
expanded input list. The runtime command was:

```sh
node test/run.js --app=aoe1 --screen=640x480 --batch-size=200000 \
  --tick-ms-per-batch=50 --clock=batch --max-batches=12000 \
  --max-seconds=1800 --quiet-api --quiet-blocks --no-build --no-close \
  --stuck-after=0 --wasm="$RUN/current.named.wasm" --control=18624 \
  --frozen --input="$(cat "$RUN/input.txt")"
```

It ran under `tools/native-supervise.cjs` with a finite 1,830-second deadline,
20-second cleanup allowance and five-second TERM grace, through one available
`flock /tmp/wine-emu-slot-{1,2,3}.lock`. An independent process guarded free
space at 1,700,000,000 bytes. There was one emulator scope in this task.

The completed control command
`node "$RUN/control.cjs" advance 1216 briefing` issued steps of at most 32
batches. I personally inspected `briefing.png`: it shows **Homelands, 2000 BC**
and the scenario briefing. The control snapshot at 1216 reports physical input
up. The scheduled briefing OK click was then consumed, as recorded by the
ordinary runtime input log.

The next command, `node "$RUN/control.cjs" advance 704 foundation`, did not
finish. Its last retained acknowledgement is batch **1568**, followed by a
pending 32-batch step. The tool reported the control client's exit **143**;
its signal sender is **UNKNOWN**. No `foundation.png` was produced. The final
runtime shutdown log reports **1600 batches**, before villager selection at
1616 and placement at 1888. Those later scheduled actions were never reached.
No house, resource change, training progress or economic consequence is claimed.

Upon detecting that interruption, I permanently retired the endpoint and sent
SIGTERM to this task's supervisor. There were no further endpoint requests and
no restart. The supervisor reports SIGTERM closure with `leaked:false`; this
was deliberate failure cleanup, not a normal successful gameplay quit.
`controller-failure.json`, the command journal and native receipt preserve the
failure. The exact cause of the client termination remains unknown; the evidence
does not identify an emulator bug or establish a reproducible guest blocker.

The disk guard did not trigger: its observed minimum free space was
**1,791,037,440 bytes**. No snapshots, WARP recordings, performance preparation,
CPU/FPS measurements, benchmark box, Wine reference run or public deployment
were made. Box ID/state/expiry/create/delete/stop receipt are all null.

The prior clean-gameplay note's foundation evidence remains separate; this
attempt adds only a fresh reviewed briefing and a precise operational failure
record. House completion and the requested economic consequence still need a
separately authorized run.
