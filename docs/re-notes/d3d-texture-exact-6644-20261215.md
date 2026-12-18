# Exact D3D texture validation work, 2026-12-15

D3DTex6644, bounded first part of OWNER D3D-TEX. **Current-source qualification negative; no runtime optimization adopted.** This is Wine Assembly emulator compatibility/performance work; original guest binary, memory and input analysis stays inside the emulator.

The candidate removes fixed-loop overhead from the eleven-word descriptor hash while retaining every live validation read. The earlier qualified two-game cohort measured a UT D3D instructions:u reduction of **0.0817016084%**, above its **0.0084623877%** null/noise bound; Deus Ex D3D was neutral. Those historical measurements select the lever and do not qualify the current revision. Historical current6 focused tests and module compatibility pass at bd14661. The fresh required build passes. All31 caller invocations exit normally, but a module-binding audit found that one control-labelled public COM invocation read the shared variant builds; its original-arm claim is withdrawn and fresh per-arm module bindings are prepared. All six gameplay groups and quiet measurements remain required.

Published x87 dispatch change `bd14661c07223493588aff45a5fb5a794cf2144b` superseded the b268 current5 source cohort. Current5 UT GL strict and original native boundary also passed before its remaining unadmitted queue was cancelled. Current6 stopped at bd14661 after the remote layout changed; no current5/current6 receipt is promoted. The source/build, caller and module figures below now record the separately earned current6 results.

**Partial mip/region upload remains OPEN.** Its real GPS/generation changes failed the owner's unchanged strict gate; clarification5238 is unanswered. This validation change neither implements nor qualifies partial upload.

## December 16 current-source negative

At12:26:44 UTC, normal strict pull fetched origin/main `62f95dfd99f9d0dc2b0e13fac9cea70b09356acd` and aborted on preserved uncommitted changes in `src/09a8-handlers-directx.wat` and `src/09abg-d3dim-gps.wat`. HEAD stayed bd14661 and6644 changed neither file. This is an ordinary Git conflict refusal, not an automatic review rejection.

Published7e2c4e6dd gives decoded-texture caches a new index pointer at header+24 and changes diagnostic state layout. The old producers created neither structure; `d3g_tc` returns a restored existing cache without migration, while the new lookup requires the index. Published560dd0a73 adds the attachment reverse index at DX_PROCESS_STATE+44, while restored old parent metadata lacks that index. Added/removed globals and functions also defeat the existing non-code/layout identity proof. This static source diagnosis does not claim an executed new-source regression.

The original-corpus qualification gate therefore fails. Genuinely fresh producers and new full source/functional/quiet qualification are required; old snapshots cannot be promoted or repaired by META edits. The two original Half-Life full recorders each took about5h15 before strict/live/native and quiet checks. The pending production window's fixed23:59 UTC end is not extended. The candidate closes without adoption, and its historical gain is not a current-origin result.

Both stopped metadata queues were identity-checked, had zero children, and were cancelled with actual PID absence. Already admitted UT boundary work had closed normally. No peer, guest or native keeper was signalled. The obsolete next-source factory is disabled before generation. No current5/current6/current7 benchmark box was created. Exact source patch, final regression and the removed own earlier untracked test draft remain recoverable in the run; no source/test change is committed. Coordinator6892 completed recoverable set-aside and safe-boundary source sync at12:55:18 UTC. Its nine original files, seven HEAD/remote blobs and patches are retained under `scratch/runs/coordinator-main-sync-20261216T6892/`; `sync-review.json` records the authorized seven-path source replacement. Both rejected6456 fixtures remain in place. No rejected prototype is reapplied or committed. Preservation audits distinguish that authorized sync from this worker's four-file documentation publication.

## Exact unadopted source change

