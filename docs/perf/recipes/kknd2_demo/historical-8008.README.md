# KKnD2: retained 8008 gameplay recipe

`recipe.json` is the exact original qualified recipe, SHA-256
`6460be54100d905bd442dfcccc57c8f1a71cbb2a24bba1516a9f78d10c6fd207`.
Its relative paths resolve under **`scratch/perf-suite/kknd2_demo/`**, not this
metadata directory. No binary, source-tree copy, replacement suite receipt or
new measurement is committed here. `recovery.json` records repository-relative
paths, byte lengths and SHA-256 for 109 authenticated existing artifacts.

The original capture/runtime source is Git
`aa84037fb2598997eb806642c9008b3f3f642e20` plus its retained source patches.
The original module was compiled earlier from
`12dc039295a454419820a391a10554f00d963e36` plus the nine-path patch in
`compiled-module-original/source.diff.gz`. These identities are different from
current canonical Git `2e2b29528ecaaf2eead6d95a8d413c5b150143d7`.
Worker 8024 reproduced every historical module byte from the recorded Git and
patch **in memory**, solely to authenticate recovery. The foreign WIP patch is
not a current-main optimization arm.

| Artifact under the scratch recipe root | SHA-256 |
| --- | --- |
| `input.jsonl` | `b12c32e61614a9fdc2316ea4376d07197681777386c7be554f50843287505517` |
| `gameplay.wasnap` storage envelope | `87ae2a5d27ae7005bf61efb58a073ba25399fe216d1a6a51b463b77d056d468d` |
| `recorded.wasm` prepared snapshot twin | `bb9e38f8e0ada23a0fb884575d61923ba7d0373ebff6bf4aa3de7118fbe76bfd` |
| `window.warp` | `8e34baed407d68a96562e657690e91e31c6b12a47559e2d748aa671996e35271` |
| `capture.json` | `a785669468e75e7d4bee6d709466856fd160bbaaec871e3d54063f08dae63846` |
| `source.diff.gz` runtime patch | `4b3ac3c1ce649ebae1f4333946121e61f5785a6ca7812c72c9fdad5d9280fb22` |
| `compiled-module-original/config.json` | `379dbc76f274dcc5d132eaf5eb877c4bf16491a6aeb52e22bc3a05424b08e104` |
| `compiled-module-original/source.diff.gz` | `a4c71c238683c2372039c31625ec5f6e99801893b22593e92ee9a065761b0b30` |

## Recovery and qualification boundary

Use Node 24.18.1 or a compatible Node with zstd support. Keep the existing
snapshot envelope, its raw dictionary and its payload dependencies together.
The snapshot's **reconstructed original encoded bytes** number 8,982,959 and
hash to `8f98ebd2b56832e4797b1eb72e7573b0b876f38b330d1d7bdd80bf958351d327`.
This differs intentionally from the storage-envelope hash above. Maintained
`lib/snapshot/page-delta.js` and `lib/snapshot/format.js` authenticate the exact
encoded snapshot and all chunks without writing another capsule.

The raw dictionary is the existing 8,939,940-byte
`scratch/runs/kknd2-gameplay-corpus-20261218T7952/gameplay.wasnap`, hash
`c1575da78031fdfc19188405cabd6dab0d31aeda40edfa58d6654aa3b08f4b64`.
The seed payload is the existing
`scratch/runs/kknd2-gameplay-corpus-20261218T7952/paused-gameplay.wasnap.payload.gz`,
hash `441376abdc6143a00f86dfaa0d044a2f74f5feadb0ec70b65b34f57a49f01282`.
Two verifier endpoint payload paths were intentionally retired previously;
their retained `payloadSpans` representations reconstruct every original gzip
byte. `recovery.json` distinguishes these historical logical paths from the
present physical artifacts. The maintained decoder verified both representations;
no missing payload was synthesized or silently ignored.

The existing unprepared base module is
`scratch/runs/kknd2-install-gameplay-20261218T7908/first-boot.wasm`, hash
`f9b0d18fd8f8bd3536da4b71f71f723995013d65021f60da9806885a7c1ac18a`.
`lib/snapshot/wasm-state.js::prepareModuleBytes` reproduces the recorded twin
exactly: 7,009 original globals become 7,010, including the snapshot depth cell.
There are 5,157 saved mutable globals and 5,158 native prepared mutable globals.

The original compressed WARP and its transport/dictionary dependencies remain
under `scratch/runs/kknd2-active-corpus-20261218T8008/capture3/`. Maintained
`tools/wasm-replay/gzip-reader.cjs` authenticates and decodes that transport in
memory. Every decoded byte was compared with the existing 28,327,356-byte RAW
WARP; no duplicate RAW file was written. Preserve all inventory dependencies.

The earned window is 90251..90282: 31 run calls, 31,000,000 actual blocks,
21,890 guest API calls, 106 presentations and 6,200,000 branch-clock virtual
milliseconds. The authentic crossing stream has 120,645 exports and 24,276
imports. Original full-state evidence covers all 512 MiB, 7,010 raw global
cells, 21 Host parts and four joined scanner Workers. The original wrapper
still has **exit 1**, caused by its post-load source checker; the later 8008
read-only artifact qualification remains separately identified. See the
[original note](../../../re-notes/kknd2-active-corpus-8008-20261218.md).

For metadata admission run `tools/perf-suite.js::loadRecipe` and `projectCapture`
on the existing scratch recipe root. Source recovery is retained in
`scratch/runs/kknd2-active-corpus-20261218T8008/original-source-recovery.patch.gz`;
its hash is `fa32b7ba3bc2075fccf676238b25ee972cff7ca0d38263e1ae8fbad42b6afeb6`.
The recorded Git, patch and original owned inputs recover all 178 loaded-source
pins. Original media recovery is documented in
[7892](../../../re-notes/kknd2-fixture-7892-20261218.md) and
[7908](../../../re-notes/kknd2-install-gameplay-7908-20261218.md); the inventory
pins all 19 existing installed files, without copying them.

Current canonical main produces module `7b44bfee…`, with a different global
schema. Its ordinary importer and cross-build qualifier reject this snapshot
before restore. The [8024 investigation](../../../re-notes/kknd2-uopgate-8024-20261218.md)
therefore makes no current-main exactness, new CPU or gate-performance claim.
Original 8008 quiet receipts remain in their original evidence directory.
