# Diablo per-app gate qualification, task 6976 (2026-12-17)

This task tests only the existing `age=524288, arenaMb=12` policy against the
original 6952 branch-clock town route. Guest input, memory observation and source
inspection establish Windows 98 emulator gameplay and fixed work. They do not
target another system. No generic tier or allocator implementation is proposed.

Evidence is in `scratch/runs/diablo-uopgate-20261217T6976/`. The retained original
corpus is `scratch/perf-suite/diablo_demo/branch-clock-6952-20261217/`; its 28 recipe
artifacts were verified before use. Historical 6276/6288/6932/6940 scopes remain
sealed, old6288 remains UNKNOWN, and Claw sensitivity negatives remain closed.

## Current canonical compatibility

The initial strict pull selected canonical Git
`876c5a4039ac2efc309bd71eb11b43ce90717585`. Read-only Git source selection excludes
foreign shared-tree WIP. Runtime source is canonical, with no executable overlay.
The base module is byte-identical to 6952, SHA-256
`7b44bfee1a637556d41bf16ff22024499370607ba3c8d6c47a805e35a062d8a6`;
the actual observation wrapper is also byte-identical, SHA-256
`4ede8a3d32cabd5656056ee231090613af12a4c8efb4b876ef20b7e8d44c1037`.
The layout hash is `3aecce93969338e5`. This proves module/layout identity, not
automatic inheritance of qualification by the later host/lazy-loading runtime.

Fresh strict replays through the unchanged maintained replay core pass FULL and
GHASH on the actual original 3100..3280 WARP. Each compares all 536,870,912 memory
bytes and all 7,003 actual globals in each of three instances at START, original
MARK and actual END. The original FULL is `[1890486075,1169494488]`; replay has
1,432 run calls. Raw crossing and FP observations remain exact.

The current production importer passes maintained A/C/R verification using the
original snapshot and original arguments. The separate actual-cell audit passes
restore/re-save and continuation endpoint comparisons for all 7,003 cells in all
three instances. Each of the three verifier originals exits 0 with four actual
Worker exits and four awaited termination joins. The enclosing process scope
records both stdout and stderr EOF and no leak.

The canonical build initially exposed an unrelated main break from the earlier
whole-archive warmup change: its callback lifetime review and two generated browser
bundles were stale. Commit `1ef245e65ef2a5797f0546cc2a80e5604140f5bf` publishes only
that review and the regenerated bundles. Callback census, manifest lazy-loading,
browser-bundle checks, focused observer/replay checks and the Node24 locked full
build pass. Earlier build failures are retained. No WAT, `host.js`, or library source
was changed by this repair.

## Capture setup negative

The first policy capture failed at the custody driver's exclusive output-directory
creation, before `startControlSession` or any original guest launch. The authored
harness had pre-created that directory. Its command, failure, actual exit 1,
both EOFs and no-leak closure are retained. No stale endpoint existed or was used.
The corrected fresh setup gives the driver a new `custody` subdirectory and keeps
the failed directory separately. The already successful importer verification is
not rerun.

## Completed semantic A/B: UNQUALIFIED

Three fresh ordinary originals use the original snapshot identity and fingerprint,
original input, `--snapshot-retranslate --branch-clock`, and actual Node24
`--predictable`. Only gate applies the existing setters, after strict restore
and before recorder SNAP: age 524,288 on all three actual instances, and main's
12 MiB physical arena at [423624704,436207616). There is one gate policy, one
default and one independent exact-byte null. No module, META, executor, hash policy
or allocator implementation was changed.

All arms perform the original 180 batches, 1,432 run calls, 3,016 API calls, blocks
[25095099,5040,3453213] and presentations [161,0,0]. PNGs are byte-identical to
the original; default's selected endpoint was visually reviewed as healthy town
gameplay. GPS is empty. All 21 actual HOST parts, including every actual blob
(36,992 bytes), match across the three arms without a raw identity mask. Inputs
finish released. The raw crossing streams differ only in three explicit
`xlat_policy_get` age returns, one per instance; those returns remain recorded.
Each native arm has zero FP-typed crossing events. All raw floating globals match;
the 27 boundary/instance float censuses contain no NaN. No NaN-payload preservation
is inferred from JS exports.

