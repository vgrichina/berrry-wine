# Elasto Mania: first internal level, 2026-12-02

Task T-c2cdfca7. Evidence: `scratch/runs/20261202-elasto-first-level/`.
Bounded outcome: ordinary menu selection of **1 Warm Up** and actual riding
to its visible apple are proven. The rider crashed before collection; neither
apple collection nor flower contact/completion is proven. The native scope
then received an unexplained SIGTERM and was closed without leaks. No emulator
defect was established, so no compatibility source or test was changed.

This is original-game compatibility work in the Windows 98 WebAssembly
emulator. No cheats, guest patches, forced level state, imported saves or
synthetic acknowledgements were used. Historical notes supplied route text
only; no historical module, snapshot or WARP was executed. The rejected
e5fa6a0d GetCaps source and earlier rejected input/filter/clipboard/toolbar/
hittest actions were not recreated or attempted.

## Original media and current module

All 512 registered paths were present (4,948,545 bytes), so no fetch was
needed. EXE SHA-256:
`348d1f3480c001956493f67f159d815bbe5bc51d8a16f8805cc2052039c1c44d`.
Resource SHA-256:
`87a24b8f9e56066b418e78c80e30561235118dbf20344089e94bad1bfea50146`.
The before/after offline media inventories match, including the original
`state.dat`; these checks inventory 513 files including the browser manifest.

`flock /tmp/wine-build.lock bash tools/build.sh` passed immediately before
the run. The controller copied the current build to task-owned `current.wasm`
and launched `test/run.js` with that explicit path. Module SHA-256:
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
Observed launch HEAD: `e3f985b8c51d1dfbc8eb56d2569b65d55df1b3d0`.
DirectX source SHA-256 was
`cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7`.
`identity.json`, `source.patch` and the retained module describe the shared
dirty checkout. This task did not audit every compiler/runtime read or assert
that concurrent source changes were absent. This is a gameplay observation,
not capsule qualification or release promotion.

## Actual ordinary route

`command.json` preserves the literal game command; `drive.cjs` preserves the
controller, and `commands.ndjson` plus `[ctl]` acknowledgements in `game.log`
preserve the actual controls. Launch options were:

```sh
node test/run.js --app=elasto_mania --no-build \
  --wasm=/home/user/wine-assembly/scratch/runs/20261202-elasto-first-level/current.wasm \
  --batch-size=200000 --tick-ms-per-batch=16 --copy-superops \
  --entropy-seed=42 --screen=640x480 --quiet-api --quiet-blocks \
  --no-close --control-stdin --frozen --max-seconds=900 --max-batches=15000
```

The outer command held free slot 2 and used `tools/native-supervise.cjs` with
finite absolute run/cleanup deadlines. `--frozen` is the maintained CLI's
between-batches stepping control; guest state was advanced through ordinary
keyboard input and emulator execution.

- Enter down/up at 120/121 selected the existing player `san` by batch 260.
  Enter at 260/261 reached Main Menu/Play at 400; Enter at 400/401 reached
  Select Level at 540 with **16 New Wave** selected (`04-play-menu.png`).
- Home at 540/541 did not visibly change selection. Fifteen separate Up pulses
  (one batch held, nine released each, beginning 581) selected
  **1 Warm Up** at 731 (`06-level-one-selected.png`). This is visible menu
  selection, not a change to the saved level or guest memory.
- Enter at 731/732 loaded Warm Up. At 1091 the bike, flower and starting
  terrain are visible (`08-warm-up-start.png`). Space at 1091/1092 reversed
  direction. Up was held 1101..1221, Right 1222..1238, and Up 1238..1278.
- `11-approach.png` at 1279 shows the rider heading toward a red apple above
  the right slope. Up 1279..1399 and Right 1339..1359 attempted the climb.
  `12-apple-slope.png` at 1339 still shows the apple. At 1400,
  `13-climb.png` explicitly reads **Level 1: Warm Up / You Failed to Finish!**
  No disappearance, collected counter or completion acknowledgement occurred.

I personally inspected the retained 640×480 PNGs and the discarded intermediate
menu/loading/movement captures. Only selected evidence images are retained;
this task produced no video, frame series, snapshot or WARP.

## Native closure and limits

The supervisor ran 16:44:25..16:46:58 UTC and received SIGTERM before its
deadline. Its receipt says `terminated: supervisor SIGTERM`, exit signal
SIGTERM, and `leaked: false`; the sender/cause is **unknown**. The guest log
also records SIGTERM orderly shutdown after the acknowledged 1400 capture.
This external native interruption is distinct from the ordinary game failure.

Before noticing the termination, I appended a Play Again/step/capture sequence
targeting 1600. It has **no acknowledgement**, produced no second-start image,
and is excluded from all route/gameplay claims. After discovering the native
receipt I made no further runtime contact and launched no second run.
`closure.json` independently confirms all three tracked native PIDs absent.
The controller's exit handler was itself terminated, so the final media check
was performed offline and is labelled accordingly.

The bounded blocker is failed riding followed by an unexplained native SIGTERM;
there is no focused evidence of an emulator defect to repair. Future completion
work needs a new ordinary run and earlier wheelie control on the apple approach.
Audio, browser behavior, performance/FPS, successful apple collection and level
completion remain unqualified. The independent 1.7 GB disk guard did not fire;
no large evidence copies, benchmark box, Wine reference, worker, public
deployment or automatic-review rejection occurred. Box ID/state/expiry/stop
receipt are all null. Foreign WIP was preserved; only this new note is committed.