Only the fixed eleven-word FNV loop in `$d3g_texture` changes. Eleven ordered loads perform the same modulo32 FNV operations. The existing preceding `i32.store offset=40` proves `E+44 <= memory size <= 2^32`; memory cannot shrink. Consequently every new memarg address equals its old wrapping address on every reachable hash path. Earlier fault paths are byte-identical. Private `j` still ends at11.

No cache, epoch, call, store, global or local is added. Descriptor reconstruction, true descriptor/alias checks, format/surface lookups, pixel-page generation sums, COM retargets, malformed chains, palettes/indexed alpha, topology/restore, render-target materialization and shared-writer handling remain unchanged. No API writer bracket is assumed to observe unannounced host stores. The source proof accepts arbitrary successive live/shared read values, without assuming stable memory between reads.

Rejected6456 remains rejected ordinary WIP. Its five source files and two tests retain their original SHA pins; coordinator6892 separately preserves exact raw bytes before recoverable set-aside for source sync. `test/test-d3dim-gps-mip.js` remains unchanged, including the warmed-chain level2 dimensions mutation through `DataView` at `DX_OBJECTS+12`; original and candidate both pass it. The physical production WAT was never edited by6644. Sam's GL scopes and all foreign WIP are excluded from the pinned source overlays.6644 leaves their physical bytes untouched; subsequent coordinator set-aside is separately recorded.

The executable regression checks4,119 random, unaligned, boundary, fault and live-host-write cases against independent FNV. Old RED and new GREEN have the same semantic SHA:

`7abeafc6b4f4c13aa03c3510fb288ec9183bc8e7cb3a53ce388e510ff3a6b5f5`

Only the final cost assertion differs: eleven source termination tests versus zero. Read/branch taps are absent from every measured game module. The old native compiler already partially unrolls the source loop; eleven source tests do not mean eleven native branches.

A separate test executes the actual hash source with actual Worker `DataView` writes to shared Wasm memory at every read. C/V each pass88 coordinated unannounced writes over eight bases, matching independent FNV, ordered reads and all shared-memory bytes. Both Workers naturally exit0 and join. Its semantic SHA is `f5fc02ecbd300d6af8e951036b2f1510a43c95db6532eafa67af6ca2ad9094f7`. This proves the exercised shared-writer cases and source algebra, not unsynchronized race-timing equivalence.

Before lever selection, the full original UT600..1200 software profile attributed0.2777567% across all three `d3g_texture` contexts. A later original null-renderer profile attributed1.9671090%. These are whole-function attribution, not hash-only cost or candidate gains. The earlier exact slot hint was noise; rejected generation-only memo6456 is not retried.

## Historical current6 source and author checks

Current6 is pinned to published Git `bd14661c07223493588aff45a5fb5a794cf2144b`. Two actual compile processes consume162 individually SHA-pinned Git inputs. Non-code sections and function locals match the original corpus module; published changes from current4 are functions1093/1094/8392. C/V changes only9564, and N adds one entry NOP. The qualification/assembly source gates permit only explicit Markdown-only lineage, with rename detection disabled. Original endpoints keep their source identities.

| Current6 snapshot arm | SHA-256 |
|---|---|
|C|ed26737f6c2db5ec897ba616e4f845782803d26e1625bc601a172b151ec9f4df|
|V|0b30fab32780fd4ea9d1c09c48d0bafde05a316f49027f5756886685ca525043|
|N|6e272e5138b7aa48533f095dd209db3493f20daddf840a263b4ac588f4d88d99|

Stage7 closes normally11:14:18.138..11:15:49.370 on December16: unchanged mip/keyed/palette tests, actual shared-writer joins,4,119-case same-semantic RED/GREEN, unit discovery and V8/SpiderMonkey captures pass. The non-code SHA is931fa7e905d5e57bad6475f0e9f48d704dbcdda487b47d7a2a6fae2e04d9e5ce.

