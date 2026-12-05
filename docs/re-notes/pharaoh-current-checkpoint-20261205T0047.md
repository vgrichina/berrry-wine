# Pharaoh: current normal city checkpoint, 2026-12-05

Evidence: `scratch/runs/pharaoh-current-checkpoint-20261205T0047/`.

One bounded normal boot on the current host reached Nubt and established a
new, authentic village. The same northern house evolved from **Small hut,
5 occupants**, lacking primitive water, to **Large hut, 5 occupants, room
for 2**, requiring food from a local bazaar, after one ordinary Well placement.
No food delivery or shanty development is claimed.

The installed `Citizen.sav` was present in the normal app manifest. The main
menu's Load Saved Game button produced no transition after bounded ordinary
input and settling. The same boot therefore used Play Demo → Predynastic
Period → default name → Nubt. No historical WASNAP was restored, migrated,
relabeled, or paired with a substituted historical host.

At 800×600, roads and housing were built with normal pointer drags. A first
northern plot attempt coincided with the road and placed nothing; the actual
new northern plot was placed at **(238,150)** and queried at **(238,165)**.
Escape opened the quit confirmation during construction; it was dismissed,
and subsequent construction cancellation used ordinary right-button input.
These unsuccessful steps are retained in the input receipts and captures.

The selected before/after evidence is:

| Capture | Observed gameplay |
|---|---|
| `11-new-city.png` | January 3500 BC, population 0, treasury 13,500. |
| `17-northern-plot.png` | Actual northern plot, treasury 13,286. |
| `19-occupied-before-water.png` | February, population 42. Same northern house: Small hut, 5 occupants; explicitly missing primitive water. All displayed goods 0. |
| `20-well-menu.png` | Health and Sanitation menu offers Well for 5 Db. |
| `21-well-built.png` | Well persists at (239,135) after independent mouse UP, right-click cancellation and pointer withdrawal. Treasury **13,286 → 13,281**. |
| `22-house-after-water.png` | After 768 further batches, same house: Large hut, 5 occupants, room for 2; next requirement is local bazaar food. Population remains 42 and goods remain 0. |
| `24-save-dialog.png` | March, population 46; File → Save game displays **“Not available in the demo version.”** |
| `25-checkpoint-plus32.png` | March, population 50, treasury 13,281, northern house and Well persist. |

The demo explicitly disables the guest Save game command. **No new guest city
save was written.** The exported `citizen.sav` is byte-identical to the original
input (275,891 bytes, SHA-256
`f439002ad06f92553ef0ce40c052fd5fb9c09602656b01746e0e57a7c0cfa07c`),
and must not be presented as this new progress. The authentic running city is
preserved in the current normal snapshot instead.

`city.wasnap` is a new **S15241**, 16,375,880 bytes, SHA-256
`436b67badfd403cfdba193ac79d3a909de60c84433dd1ebb41f51c422484f115`.
Its production container reader verifies all hashes; it contains the current
VFS **v2**, 19 host parts and four instances. A separate normal restore loaded
S15241 and advanced 32 batches to **S15273**. Its full PNG is byte-identical to
the original continuation (`25-checkpoint-plus32.png` / `26-restored-plus32.png`,
SHA-256 `670381f492edc04ee6740ed1377626993f768ff886690b7b20e350667392dbdc`).
The EIP also agrees and physical input is released. All **120 observed loaded
CommonJS source hashes** agree across runs and with postflight files. No
memory/import-crossing equivalence or unobserved-dependency proof is claimed.
See `restore-proof.json` and `loaded-source-check.json`.

The tested base module is retained as `current.wasm`, 2,636,446 bytes,
SHA-256 `1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
The runtime host Git base is `92a05da455c3f46c0655897f8dc2e2d2176ec940`;
`ordinary-run/source.patch` records the relevant dirty source, and the loaded
CommonJS source census records actual observed bytes. This was an existing
built module, not a fresh build or an assertion that the dirty tree produced
that binary. Node was the pinned absolute v24.18.1 executable. Settings were
100,000 blocks per batch, batch clock 5 ms, cooperative threads and repaint
every batch. The snapshot twin module hash is logged in
`ordinary-run/actual-modules.jsonl`.

Recover with the retained module, unchanged original app media listed in
`preflight.json`, the exact fingerprint in `snapshot-container.json`, and
the normal `--snapshot-load` route. In particular retain the recorded
`--overlay-dir`, `--save-vfs` and suffix arguments. The overlay contains the
game's ordinary status output and save-directory creation; it is not a guest
city save. Git plus the relevant binary diffs, observed untracked-source
patches and owned helper patch supply source recovery without a source-tree
archive. Do not rebuild over the pinned tested module.

This is Windows 98 emulator compatibility and gameplay work using original
game controls. There were no guest patches, cheats, WARP/CPU captures, Wine,
production code changes, workers, downloads, media copies or public deployment.
The initial 120-second slot admission expired before any guest started;
the separate finite admission admitted the sole actual boot. Native supervision
bounded the process groups, and each actual game scope used one weighted slot
for the 512 MiB guest. No obsolete ordinary-budget lock was used. Evidence is
below the 100 MB task cap, with sampled free disk above the 6 GB floor; samples
do not establish a continuous floor. The original boot and restore both exited
0 with stdout/stderr drained, native exit 0, `leaked:false`, and all tracked
processes absent. The native disk sample minimum was **8,233,607,168 bytes**.
All 308 media pins and all 15 qualified historical capsule pins match.

One inherited, **unqualified** historical inventory path,
`scratch/runs/20261202-pharaoh-clean-record/ordinary-end.wasnap`, was missing
at postflight. Its prior SHA-256 is
`e2612f5ebcf7090123a5ccbbb34cd96f0e79a3c822b723f33010c374ab702319`.
It was unused here; this worker did not move, remove, compress or replace it.
The cause and external recovery location are unknown, and it is not claimed
revalidated. `historical-retention-gap.json` records that limitation. No input
was replaced or archived by this worker. Box ID, state, expiry and stop receipt
are all null.
