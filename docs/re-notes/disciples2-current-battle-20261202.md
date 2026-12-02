# Disciples II: fresh original battle consequence, 2026-12-02

Task `T-c2cdfca7`; evidence:
`scratch/runs/20261202-disciples2-current-battle/`.
**One ordinary attack killed a 40-HP Peasant in a fresh New Quest on the current
emulator.** This original-binary/input work establishes emulator compatibility.
No production change or emulator defect was needed.

## Personally inspected route and consequence

The registered `disciples2_demo` started normally, without a snapshot or imported
save. The clean-record input schedule was a route hint: Single Player → New
Quest → The Search for Timmoria → Undead Hordes → default lord/difficulty →
Day 1 / default Huun'reh → story confirmations → Tab leader selection → plot
and confirm eastward movement. The retained chooser capture at batch 1450 is
**Please Wait**, so it does not visually certify Warrior/Average labels.
`story.png` is already the map, despite its filename.

All ten retained PNGs were personally viewed. `leader-before.png` shows the
leader at the capital with Move **20/20**; `route-plotted.png` shows blue flags;
`leader-after.png` shows displacement and Move **16/20**. Starting at the parked
batch 2829, ordinary hover/down/up at **476,144** plotted a northeast path to
the visible hostile party. `northeast-plotted.png`, batch 2959, shows blue flags
and the red endpoint. A second ordinary hover/down/up at that same destination
confirmed movement. Advancing another 300 batches reached `encounter.png` at
batch **3389**: Huun'reh **150/150**, two Peasants **40/40** each, Thug **65/65**,
and the active yellow ring around the leader.

One deliberate ordinary hover/down/up targeted the upper battlefield Peasant
at **480,242**. After 450 further passive batches, `attack-consequence.png` at
batch **3969** shows that Peasant's portrait replaced by a skull, **0/40** HP,
and remains on the battlefield. The other enemies remain **65/65** and **40/40**.
Huun'reh is active again with **130/150** after the enemy response. This proves
an input-caused attack and enemy death; the full battle and quest were not
completed. No damage-formula or deterministic Windows parity claim follows.

Exact live commands and successful responses are retained in `controls.jsonl`.
The post-map inputs, in scheduled-input spelling, are:

```text
2829:mousemove:476:144,2839:mousedown:476:144,2859:mouseup:476:144
2959:mousemove:476:144,2969:mousedown:476:144,2989:mouseup:476:144
3389:mousemove:480:242,3399:mousedown:480:242,3419:mouseup:480:242
```

The initial route is `input.txt`; the complete launch vector is `command.json`
and `native/receipt.json`. `ctl.cjs` uses ordinary CLI inputs and steps, not guest
memory writes. Every issued mouse/key press has a corresponding release.

## Fresh module, media and closure

The locked full build passed. A separate fresh named compilation checked all
**152 actual compiler source inputs** against their before/after hashes and
compiler-read log. The compiler fingerprint is
`559b8fe961a0f3060e460b51099f9cc8f3eeb4d5ebae1f1dd01c5448dc3e313a`.
The tested base module is **2,624,624 bytes**, SHA-256
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`;
the actual runtime compilation independently logged that exact identity.
Inspected source HEAD was `9e4ec9c6c091255e06a4697f2758fecccc311f39` with shared
WIP bound by `source.patch`, `untracked-source.patch` and actual loaded-source
hashes. Git remains the source archive; no source tree was copied.

DirectX source was the allowed current
`cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7`.
The retired GetCaps source and historical modules were never executed.
All **128 installed originals** matched the clean-record media manifest before
launch; the registered original EXE is SHA-256
`adba242a0a3563651baffa6ec7d9a6c0978b7ae844a1cccedb2a1f4e8eb7b1f8`.
No media fetch, guest patch, cheat, forced state or save import occurred.

One 512-MB cooperative CLI emulator used one common flock slot, an independent
**1,700,000,000-byte** free-disk guard and finite native supervision. The command
used an 800×600 canvas, batch size 100000, tick 10 ms, entropy 42 and pinned
calendar 946684800000. Harness `quit` closed the still-running battle normally
at batch 3969: native **exit 0**, no signal, no leaks. The launcher also exited
0. The independent disk guard did not trigger; closure free space was
**1,860,009,984 bytes**. This is native CLI evidence, not new browser, audio,
logical-FPS or release-promotion qualification.
All 152 actually loaded JS source records match their post-run file hashes;
all 128 media hashes match again after closure. All five tracked native/launcher/
watcher PIDs are absent or non-running, and the control port has no listener.
The ten selected captures total **6,333,999 bytes**, below the 12-MB limit.

## Perf entry and remaining capture requirements

The existing qualified canonical recipe remains byte-for-byte unchanged:
`scratch/perf-suite/disciples2_demo/recipe.json`, SHA-256
`9a48246557f3c5fbb5901de7a89545854b7f8b2c07bc1ade5717150b13913c22`.
Its production loader passes; its clean-20261202 movement window remains the
qualified capture. It does not represent this battle route.

The immutable additional route preparation is
`scratch/perf-suite/disciples2_demo/current-battle-20261202/disciples2_demo/recipe.json`,
SHA-256 `1a69e37cf9919538f92bdfc7ebde2056f3aee524aad1b87abc8b7f632281f0d1`.
Production `loadRecipe` **refuses it by default** as preparation only;
`allowPreparations:true` **accepts** it. `perf-entry-check.json` retains both
checks and the preserved canonical identity.

Battle qualification still needs a representative gameplay snapshot/exact twin,
full memory/crossing/host-part A/C/R and byte-exact roundtrip, complete ~10-second
WARP with END and every segment/sidecar, strict FULL plus all mutable globals of
every instance at both endpoints and a failing changed-global negative control.
It also needs independently checked virtual guest duration (at least 8000 ms)
and presentation-event delta (at least one), original media/module/source/input
capture binding, and quiet V8/SpiderMonkey whole-engine CPU with versions and
native closure. MARKs are not frames. No new snapshot/WARP exercise, ops CPU/FPS
measurement, benchmark box or public deployment was performed. Box ID, state,
expiry and stop receipt are all **null**. No workers or rejected actions occurred.
