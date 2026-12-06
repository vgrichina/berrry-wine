# AoE1 fresh current Homelands boot interrupted before training, 2026-12-06

One fresh registered `aoe1` boot reached the settlement at batch **1674**.
Personally inspected `09-settlement.png` shows **300 food, 250 wood, zero gold
and stone, Stone Age and three villagers**. Town Center selection, population
capacity, enabled villager command, production, food debit and a new unit are
**unobserved**. No training order was issued and no normal game checkpoint
was saved. This is emulator compatibility engineering; controls concern only
the guest game.

At **02:23:58.661 UTC** the native supervisor received **SIGTERM**, sender
**UNKNOWN**. Its runtime deadline and disk guard had not fired. The guest
closed with code 0 and both EOFs, and native cleanup reports no leaks. This
was **not ordinary quit**. The next selection and capture calls were refused
locally before transport. No stale endpoint contact, retry, second original,
old snapshot load or signal-sender investigation followed. Six recorded
fixture/original runtime/controller/launcher PIDs are absent; slot 3 released.
Sampled original minimum free space was **3,695,185,920 bytes**.

Evidence is in `scratch/runs/aoe1-fresh-current-villager-training-20261206T021826/`.
The current canonical module SHA-256 is
`d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`.
`provenance.json` records its actual source HEAD, exact generated facts SHA,
153 matching compiler inputs and artifact identity; `source.diff.gz` and
`new-files.patch.gz` retain relevant dirty/new source recovery. The artifact
and facts passed `verifyBuildProvenance`; no build or maintained fix was needed.
No module or media copies were made. `input-pins.json`, `source-pins.json`,
actual-load logs and `runtime-audit.json` cover transitive runtime including
MIDI and compiler inputs, with explicit Node 24.18.1 executable SHA and native
zstd checks. Both fixture and original used these same final pins.

The harmless fresh fixture passed keydown/keypress/keyup for numeric
13/27/65/69/79, balanced left/right mouse input, `action:snapshot`, queued save
followed by one advance and acknowledged completion, then ordinary quit 0
with both EOFs. All intended edges were consumed and dispatched. Fixture
42 and original 1674 advances used immutable atomic request/reply identities;
43 and 387 requests respectively all matched, with at most **five total
advances per command**. No ACK was unknown. The unused initial admission
attempt over-reserved two slots and was cancelled before any runtime launched;
the actual 512 MiB fixture and original each acquired one slot.

The prior facts-recovery final was read once; no recovery search repeated.
The old module/snapshot and missing facts were untouched. Requested historical
`20261204-aoe1-bounded-granary/command.json` is absent, so its retained
controller and linked house input route supplied route evidence. Every actual
menu choice was grounded in a newly inspected screen. Runtime used 640×480,
200000 blocks, explicit batch clock 50 ms, max 9000 batches, in-process
840-second guard, plus finite native supervision. Seven UI decisions reached
Homelands via Single Player, Campaign, name AOE, Reign of the Hittites,
Homelands, scenario OK and briefing OK. `fresh-boot-recipe.json` preserves
exact argv, hashes and observed route; **no exact checkpoint resume recipe
or offline checkpoint validation is possible because no game save exists**.

No guest-memory writes, cheats, WARP, full dumps, media acquisition, Wine,
Python, SHM, workers, bench boxes or public deployment. Box ID/state/expiry/
stop receipt are all null. Evidence `result.json` is written last.
