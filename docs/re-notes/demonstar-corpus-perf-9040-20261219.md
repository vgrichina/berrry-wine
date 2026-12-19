# DemonStar 4.04 shareware: local corpus registration — 2026-12-19, 9040

Evidence: `scratch/runs/demonstar-corpus-perf-9040-20261219/`.

Implemented the local-only `demonstar_shareware` app, complete **17-file,
17,291,763-byte** default-installed directory manifest, an opaque recovery/check
helper and a discovered unit regression. The actual registered browser launch
reached **LEVEL01**, score **0000000→0000200** after balanced seven-second Control
input, then normal **Quit → shareware Exit → ExitProcess0**. Guest retirement and
memory release preceded host cleanup. Performance remains **UNREADY**, with one
maintained preparation and zero runnable measurement recipes.

[9024's accepted installation/score/Quit outcome](demonstar-owned-combat-9024-20261219.md)
remains valid. This work makes no prior-SIGTERM repair, survival-causality,
individual kill-count or audio-quality claim.

## Original media and normal installed closure

The retained original from [8880](demonstar-original-shareware-8880-20261219.md)
is 3,476,080 bytes, SHA-256
`ce1d60a633211c29bf248af5e487073102f7ee3df0cf9e06d3d7288752e26337`.
No network download occurred. An unchanged local recovery copy now lives at
`test/binaries/candidates/demonstar-shareware-404/demonshr.exe`, outside run
cleanup. Both copies and every installed game file remain gitignored.

The first fresh scope ran the genuine Inno installer, reviewed the licence's
no-RE clause and final page before acceptance, and kept its ordinary defaults:
`C:\Program Files\DemonStar_Shareware`. On the post-install README page, the
public host VFS supplied opaque bytes and SHA-256 hashes for all **17** files in
that directory. Each was copied once to the ignored `installed/program files/
demonstar_shareware/` tree. All 15 author payload members match 8880's complete
original manifest in size and SHA-256; the other two files are the genuine
installer's `unins000.dat` and `unins000.exe`. The tracked
`lib/demonstar-shareware-files.json` retains every exact observed normalized
installed path, size and digest, including both uninstall files. It contains no
registry/save/clock/trial seed or extracted substitute. The manifest covers the
complete installed game directory, not the installer's temporary files or
shell shortcut metadata; neither is needed by the registered normal executable.

The completion page explicitly said installation was finished and launch was
through installed icons. Before Finish was activated, an incoming **SIGTERM at
04:16:22 UTC**, sender **UNKNOWN**, terminated this scope. Its deadline had not
expired; the disk guard did not trigger. Native exit143/no leaks; Chrome was
SIGKILLed, not normally closed. The failure remains failed, and its endpoints
were never contacted again. Fully copied and SHA-verified ordinary installed
files survived this interruption. No installer parent normal-exit claim is
made for this scope; 9024 independently established that accepted outcome.

The licence forbids reverse engineering; the README requires purchase or
deletion within30 days. Reinstallation is not a new evaluation period. This is
Windows98 emulator guest compatibility/performance work, never real-user capture
or security research. No guest disassembly, code/data analysis, targeted memory
inspection, patch, extractor, borrowed installed state, unlock, trial/calendar
reset, settings/audio/quality change, Wine oracle, redistribution, public asset,
DESKTOP_APPS change or deployment was used.

## Recovery that survives run cleanup

Keep the original installer at the stable ignored path above, the Git manifest
and this recipe. Do not recover from extracted members, game state, a snapshot
of a source tree or somebody else's installation. Preserve the existing
shareware evaluation deadline.

1. Check the original before running it:

   ```sh
   node tools/recover-demonstar-shareware.cjs --installer=test/binaries/candidates/demonstar-shareware-404/demonshr.exe
   ```

2. Start the existing localhost dev server and a fresh ordinary Chrome profile
   with remote debugging enabled, subject to AGENTS disk/RAM/emulator-slot rules
   and a finite600-second native supervisor. Open `index.html?debug&candidates`.
   For this recovery session only, add a setup descriptor through the public app
   registry (no guest state mutation):

   ```js
   wineApps.APPS.demonstar_setup_local = {
     name: 'DemonStar 4.04 Shareware Setup (local)',
     exe: 'test/binaries/candidates/demonstar-shareware-404/demonshr.exe',
     cwd: 'C:\\', files: [], spawnProcesses: true
   };
   const option = document.createElement('option');
   option.value = 'demonstar_setup_local';
   option.textContent = 'DemonStar 4.04 Shareware Setup (local)';
   document.querySelector('#app-select').appendChild(option);
   ```

   Select this setup and click Launch. Read/accept the original licence, keep
   the default destination, then Install. On the post-install README/completion
   page, copy the actual installed VFS files with the helper. Supply **only your
   own live** Chrome debugging URL and exact game page URL:

   ```sh
   node tools/recover-demonstar-shareware.cjs --browser-url=http://127.0.0.1:DEBUG_PORT --page-url='http://127.0.0.1:SERVER_PORT/index.html?debug&candidates'
   ```

   This reads only public VFS files, hashes the full17-file closure before
   writing and refuses mismatches or overwriting different existing files.
   Click Next/Finish normally, then close the browser through maintained normal
   cleanup. A mismatching generated uninstall file is a recovery refusal to
   investigate, never permission to rewrite it or reuse another run's file.

3. Alternatively, with **your own normal-install** CLI `--save-vfs=DIR` export
   (`lib/vfs-export.js` format), run `--from-export=DIR`. This is a validated
   opaque copy, not an installer/extractor. `--check` verifies the stable local
   tree. No registry/save import occurs. Browser export/check was exercised on
   all17 files. Real-file recovery to an owned temporary directory, idempotent
   repetition, corruption refusal, preservation of existing different bytes and
   rejection before copying all passed; temporary copies were removed.

4. Choose **DemonStar4.04 Shareware(local)** in the ordinary local selector and
   Launch, or use `node test/run.js --app=demonstar_shareware` for future CLI
   investigation. The CLI route is **not runtime-qualified here**. Both loaders
   use the same installed executable, original working directory and16 companion
   mappings, with requiredFiles/spawnProcesses and their existing default lazy
   policy. No configuration or registry workaround is registered.

## Registered integration and lifecycle

The separately authorized second fresh scope used the actual owned registry
source and ordinary local selector/Launch. It loaded the complete manifest,
entered the title and StartGame/default1Player route, and used a canvas click to
focus normal input. `original2/level01-before-fire.png` visibly shows score0;
`level01-after-fire.png` shows score200 after balanced ControlLeft down/up held
seven seconds. These are public canvas images, not game-state reads.

Escape, four separate Down presses, Enter, then Tab/Enter selected Quit and the
shareware reminder's Exit, leaving OrderInfo untouched. ExitProcess0 occurred
at04:22:24 UTC. `normal-quit-before-cleanup.json` and `stop.json` show the sole
guest stopped/retired, with memory released and no forced retirement **before**
host cleanup. Native exit0/no leaks; Chrome closed normally0 with acknowledged
close and drained output. The fresh profile was removed. Terminal process and
slot audits are retained. Exactly two fresh original scopes were used.

Both browser controllers had600-second guards, native supervision an additional
20-second terminal allowance. Runtime disk floor1.6GB/start1.8GB and available
RAM2.5GB respect the current AGENTS limits; historical1.95GB task admission math
was not adopted as new policy. The first installer scope reserved only one
emulator lock despite its two512MiB guests; this reservation omission is
explicit, not silently counted as two locks. Actual simultaneous guests stayed
within the three-weight cap. The second single-host scope held one lock. No
peer interruption or foreign cleanup occurred.

## Source/build/tests and performance blocker

Strict pull first succeeded on main. Canonical runtime base:
`a30a7c54cdb432e063ab895f858bb11f70ae8f7e`, plus only owned registry/manifest
changes. Full Node24.18.1 `flock /tmp/wine-build.lock bash tools/build.sh` passed,
with coherent generated map/compiler facts/all163 inputs and module SHA-256
`c76d9c9b05b41f13baa221800ddae04e9b6d66fe0803655d8ec469ba4212ed03`.
The Git-pinned view excluded every foreign physical WIP and untracked foreign
callback review. The apps review anchors the actual canonical published
`4b288e…` predecessor. An initial direct anchor command encountered a malformed
foreign review; canonical enumeration passed without modifying that review.
The registration regression is discovered in the unit tier; real CLI manifest
reader execution, browser URL/path equivalence, all17 path/hash identities,
local-only selector and default3-eager/13-lazy loading pass. The initial test's
incorrect all-eager assumption failed and was corrected to the actual default
policy. Recovery integration, selector/neighbor registry and public MIDI tests
pass. The final full build includes the finished recovery helper.

The [maintained perf preparation](../perf/recipes/demonstar_shareware/fixed-work-9040/README.md)
validates as one preparation, zero recipes, `targetMet:false`. The supported
browser route has **no maintained browser snapshot save/load entry point**
(`docs/snapshot.md`, Gaps); the two allowed scopes do not establish a CLI
original route. No snapshot/refusal, verifier equality, WARP SNAP/END, replay
API/presentation/PNG/full-memory/all-globals denominator or CPU result is
claimed. This is a bounded integration preparation blocker, not a demonstrated
snapshot codec bug. A future CLI task must first establish ordinary LEVEL01
firing/score gameplay under `--branch-clock`, choose useful exact fixed-work
boundaries before capture, then use the maintained verifier and recorder.
No attempted window was shortened, no audio disabled and no callbacks faked.

No benchmark box was created: boxID/state/expiry/stopReceipt are all null. No
quiet-box job is queued for a lone baseline. All foreign WIP, frozen actions,
RAW donors, patches and existing recovery maps/closed0358/0400/idle0408 archives
were preserved. Evidence and relevant diffs live only in the ignored run;
`result.json` is sealed last after publication, Telegram and release.
