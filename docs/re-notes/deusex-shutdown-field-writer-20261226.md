# Deus Ex ordinary Quit: cleanup and field writer, 2026-12-26

The missing same-object cleanup/field-write provenance was **not obtained**. The bounded observer is published and tested, but the one fresh original captured two XFlagBase cleanup lifetimes and no own Destroy/property-write path for the flag at the failed lookup. No emulator defect or correction is established. Ordinary Quit remained incomplete: actual awaited `client.finish` failed on `retained alias capability: wasm`.

This is original Windows 98 emulator compatibility tracing. Ordinary emulated guest input and original Core/Extension analysis do not capture real-user input or investigate security protections. Ignored evidence: `scratch/runs/P1-P2-deusex-shutdown-field-writer-20261226/`.

## Original provenance and published observation

The [predecessor](deusex-producer-arm-enter-20261226.md) captured fifteen records forming five consistent constructor/AddFlag sequences; none belonged to its actual shutdown flag. Historical object addresses are not new-run identities. This task did not repeat that Training-only producer window.

Authenticated original media:

| Module | Bytes | SHA-256 |
| --- | ---: | --- |
| Extension | 675840 | `0a0185105e75210455054304a62370da480fe4d21e78f4fc46fd8eedcaaceac1` |
| Core | 790528 | `2de35e0b4cf498e3587c76c0d0d332e5c29e1915986a79fa1521d8124a4c6167` |

Original preferred-image instructions narrowed the observation before implementation. XFlag Destroy `10023850` and XFlagBase Destroy `100239d0` call Core UObject::Destroy before native removal. Core's call at `1014fd1d` reaches ExitProperties `10152500`, returning at `1014fd22`. ExitProperties computes the actual descriptor `+48` offset plus object EDI, calls the descriptor vtable `+94` target at `10152542`, and returns at `10152548`.

The supported original write boundaries are UArrayProperty `10168dd0` / zero block `10168e1d`, and UStrProperty `10167dc0` → original FString destructor `10107590`, its initial-zero completion `101075c2`, final-zero block `1010760d`, and ordinary string return `10167dd8`. The observation requires actual descriptor, destination, executed target and stack checks. Unknown virtual targets can retain a scalar difference but cannot supply writer evidence.

Published commit `1cb178998a138d74a5e1c4793906be5e92f0abfd` adds default-off `arm-cleanup` through the existing single-use owning `observeDeusExFlagOrigin` command and existing trace/queue boundary. It binds naturally executing Destroy entries using current object index/vtable/class/name, actual stack and return; validates current Extension/Core module rows, sizes, preferred bases, generations and fixed original signatures; and records supported property calls/returns and store blocks. Actual Remove arguments and post-FindFlag results remain explicit, with FindFlag return **unpaired**.

Bounds remain 32 cleanup lifetimes, 256 records and 60000 ms. Existing callback reservation, frame, root-send, endpoint, snapshot refusal, queued disarm and retirement invalidation fences remain. No guest calls/state/hash edits, destruction bypass, clock changes, CPU/CRC repair, force-retirement credit or broad tracing framework was added. Nested/unreturned cleanup, unsupported targets, identity changes, expiry and caps are explicit limitations. Owning-CPU stack/object checks do not exclude other-CPU writes, allocation ABA or intervening writers, and are not immutable call/lifetime tokens or complete last-writer history.

Qualification: 28 new cleanup controls, 23 existing producer controls, reservation controls, 25 retirement controls, snapshot refusal allowlist, feature review chain and unit discovery passed. The new maintained test is `test/test-deusex-flag-cleanup.js`. Final normal locked FULL passed, followed by own-path commit and immediate strict pull/push. No emulator correction was committed.

## Caller preparation and closed pre-admission attempt

The caller's reviewed Exit Yes operation performs owning arm → durable complete raw receipt → immediate balanced ordinary Enter, without a model/screenshot round trip inside that boundary. Nine handler/dispatch/persistence controls and twelve current Core/Extension binding controls passed. Current loader rows and actual served media, not old object addresses, bind the modules.

The first distinct ROOT handoff was accepted after AoEI actual closure/author stop and the owner catalog publication. `prepared-v1` then closed **before admission**: its inherited adapter accepted canonical guardians only through 505457 and rejected current authenticated 598146. Complete raw `final-admission.v8` was durably preserved before validation; it contains the actual passing current fleet sample. No lease, native process, client, probe, browser, HTTP endpoint, Boot or guest was allocated. Actual whole/launch/watchdog PIDs 753394/753401/753402 are independently absent; launch returned 1 and watchdog joined naturally with no signals. All seven leases were simultaneously reacquired/released; whole EOF/gzip/fsync, current published pins and foreign exact diff were verified. That namespace and its consumed proof remain immutable and permanently closed.

ROOT explicitly authorized fresh, unallocated `prepared-v2` with only exact canonical identities 598146/start207108890 and 701191/start207616343 added to the run-local adapter. Twenty actual changed validate/preparedCall controls passed: retained current raw admission, next identity, wrong/unknown identities, resource/model boundaries and zero launch callbacks on source/refusal/persistence failures. Canonical registry and actual guardian script hashes match. Sixty-six helpers remain byte equal to v1; the adapter and one new test are the only changed/new scripts. All 68 scripts and 134 expressions parse. Unchanged focused and whole/TTY controls were reused by source equality; no native fixture campaign was repeated. Earlier offline exclusive-output refusals and corrected offline analysis/qualification mistakes are retained separately; they are not runtime or guest failures.

