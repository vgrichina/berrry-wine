# LF2 next P2 combat window, 2026-12-04

**CHECKPOINT_MISSING.** Preparation evidence and runnable recipe:
`scratch/runs/20261204-lf2-next-combat-checkpoint-route/` (`recipe.cjs`,
`task.txt`, `checkpoints.json`, `media.json`). No game, emulator, browser,
engine, build, download or disassembly ran. This is original Windows game
input/rendering compatibility inside the WebAssembly emulator, using stock
guest controls; it does not capture real user input.

The observed current base module is SHA-256
`fda8874264be78d387d16968cc9c7408af4726bb223069d8295cccbca8288287`.
This is the observed build file, not a loaded module or a new proof that
foreign source WIP reproduces it.
Bounded inspection of retained LF2 run directories and the two maintained
LF2 perf directories found two WASNAP files, both at batch 1131:

| Retained file under `scratch/perf-suite/` | META base module SHA-256 | Execution flags beyond app/budget/screen |
| --- | --- | --- |
| `little_fighter_2/gameplay.wasnap` | `c343bec435d201d9c9864b593bfa3aba1a316bf5ccddc3b8080f96efdae68644` | tick 200; present-distinct=1131; present-frames=1131 |
| `lf2/clean-20261202/S.wasnap` | `9ff1e81a2f7c973649231fb434ee916dcdb46fc025e743e12e57b5c8b4838b8d` | clock=batch; tick 200 |

Both use app `little_fighter_2`, budget 100000 and screen 800x600. Raw META
hashes were checked without decoding memory or restoring. Current
`session.js` compares META.moduleSha with the **input base bytes**, before
creating the snapshot twin; comparing only the retained twin is incorrect.
Both base identities reject the current module. The first also carries extra
fingerprint flags. Host schema, part digests and actual restore remain
unchecked; historical successful restores do not qualify either now. Missing
old run-local checkpoint paths were not reconstructed or replaced.

All 517 current installed-manifest declarations exist and were hashed.
Installer size 12669116, SHA-1
`708c6be6dc4a195c1011fde480157862c60fbdee`, and installer/executable SHA-256
match the source pins in [the fixture recipe](lf2-fixture-recipe-20261202.md).
The 536-byte index exactly matches maintained REDUCED_DATA, SHA-256
`50ac07f9d1615771d5fc3e4eaec2b4938ae2e30ac4ce852420ef36074ff43bbc`.
The historical 130-pin review inventory is absent; those comparisons were
not repeated or claimed. Other hashes are current identities, not independent
authenticity pins. Recovery remains the exact original archive.org installer,
verified size and hashes, stock installer completion/export, installed EXE
verification, and maintained reduced profile, as the linked recipe specifies.
No recovery or media change was performed. Full stock-roster capacity remains
unqualified.

I personally viewed retained `20261202-lf2-clean-record/fight-before.png`
and the close-combat run's `before.png` and `after.png`. At the clean opening,
tag 2 is largely occluded near (299,490), blue sword-bearing Com near
(330,490), and tag 3 is tumbling near (245,490). P2/P3 share the yellow
Template appearance; Com is the blue Deep appearance in the reduced index.
Track tags and HUD slots throughout, not colour alone. The older clock-run
opening was also viewed: its fighters are separated, so it cannot substitute
for this contact geometry. The actual final Summary shows Com Kill 2,
Win (Alive), and P2/P3 Kill 0, Lose (Dead). Earlier damage and recoverable
knockdowns are not opponent knockouts.

The installed readme distinguishes Attack/Jump/Defend from literal letters;
its function list includes recovery/MP shortcuts, which this route excludes.
`data/control.txt` row 2 maps P2 W/X/A/D movement and S/Tab/backtick actions.
P3 uses arrows/Enter/Shift/Ctrl. Use only P2 D (VK68) and S (VK83): after a
freshly reviewed matching contact capture, face/approach right for 2 batches,
release for 1, then at most two attacks, each S down 2 and released 4.
Observe released for 8: **23 batches maximum**, with captures and a decision
after approach and each attack. No automatic repetition or long stationary
attack group. Durations are candidates, not a proven hit cadence.

Before each attack require the same living P2 and Com, standing/recovered
poses and near contact on the same lane. Stop attack stages if footpoints
separate by more than approximately 48 horizontal or 12 vertical pixels,
either fighter is prone/airborne, P2 dies/empties its HUD, identity becomes
ambiguous, or the route differs. These are conservative visual gates, not
measured hitboxes. Release keys; observe recovery once, then stop rather than
chase. A possible KO or P2 death permits only released observation in <=6
ten-batch chunks to seek the Summary, inspecting each chunk. Maximum window
including this branch: 83 batches. ACK failure/UNKNOWN ends that process scope;
never continue against its endpoint.

Retain an uncropped before HUD/tag/contact capture and the matching after
capture; record opponent red bar/pose/recovery separately. The decisive
success witness is the explicit Summary with **P2 Kill >=1 and Com
Lose (Dead)**, correlated to the same fighters. If absent, report damage,
knockdown or UNKNOWN as observed; do not infer KO from a red bar. P3 may have
contributed damage; a P2 kill does not prove solo damage or P2 match victory.
No short window guarantees a terminal summary.

The smallest prerequisite is separately authorized acquisition of one current
1131+20 combat checkpoint using the existing menu inputs, plus one short
restore/capture verification with exact base module/media/settings and no
combat. `task.txt` and `future-commands.json` bound that task; it was not run
or authorized here. `node .../recipe.cjs` runs finite syntax checks and reports
CHECKPOINT_MISSING; `--emit STAGE` emits NDJSON only. Current source parsing
validated 31 menu packets, 21 stage packets, balanced keys and 23/83 batch
bounds. This proves syntax, not delivery, restore, hits, knockout, browser,
audio, full roster or performance. Canonical LF2 note and TODOS foreign WIP
are preserved; an exact proposed TODO replacement is retained in evidence.
