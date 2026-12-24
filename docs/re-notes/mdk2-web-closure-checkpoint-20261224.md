# MDK2 Web closure and checkpoint attempt — 2026-12-24

The complete published Web dependency closure and opt-in initialization worked. The sole gameplay original failed at the published snapshot owner's boot boundary before gameplay. No tutorial checkpoint was earned and no restore ran. The demonstrated boot readiness defect was fixed and published as `fe320b9773e1c032c970d9af5afb63c5546cbc61`; actual gameplay qualification remains open.

This work implements Windows 98 emulator compatibility for the original MDK2 demo. It does not capture real-user input. Evidence is retained in `scratch/runs/P1-mdk2-web-closure-checkpoint-20261224/` (below, `RUN`). No guest/asset patch, private Lua, cheat, Wine, external audio, deployment or benchmark box was used.

## Published configuration and Web closure

The original used the published feature1619 owner, launch bridge `7747ef64d4d862815939193a7a782a47818af5fe` and completed MIME repair `95f5673460fb11ecafab2891b1aa9a1d4e405914`. Its pinned source base was `8dcf7bffb2c8d5cf414ab2e91970ef8f01696e2e`; admission against `1eac4adf181efbac78f4b8f31a34bfc1d1d1818e` confirmed the relevant published source entries unchanged. Foreign maintained WIP was excluded from runtime pins.

The predecessor's lib-only inventory had omitted four actual `WINE_RUNTIME_SCRIPTS` entries: `tools/wasm-replay/wasm-sigs.js`, `log-format.js`, `gexport.js` and `observe-globals.cjs`. This task derived the complete actual 128-script inventory from the published shell. Real pinned HTTP requests, including `.js`, `.cjs` and `?v=dev`, returned JavaScript MIME and exact pinned bytes. The browser served all 128 required scripts without a required-script 404 in both actual scopes. Web-only evaluation proved the real globals and loading order, including `SnapshotGexport`, `SnapshotObserveGlobals`, `SnapshotWasmState` and `BrowserSnapshotOwner`. Neither `require` nor `Buffer` was injected; constructors and missing globals were not substituted.

`RUN/next-caller-offline-inventory.json`, `next-caller-inventory-proof.json` and `audit.json` retain the inventory, hashes, HTTP and source-read checks. Existing menu, gameplay, retirement, entry, unit and finish/archive controls were reused; no new matrix or runtime custody framework was introduced.

The canonical module SHA-256 was `99d5d191074b377976ec1ba769092697621a7c2cfb8ae51b4998af374495f804`. `original/compiler-equivalence.json` verifies all 176 compiler inputs, including 165 WAT files, against published source. The transformed snapshot twin SHA-256 was `a8f14fe2ac2324f24fa23ef0324af7451cd2f66726f7b0ec18fb5565dfe26f4d` (3,040,811 bytes; 5,175 mutable globals). Original authenticated media and the permanent published-tutorial recovery recipe were reused, with 29 authenticated payload/configuration rows. No media or source-tree copy was archived here.

## One bounded init-only browser

The exact final pinned configuration was initialized once without loading an MDK executable or its media. Defaults were unarmed. Explicit opt-in armed the real snapshot owner, transformed the module, registered main instance tid 0 with 5,175 globals and allocated 536,870,912 bytes. `require` and `Buffer` remained undefined. No guest loop or owner boot was claimed.

`init/init-only-proof.json` records actual host release: memory released, main worker absent, runtime retired, forced=false. Chrome acknowledged normal close and exited without signals. The custom init-only completion action received its archived control acknowledgement; however, the generic queue required the ordinary Quit protocol and reported EOF/UNKNOWN. This is a queue completion failure, not a passed `client.finish` or game Quit. Two completed control exchanges were archived. The scope was permanently closed and never retried.

## Sole original and demonstrated failure

After actual init scope cleanup, one fresh original loaded the complete Web closure and reached DLL initialization. The actual published owner then threw `browser snapshot boot must precede run` from `BrowserSnapshotOwner.boot`, before the caller's `beforeRun` hook and gameplay. `host.js:loadDlls` had set `wine.running=true` to indicate DLL readiness, while the scheduler had not yet been installed. The owner's `wine.running` guard conflated those states.

`original/detected-original-failure.json`, `browser-events.jsonl` and `closed-scope.json` preserve the failure. Cancellation closed this process scope; there were zero post-failure endpoint requests and no second original. Chrome cleanup required SIGTERM after its close request remained UNKNOWN. This cleanup is not ordinary game Quit, guest ExitProcess, unforced gameplay retirement or `client.finish`.

No target, grenade, second platform, input/audio gameplay observation, WASNAP file or fresh restore was obtained. Complete memory/globals/host/main-child/ownership restoration and onward consequences are therefore untested. There was no snapshot refusal to classify and no diagnostic observer was retained through a save. The original failed before its final compiled-module receipt was exported; the init receipt and pinned compiler-input proof do not manufacture that missing original receipt.

## Minimal same-author fix and validation

Published commit `fe320b977` changes only `lib/snapshot/browser-owner.js` and its two focused test files. The owner tracks actual scheduler installation at `wrapStep`; boot rejects an installed loop rather than DLL-ready `wine.running`. It leaves the host readiness field and default lifecycle behavior intact.

The whole-shell regression uses production `WineAssembly.loadDlls` and the real snapshot owner. It fails on the previous owner with the same demonstrated boot error, then passes with the fix. Coverage includes DLL-ready boot, late boot rejection, run-before-boot refusal, unarmed defaults, awaited restore ordering, startup failure and cleanup. Both tracked regression files are discovered in the unit tier. Callback ownership census remained unchanged.

Six focused jobs passed. The normal physical locked FULL command, `flock /tmp/wine-heavy-runtime.lock flock /tmp/wine-build.lock bash tools/build.sh`, passed under its 420-second bound. Evidence is in `focused/`, `red/` and `physical-full/`; the RED failure is intentional. Strict explicit-path commit, pull and push succeeded (`code-publication.json`). The fixed owner was not followed by another gameplay original because the authorized original had already failed and closed.

## Closure and remaining work

Before handoff, all 43 init and 49 original recorded PIDs, plus all eight native test scopes, were absent. Both runtime groups had joined, stdout/stderr archives reached EOF, gzip finish and fsync, and whole archives decoded. Both private temporary workspaces were removed. All five runtime/build/emulator leases were free at handoff. Seventeen foreign maintained patches remained byte-identical. The finite board watcher subsequently joined with its expected timeout exit 124. ROOT guardians were left untouched.

Resource guards stayed armed through actual joins: runtime minimum free disk was 6,790,041,600 bytes and minimum available RAM 3,660,656,640 bytes, above the 6 GB / 2.5 GB admission floors. No resource guard fired. No benchmark box was created: box ID, state, expiry and stop receipt are null.

WARP/perf entry remains blocked by the absent earned browser checkpoint/continuation and lack of an actual supported affordable main/Worker browser WARP recorder in this route. Snapshot opt-in is not a recorder. No perf run or default simulation FPS is claimed; an armed or paused presentation rate cannot establish default gameplay FPS.

A future authorized original must use the published readiness fix, earn the tutorial checkpoint through ordinary controls, save through the supported owner/container path, then close and restore in a fresh session before claiming gameplay, audio/input, ordinary Quit, guest ExitProcess or actual finish. This task does not authorize reopening either failed endpoint. `RUN/RECOVERY.md` and `result.json` are the final recovery and outcome records.