Each arm strictly replays through START, original MARK and actual END with FULL
and GHASH, full 512 MiB and all 7,003 actual globals in each of three instances.
Default/null match every raw memory byte and global at all three boundaries and
have identical crossings and both hashes. Gate's differences are:

| Boundary | Unequal bytes | Unequal instance/global values | Outside maintained global classification |
|---|---:|---:|---:|
| START | 3 | 22 | 0 |
| Original MARK | 1,084,446 | 150 | 11 |
| Actual END | 1,084,446 | 150 | 11 |

The eleven residuals are all in main and are unchanged between MARK and END:

| Source global | Default/null | Gate |
|---|---:|---:|
| `$op_index_n` | 7 | 2 |
| `$dbg_prev_eip` | 4472451 | 4472463 |
| `$dbg_prev2_eip` | 4472851 | 4472534 |
| `$flag_a` | 1 | 0 |
| `$flag_b` | 1 | 0 |
| `$ea_temp` | 6338021 | 5884592 |
| `$loop_selfloop_blocks` | 42 | 45 |
| `$tree_decl_uop` | 22 | 25 |
| `$tree_decl_uop_fn` | 128 | 470 |
| `$tree_decl_eip` | 4247490 | 4247292 |
| `$tu_fn` | 128 | 470 |

REGFILE, FPU_FILE, XMM_FILE and FPU_IMAGE_META bytes match, but the raw lazy-flag
operands `$flag_a` and `$flag_b` do not. This is not a complete raw architecture
match. The caller diagnostics and `$ea_temp` also have maintained consumers;
source references are retained for every unequal cell. Their names do not prove
them dead. No new caller/liveness proof, residual classification or projection
was invented, and no old Claw negative was reopened.

Of the unequal END bytes, 653,438 lie inside the actual private physical arena.
The original GHASH still includes 655,813 unequal bytes: that private span,
2,372 UOP_HOT bytes and three owner-descriptor bytes. Default/null FULL is
[2996261115,1640955098], GHASH [196928627,2441241140]; gate FULL is
[1220428067,270207674], GHASH [3418462694,1174083111]. The known private-memory
coverage issue alone is not treated as a game failure. Existing translation
classification plus a complete ownership/architecture/caller/liveness proof was
not earned. The eleven unclassified residuals already prohibit qualification.

The new cold default is not relabeled as the old warm original. Its first 147,854
raw crossing events match; the retained suffix inspection records eight added
quietness/FPU-sync call/return events from retaining the actual endpoint WASNAP,
and two cooperative-instance `xlat_policy_get(0)` returns changing 1 to 0 under
retranslation. Policy index 0 is the maintained `$uop_enabled` field; this
difference is retained and is not repaired in this gate-only task. All raw
streams/hashes remain intact. Against the independent
original verified continuation, all actual HOST blobs and 20 non-run-loop parts
match; raw run-loop diagnostic JSON differs and is retained. The module/importer
and original-replay proofs above are bounded compatibility evidence, not an
inherited full-state qualification of this new cold capture.

## Closure and decision

Every native arm exits 0 without a signal, observes all eight actual Worker exits,
awaits four requested termination promises and all four natural scanner joins,
awaits recorder close, and reaches BOTH_EOF with fsynced logs. The finite sequential
ALL3 batch and its outer scope also exit 0/BOTH_EOF without leaks. Admission floors,
continuous 2,500 MiB RAM/1,610,612,736-byte disk floors, finite custody and the
3,500 ms handoff delay were preserved. Minimum observed batch RAM was
3,463.83203125 MiB and disk 1,839,869,952 bytes. The coordinator's conditional
completed-arm handoff request found no supported boundary protocol in the already
loaded controller; its instruction to preserve the announced finite batch was
followed, with no peer interruption.

**Diablo keeps its defaults.** This is an unqualified semantic comparison, not an
instruction loss/noise measurement and not proof of a game regression. There is
no PMU sample, quiet-box benchmark, Node-tier/native-code performance acceptance,
CPU/FPS claim, new gate or engine policy. No box was created: ID, state, expiry
and stop receipt are all null. All three native captures and all six replay
proofs remain retained. Original corpus identities and recovery bases are
preserved; only owned closed build source-read logs were losslessly archived with
SHA/round-trip verification.