The required Node24.18.1 `flock /tmp/wine-build.lock bash tools/build.sh` closes normally11:17:48.613..11:19:57.637, BOTH EOF/no leaks. Its normal SHA `ac797b06108b9d70d20c18612a653f52b110a39b58938aa35a5d134abd37595b` and compatibility SHA `96ea24d4ad795e3383fb5632183e64a8e00f19d37aa1366cd5f0257184e8dee1` equal the qualified V modules. Fresh callers close normally11:20:23.350..11:23:12.214: all31 checks and31 actual Git-source child audits pass. These include source-compiling caller pairs, public COM invocations and GPU/discovery checks. The public COM test defaults to shared normal/compat build files, so its control-labelled invocation actually repeats V (the logged module SHAs prove this). The receipts remain unchanged; `caller-current6-shared-build-scope-correction.json` records that limitation. The next fresh caller phase must pin both normal and compat module bytes per arm and assert the actual stdout module SHAs, in addition to the Git-source audits. Any future tracked regression must use the qualified `hash-offset-test.js` bytes, not its earlier physical draft.

Actual current6 shell target9564 code generation is19200→20800B TurboFan (V815.7.57) and3135→3144B Ion (JavaScript-C158.0). Compare-to-eleven sites change4→0 in V8 and3→0 in SpiderMonkey; FNV multiply sites4→11. Code size is not a performance result. Actual matching Node-process code/tier remains separately required in every fresh quiet cohort.

## Original gameplay and current-source gates

All six original corpora have complete authentic full-window grammar/work audits. All six current4 live C/V/N comparisons pass. Current5 UT D3D strict/native/full live and UT GL strict/native boundaries pass at their actual older source. All six current6 original plan audits pass. UT D3D strict closes11:40:26.580..11:42:22.223 and its original native boundary closes11:44:54.157..11:44:56.370, preserving976930 FP events per arm and original full work. Its live comparison and the other five strict/native/live groups are unearned at current6; no current6 quiet measurements exist. No historical receipt is relabeled.

| Fixed original route | Batches | Runs | Guest blocks | Actual presents | Original-matched PNG md5 |
|---|---:|---:|---:|---:|---|
|UT D3D|600..1200|5650|485513056|1052|b53875ece1ded5a866bd2a21eb04cca0|
|UT GL|600..1200|5645|484208516|1085|ea68bb3a9d6de41a91abac625b7f202f|
|Deus Ex D3D|1600..1990|2684|238922993|575|daf3ecb8dfe612b8e6bde9ff1791e7cd|
|Deus Ex GL null|1600..1990|2612|315606097|671 native;0 image callbacks|f9ff6774db3acadce38df9d363e59388|
|Half-Life D3D software|140000..212000|288000|288002442|111|f9ff6774db3acadce38df9d363e59388|
|Half-Life GL software|140000..212000|288000|288000000|112|11082021ff64204e7f9c8a97709ab3bb|

Completed live comparisons check full guest memory, mutable globals/raw FP, meaningful host state, PNG md5, GPS/API/counter/block work and crossing counts. All twelve actual native Workers per route exit/join; maintained explicit terminate exits code1 may be expected while parents exit0. Host comparisons retain all non-META snapshot chunks. The maintained importer proves complete bidirectional shared-heap PID/session/incarnation identity correspondence; all backing bytes and unknown fields remain significant. This is not a loose identity mask. Raw FP checks reject NaNs and retain IEEE words; they do not establish an independent Infinity rejection.

UT GL live software census records51119 imports, versus51074 in its original null WARP. All45 extra calls are existing `process_ctl -> host.handle_information` JavaScript-to-JavaScript delegation: the census counts the delegated host call, while the recorder skips `inHost` delegation because it is not another Wasm crossing. All genuine per-name imports otherwise agree. Software rendering also makes native export calls absent from the explicitly null-executor corpus. Complete C/V/N live tables are compared within their original live scope, and complete C/V/N WARP tables against the original WARP scope. Neither raw total is changed, normalized, decremented or masked (`ut-gl-count-scope-distinction.json`).

