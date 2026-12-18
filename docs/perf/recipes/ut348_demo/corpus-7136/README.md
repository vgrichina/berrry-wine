# UT348 D3D and GL gameplay corpus, 7136 (2026-12-17)

Fresh original NULL600..1200 captures for both approved renderer routes are retained in `scratch/perf-suite/ut348_demo/corpus-7136-20261217/{d3d-null,gl-null}/suite/ut348_demo/`. Each has `gameplay.wasnap`, the original `window.warp.gz` plus authenticated segments, `module.wasm`, `recipe.json`, raw boundary evidence and recovery records. [recipe.json](recipe.json) catalogs both routes; [recovery.json](recovery.json) pins retained artifacts, raw bases and exact commands.

Canonical host/recorder source is Git 1112032c394fbad4ceca5900c186c6c69bc72cee, with no production overlay or peer WIP. Snapshot compatibility requires the exact retained module from ff8f0f9eb9931470e44a4f0ef75f785b28f5e38c (SHA-256 b2b5733c5f21d95700fde466d2b34d8195676d179b5994c7a70957d677a719f8). Compared with the retained legacy snapshot twin, current preparation adds only read-only exports; no original executable section/global layout or META is rewritten. Native snapshot restore uses original-cli.named.wasm; original WARP replay uses the recorded module.wasm. Their distinct identities are retained; neither is substituted for the other. This is not a newer-WAT compilation or cross-build performance claim.

Both routes pass maintained A/C/R restoration, all 601 original marks, START/original MARK/actual END, FULL/GHASH, every byte of 512 MiB and all 7,003 raw globals in each of four actual instances. Raw FP bits match at every actual crossing, with no NaN accepted. Complete native HOST/API/GPS/PNG and fixed work comparisons pass under the unchanged maintained snapshot policy. That policy validates a complete bijection for fresh physical authority UUIDs; raw mappings are retained. HOST bytes containing those UUIDs are not claimed byte-identical. No task-specific map, counter reduction or comparator waiver was introduced.

| Route | Guest milliseconds | Presentations | FP observations | Strict original replay |
| --- | ---: | ---: | ---: | --- |
| d3d-null | 32367 | 1052 | 977648 | PASS |
| gl-null | 32281 | 1085 | 742384 | PASS |

Each SOFTWARE600/1200 frame matches its own accepted renderer and scene exactly. D3D END is the accepted death/respawn screen; GL END remains first-person gameplay. Historical D3D580 is UNKNOWN because its original image is absent. Both fresh NULL routes and both visible routes have their own current maintained snapshot verification and actual Worker/EOF proofs.

All capture, replay, comparison and verifier process scopes close normally with BOTH_EOF; actual requested Worker termination promises and recorder close are awaited. Six focused suites pass. No production code change was required. Earlier6908/6924 failures remain unqualified. CPU/FPS are null: no quiet box, performance A/B, gate/default change or deployment. Box ID/state/expiry/stop receipt are all null. See the [dated findings](../../../../re-notes/ut348-corpus-7136-20261217.md).
