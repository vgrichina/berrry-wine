# Cave Story: first-enemy continuation reaches player death, 2026-12-03

**One fresh original route earned the Polar Star normally and reproduced the
enemy HP 2→1 hit. Continuing upward fire reached player death before an enemy
defeat was established.** This is the positive route blocker, not evidence of
an emulator defect. No enemy defeat/removal is claimed.

Evidence: `scratch/runs/20261203-cavestory-original-first-enemy-defeat/`.
Only this note changes in Git. This is Windows 98 emulator compatibility work
using ordinary emulated guest controls and passive original-binary observations.

## Route and observed consequence

Read CLAUDE, CLI/tracing/build/workflow guidance, the
[earned-hit note](cavestory-original-earned-enemy-hit-20261203.md) and its retained
controller, the [gunsmith route](cavestory-slope-to-gunsmith-20261202.md), and the
[original hit contract](cavestory-original-shot-hit-contract-static-20261203.md).
The retained 277-command route was replayed exactly, including its complete
151-command approach and dialogue schedule. No spike shortcut, imported save,
snapshot, historical module, restart or second original run was used.

Personally inspected `earned-gun-7093.png` shows the level-1 weapon HUD and
projectile after normal chest acquisition/dialogue. The proven return and
aiming controls reached 7647. `first-hit-7647.png` shows the nearby hopping
enemy's impact effect immediately above the player. Original EXE relocation
delta was zero. The same seven bounded probes retained generation 1, sequences
21/22 at `0x47204a`/`0x472146`: NPC 185 (`0x4ade6c`) health **2→1**, bullet damage
**1**, with all other copied fields matching. This reproduces a hit, not defeat.

The new continuation was **Up+X 8, release X/Up, settle 8**. At **7663**,
`continuation-7663.png` shows a large white burst and red **−1** over the player;
the HUD has disappeared. A passive sample independently reads NPC slot 185
condition `0x80`, health **1**. After 160 ordinary idle batches,
`final-blocker-7823.png` shows the player absent and a dialogue box opening,
with a nearby enemy still visible. The same slot again samples active with
health 1. Both consequence captures were personally inspected. The retained
crop clips the dialogue's lower portion; its text is not translated or used
as proof. This visible sequence supports player death, with the established
route having arrived at the gun with player health 1. The specific damaging
actor and exact damage batch inside 7648–7663 were not identified.

The ordered record count remains 22/128, suppressed 0. That count does **not**
establish absent firing, lethal execution or removal. Separate parked samples
describe those sampling instants; they establish no continuous NPC slot
lifetime or immutable invocation identity. No health-zero/removal transition
was observed. Raw player words were retained without assigning undocumented
field meanings. No guest-state writes, forced calls or patches were made.

## Build, limits and closure

The ordinary full build passed under `/tmp/wine-build.lock`, followed by eight
maintained ordered-probe checks, control-session checks and production
source-only CLI input checks. The build lock was released **before gameplay**.
Admission HEAD: `5c597140cf840e1de8772732c8ed789c3991f31e`.
The just-built canonical module, retained against concurrent replacement, is
2,624,624 bytes, SHA-256
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`;
maintained provenance verified 152 inputs. Original `Doukutsu.exe` SHA-256:
`e02cc98f5914ec80abe2b6190cf158b889db08ae3fa3eb8074283495e8ad770b`.
All 435 media pins, source pins and actual CLI-mounted standard-input inventory
matched pre/post. These are identity observations, not actual-read coverage.
Admission Git, relevant binary diff, new-file patch and compiler facts retain
the recovery recipe without source/media archives.

Qualified Node 24.18.1/libuv 1.52.1, one weight-1 slot (slot 2), cooperative
execution, 800×600 viewport, 100,000-block batches, seed 42, explicit 20 ms batch
clock and `WA_SKIP_EXE_COMPAT_PATCHES=1` were used. Predeclared finite bounds
were action 1200 s, ACK 30 s (long step 120 s), independent quit 1300 s, CLI
1400 s, native 1460 s and cleanup 1480 s; slot queue 1800 s, input 14,000 batches.
Normal closure occurred well before those limits. The 30 MB evidence forecast
required 6 GB free plus 300 MB headroom. Sampled build/game disk guards retained
a minimum **7,298,969,600 bytes**, with no trigger or sampling failure.

All **368 commands match actual raw CLI ACKs**. All six keys were released;
one cleanup batch reached 7824. Quit ACK says `quitting: true`; stdin finish,
stdout/stderr EOF and CLI PID 2989288 exit **0**, null signal are retained.
Build/game native receipts report exit 0, no leaks; outer scope also closed 0.
Recorded owned PIDs are absent/non-running, the board watcher was joined,
and the released slot was independently acquired/released afterward.
No closed endpoint was contacted. Run assertions verify exact route, ACKs,
key balance, hit tuples, samples, identities and closure. The repository-wide
evidence checker has foreign historical errors; no global pass is claimed.

No concrete emulator bug was demonstrated, so no source/test fix was made.
No browser, WARP, performance timings, Boat box, download, worker, deployment
or rejected-action retry occurred. Box ID/state/expiry/create/delete/stop receipt
are all null. Own-path commit and immediate strict-SSH pull/push precede the
artifact readback ledger and `result.json`, written last. Ownership and all
processes/slots are released; this single-task worker stops.
