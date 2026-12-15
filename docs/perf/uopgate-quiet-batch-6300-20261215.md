# uopGate quiet batch 6300: actual metric capability failure

The bounded tranche reached a **concrete quiet-box infrastructure failure**.
The actual `perf stat -x; -e instructions:u -- node --predictable …` probe
exited **2** with `WARNING: perf not found for kernel 7.0.0-44`.
The installed launcher refused before opening a hardware counter. Hardware
`instructions:u` support is therefore **unknown**, not disproved. The box also
reported `perf_event_paranoid=4`; that value is diagnostic, not a measured
permission error. No kernel changes, alternate metric, repeated allocation or
substitute loaded-host timing was used.

| App | Authenticated window | Own full replay | Gate vs default | Null noise | Disposition |
|---|---|---|---|---|---|
| Elasto Mania | 1051..1291; 7,619 guest ms; 219 presentations; 240 run calls | PASS | unmeasured | unmeasured | inconclusive: metric probe failed |
| Captain Claw demo | 1500..1540; 8,609 guest ms; 58 presentations; 320 run calls | PASS | unmeasured | unmeasured | inconclusive: metric probe failed |

**Zero performance samples were executed.** These are neither measured losses
nor wins. No `lib/apps.js` gate or section-51 loss entry is justified. The parent
`COORD-UOPGATE-SWEEP-20261214` stays **OPEN** for both apps and other unmeasured
games. The former 6280 three-game prerequisite was superseded by explicit ROOT
authorization for one complete Elasto before/after batch; it did not prevent work.

Evidence is in `scratch/runs/uopgate-quiet-batch-20261215T6300/`:
`primary-evidence.json` retains the raw refusal and all process receipts;
`wasm-replay-6300-plan.json` freezes the inputs and 18 planned trials;
`input-acceptance.json`, per-app preflight/strict replay records and contained
SHA-length manifests retain verification. `result.json` is written last.
Whole-process CPU distributions, instruction distributions, uncertainty and
null noise are all **null/unmeasured**, not zero. CPU was never substituted for
instructions.

The initial strict normal pull failed on foreign `lib/host-imports.js` WIP.
Entry local HEAD was `1e6d52820e6aa9dd181b1230f3c5cc6395d6a5bc`; fetched
origin/main was `9c0edee3e2f164280c2ee71d05bd5a90692e4512`. Producer captures
identify source `09cf3d1f5e4c91e88f5df41e8f1cba50e1b2ee4b`, separately pinned.
There is no latest-main runtime claim. Between that capture source and fetched
origin, the relevant source diff includes `src/09a8gt-gl-gps.wat`. No foreign
host-imports/zzz1a/zzz2 changes were repaired or adopted.

The worker created its own canonical Git-source configuration and audit with
the maintained in-memory resolver SHA-256 `8452643919bd79dbb0c326af847655764e2f58d02f8a3a063208078f9ac40716`.
It did not load a peer preload. The authenticated base module is `478c6deb…263c`
(2,862,613 bytes), and the independently rederived snapshot twin is
`5321ca17…1bc8` (2,928,763 bytes). Complete hashes are in the evidence.
Claw explicitly carries closed producer-6276 three-file JS patch
`b271ac3689d5bc0cec4eed78e9cff8540f19ab8ae87d726f968b9d23b79f5a05`;
this worker inspected its immutable artifact and replayed the WARP without
installing that patch into the shared checkout.

Elasto recipe `48a6361c…32a` was consumed read-only immediately. Claw recipe
`d478c69c…e2db` was explicitly published READY at 00:13:13 UTC, before the
00:17:00.464 UTC freeze, and was then included read-only. Diablo was not READY
at freeze and was excluded without waiting or touching its live entry.
The complete recipe/evidence/log pin sets, WASNAP chunk checksums/trailers,
META clock/source/schema, all compressed and decoded WARP segment hashes and
lengths, module headers and complete END grammar were checked. No retained
producer file was edited, hydrated or decoded to a disk-sized memory image.

Independent `node --predictable` replays passed full 512 MiB endpoint memory,
all 5,129 mutable globals of every instance (one for Elasto, two for Claw), all
crossings and consecutive marks through accepted END: 241 marks/240 run calls
for Elasto, 41 marks/320 run calls for Claw. Marks are not presentations.
Elasto's documented producer-v1 extra batch after END is excluded; the exact
endpoint image is `verify/C.png`. Final endpoint comparisons occur after the
maintained recorder's final host-write drain, not at an early MARK.

Authenticated producer default/null/gate functional results were independently
compared against their raw endpoint records: exact API/batch work, guest
crossing count/digest, all 21 host-part digests, pixels, and serialized clock,
presentation, keyboard and renderer state agree. The age is accepted by every
instance; maintained logs retain 12 MB arena acceptance. Allocator/translation
memory and raw guest hashes differ under gate. Claw physical heap identities
also differ between native processes; complete raw serializations remain
unmasked. No raw whole-state equality across policies is claimed. Producer
maintained full-window A/C/R and checked-identity-bijection verification was
authenticated, not rerun as an original game by this worker.

The prepared matrix rotates default/gate/default-null three times per app,
with the same snapshot, `--snapshot-retranslate`, `--branch-clock` and
`node --predictable`. Its unexecuted arm consumer resets translation policy
before the first mark, captures raw endpoints, and rejects guest-hash/work
mismatches. It is preparation, not a qualified A/B result: its actual perf FIFO
path and arena replay were not exercised after the capability failure. No
unequal-work sample is accepted. Process-runner fixtures checked success,
nonzero exit, timeout cleanup, both EOFs and rejection of missing/zero counters.

Quiet box **`bx_qseccxx4`**, `wine-bench-6300-202612150017`, had an AMD EPYC
CPU and four cores. The allocation response reported creation at
00:17:54.670 UTC; the final GET reported 00:17:54.258 UTC. Both original
receipts are preserved. Server TTL was 10,200 seconds (the allocation-based
expiry was 03:07:54.670 UTC); an independent finite watchdog started before
allocation. The fleet check found zero active bench boxes.

Only the verified wasm, WASNAP, compressed WARP chains and `wasm-replay*`
dependencies/configuration were transferred (22,715,590 planned payload bytes,
plus the plan). No game binaries or repository copy went to the box. jsvu
installed **V8 16.1.168** and **SpiderMonkey JavaScript-C163.0**. Remote Node was
24.22.1 / V8 13.6.233.17-node.58. Matching V8 TurboFan/SM Ion native captures
were not collected because no instruction measurement succeeded; old captures
are not reused. ARM64 was not available on this x86-64 box. Gate is a runtime
policy on this one module, not a separate compiled tier.

The unique raw evidence was downloaded and SHA-verified **before** the stop
request at 00:18:07.679 UTC. The actual probe/version processes closed with both
EOFs and verified PID absence; no Node Worker objects were created by replay.
Stop operation `stop_ac7462720d1271a1` completed without force at
00:18:17.593 UTC. GET verified **archived** at 00:18:18.155 UTC, and the
independent watchdog exited 0 with both EOFs and verified absence. Archived
counts as cleaned up. No delete request was made; delete receipt is null.

Local failed admission/source-scope attempts were retained: the first found
no available weighted slot pair; the second refused a helper absent from the
capture-source Git configuration before any replay. The controller's source
scope was corrected without changing runtime source. Both subsequent full
replays passed under fixed native supervision and joined their weighted slot
holders. A later overly strict raw-Claw-UUID equality assertion was corrected
to report physical identity differences explicitly; no state was stripped.
Resource floors were sampled, not continuously guaranteed. There were no
original game runs, guest media transfers, new app gates or source edits.
