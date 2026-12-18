# KKnD2 canonical gameplay corpus 8032

Run root: `scratch/runs/kknd2-canonical-corpus-20261218T8032/`.
This work uses original game input and guest state solely for Windows 98
emulator compatibility and performance engineering.

## Source and fresh mission

The source is canonical Git `b22598955f0ff3d171f1abd98084a10fc9f2b2d9`,
pulled from main before work. The retained 8024 source-view helper was adapted
to load tracked compiler, WAT and runtime files from that commit in memory.
Peer WIP was excluded without editing it or making a checkout copy. A control
authenticated all 165 selected Git inputs through synchronous, callback and
promise reads. The excluded physical WIP diff is retained separately and is
not a build input.

The 172 WAT/compiler inputs were also compared byte for byte with main
`bd7ca9da0c95d447154daf16b2a616b2affe54ff` during capture and were identical.
The runtime remains pinned to the original source commit above; later host/tool
changes were excluded and the capture revision was never relabeled.

The genuinely named compiler output is `canonical.named.wasm`, SHA-256
`abad298db70337d2a5f8d6fd7e4289831cedcb6c2f78bd6d62fe4c23afb9ce30`.
It has 7,002 globals, 5,150 mutable globals and an actual compiler name
section. `compile-identity.json` pins its complete source/compiler closure,
Node version and layout stamp. Exact compiler facts were retained before
another build: `compiler-facts.json.gz`, SHA-256
`1dcfc3cf8b52231ec8cf39caaa525583a592a89b5474855f1e2518bc955902a6`;
the decoded facts hash is
`55e3480f680f001db25087f22fcadfb849720aa720ae6a97a00ed51fb5a00a21`.

A read-only comparison of every non-name-section byte hashes to canonical
`7b44bfee1a637556d41bf16ff22024499370607ba3c8d6c47a805e35a062d8a6`.
`canonical-non-name-authentication.json` retains that proof. The actual
module and both snapshot identities remain the original named `abad298d…`;
no comparison module was written or used at runtime.

All 19 installed media files matched the existing 7908 manifest. The ordinary
7952 single-player route was replayed once from boot to earn a fresh canonical
save at the same supplied `mute_02` mission. Personally reviewed screenshots
show the selected infantry near (276,219), then near (378,219) after an
ordinary move command; the base remains active with 4,500 credits. This proves
an owned-unit command. Hostile damage is unproven.

The new save at batch 90000 has original encoded SHA-256
`504f8f1cdfe65e85d22c67eff6fc02bccf95abd3a357f00c3d382e03bd61b071`.
The compatible earned save was then resumed, with the original million-block
budget change, to earn the active checkpoint at 90251: original encoded
SHA-256 `6320e01964f9df9cf4566df1ce2816e5a64abfe7d583497c976be718120a31c6`.
Both ordinary META records bind the new named module. Historical bytes were
used only as a lossless page-delta dictionary, never as restored guest state.
No META was rewritten.

## Snapshot qualification

Maintained `tools/snapshot-verify.js` passed full A/C/R at 90251, k=1, from
the new active checkpoint. The verdict authenticates all 512 MiB, all 5,150
saved mutable globals, all 21 Host parts, 25 continuation chunks, the import
digest, roundtrip bytes and matching PNGs. All three native scopes exited
zero; actual infrastructure Worker exits and termination joins are retained.
The matching A/C PNG MD5 is `a6e333b8974f04fe2336e711a1662298`.

## Recording and measurements

Fresh contiguous recording and corpus qualification passed. The primary scratch
recipe is now canonical 8032; the old recipe and all historical artifact bytes
are preserved separately. The window has 104 actual presentations,
31000000 guest blocks, 21480 guest API calls and
23818 imports / 118417 exports. Complete END replay
matched every 512 MiB byte and all 7,003 raw global values; all original Host
JSON/blob bytes at three endpoints, API/GPS state, PNG, blocks and four scanner
joins are authenticated. All recording and proof scopes closed zero.

The full quiet two-game V8/SM batch passed all 20 samples, five per game and
engine. Whole-process wait4 user+system medians are:

| Game | Engine | Repetitions | Median CPU ms | CPU ms/presentation |
| --- | --- | ---: | ---: | ---: |
| kknd2_demo | v8 | 5 | 1734.948 | 16.682 |
| kknd2_demo | sm | 5 | 2069.668 | 19.901 |
| total_annihilation_demo | v8 | 5 | 1490.415 | 3.212 |
| total_annihilation_demo | sm | 5 | 1499.065 | 3.231 |

Box bx_cgbymd92 is archived; expiry 2026-12-18T14:50:53.665Z.
Stop receipt: {"boxId":"bx_cgbymd92","verifiedState":"archived","stoppedAt":"2026-12-18T12:02:44.998Z","verifiedAt":"2026-12-18T12:02:45.374Z","operationId":"stop_4aae283273b76ffc"}. CPU model/core count, exact
engine versions/ELF hashes and module hashes are in quiet/environment receipts.
Unique evidence was retrieved before stop and the finite watchdog closed.
No optimization gain or achieved FPS is inferred. Tracked recovery metadata
authenticates canonical and historical entries separately.

The historical 8008 entry remains separately identified. Its F9B0 base has
7,009 globals / 5,157 mutable globals, and its original wrapper exit 1 stays
failed. The maintained importer and cross-build refusal established in 8024
remain correct. This task changes no gate policy and makes no optimization
gain claim.
