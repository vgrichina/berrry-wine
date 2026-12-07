# Caesar III: fixed runtime, working Well and earned saves

Run: `caesar3-fixed-runtime-water-service-and-save-20261207T0620`. This work is Windows 98 emulator compatibility engineering using original-game inspection and ordinary guest input. No game-memory writes, forced calls, Wine or source repair were used.

Fresh registered `caesar3_demo` boot reached an inhabited city. At batch 4490 the city had population 10 and two small tents. After buying a valid Well, the original Well information panel at 5651 explained that citizens without fountains can draw from wells. At 6011 the city had population 14; the selected **Large tent had seven occupants** and its next evolution requirement was a local market. Treasury fell from 1980 to 1975 when the Well was bought. Selected original screenshots 05–08 preserve these observations; no December 5 milestone is counted as new progress.

Read-only comparison of this run's two earned snapshots independently confirms the service effect. Housing records 1 and 2 changed Well-water byte +0x37 from 0 to 1, type 10 to 11 and model 0 to 1. Fountain byte remained 0. A live type-92 Well appears as record 3. The exact module facts supplied region/global mapping; the maintained snapshot reader verified container hashes. Occupancy is established by the original UI, not inferred from a housing discriminator. There is no before-Well house-information screenshot, so disappearance of a particular earlier UI sentence is not claimed. See `offline-final-v2/buildings.json` and the existing water-service predicate static note for field semantics.

## Earned checkpoints

| File under run/native-v3 | Batch | Bytes | SHA-256 |
|---|---:|---:|---|
| original-first-milestone.wasnap | 4491 | 10600200 | a927145fa564f4a0ddbae3c2b72d253ac7df70755ebdbc45ad78210611dc24b4 |
| original-best.wasnap | 6012 | 11173227 | 5af0cbf65e3b2c5b96d8ed93acb004934640571790289309a5fd35ef2305e911 |

The first save followed the newly inhabited city, then play continued through operating water service. The best save retains the Large Tent information panel. Each save reached quiet state within one of the allowed 40 batches. Play continued five batches after the best save, then normal control quit at 6017. Integrity checks cover full 512 MiB memory, both instances' 4417 globals and all 19 host parts. No restore was attempted in this task. Future continuation must first prove exact full-memory/all-global/all-part equality before stepping; no ancestor replay or substitute host is authorized by this note.

## Fixed runtime and native qualification

The shared test/run.js was never edited. Actual successful runtime is `native-v3`: in-memory reconstruction from Git `8608516c04b0bc394c9ad661ff84eb1bd0bc41a3`, retained 0600 source/new-file patches, and the task-local v2 dependency-additions patch. It verifies 234 historical source records, 153 compiler inputs, a 205-source static closure and 2236 npm files. Node Workers receive and verify the same fixed source/dependency bytes in memory, avoiding a live shared-file dependency and preserving the existing desktop readiness timeout. All active-stage script hashes in before-native-seal.json remained unchanged through native fixtures and the sole original. Runtime receipts record actual loaded identities and worker transfers.

Module SHA-256 is `e16b50ee4e20e58d9c4d792d97ba0243bbd41f91aa4a7066925ca58266cff9e2`, retained at 0600/current.wasm, with matching watx-facts.json and staged source recipe. All 114 registered media files were verified before native/original; c3.exe SHA-256 is `d7c73f21d3837b1fc465a6035f4fea6ab5a7eddf62907c72c4dd076a5193d236`. Today's shared build is not asserted equivalent.

Before the original, actual native authored fixtures passed both decorated origin (4,24) and 1000x750 client presented at 800x600. Twelve sample coordinates span the parameter family x=8..790, y=32..590; each layout checks 28 down/up/key/right-menu edges at real Dequeue and Dispatch. The same serialized readiness/state query, PNG CRC/4 MiB limit, compact ACK/8192 limit, partial-JSON once-only reader and atomic temp/fsync/rename/directory-fsync review publication were exercised. Both fixtures saved, continued, saved later, continued and quit normally. All four fixture PNGs were reviewed. See native-v3/*-qualified.json and *-close.json.

The sole original used batch clock 200 ms, batch size 50000, frozen control, no compatibility patch, a finite 900-second single-slot queue and a detached owned controller. It used 6017 advances, 14 balanced click gestures plus one hover (15 choices conservatively), eight reviewed PNGs and two saves. No second original or old endpoint was contacted. Runtime was about 211 seconds; this is not a performance measurement.

## Preserved preparation failures and limitation

Historical 0600 launch failure remains unchanged: pre-game shared-runner identity mismatch, not an emulator defect. This task's first native preparation failed before PE loading because the retained recipe lacked untracked perf-production-runner.cjs. A new v2 directory retained that dependency as a patch; its native preparation then missed the unchanged desktop 3-second startup deadline while Workers repeated Git reconstruction. Both failed scopes closed completely. New v3 verified in-memory Worker transfer and a fresh actual desktop readiness test before native qualification; neither failed endpoint was reused.

An optional extra snapshot-container checker incorrectly assumed 64 KiB sparse pages instead of 4096 bytes. A shell then continued after its failure and prematurely published a gate claiming all four fixture containers were validated. That claim is preserved and explicitly withdrawn in gate-publication-error.json. Required actual native protocol, PNG, input and save/continue/quit qualification had already passed. The sole original was parked at batch 0 with zero commands; the maintained exact snapshot reader validated all four containers **after launch but before the first step**. No host/controller changes or original relaunch followed. Do not describe that optional container audit as pre-launch validation. Offline audit authoring failures (npm inventory scope/count and final checker expecting successful exit on intentionally failed scopes) are retained separately; new offline check directories corrected them, without guest retries.

## Closure and recovery

All three successful VMs quit normally with inputs up and queue zero. Both output pipes reached EOF, gzip finish and fsync. Detached driver and supervisor exited zero; every earlier failed scope also finished both pipes and released its slot. Offline closure audit covers the recorded process trees; post-audit check joins its own excluded auditor PID too. No foreign process was stopped. Home free remained above 9.7 GB. CPU and FPS are null; no WARP, profile, heavy capture, benchmark or Boat box was created.

Recovery is in run/RECOVERY.txt, native-v3/recipe.json, fixed script seal, source receipts and owned-new-files.patch.gz. These are offline recovery recipes, not permission to execute a closed controller. The unique per-app entry is scratch/perf-suite/caesar3_demo/fixed-runtime-water-service-and-save-20261207T0620.json. Only this note is committed; shared foreign WIP and protected producers remain untouched.
