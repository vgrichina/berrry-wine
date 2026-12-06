# AoE1 villager completion blocked before transport, 2026-12-06

Evidence: `scratch/runs/aoe1-town-center-villager-completion-20261206T015825/`.
No fixture or original emulator process was launched, and no training order
was issued. Food debit, production progress, capacity, completion and a new
unit remain unverified. No emulator defect or fix was established.

The exact predecessor wood-delivery `ordinary/argv.json` references retained
module SHA-256
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`
and Hunter checkpoint SHA-256
`386c08d109907d998b2641430a2c0c861e78da4c97599c4ea81b312fd3978fd1`.
Both files exist and match. Offline container validation confirms batch6988,
15726 serialized nonzero4KiB pages within full512MiB memory, two instances
and19 host parts. Whole-memory and saved-global hashes are retained in
`snapshot-offline.json`; these are offline identities, not live restore
equality. An initial offline assertion confused the serialized-page count
with WASM64KiB pages; the corrected check passed without launching a runtime.

The required matching compiler facts file is absent:
`scratch/runs/20261204-aoe1-bounded-granary/current-facts.json`, expected
SHA-256 `0add5d3d2de1d6cd35fae2d23cfea6acf8ccb090319fcfc3dd5278973def0286`.
The wood-delivery retained-preflight receipt names this file and hash, and
the original Granary recovery recipe also names it. Targeted checks found
no facts file in the Granary, AoE progress, Hunter, wood-delivery or previous
training run directories. The current build's facts do not establish this
retained module's compiler cohort. Recover the exact matching facts artifact
before another separately authorized runtime investigation.

Actual Node24.18.1 executable SHA-256
`f3432a45b03b2da0d270095fdd8813dc34cbea73f5fc8b18c7a384b7cf9b333a`
and zstd support passed first. Runtime/MIDI closure and compiler inputs were
not qualified because the matching facts prerequisite failed before
transport. Command-shape fixtures, live full-memory/all-instance globals
comparison, tick/budget overlays and gameplay decisions were not attempted.
The single authorized original restore was not consumed.

The earlier training supervisor signal sender remains UNKNOWN; no retired
endpoint was contacted and no signal was suppressed. No game-memory
inspection or writes, resource-offset guesses, cheats, WARP, new checkpoint,
module/media copies, workers or benchmark boxes occurred. This task concerns
ordinary guest UI compatibility in the Windows98 emulator. No emulator slots
or runtime processes were acquired. Box ID/state/expiry/stop receipt are null.
Documentation only; no build required. Evidence includes the offline
preflight script and receipts, exact note patch and publication receipt.
