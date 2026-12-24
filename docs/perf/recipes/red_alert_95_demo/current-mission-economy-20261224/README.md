# Red Alert95 current mission/economy preparation

Status: **pre-browser resource stop; no qualified gameplay or perf capsule**.
Evidence: `scratch/runs/P3-ra95-current-mission-economy-20261224/`.
See the [investigation note](../../../../re-notes/ra95-current-mission-economy-20261224.md).

The one attempted command was:

```sh
env -u NODE_OPTIONS /home/user/.nvm/versions/node/v24.18.1/bin/node \
  scratch/runs/P3-ra95-current-mission-economy-20261224/launch.cjs
```

It acquired heavy and all three emulator leases under the current ROOT
guardian, then `tools/native-supervise.cjs` and the independent watcher
stopped the native owner at disk 5,998,030,848 < 6,000,000,000 bytes.
Chrome, the queue, workspace and game were not created. Actual outer session
91267 joined exit 1; independent watcher joined exit 0; `leaked:false`.
This command is a record of the closed attempt, not authorization to retry.

Recovery inputs remain in place:

- Published source `dfff89afa52a88ed2b7ac88d4411119620d2e436`; Git is the
  source archive. `source-config.json` and `browser-inventory.json` identify
  the published source view. Foreign WIP and the dirty physical module were
  excluded. `foreign-before.binary.patch` records the exact 17-file diff.
- Canonical `scratch/runs/P1-diablo-published-queue-gameplay-20261222/current.wasm`,
  SHA-256 `2d63a97ac8e12a138dea741a934e680a7a5ffd9d77a485bfcbfaf2efcd5b1628`.
  `compiler-equivalence.json` verifies all 188 actual reads/176 distinct
  compiler inputs and 165 WAT facts against the published base, plus the
  original successful compile receipt and absolute Node 24.18.1 identity.
- Original `test/binaries/win98-games-a-d/CnC-Red Alert Demo-SW/INSTALL/`.
  `media.json` records eight present manifest entries, exact sizes/guest paths,
  the EXE's documented SHA-256 and ten current hashes. Older ten-hash receipts
  are unavailable at their documented paths; historical equality is unknown.
  No game media, music, installer or source tree was copied into evidence.
- `callers-frozen.json` records all eleven caller syntax checks and hashes.
  `runtime-inputs.json`, `support-media.json`, `dispatch.json` and
  `launch-preflight.json` record local runtime pins and actual admission.
- `outer-native/receipt.json`, `independent-watch-terminal.json`, actual
  joins and closure receipts establish the stop. `fsync-manifest.json` and
  the final `result.json` index the evidence.

The maintained [game notes](../../../../re-notes/red-alert-95-demo.md) and
[ore-income route](../../../../re-notes/ra95-refinery-income-20261205T003731.md)
are historical route references only. The unexecuted intended route was
public launch UI → New Game → untouched Normal → Allied → briefing →
observed convoy mission → actual player movement/combat or refinery income.
Coordinates must come from the current observed canvas. Scripted deployment
and autonomous combat do not prove player orders. Browser defaults retain
their own clock/capacity; the CLI-only 5,000,000 value is not a browser setting.

New gameplay, audio/input consequences, normal guest Quit and complete
unforced host retirement remain unproved. No final CPU, performance entry,
recording, capture-cost work, retry, reserve original or box is included.
Every box field is null. A future investigation requires separate fresh ROOT
authorization and admission; the historical Dec12 endpoints stay closed.
