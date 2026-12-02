# AoE Trial: completed Homelands house, 2026-12-02

T-c2/T-5c follow-up. One fresh original registered `aoe1` demo run completed
the previously documented house route. At batch **3032**, ordinary selection
of the finished building shows **Hatti House, 75/75 HP**. Evidence:
`scratch/runs/20261202-aoe1-house-gameplay-progress/`.

This is Windows 98 emulator compatibility work. Controls operate the original
guest game inside our emulator. This worker changed no engine or input
semantics and used no guest edits, cheats, imported state, snapshots or WARP.

## Personally reviewed progression

The route follows `aoe1-clean-gameplay-20261202.md` and the input text from
`aoe1-house-completion-20261202.md`: Single Player at 600, Campaign at 700,
name AOE/Enter at 800/820, Reign of the Hittites at 920, Homelands at 984,
campaign OK at 1016, briefing OK at 1216. Select the villager at (340,220)
at 1616, move to (420,260) at 1680, open basic Build at 1808, choose House
at 1840, move the preview to (460,180) at 1872 and place it at 1888.

I personally viewed both small, lossless PNG crops:

- `foundation.png`, batch **2120**: wood **220**, food **300**, an unfinished
  house east of the Town Center, and the selected **Builder, 25/25 HP**.
- `house-check.png`, batch **3032**: a finished house sprite and selection
  outline; the panel identifies **Hatti House, 75/75 HP**. Wood remains 220
  and food remains 300. After advancing to 3000, ordinary mouse movement and
  click at (470,180), then 32 batches, produced this selection.

The retained crops include the resource strip, construction site and selection
panel. Palette encoding was verified to preserve every decoded crop pixel.
No additional economic consequence, gathering, performance or general
playability qualification is claimed.

## Build, media and closure

Source identity is Git `c9419080e07ac7311d982bdf797f03018ecbe692` plus the
retained relevant binary diff and untracked source patch. The full
`bash tools/build.sh` passed under `/tmp/wine-build.lock`; the same lock stayed
held through the game and postflight. Maintained compiler provenance verified
all **152** inputs before and after the game. Executed canonical module:
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
Source/module pins remained unchanged. All **129** original media pins matched
the existing authorized-installer verification before and after; media and
module bytes were not copied. Existing AoE perf recipe and queue pins stayed
unchanged.

The sole admission under the build lock measured **1,578,930,176 B** free,
**10,812,416 B** build workspace and a **250,000 B** evidence allowance against
the actual **1,500,000,000 B** floor: required **1,511,062,416 B**. No READY-token
dependency was used. The runtime used any available single emulator slot,
default 512 MiB memory, cooperative execution, 640×480 presentation, 200,000
blocks per batch, batch clock and 50 ms guest tick. `command.json` preserves
the literal route and the **360-second** original-run guard.

Both build and game ran under `tools/native-supervise.cjs` with a 100 ms
actual-floor disk guard. The game guard sampled a minimum **1,569,857,536 B**,
without a trigger or monitor failure. All **101** requests received matching
acknowledgements; the last explicitly acknowledges quit. CLI exit/child close
were 0, stdout and stderr both reached EOF, controller/native exits were 0,
and the supervisor reported no leaks. The owned runtime processes are absent
and its control scope is permanently closed. Focused control-session and app
input-hook checks passed.

No second original attempt, downloads, benchmark timings, Boat box, Wine
reference run or deployment occurred. Box ID/state/expiry/create/delete/stop
receipt are all null. Recovery uses the recorded Git identity, compressed
source patches and maintained build tools; no historical executable state is
needed to review the two captures.
