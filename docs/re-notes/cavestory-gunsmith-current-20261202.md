# Cave Story gunsmith current admission, 2026-12-02

**No build or game launched.** Admission failed: the observed free space was
1,532,264,448 bytes, below the required 1,532,400,000 bytes by 135,552 bytes.
The requirement includes the unchanged 1,520,000,000-byte guard, 12,000,000-byte
build workspace and 400,000-byte total evidence allowance. No module copy was
budgeted or made. Per the task's stop condition, there was no recovery polling,
renewed admission attempt or lower guard. The requested fresh First Cave route,
gunsmith-room entry, Polar Star pickup and firing remain unproved.

Evidence: `scratch/runs/20261202-cavestory-gunsmith-current/`.
This is Windows 98 emulator compatibility engineering using the original game
and ordinary emulated controls. No guest state edits or rejected actions were
performed. No emulator defect or speculative source fix is established.

## Review and coordination

Read `CLAUDE.md`, current `AGENTS.md`, Dashboard requests, workflow, CLI, build,
snapshot and the Cave Story preparation, current-execution, active-window,
clean-record, first-weapon, gunsmith-route and first-Polar-Star notes. Reviewed
the previous original-control driver and proposed route stages without running
either. Arrows move, Down examines, Z jumps and X fires.

Personally viewed the predecessor's small `dry-shore.png` and `pillar-top.png`
in their original run. The latter shows the character near pillar-top height
but still short horizontally. A later launch from dry shore remains a hypothesis;
no water-floor jump was repeated and no new route obstacle was observed.
No historical state, module or recording was executed or adapted.

The board claim named only this note and its run directory. Claw's reserved
build-and-game scope was honored. Coordination named `claw-bounded-respawn`,
`perf-compare-fixture-repair` and `lf2-fixture-recipe`; perf requested the next
build and LF2 requested the following one. No admission acknowledgment for this
task is claimed. After the disk refusal, a board RELEASE_SCOPE explicitly
withdrew this task's request so those workers could proceed. No lock or slot
was acquired, and no native/game subprocess needed supervision or closure.

## Static checks, without execution admission

The previous local verifier's missing `src/` prefix was not reused. Called the
maintained `tools/watx-facts.js` **verifyBuildProvenance** from published
`7dce3264d`, with no local verifier diff. It passed all 152 compiler inputs,
compiler provenance and final module fingerprint against the existing
`scratch/runs/20261202-cavestory-first-polar-star/current.wasm`:
2,624,624 bytes, SHA-256
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
The existing `build/watx-facts.json` was read in place and pinned in
`provenance-static.json`; it is a mutable build output, not a new immutable
facts archive. Nothing was copied. This static check supplies neither a fresh
full build by this task nor permission to run after failed resource admission.
The actually executed module/source identity is null.

Static review HEAD was `083a5907a1f4a0764c8fb0685a1cd92e0c3460e1`.
All 435 installed files matched the preceding media manifest's sizes and
SHA-256 values. Media and the canonical performance recipe were unchanged by
this task. No contaminated GetCaps variant was recreated or executed.

The run-owned immutable nested `preparation/cave_story/recipe.json` is
PREPARATION only. Maintained loading refuses it by default and accepts it
with preparations explicitly allowed. There is no new recording, snapshot,
WARP, denominator, timing or inherited performance measurement.

Only this documentation is committed, with explicit own-path publication and
strict pull/push. No code change requires a focused code test; the resource
stop condition prevents a fresh build. Artifact hashes and containment are
checked before writing `result.json` last. Zero game requests, ACKs and key
edges exist; native/game close is inapplicable. The publication board watcher
is joined before finalization. Evidence stays below 400,000 bytes, with no new
PNG, module, facts, media or state copies. No browser, Boat, download, worker,
CPU/FPS claim, public deployment or automatic-review rejection occurred.
Box ID/state/expiry/create/delete/stop receipt are all null. Ownership is
released after finalization and this single task stops.