UT shows a rendered death-camera scoreboard/respawn prompt. Deus Ex D3D shows UNATCO Training, the Unlocked prompt and Jaime Reyes. Both Half-Life GL images show a textured lit industrial corridor, stairs, debris, flashlight and health100HUD. **Deus Ex software GL remains an unqualified virtual-memory OOM**, with the original negative image/state retained; the established GLnull control is paired with healthy D3D Training. **Half-Life D3D remains black640×480**, with positive original draw/present/work and the healthy GL world explicitly paired. Neither black null images nor positive counters establish healthy software rendering.

Strict comparisons require original END/FULL/GHASH, full512MiB memory/all mutable globals, authentic WASNAP START/native END endpoints and raw IEEE FP at every original crossing. Pre-observer final MARK is separate and never substitutes for native END. Each counter's original end must be at least its start, and the unmasked difference must equal original work; no counter reset or normalization is used. Current5 UT preserves976930FP events per arm across four instances/all99FP globals with SHA `57f21956d6f045632427c27c8b2cb527dceddf22abcad262ad224dafe0d5c04e`,0NaNs, original FULL[3328858147,911070678] and GHASH[253598787,834846396]. Its complete live control row equals the retained original current4 row.

Both Half-Life producers use the full140000..212000 window and unchanged batch1000/input. The window was set to72000 batches before any producer to meet100 authentic presents. The first D3D recording truncates at142622 on its unchanged1140s limit and stays negative. Fresh D3D capture22:32:13.644..03:47:36.158 and GL capture03:54:39.429..09:09:47.416 close normally with native212000 ENDs, BOTH EOF/no leaks, all audited PIDs absent and nine actual Worker exits/joins each. Original D3D FULL[3988405540,1654492459]/GHASH[3815466216,3660315751], GL FULL[2741230500,716112779]/GHASH[2901295086,3574360339] and72001MARKs each pass. No stale endpoint, snapshot fingerprint/META or work window is repaired.

## Historical quiet evidence and remaining measurement

The qualified early current4 box `bx_qfzk89ub` uses predictable Node24.22.1 / V813.6.233.17-node.58, AMD EPYC/four cores. Three interleaved C/V/N rotations per route retain actual PID/start/boot identity, perf target identity, five-byte FIFO ACK61636b0a00, enabled=running counters, compilation tiers and complete original work/state receipts. Strict original-state/raw-FP checks precede PMU collection.

| Historical route | C median instructions:u | V median | N median | Result |
|---|---:|---:|---:|---|
|UT D3D|286117794302|285884031462|286099593567|Gain0.0817016084%; null−0.0063612734%; noise0.0084623877%; V below C/N every rotation|
|Deus Ex D3D|149565516071|149560533230|149560587029|Nominal0.0033315440% below0.0117242158% noise: neutral|

Neither historical route regresses by1%. **These measurements do not qualify current6.** Actual matching historical Node target9564 TurboFan is9600→9536B with the same192B stack; Liftoff5184→5312B. The actual full-window diagnostic profile has585 `d3g_texture` self samples/30335 total, attribution only; its obsolete450-batch planning label does not change the actual600-batch receipt.

All four historical owned boxes have complete SHA backcopy before verified archive and actual independent finite sibling-watchdog/keeper joins. None is claimed deleted:

| Box | Verified archive UTC, December15 | Stop receipt | Expiry UTC | Qualification |
|---|---|---|---|---|
|bx_ure5a5n5|11:59:51.664|stop_12cb1701ced0995a|13:48:29.642|Historical320 UT; measured-process tier record missing|
|bx_rsutpmfh|13:52:51.219|stop_b9873729712e800f|15:43:40.368|Pre-Wasm environment failure;0 accepted samples|
|bx_vvwh8y6p|14:03:30.153|stop_1a481fa6e41cea5b|15:49:08.060|Collector parser failure; no accepted cohort|
|bx_qfzk89ub|14:27:58.274|stop_a1c7940f85181b4d|16:00:58.128 lease /16:00:57.709 server|Qualified early two-game cohort only|

