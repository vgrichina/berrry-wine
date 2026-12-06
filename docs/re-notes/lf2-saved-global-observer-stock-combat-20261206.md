# Stock LF2 combat window after saved-global observer correction

Evidence: `scratch/runs/lf2-saved-global-observer-stock-combat-20261206T002452/`.
This is Windows 98 emulator compatibility and functional recording work. Ordinary
guest controls exercise emulated Windows APIs; game binaries and memory are
unchanged. No emulator code change was needed.

The task-local comparison now derives GLOB's positional schema from
`wasm-state.mutableGlobals(originalBytes)`, exactly as the production snapshot
session does before preparing its twin. All 4,411 saved globals are compared.
The prepared twin's complete mutable-global schema is independently derived and
checked: its only addition must be the i32 global exported as
`__snap_run_depth`, also exported as `__wrg6202`, whose parked value must be zero.
Unexpected, missing or reordered globals fail. No globals are excluded.

`offline-schema-proof.json` proves the corrected comparison against the retained
closed predecessor's state: all 536,870,912 memory bytes and all saved globals
match S4942. Changed saved-global, nonzero wrapper-depth and extra-global
controls fail. The earlier rejected temporary deletion and entire rejected
combined action remain unexecuted; `/tmp/lf2-facts-board-read.txt` is retained.
No earlier endpoints or processes were contacted.

Before the original, the harmless production control fixture completes WARP
2:17 and ordinary quit/native0/bothEOF. Numeric Enter13 and balanced mouse100,100
are consumed and dispatched. Immutable nonce, atomic ACK equality and max5 TOTAL
batch credits are enforced. V8 and SpiderMonkey strictly replay the fixture with
full 512 MiB and all 4,412 actual-instance private mutable globals at both
boundaries; both reject a changed-global negative. One authored observer attempt
incorrectly rejected intermediate batch marks. Its failure is retained; the
corrected observer validates the complete consecutive batch-mark sequence and
compares both recorded endpoints. No replay crossing check is loosened.

The runtime closure pins the MIDI helper, explicit retained exact-module facts,
153 WATX inputs, four compiler VM stages, build transformation and dynamic region
mirror before first transport. Facts SHA-256 is
`b992412bac1dca1df8a9bd10756854b42146416a138c74ee06c5cd13024e0e07`;
module SHA-256 is
`d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`;
304 regions agree with module/mirror layout `fdcc71c454050a29`. Omitted/changed
facts and MIDI pins refuse offline. Unrelated mutable tests are excluded from
the actual runtime closure. Source/media pins and every observed JS/JSON load
match postflight. Git identity, relevant binary diffs, new-file patches and
task-owned script patches are retained without source-tree or media copies.

Exactly one original restores normal S4942 with its retained resume-exact
execution recipe: Node24.18.1, fixed512MiB,800x600,100000-block batches,
batch-clock200ms and authentic3445-byte `c:\data\data.txt` mount. The corrected
comparison passes before stepping, and the restored PNG is byte-identical to
the saved checkpoint. One initial batch, balanced Right39 positioning, four
balanced Enter13 attack presses and recovery total49 batches/9.8 guest seconds.
All80 wire requests have atomic ACKs, with no UNKNOWN or resend.

All eight named screenshots were personally inspected. `pre-attack.png`,
`windup.png`, `contact.png`, `reaction.png` and `recovered.png` show overlapping
human players2/3, player3's windup/punch and the other fighter's changed pose,
then standing recovery. `end.png` visibly shows the opponent's shorter red
health bar after the four attack presses. There are zero CPUs and no player2
arena input. Numeric HP, a completed match and a distinct spark are not claimed.

`combat.warp` records4943:4991:9,600 original guest milliseconds and186
presentation frame-end events. These are recorded denominators, not CPU/FPS
measurements. Complete END, closed writer and no remaining recorder FD are
verified before ordinary quit/native0/bothEOF. Strict V8 and SpiderMonkey replay
passes every crossing, final full-memory hash, both full512MiB endpoints and all
4,412 actual-instance mutable globals at both endpoints, including wrapper
depth0. Replay instance/schema cardinality and every batch mark are checked.

Recovery: use `resume-exact.json`, `identity.json`, `source.diff.gz`,
`new-files.patch.gz` and `owned-scripts.patch.gz` with the existing module/media
paths. `replay-check.cjs` reconstructs and byte-verifies the supported snapshot
twin in memory; no module copy is required. Its derivation is recorded in
`snapshot-twin-derivation.json`. Replay the existing complete WARP, rather than
starting another original. Original and fixture scopes are closed.

Weighted global admission and native600s/admission180s bounds were used; sampled
home free remains above1.5GB. No second original, snapshot, guest patch, memory
expansion, stale-contact quit, benchmark box or CPU claim. Historical reduced
canonical `0ed643c1e` and its checkpoints remain separate and untouched; no stock
perf-suite entry was published. Box ID/state/expiry/create/delete/stop receipt
are null. Only this documentation note is committed; the LF2 index append
preserves its foreign uncommitted prefix.
