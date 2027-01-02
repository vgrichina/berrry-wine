# Current main after DX-Ball catalog upstream, 2027-01-01

Run: `scratch/runs/P0-after-apps-upstream-20270101T1905/`. Tested source: `023a1379e63273e37007ba6ae42c5f9e8eef66f4`, including upstream `d545dbe311ff38dbfe9fe359353e28d9e99c234e`. All relevant physical tracked source bytes match Git; relevant binary diffs are empty. No production source, gate, budget or experiment policy changed.

The unchanged normal FULL command passed:

```sh
PATH=/home/user/.nvm/versions/node/v24.18.1/bin:$PATH flock /tmp/wine-build.lock bash tools/build.sh
```

Actual Node was v24.18.1. All 53 build steps completed; exit/close 0, null signal, both stream EOFs and fsynced/read-back logs are retained. The instruction counter was unavailable (`perf stat cannot count instructions:u here`); the normal calibration fallback passed. The wall-time warning was advisory; no budget was raised or disabled. Build records, calibration and steps are retained.

The imported diff adds `persistFiles: ['c:\\score.dat']` to the DX-Ball catalog record, its exact host-file callback review, and historical DX-Ball notes. The review hashes actual `lib/apps.js` as `75ad11861f8d63286c8e6bc5038e28002bb2ffe36df5f612278ff1b0350f20e7`; callback census accepted all 495 boundaries. This task checks emulator catalog and persistence plumbing only.

All nine focused commands passed without skips: strict facts build provenance, route-build-pin synthetic controls, callback census, callback review chain, callback review revisions, desktop selector catalog, debug app visibility, VFS persistence restore, and a run-local assertion of the actual DX-Ball persistence declaration and exact published review hash. These allocate no game or browser. Original logs and exit/EOF/fsync joins are retained.

| Retained artifact | Bytes | SHA-256 |
| --- | ---: | --- |
| `wine-assembly.wasm` | 3015906 | `85a7f90ed9a6860cf00eaf607431248415f05674bee1f16aebdb29e9b22e36bd` |
| `wine-assembly.compat.wasm` | 3018989 | `6f41da30ece851fab7ff1bee40ca5b8955cf16e8b2d4102e98cca85e8ef823bd` |
| `watx-facts.json` | 3901541 | `b13d5e6e00c06e8c38ad7759f1ffe4dd2c8c769cccf7cbfa2a1ba55bb779f908` |

Exact input manifests and digest definitions are in `current-source-binding.json` and `source-binding-extended.json`:

| Identity | SHA-256 |
| --- | --- |
| Compiler implementation | `eb548f38d58f0377c002d327c8a3a45bd980961a41a396d50432d6b25c64f7a5` |
| Build transformation/configuration | `780130196bddc52d54aa5a1eb8d1561a95a591eb4317bb307525ddf638e02677` |
| 169 compiler inputs | `6de078e964b9b917ea26243e9f03cac464780af0352ea6ee9c6bb5d93ff6898c` |
| 196 canonical inputs | `9fa32719be894ddd7056d64333b72959063f5f0663280fb21649ffcc4c19c642` |
| 302 tracked runtime/runner inputs | `2f1d703e40e101b7f83692fe5fb4688416e51fd464f2b4d1ecf62aacdef4521d` |
| Installed dependency bytes | `80bc59eca2e67b6d297f7fef9302147cc2713f436d5496e6b68ed45a1981fb2c` |
| 46 snapshot implementation/tool inputs | `db44c8cd41f85c08ec93f7975307fd8e5830f53f26e46c9b13f9f2fc97cf2658` |

Each manifest records exact per-file hashes. Aggregate hashes use SHA-256 over JSON.stringify of the ordered path/bytes/sha256 rows; compiler and canonical input lists remained identical before build and after focused tests. Runtime and snapshot source sets match the tested Git tree; installed dependency bytes and the Node executable are pinned separately. Strict facts verification proves the module, compiler, build provenance and 169 physical compiler inputs agree. Recovery uses the tested Git commit plus empty relevant diff; unique modules and facts are retained, with no source-tree archive.

The newly built module pair and facts happen to be byte-identical to P01122: the DX-Ball change is in runtime catalog JavaScript. This fresh FULL and focused pass qualifies the new source binding; module equality alone does not. Prior P01122 remains immutable historical evidence. Claw3291724's already-admitted older-source remote packet remains its own tested older source; this report does not relabel or update it. SimCity/capture source refusals before API remain valid historical outcomes.

No game/browser/native/API/host allocation, snapshot state, replay, performance measurement or optimization claim was made. Snapshot state hashes are null (no snapshot generated); the table pins snapshot source inputs only. No P1 gameplay or snapshot cross-build qualification is implied. Box ID/state/expiry/create/delete/stop receipts are all null. `result.json` is written last after publication, evidence verification and ownership release.
