# Captain Claw: fresh clean gameplay capsule (2026-12-02)

Run: `scratch/runs/20261202-claw-clean-record/`. Tasks T-c2cdfca7 and
T-797f7d86. The unchanged original demo runs inside Wine Assembly for Windows
98 emulator compatibility and performance engineering. No emulator correction,
guest patch, media replacement, Wine reference run or optimization was needed.

This capsule replaces the excluded historical performance recipe. Neither
historical c343bec4 nor its 08c54b76 twin was built, instantiated or replayed.
Their actual compiler facts contain the excluded e5fa6a0d DirectDraw GetCaps
input. The historical route was read only from
`20261202-claw-gameplay-window/` and its notes. Its corrected window had
100 presentations over 10,000 guest milliseconds; the earlier two-presentation,
9,119-ms window remains unsuitable. Neither is evidence for this new module.

## Independent admission before guest execution

The fresh `flock /tmp/wine-build.lock` full build passed. Before and after
compilation, all **152 actual compiler inputs** match the retained compiler
facts. The working DirectX file, its committed HEAD bytes and the compiler
input all hash to
`cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7`.
The compiler fingerprint is
`559b8fe961a0f3060e460b51099f9cc8f3eeb4d5ebae1f1dd01c5448dc3e313a`.

| Artifact | Independently derived SHA-256 |
| --- | --- |
| Fresh base | `cc0f27bdfabb54c4ef6a5f0a7612720045ca74d75e4e73436e5c306eb90fde04` |
| Fresh snapshot twin | `3ff7836cf01143549aa6620d36899355de7ead20a030101a5326eebd5864b36e` |
| Complete new WARP | `12173a4543b2a6748ab5dc98e6bbeb3d5f9a72f4edb79686c9f51259609adaaf` |

`module-admission.json`, `compiled-input-check.json` and `compiled-facts.json`
bind these facts. All four original-process `WebAssembly.compile` observations
match the retained twin. The source archive is the admission Git commit plus
`source.patch` and `runtime-new.patch`, with exact executed JavaScript hashes
in the `loaded-source-*.jsonl` records. All 606 loaded host-source records match
their admission pins. The identity worker subsequently changed on-disk
`lib/snapshot/wasm-state.js`; the already loaded host versions remained the
pinned original bytes. `provenance-validation.json` discloses this concurrent
change, and `source-end.patch` records the later tree without adopting it.

The three existing installer-produced Claw assets matched the frozen original
hashes before launch and after execution. Actual read observations also bind
all four loaded media files, including the shared `comctl32.dll`, before the
read buffers are used. No assets were fetched, copied or overwritten.

## Original controlled gameplay and exact restore

The route uses Single Player at batch 500, settles to S1700, holds DirectInput
Right, jumps with Space at 1720–1725, turns Left at 1740, fires Alt at
1750–1751, then holds Right at 1780–1795. Execution uses cooperative threads,
640×480, 10,000-block batches, the supported explicit 100-ms batch clock,
entropy 42, calendar 946684800000 and repaint interval 1000000.

Personally viewed `active-start.png`, `active-jump.png`, `active-left.png`,
`active-end.png` and `record-end.png`: the camera scrolls as Claw walks right,
Claw jumps over crates toward the purple Officer, turns left and fires.
Health falls **100→90** and ammunition **10→08**. Claw remains alive.
Enemy defeat is not established.

Fresh S1700 A/C/R through 1800 passes full memory **9caf7361:7b0bb2ce**,
**87,624** import crossings and digest, every one of **19** host-part digests,
identical ending pixels, and every non-META snapshot round-trip chunk.
The separate recording's final PNG is byte-identical to both A and C.
Commands and raw outputs are retained under `acr/` and the three scope folders.

## Complete strict WARP and original denominators

The **27,180,628-byte**, single-segment WARP contains a complete END with an
empty crossing stack and no trailing data. Strict replay uses the unchanged
retained twin, `now:()=>0`, full-memory hashing, no settings, no flush and no
loose crossings. It passes recorded/replayed full hash
**2628744033:2064364238** and every import/export argument and result.

| Unit | Complete count |
| --- | ---: |
| Instances | 2 |
| Guest `run` calls | 500 (main 400, T1 100) |
| Export calls | 15,514 |
| Import calls | 87,268 |
| Host memory records / bytes | 0 / 0 |
| WARP batch marks | 101 |

Raw, read-only `WebAssembly.Global.value` observations at original recorder
boundaries equal replay values for **all 4,323 mutable globals per instance**
on both instances at both ends. The recorder uses maintained `heavy` export
synchronization and **impure** import scanning with the normal pure probes;
no promotions, dropped hashes, guessed page ranges or allocation workaround
were needed. Zero MEM records means no detected host writes in this window,
not an omitted synchronization policy.

The original clock is **169,951→179,951 ms**, exactly **10,000 guest ms**.
Main presentation counters are **615→715**; T1 is **0→0**: **100 actual
presentations**, independent of the 101 WARP marks. `independent-boundaries.json`
reconstructs the clock from S and exact-verified C, decodes S's presentation
global through the actual getter body, and matches strict replay's final native
instance counters to the original boundary ledger. Startup paused time remains
51 ms; 73 vblank waits charge no extra time. Logical game-frame count is unknown.

## Retained recipe, queue and closure

The canonical `scratch/perf-suite/captain_claw_demo/recipe.json` now points to
`clean-20261202/`. Its immutable recipe SHA-256 is
`5fbe7bf09375f1ee1e978046800beaedf0a8ecdd7f208e371a9dffd1108d81c1`.
Maintained `loadRecipe` and `projectCapture` pass, as do all **70** perf-suite
tests. `quiet-batch-queue.json` binds the module, checkpoint, complete WARP,
expected crossings/hash and original denominators for later d8/SpiderMonkey
measurement. No CPU or FPS result was taken on this box, and no bench box was
created. All box ID/state/expiry/create/delete/stop-receipt fields are null.

The historical recipe's exact bytes are retained as
`clean-20261202/excluded-recipe.json`; every other pre-existing canonical file
remains byte-identical. `historical-preservation.json` verifies the original
manifest. Historical CPU receipts are not rebound to this clean recipe.
The new capsule is the already admitted **unnamed ordinary exact baseline**;
it makes no compiler-name or cross-build eligibility claim. Named-module work
belongs to the separate identity worker.

All three finite native scopes exited 0 with no leaked descendants; their
tracked PIDs are absent. No control endpoint was opened. Foreign WIP was
preserved. The current candidate manifest has no Claw entry, so the run uses
`candidateId: null` rather than attaching to an unrelated dashboard candidate.
This is a gameplay/correctness completion and quiet-measurement queue entry;
Tier A performance measurement and promotion remain pending.