No current5/current6/current7 box was allocated. The obsolete queues and factory are closed/disabled. Future work must earn all six fresh source/functionality groups before allocation. The retained four-cohort plan contains UT D3D/GL, Deus Ex D3D/GL and one Half-Life route each. They require the same unchanged full work, source/module SHA, original state/images/counters and three interleaved C/V/N rotations. Primary UT gain must exceed the maximum absolute null shift and within-arm spread and beat both C/N every rotation; every route's median V must be at most1.01×C. No wall/shared-ops CPU or browser/ARM FPS substitutes for instructions:u. V8/SpiderMonkey native codegen and actual measured Node tier/code remain required. Fleet cap2, server TTL6900s, independent finite custody, SHA backcopy before verified archive and actual watchdog/keeper joins remain mandatory.

## Evidence, recovery and remaining publication

Evidence root: `scratch/runs/d3d-tex-20261215T6644/`. Local compiler/guest/snapshot/full-state phases acquire ALL3, use Node24 and finite native supervision, and preserve RAM>=2500MiB/disk>1.5GB with phase reserves. Guards sample250ms; no assertion covers unsampled intervals. Resource shortages do not relax semantic gates.

The observation-only fast FP helper caches immutable native export handles/layout and per-depth buffers, never values. Source-VM mixed IEEE/live-write/reentry/exception/getter-fault/NaN controls match the original ordered hash inputs. An actual complete original UT replay passes old and fast observers with identical976930events, allFP bits/digest, full original END/FULL/GHASH/state/work. Local and remote helpers differ only in their require path. This qualifies the observer, not candidate CPU performance; no PMU run uses the FP preload.

Raw negatives remain retained: menu/OOM producers, malformed ledger/decoder preparation, resource/deadline captures, source/provenance fixtures, evidence helper mistakes, quiet environment/tier parsing and verified unadmitted cancellations. Current5 custody-controls-v1 compared a correctly pinned stdout SHA to its enclosing JSON; separate v2 controls pin both unchanged originals and rerun all four actual custody/environment/parser groups successfully. A126ms read-only join scope closes0 with actual Worker joins but0RAM samples; its metadata sequence fails closed. A fresh scope repeats the exact checks to a separate output after prospective synchronous initial RAM sampling is added alongside250ms sampling. No previous proof/negative is rewritten or promoted.

Closed artifacts use exact gzip/zstd recovery with complete decoder EOF/CRC/length/SHA and fsynced manifests before unlink. Full original WASNAP containers, including META, remain byte-recoverable. Original native END cache wrappers restore and SHA-verify the unchanged original before the unmodified endpoint consumer, retire only after actual normal consumer closure, and preserve failure outputs. Historical full native images regenerate both every raw native-code byte and each original gzip byte exactly. Restore required bases and raw inputs in manifest order before historical recipes. Payload savings are not claimed as physical disk savings.

Reusable per-game recipe directories are `docs/perf/recipes/{ut348_demo,deus_ex_demo,halflife_uplink}/d3d-tex-6644/`. Their READMEs retain original producer commands/input/private route overrides, original module/corpus identities, recovery-manifest locations and explicit black/OOM limits. No final recipe/recovery JSON or canonical current-source suite is published by this task. Missing game media must be reacquired; missing retained inputs require exact recovery or genuinely fresh finite producers, never META edits or relabeling.

Only these findings and three recovery READMEs are eligible for this negative documentation publication after shared source sync. Future runtime adoption requires a new current-Git producer/qualification plan, all six original full-state/work gates, actual quiet C/V/N repeats above null/noise with no game >1% slower, canonical recipe validation, the corrected caller-module bindings, and an actual owned-diff/foreign-byte audit. The validation optimization is unadopted and partial mip/region upload remains OPEN.