**Display limitation:** the published readiness helper and copied desktop entry were staged, pinned and tested, but the inherited `native-owner.cjs` queue arguments actually launched `browser.cjs` directly. The prepared desktop entry was not invoked. No actual private-Xvfb/readiness/Openbox own-join claim is available, and exact inherited display identity was not recorded. Earlier preparation wording overstated execution coverage. The recorded actual queue, source and guest evidence are preserved; the consumed original was not repeated to repair this caller gap.

## One fresh original and actual trace

A distinct current ROOT v2 handoff authorized the sole task model. Runtime source was published HEAD `6e0f16b557949c2310872ce3d913e0174b6a2f9f`, with all seven physical leases held before source/module/media/HTTP preparation. The retained clean module SHA-256 was `bbcd84bf64beb8938bb338f92c37cae93d3d3dea3dca1046f6166e2ea301fa9e`, 2996828 bytes, with 167 compiler and 8 frontend inputs equal to current Git. Foreign WIP was excluded from the served source/module authority.

Whole tool 60044 used actual realTTY client 766967/start207914049. Its fresh nonce `c64a0bd8aeac65fbec38110942cb8784f975ab37d6b2b8fa` was durably accepted before Boot. The visible maintained picker, ordinary Training selection, rendered hall/HUD, W movement toward the door, pause menu, Exit and selected Yes confirmation were personally reviewed. Movement audio analyzer peak was `0.0848388671875`, RMS `0.04416337564313387`; these establish graph activity, not independently heard playback. Automatic getters were stopped/drained before the one pre-arm owning diagnostic and named cleanup arm/Enter.

Current owning/module/loader/served-file receipts bound Extension `11a00000` and Core `10bca000`, generation 1, rows 9 and 1. These bases happen to equal historical values but were derived afresh. Three complete raw trace receipts preserve arm/status/close. The final snapshot has 11 records, two **base** lifetimes, `failed:false`, `closed:true`, reason `natural-find-failure`, `pendingStop:false`; it did not hit a cap or deadline.

The fresh observed identities below come only from this run's raw records and authenticated original exports:

| Current object | Index / name | Vtable / class | Observed boundary |
| --- | --- | --- | --- |
| XFlagBase `19c4a140` | 33462 / 76914 | `11a5c204` / `11a9db38` | Destroy entry, its ExitProperties entry, Core return and native return block |
| XFlagBase `19c49b00` | 33827 / 77279 | `11a5c204` / `11a9db38` | Destroy entry, its ExitProperties entry and Core return, then native removals |
| XFlagBool `1a236400` | 33831 / 77429 | `11a5bf80` / `11a9cc28` | Remove entry hash `08a05a62`, owner `19c49b00`; unpaired FindFlag result EAX=1 |
| XFlagInt `1a2363b0` | 33832 / 77284 | `11a5c038` / `11a9d130` | Remove entry hash 0, owner `19c49b00`; unpaired FindFlag result EAX=0, hash 0 |

Both Remove entries have actual saved return `11a23a17`, corresponding to original `10023a17`, the ordinary XFlagBase Destroy bucket-removal loop after its call at `10023a12`. This authenticates the native cleanup caller and current arguments. It does **not** make either flag the base object's identity, nor create immutable FindFlag call pairing.

There are no captured natural XFlag Destroy lifetimes, property calls/destinations, DestroyValue entries or store-boundary records for the current failed XFlagInt. Its zero hash was already present at Remove entry and at the unpaired lookup return. The base object's ExitProperties entry is not same-object property cleanup evidence for that flag. Absence of samples does not prove a destructor or write never executed.

Required provenance still missing: the failed flag's authenticated birth/AddFlag epoch; its own natural Destroy/property descriptor and actual field destination; and the executed write/call boundary that set its `+2c` field, with the remaining owning-CPU/ABA/pairing limits explicit. Zero hash, adjacent addresses, scalar observations or missing samples cannot distinguish legitimate earlier guest cleanup from emulator error. No guest/CPU/API/hash repair is justified.

## Retirement and closure

Both complete raw retirement censuses were persisted before assertions: `complete-census-4.v8` at `02:53:59.866Z`, and `complete-census-5.v8` at `02:54:05.166Z`. Each contains all three input aliases, seven host aliases and sixteen host fields. Actual awaited `client.finish` submitted controller `ctl-52`, whose guarded handler saved its second census and final state before asserting. It failed on `retained alias capability: wasm`. Final state retained the running guest, unexited process (259) and memory; physical keys were released and queue pending was zero. This is not normal retirement or independent proof of an input-retirement defect.

Actual outer tool returned exit 1; whole launch returned 1, watchdog 0, native 1 with `leaked:false`, client 0. Actual whole child/watchdog joins and whole/controller/telemetry EOF/gzip finish/fsync were verified. Chrome's actual child join returned 0 with both pipe EOF, but its close request is UNKNOWN, SIGTERM was used, and `normal:false`. No normal Chrome/guest/whole retirement credit is claimed. No executed private-desktop helper receipt exists, as explained above.

Independent closure audit found all 247 recorded runtime PIDs absent, all seven leases simultaneously free/reacquired/released and the disk-backed temporary workspace removed. Post-close audit verified 68 frozen scripts, 7849 source entries, 138 actual source reads, 316 served HTTP identities, 110 disk-media pins plus the Git controls path, the clean module/compiler inputs, and unchanged exact binary diff of all 18 foreign tracked WIP files. The earlier board START label `media135` was inherited wording; actual final inventory is 110 media entries, with 111 registered paths including controls.

Both process scopes remain closed; the one original is consumed. There was no endpoint retry/rearm, private guest call, new worker, deployment, benchmark or box. Box ID/state/expiry/stop receipt are all null. Evidence includes exact Git/owned patches, relevant foreign binary diffs, raw receipts, selected named screenshots, recovery references and a verified artifact manifest; `result.json` is written last.
