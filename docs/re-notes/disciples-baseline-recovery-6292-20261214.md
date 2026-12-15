# Disciples II 1268 baseline recovery and comparison (6292)

The full historical 128-file mapped media closure is recovered by authenticated reconstruction. Fresh historical boots reproduce both authentic original2 PNGs exactly. A fresh current-origin boot completes Huun’reh’s ordinary 20/20 → 16/20 movement after one documented input-hold adjustment. Its full PNGs differ; all three requested µop switches produce the same current endpoint PNGs and counters. **Harmful µop regression: UNKNOWN, not demonstrated.** The parent TODO stays open; this is not an all-routes or performance pass.

Evidence: `scratch/runs/disciples-baseline-recovery-20261214T6292/`, especially `media-recovery-proof.json`, `app-config-provenance.json`, `comparison-analysis.json`, `lifecycle-audit.json`, and the final contained SHA/length manifest in `result.json`. The 6284 per-game result and all older producer paths were read-only.

## Provenance recovered

`reconstructed-media.json` is **NEW_DERIVED_RECONSTRUCTION**, not the recovered historical JSON container. Its 24,669 bytes actually hash to `4228e96ba28c9b563f2943fe7828e4da5176f26594943130158a59b2856e85d8`. That expected digest was independently retained in 1380's `media-check.cjs` and its archived completed command, referencing the same clean-20261202 pinset used by 1268. The 1268 archived events independently retain its 128-file preflight, initial rows, source/module identity and completed input audit.

Construction: EXE first, followed by the authenticated browser manifest's 127 rows; `{path,size,sha256}` keys; `JSON.stringify(rows,null,2)` without a newline. SHA values come from the surviving installed inventory. This would not prove identity by itself: matching the independently retained historical manifest digest authenticates the complete reconstructed set. Every one of the 128 installed files was then checked against its authenticated size and SHA (174,933,888 bytes total).

The browser manifest SHA is `b4846a76502b858f9138a35ead5c0e0b074aae9ad0e9fc33dfbc54ac4fb975cf`; installed-inventory SHA is `5467301447489e0247534db476ce73346bee50802b683f07ce82b42ebdf0c076`. Old/current Git app definitions are equal. Both use `localFileManifest`; the host parses its 127 file entries, rather than mapping the manifest itself as guest media. The extra item in the 129-entry audit is `.wine-assembly-browser.json`, a host registration dependency. Count difference therefore does not imply changed guest bytes.

The original installer remains absent: expected 143,913,296 bytes, SHA `e37753c2319380a933fb105b28639d5cacb2ed429731f5ae53706f047c8d03b0`. Installer recovery is not claimed. Neither is historical Node executable-byte identity: retained evidence records Node **v20.20.2**, but not that old executable's SHA. Actual recovery executables and versions are pinned separately. Locked pngjs 7.0.0 package integrity and all 27 installed package files were authenticated from the exact npm tarball in bounded memory; no package tree/archive was copied.

| Identity | Historical reconstruction | Current-origin experiment |
|---|---|---|
| Git source | `e54c8c9ffd1f9f62d3a9204589db7262a3e29b04` | `09cf3d1f5e4c91e88f5df41e8f1cba50e1b2ee4b` |
| Actual module SHA-256 | `46144a11e52cb8ff66f4e37b8ef321ab62c723a285ef89cc06507b257cf25c22` | `478c6debe003af9e75c3350c8be523918d9f179fe8a2a1c8e249fc627c62263c` |
| Module bytes | 2,645,132 | 2,862,613 |
| Actual Node | `/usr/bin/node`, v20.20.2 | `/opt/actions-runner/externals/node24/bin/node`, v24.22.1 |
| Canonical source descriptor | 6,152 Git blobs | 7,132 Git blobs |

The historical module was rebuilt canonically and matched its retained digest exactly; constructor validation and actual runtime `WebAssembly.compile` observations are retained. The current module reuses 6272's verified canonical artifact and compiler-input pins. Both executions use the maintained in-memory Git resolver, with audited canonical runtime JS reads, including `lib/host-imports.js`. Physical host WIP is not adopted. Entry local HEAD was separately pinned as `cd9e0ea6cbabb87e943fc857216172dbbe14352d`; it is not the tested current-origin source. Publication state is recorded separately in `publication.json`.

## Actual comparison

Only healthy 1268 original2 was used: Timmoria, Undead Hordes, Warrior Lord/Average, day 1, default leader name, story confirmations, Tab, destination selection and confirmation. No seed snapshot is required for this fresh-boot route. No `--inputscript`, guest state write, timer/selector patch or forced API result was used. All guest input implements Windows 98 emulator compatibility, not real-user capture or security research.

