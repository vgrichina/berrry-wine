# MDK2 earned browser checkpoint attempt — 2026-12-25

**FAIL before gameplay. No earned checkpoint, WASNAP, restore, onward action, audio, ordinary guest Quit, unforced retirement, full final capability census or actual `client.finish` acceptance.** One fresh original was launched; no restore or additional original was launched. The earlier failed original documented in [the Web closure report](mdk2-web-closure-checkpoint-20261224.md) remains closed and was never contacted.

Evidence: `scratch/runs/P1-mdk2-earned-browser-checkpoint-20261225/`. Read `RECOVERY.md`, `result.json`, and `failure-closure-audit.json`. Evidence is ignored and is not included in Git. Guest inspection and ordinary controls here implement Win98 emulator compatibility; they do not capture real-user input.

## Published repairs

Commit `731fd6d964a49c8a481f8df7016019317d489155` fixes two defects demonstrated before the fresh original:

- Actual DLL loading sets `wine.running` before the scheduler is installed. Restore still rejected this valid beforeRun boundary. Restore now uses the owner's existing `loopInstalled` guard, matching the published boot-readiness fix. The real-owner RED is `restore-guard-RED.json`; focused tests cover DLL-ready acceptance and installed-loop, active-step, additional-instance and child-link rejection. The whole shell test now calls actual owner.restore after actual Host.loadDlls, rather than only naming a mock hook “restore.” Unarmed defaults remain covered.
- Actual Host._releaseGuestMemory released host memory but left `_browserSnapshotOwner` attached with real memory retained by its instance/context. `owner-release-RED.json` records both retained 65536-byte references. The owner now uses the existing `_importMemoryReleases` hook, clears its instances/context/registry/input state and restores only renderer bindings it still owns. Clock wrappers avoid retaining finishInit's context through a later binding. Cleanup during an active snapshot boundary is deferred until that boundary unwinds. The new actual-host release test covers these cases and idempotence; it is discovered in the unit tier.

`focused-green3/checks.json` records seven passing jobs: release, owner, whole shell snapshots, shell launch cleanup, shell failure, tier check and callback census. `physical-full/checks.json` records the normal physical locked `bash tools/build.sh` FULL pass. Two earlier focused attempts retained fixture failures (missing registered main instance, then missing child-link Map); the final stronger fixture supplies those ordinary boundaries and passes. Both passing sequences have finite native-supervise receipts and completed gzip/EOF/fsync joins. Strict explicit-path commit, pull and push completed before the affected original. No foreign WIP or dirty physical module was adopted.

## Published source and media admission

ROOT granted source/build/runtime at 00:59:37.628Z after LF2's actual whole handoff; `admission.json` independently verifies LF2's 150 recorded PIDs and prior closed scopes. The worker did only read-only source/media/VM/caller preparation before that grant.

The original used exact published Git `731fd6d964a49c8a481f8df7016019317d489155`. `original/compiler-equivalence.json` proves all 176 current compiler inputs equivalent to canonical module `99d5d191074b377976ec1ba769092697621a7c2cfb8ae51b4998af374495f804`; the physical build was excluded. The production transformed twin is 3040811 bytes, SHA-256 `a8f14fe2ac2324f24fa23ef0324af7451cd2f66726f7b0ec18fb5565dfe26f4d`, with 5175 observed globals.

`next-caller-inventory-proof.json` and `next-caller-offline-inventory.json` prove all 128 actual WINE_RUNTIME_SCRIPTS and their real HTTP bare/query JavaScript MIME/bytes, including `.cjs`, plus real snapshot dependency globals in a Web-only VM. No require/Buffer injection or fake constructors were used for this Web proof. `original/prior29-media-requalified.json` and the authentication receipts cover 27 original payloads plus the two retained configuration/manifest rows. The published closure includes 35 shared media rows.

`unchanged-init-reuse.json` retains the earlier actual initialized-browser proof and exact hashes of four unchanged initialization methods and 1505 unchanged Web files. This task's finishInit clock-binding changes were explicitly tested and published; they are not claimed unchanged. No redundant init-only browser ran.

## Sole original and failure

The sole original scope started at 01:04:46.956Z. `original/snapshot-launch.json` records the explicit armed and booted owner and actual Web globals. `original/responses/001.json` and `original/01-startup.png` retain the startup observation: the guest process was still running, with no established gameplay or audio sample. The selected screenshot is black; it is not tutorial evidence or a performance result.

The caller's import-only `--preflight` incorrectly constructed its telemetry writer at module top level before returning. That preflight left `original/passive-samples.jsonl.gz` present. The fresh browser constructed its real exclusive writer against the same path; the first passive sample encountered EEXIST and cancelled the scope. `original/passive-stream.json` records zero accepted rows, failed EOF/finish/fsync and the actual EEXIST. The incomplete gzip is retained, not counted as complete lossless telemetry.

The boot response had returned before cancellation was noticed by the worker. A following read-only menu request encountered the cancellation/closed guard; it produced no accepted response. After this failure became known, there were zero endpoint calls. The scope was never reopened. Frozen original caller bytes are unchanged. A separate `next-caller/browser.cjs` moves telemetry creation after the preflight return and requires an explicit, exclusively created preflight receipt outside the guest namespace. Actual entry controls cover successful isolated output, existing-output preservation, forbidden guest-namespace output, missing output and genuine telemetry-target EEXIST. The entry fixture compiles the complete candidate bytes using the old module filename only to resolve its unchanged local helper dependencies; its actual candidate hash is recorded. An initial telemetry-control expectation that append must reject before asynchronous open failure arrived was corrected to require eventual completed finish rejection; that failed expectation is retained. These file-only controls and the candidate are retained separately; they do not turn this failed original into a pass and were not applied to its frozen caller.

## Actual closure and limits

`failure-closure-audit.json` independently verifies 100 recorded owned PIDs absent, all process groups absent, three native receipts without leaks or poll errors, actual detached/client joins, controller EOF/gzip-finish/fsync, six whole-decodable gzips, all five leases free and disk-backed task TMP removed. The independent watchdog ended naturally with no signals. The seventh gzip is the explicitly incomplete preflight telemetry file. All 30 frozen original callers and 17 foreign files/binary diff remain unchanged.

Chrome cleanup required SIGTERM: `original/chrome-close.json` has normal=false, despite terminal code 0. The queue report has pass=false and quitAcknowledged=false; actual client.finish was not sent. The last accepted scalar guest state is preserved in response 001, with process.exited=false and exitCode=259. There is no actual final guest Quit scalar state; no null-link, retirement, census or finish success is inferred from host cleanup.

Resource guards did not trigger: minimum free disk 6648950784 bytes, minimum available RAM 3817046016 bytes, maximum supervised RSS 2474835968 bytes and maximum combined evidence/TMP allocation 14958592 bytes. Combined Chrome/TMP quota, identity, lease, cancellation, finite deadline and EOF guards remained enabled. No WARP recorder, full performance attempt, external/generated audio, guest/asset patch, private Lua, cheat, Wine, Python, deployment, benchmark box or new custody framework was used. External box ID/state/expiry/stop receipt are all null.

The gameplay checkpoint and fresh restore remain open. A future attempt requires fresh owner authorization; this task's one-original allowance is exhausted.
