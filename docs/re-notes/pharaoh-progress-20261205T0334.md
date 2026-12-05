# Pharaoh: first observed meat storage, then Hunting Lodge fire

Evidence: `scratch/runs/pharaoh-progress-20261205T0334/`.

Continued qualified **S48161** from `pharaoh-progress-20261205T0310/city.wasnap` with absolute Node `/home/user/.nvm/versions/node/v24.18.1/bin/node`, the predecessor's exact `restore/runtime.json:args`, retained `pharaoh-current-checkpoint-20261205T0047/current.wasm` (SHA-256 `1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`), and original overlay, save-vfs and `.sav` suffix paths. Original guest controls solely exercise Windows 98 emulator compatibility; no patches, cheats or production code changes.

The ONE new food-chain advance personally observed is **500 units of meat stored in the Hunting Lodge**, at **S54225**, August 3500 BC (`02-lodge-query.png`). Its query reports 6 employees (6 needed) and hunters stalking every herd they can find. This is actual stored production, beyond the earlier staffed Lodge and Granary. Granary construction, road access and 12/12 employees are not recounted as delivery.

**This storage advance was transient.** The Granary query at S54353 still shows **0 Game Meat**, 12/12 employees and a waiting cart (`03-granary-query.png`). Its ordinary special-orders panel says **Accept up to 3200** (`04-granary-orders.png`); no order was changed. After another 6,000 batches, the Granary remains empty at S60609 (`05-later-granary.png`). The later city view shows the Lodge burning (`06-final-lodge-stock.png`, whose filename does not imply a stock query). A separate right-click query explicitly identifies **Burning ruin — Hunting lodge** and says fire fighters could not reach it in time (`07-lodge-setback-query.png`, personally viewed).

No food delivery to the Granary or Bazaar, bazaar service, housing evolution, mission completion or lasting stock increase is claimed. The successful production observation is preserved, but the final city has lost the Lodge. Recovery should start from the retained predecessor S48161 to address fire coverage before that loss, rather than treating this later checkpoint as a superior city. The earlier poor employee-access warning was absent from the queried Granary panels here; this is not counted as another advance.

## Normal checkpoint and recovery

Saved normal **S60962**, `city.wasnap`, after the Lodge fire; save status `done:true`, no refusal. The action continued five batches to S60967 and captured `11-checkpoint-plus5.png`. A separate finite native-supervised actual normal restore is documented in `restore-proof.json`; it uses this run's `restore/runtime.json:args`, preserving all original fingerprint paths. This checkpoint preserves the setback, not the earlier 500-meat stock.

Demo Save game was already established disabled in this route; no authentic city save/reload is available or claimed. The original Citizen.sav remains an input profile. No WARP or CPU capture, code fix, worker, box or public deployment. Box ID/state/expiry/stop receipt are all null.

All qualified/open pins remain at their original paths; none were archived, removed or replaced. Source recovery is each runtime's Git commit plus `source.patch` and `runtime-new-files.patch`, with helpers in `owned-new-files.patch` and this document in `owned-doc.patch`. No media or source-tree archive. Only observed loaded CommonJS sources are attested.

Finite native supervision and finite blocking any-free-slot flock admission use one weighted slot for the exactly-512-MiB guest. Larger-than-512-MiB workloads require two. The whole-batch reservation is 1,055 MB above the 6 GB floor, with no obsolete larger reservation. The task has a 100 MB cap including a 4.5 MB finalization reserve; command guards and disk sampling bound writes. No polling admission loop, workers or boxes were used.

Verification passed: S60962 is **16,874,235 bytes**, SHA-256 `fd18f5ebdce3777fa374b53bbb165b230ddb49bfe197168250723946852c80df`. Production container reader verified hashes, 19 host parts/four instances and VFSv2. Actual normal restore starts S60962 and advances five to **S60967**; the full action/restore PNGs are byte-identical, SHA-256 `884944ab0d8894ea47830d0044966c8fabb3fb891653cb035c63547996a57d2d`. Restored full city personally viewed, matching EIP and physical input released. Strict memory/import-crossing equivalence was not measured.

Both guest/native exits are 0, stdout/stderr drained, `leaked:false`, and all tracked processes are absent. All **331 pins match**, and all **120 observed CommonJS sources** agree between action, restore and postflight. Native free-disk samples remained above 6 GB; sampling is not a continuous-floor proof. Evidence is below 30 MB of 100 MB. No failed/unknown runtime, failed restore retry or automatic-review rejection occurred. Docs-only change: no build needed. Ownership and resources are released before publishing `result.json` last.