The authentic 1,097-byte input SHA is `a1aa727a57876f5fcea1a3e6398ed991c0c47f604b42ff37fc90ade73a81e4f2`. Authentic PNG file SHAs remain `690da4ec282ab87101b5f30651fc01c6a430509dc2b4f4ff9fda17786d1db3d8` (before) and `f0c1ca6d9752d028b81b2f5cc7eea93d9fc01ed92c5393e292d992f7c94001b1` (after).

`historical8-boot` reproduces all 44 original commands at their original batches, 36 edges, 54 dequeues and 44 dispatches. Full 800×600 RGBA matches both authentic PNGs: zero differing pixels. RGBA SHAs are `61f17f7da7d32850ea4449bc29b60614e1a632173470092499f703bf36dc6037` and `b241ad3e3d0b58032fb2c8563b0a1cc1024da2e3a4c97e2db9dd652ae444c9e3`.

The original current timing reached the title's Continue arrow but remained there at 1678. Default, qsort-off, opt2-zero and eviction-strikes-zero fresh scopes all showed that actual difference and stopped before the next confirmation. A **new derived ordinary UI route** changes only `mouseup:780:523` from batch 1518 to 1523, keeping every subsequent input batch unchanged. This five-batch longer hold restores day 1 and movement. The trace records delayed button-down dispatch around the original release boundary; its underlying source cause is not established. The exact restoring input lever is demonstrated; µop causality is not.

All final current variants use that same explicit derived route, default app `uopGate=null`, independently fresh boots, maintained `tools/ctl.js --control --frozen`, identity guards and at most five guest steps per ACK. Intermediate UI region checks guard navigation; **endpoint comparisons use the entire RGBA image with no masks**. Every complete run has 44 commands, 36 edges, 54 dequeues, 44 dispatches, `physicalUp=true`, no capture and zero frozen credits at both endpoints. Movement and leader displacement were also visually inspected.

| Fresh run | Move at 2517 → 2828 | Full RGBA differing pixels before / after | Presentation ends before / after |
|---|---|---|---|
| historical8 | 20 → 16 | **0 / 0** | 1228 / 1354 |
| current8 default/null | 20 → 16 | 9126 / 2952 | 1227 / 1354 |
| current9 `--no-uop-qsort` | 20 → 16 | 9126 / 2952 | 1227 / 1354 |
| current10 `--uop-opt2=0` | 20 → 16 | 9126 / 2952 | 1227 / 1354 |
| current11 `--uop-evict-strikes=0` | 20 → 16 | 9126 / 2952 | 1227 / 1354 |

Current endpoint RGBA is byte-identical across those four current variants. Historical guest ticks are 34654 / 39277; current ticks are 34894 / 39504. Strict current full-image equivalence is not proven. The visible frame/clock differences alone do not demonstrate harmful gameplay regression. No gate removal applies to this app, no µop source fix is justified by these observations, and no CPU-time/FPS claim is made.

## Recovery recipe and limits

The run retains bounded archived-event/session selections, per-file media proof, canonical source descriptors and audits, compile facts, module observations, recorded literal invocations, input audits, selected screenshots, snapshots of public control state, all first-failure logs and close receipts. `combined-v5.cjs` records the final recipe; `route-phase.cjs` follows authenticated commands, while `route-phase-hold.cjs` names the single current timing adaptation. These are task-owned evidence helpers, not published emulator changes. Historical `compile.cjs` reproduces the uniquely retained module from Git objects. Reuse verified retained media/modules; do not copy package trees.

Future authorized work must use a fresh owned run directory, scope names and ports, with updated descriptor audit destinations. These recorded invocations do not authorize reuse of sealed paths or endpoints. No old seed/commands.json requirement should be reinstated for this boot route. Further useful investigation is the source of the title input-latency/guest-clock difference, using the now-authenticated baseline. The parent comparison remains UNKNOWN until a material regression and causal lever are established.

Initial task-harness failures and later fixes are retained. Three manual historical scopes and the first current scope received incoming supervisor SIGTERM before their fixed deadlines; Node's receipt does not identify the sender. They remain interrupted, even when captures completed. A strict intermediate full-image UI guard also stopped on animated water; subsequent checks distinguish UI navigation from uncompromised endpoint comparison. Early close evidence lacks individual joins for two unreferenced authority Workers. The final observer handles both explicit and natural exit, with real-Worker tests, and joins every Worker after the source requests exit; it does not alter qualified gameplay. Final five scopes each quit normally, close with both EOFs, and record all four individual Worker exits and termination-promise joins before native exit. Older limitations are not erased by later success. PID absence is sampled, not an assertion of continuous absence.

All game/compiler scopes were sequential, weighted-slot admitted and resource sampled at 500 ms. No deadline was extended. No Boat box was created: box ID/state/expiry/create/delete/stop receipt/watchdog are all null. No production code was committed, so no production build-pass claim is made. Frozen/rejected continuations (including Lord2164/story1760/timer2304/browser4588), foreign source/TODOs, backup archive, physical host presenter and exact-cleanup exclusions were preserved.
