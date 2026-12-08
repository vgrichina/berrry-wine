# Cave Story: fresh First Cave seed passes; original capture remains blocked

**Tier A performance is incomplete.** An actual current-main-compatible First
Cave scene was earned and restored successfully, but the full-state original
observer did not finish its capture. There is no authenticated WARP, measured
presentation denominator, native d8/SpiderMonkey game CPU sample, or working
measurement-suite entry. CPU, CPU per frame, throughput and physical FPS remain
null. The supplemental suite entry is explicitly `game-preparation`.

Evidence is `scratch/runs/cave-story-current-main-cpu-fps-perf-suite-20261208T2012/`.
This is Windows 98 emulator compatibility and performance engineering through
ordinary guest input and read-only state inspection. Existing gameplay serves
only as the measurement scene; no deeper First Cave route, enemy, checkpoint,
Hermit/Pole or Polar Star objective was pursued.

## Fresh scene and exact identities

The runtime is published `92b26607ccfde7dd0c9fd7bb95e79e258ec155c9`, with
immutable, locally committed instrumentation from `2d2781de0` and
`efd9c1819`. These instrumentation commits are not claimed published. The
6174-entry Git object inventory and actual-read audit distinguish them from
unrelated working-tree changes. No generic perf/CLI/host files were edited.
The early input-file expansion in the foreign working-tree CLI was not adopted.

The shared canonical module is
`scratch/runs/heroes3-native-engine-cpu-and-directdraw-perf-integration-20261208T2008/published-main.wasm`,
SHA256 `925d35644905bbd31e50e2b296be63ff17422154829ce8fe966b77013c8318f0`.
Its source-bound compiler receipt is referenced, not copied. Node is
`/opt/actions-runner/externals/node24/bin/node`, v24.22.1. The original executable
remains SHA256 `e02cc98f5914ec80abe2b6190cf158b889db08ae3fa3eb8074283495e8ad770b`.
The 435 registered media and their manifest were hashed in place; no game media
or source tree was copied. No historical 1852/1980 module or save was loaded,
rewritten or relabeled.

Fresh cooperative execution used 100000 blocks, the batch clock at 20 ms,
entropy seed42, live presentation and an 800×600 viewport. The opening dialogue
and short known Start Point door route were established with observed input,
then the character stayed at First Cave's entry, x592/y176, HP3. The clock makes
the historical service-clock batch schedule inapplicable; actual commands and
responses are retained in `earn-acks.jsonl`, not replaced by that old schedule.

`first-cave.wasnap` was saved at2061, 2956100 bytes, SHA256
`f1b00950f2ea2a1a48250e855a31696267003fbbc7bbffa032b695f66a2d1576`.
The earning process advanced exactly40 more batches to2101, retained HP3 and
the same position, released all keys with an empty queue, and acknowledged
normal control QUIT, exit0/no signal. Both output streams reached EOF, finished
gzip and were fsynced. The native supervisor reports no tracked leaks.

The separate actual production original restored this seed. Before its first
STEP, `cave_story/original/load-proof.json` proves every536870912 memory byte,
including absent zero pages, all4415 mutable globals in both actual instances
(main0, coop1), and all19 complete canonical host JSON/blob records and digests.
Guest time at the restored boundary is41280 ms. No fingerprint rewriting or
partial-memory acceptance was used.

## Actual capture failures and causal implementation obstacle

1. The first production launch used `--input-file`. It failed before guest
   execution at `perf-production-runner.cjs:56`: **loaded input differs from
   source**. Published92b26607c's CLI reads `INPUT_SPEC` from `--input` only;
   the foreign working-tree CLI has an unpublished expansion fix. The failed
   scope, exit1 receipt and all parts remain under `input-file-failure/` and
   `capture-native/`. This reproduces the active perf owner's already-known
   early-input rejection and is not presented as a new CPU result.
2. A separate fresh launch used supported inline input. It restored the earned
   seed with the full proof above and saved the actual2061 start snapshot.
   The requested representative window was2061..2561 at its earning cadence,
   planned10000 virtual ms, with a stationary living First Cave view. It never
   produced an end snapshot/proof or a recording child. After about218 seconds,
   the operator sent TERM to the identity-checked owned supervisor in response
   to the coordinator's02:57 UTC restriction
   against further heavy captures on this shared box. The receipt records
   incoming-signal termination, not a deadline or normal guest QUIT. Final
   input state in this failed process is unknown. Its planned Alt+F4 is not
   claimed consumed. No stale endpoint was contacted.
3. A separate diagnostic used ordinary supported `tick-ms:10000` and
   `set-batch-size:256`, earned `slice-seed.wasnap` at2063, released input and
   quit normally. This deliberately changed workload is **diagnostic only**.
   A fresh original again passed full512/all-instance/all19 restore proof and
   saved2063. Its requested2063..2064 window did not finish before its finite
   150-second supervisor deadline; TERM closed the scope without an end proof.
   This is not representative gameplay, 10 seconds of simulated game work,
   a game CPU sample or Tier A completion.

The named blocker is **CS2012-ORIGINAL-FULL512-CROSSING-CAPTURE-NO-END**.
The actual start/load proofs and finite termination receipts establish a
runtime capture failure, rather than a synthetic adapter preflight. They do
not establish a guest emulator defect or an exact hot-function profile.
Source inspection identifies the implementation obstacle: the original
observer's `absorb`/`diff` copy and scan full512 memory around crossings, and
`begin()` constructs the full-state observer without the optional memory
reader/readonly/adjacent policies. Existing `perf-readonly-endpoint.cjs` and
`perf-adjacent-endpoint.cjs` qualify private synchronous replay reuse; they
cannot simply be asserted for a live original. Native replay acceleration
options do not accelerate this independent original coverage pass.

The active Heroes2008 owner was informed of exact failures and owns that
generic implementation. No state gate was weakened, no component test was
reported as game CPU, no adapter transport counter was relabeled, and no
further heavy capture was started after the coordinator restriction. A future
attempt needs a faithful efficient original observer with its writer-custody
proof intact, then representative capture at the actual earning cadence,
strict endpoints and real presentation events before quiet-box admission.

## Validation and closure

The run-local checker verifies source OID/SHA/byte identities for actual
reads, unchanged media/module identities, the full restore proof, healthy
earned +40/QUIT, gzip EOF/CRC and all known native-scope PIDs nonrunning.
The diagnostic's failure is retained, not counted as a pass. The preparation
entry is accepted as preparation and rejected as a measurement. The locked
workspace `flock /tmp/wine-build.lock bash tools/build.sh` passes; its result
is retained in `build.log`. It does not change the
separate pinned runtime/module identity above.

No benchmark box was created. Box ID/state/expiry/create/delete/stop receipt
are all null. All owned helpers are joined and slot3 released. Only three
selected PNGs are retained; removed successful setup captures have a small
hash ledger. Failed capture parts remain preserved. Byte-identical generated
module files share references rather than duplicate stored modules.

Only this note is intended for an explicit-path commit. Immediate strict-SSH
pull/push is attempted; if pull remains blocked by foreign WIP, the commit
stays local without resolving, stashing or publishing foreign files. The
publication receipt and final run result state the actual outcome.
