# Disciples II: first northeast encounter victory, 2026-12-02

Task `T-c2cdfca7`; evidence:
`scratch/runs/20261202-disciples2-first-victory/`.
**The fresh original game completed the first northeast hostile encounter,
awarded XP +25, and returned to the map with the surviving leader.**
Guest input and binary inspection serve Windows 98 emulator compatibility
engineering. No emulator defect or production repair was needed.

## Personally reviewed gameplay

One fresh registered `disciples2_demo` started normally, without a snapshot,
imported save, guest patch, cheat or forced state. The prior released battle
run supplied route/evidence text only; none of its modules or state ran.
The ordinary route was Single Player / New Quest / The Search for Timmoria /
Undead Hordes / unchanged defaults / default Huun'reh / story confirmations /
Tab leader selection / eastward movement / northeast encounter. The retained
quest chooser visibly says **The Search for Timmoria**. No lord/difficulty
chooser capture certifies its labels in this run.

All ten retained 800×600 PNGs were personally inspected. `leader-before.png`
shows Move **20/20**; `leader-after.png` shows displacement and **16/20**.
At batch 2829, one ordinary click at **476,144** plotted the northeast flags,
personally reviewed in `northeast-plotted.png` at 2959. A separate click at
the same destination confirmed movement. After 300 passive batches,
`encounter.png` at **3389** shows active Huun'reh **150/150**, two Peasants
**40/40** each and a Thug **65/65**.

Each attack followed a newly captured and personally reviewed battle state.
Each ordinary click used hover, left-button down, left-button up, and passive
settling. The reviewed consequences were:

| Capture / batch | Leader HP | Upper Peasant | Thug | Lower Peasant | Consequence |
| --- | --- | --- | --- | --- | --- |
| encounter / 3389 | 150/150 | 40/40 | 65/65 | 40/40 | Leader active |
| turn-two / 3969 | 130/150 | 0/40 | 65/65 | 40/40 | Upper Peasant skull/remains |
| turn-three / 4549 | 102/150 | 0/40 | 65/65 | 0/40 | Both Peasants skulls/remains |
| turn-four / 5129 | 73/150 | 0/40 | 13/65 | 0/40 | Thug reduced to 13 HP |
| battle-result / 5709 | 73/150 | remains | remains | remains | Surviving leader; **XP +25** |

The four attack targets were **480,242**, **242,359**, **483,392**,
**483,392**, respectively. Their starting batches were 3389, 3969, 4549
and 5129. Every click advanced 130 batches, followed by 450 passive batches.
This establishes the actual observed sequence, not a damage formula,
deterministic Windows parity or a claim that the earlier run was continued.

After reviewing the reward screen, ordinary Escape down/up advanced 120
batches. `resulting-map.png` at **5829** visibly shows the map, the selected
surviving leader northeast of the capital, and Move **0/20**. The pale creature
is still visible ahead. This completes the encountered human trio; it does
not establish defeat of that creature, additional loot or quest completion.

`input.txt` retains the startup route; `controls.jsonl` retains all **90**
requests and successful ACKs, including four attacks, Escape and harness Quit.
Every issued key/button press was released. `command.json` and
`native/receipt.json` retain the exact launch vector. No guest-memory control
or special input helper was used; `ctl.cjs` sends maintained CLI commands.

## Source, media and lifecycle

The fresh full `flock /tmp/wine-build.lock bash tools/build.sh` passed.
A separate fresh named compilation checked all **152 actual compiler inputs**
against before/after hashes and actual compiler reads. Compiler fingerprint:
`559b8fe961a0f3060e460b51099f9cc8f3eeb4d5ebae1f1dd01c5448dc3e313a`.
The tested base module is **2,624,624 bytes**, SHA-256
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
The actual runtime compilation logged that same identity. Source HEAD was
`68d3c53378a07cb89cad20ca02056f75aa7cc1ab`; `source.patch`,
`untracked-source.patch`, compiler records and actual loaded-source hashes
bind the shared WIP. All **152** loaded JS source records matched after the
run. Git and retained diffs are the source archive, with no source-tree copy.

DirectX source was the allowed
`cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7`.
Historical rejected source/modules/actions were never executed or retried.
All **128 installed originals** matched the retained media manifest before
launch and after closure; no fetch or media copy was necessary. Original EXE:
`adba242a0a3563651baffa6ec7d9a6c0978b7ae844a1cccedb2a1f4e8eb7b1f8`.

One cooperative 512-MB CLI game held one common flock slot, with independent
**1,700,000,000-byte** free-disk guarding and finite native supervision.
The game used 800×600, batch size 100000, tick 10 ms, entropy 42 and calendar
946684800000. Native runtime was 17:00:10–17:04:48 UTC. Harness Quit after
the map capture closed normally: native **exit 0**, signal null, no leaks;
launcher exit 0. No premature external signal or UNKNOWN occurred. All five
tracked game/supervisor/launcher/watcher PIDs were absent or non-running and
the retired control port had no listener. The disk guard did not trigger;
closure free space was **1,741,377,536 bytes**. Ten captures total
**7,265,123 bytes**, below the 12-MB cap.

## Perf preparation and limits

The canonical qualified movement recipe remains unchanged and loader-admitted:
`scratch/perf-suite/disciples2_demo/recipe.json`, SHA-256
`9a48246557f3c5fbb5901de7a89545854b7f8b2c07bc1ade5717150b13913c22`.
The prior `current-battle-20261202/disciples2_demo/recipe.json` is unchanged:
`1a69e37cf9919538f92bdfc7ebde2056f3aee524aad1b87abc8b7f632281f0d1`.

This task adds the separate maintained-schema PREPARATION entry:
`scratch/perf-suite/disciples2_demo/first-victory-20261202/disciples2_demo/recipe.json`,
SHA-256 `9c4771d9514019bd4e9b27a18d5b12113669d0eee50a3f95329835304c7d057e`.
Production `loadRecipe` refuses it by default as preparation only;
`allowPreparations:true` accepts it. It inherits no old timing.

Missing qualification is explicit: representative battle snapshot/exact twin;
full-memory/crossing/host-part A/C/R and byte-exact roundtrip; complete
approximately 10-second WARP/END/segments/sidecars; strict FULL replay and all
mutable globals of every instance at both endpoints plus failing negative
control; independently verified virtual duration ≥8000 ms and presentation
delta ≥1; exact capture/media/module/source/input binding; quiet V8 and
SpiderMonkey whole-engine CPU with versions and native closure. MARKs are
not frames. No new snapshot, WARP, CPU/FPS, browser, audio, parity or promotion
qualification is claimed. No benchmark box, worker or public deployment was
created: box ID/state/expiry/create/delete/stop receipt are all **null**.
