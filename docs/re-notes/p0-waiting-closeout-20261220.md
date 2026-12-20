# P0 waiting work review, 2026-12-20

Origin main was pulled to 2439be9c8. The initial inventory contained 70 tracked modified files; 56 were landed in reviewed groups, with their required new tests/notes/reviews. TODOS.md and ops/work-watchdog.json are pushed. Daily pruning remains owned by the live watchdog; no manual disk-recovery worker remains.

Full locked Node24 build passed after three real failures were recorded and fixed: the manifest-derived DLL mapping needed snapshot classification, 295 present media sizes needed regeneration, and five unchanged guarded metafile fields needed updated union-site attribution. No build gate was bypassed. Evidence: scratch/runs/p0-land-waiting-20261220T1339Z.

Published groups: 4fbccb545 (Win16 existing API bridges/tests), 901d56de3 (priorities/watchdog), db562fe7e (local manifests/NE loader/generated sizes), 49ca6b970 (guest keyboard removal/toggles), 049c5481c (Help parser/navigation), 3bffd45b9 (fixture context/native cleanup), eb5f113ba (retained findings/Spelunky closeout), 7fe5ebfc1 (media notes/local candidate metadata). Each was pushed after its explicit-path commit.

The remaining 14 tracked modified files are preserved, not reset or stashed:

| Files | Blocker |
| --- | --- |
| src/06-fpu.wat | Sam8040's required current-source adoption was refused after main/API drift. Current component tests pass; the old measured module does not qualify today's source. No new CPU attempt. |
| src/07d-uop-engine.wat; src/07e-uop-compiler.wat; src/10-helpers-delphi-fold.wat; test/test-delphi-fold.js | Spelunky7992's bounded genuine-game attempt did not establish a fixed-work gain. Component tests pass, but required acceptance is absent; the owner stopped further qualification/custody tooling. |
| tools/fold-capture.cjs; tools/perf-crossbuild-qualify.cjs; tools/wasm-replay/replay-core.js; test/test-crossbuild-gzip-input.js | Associated tooling remains explicitly unadopted under the same closed Spelunky attempt. Component/full-memory/capture checks pass; no complete real crossing was earned. No further tooling work. |
| src/09ab-handlers-d3dim-core.wat | Existing equal-endpoint candidate lacks required maintained regression and documented original-game acceptance. No new performance research. |
| src/09a4-handlers-gdi.wat | ExtTextOut transport action matches historical automatic-review hold5248. Worker stopped; no retry/rephrasing/reassignment. |
| src/10-helpers.wat; test/test-resource-decimal-id-caller-pages.cjs; test/test-resource-name-caller-pages.cjs | Historical automatic-review hold5216 covers the caller-page action. No alternate route or whitespace-only repair attempted. |

An additional untracked accelerator-origin fixture reports56 passing and21 failing assertions. It stays out of commits, pending the already-requested real Windows VM origin oracle6871. No expectations were weakened. Help suites needing absent CHIPEDIT.HLP/freecell.cnt were not claimed as passed; focused parser/native transactional tests and both-mode callback tests did pass.

A mistakenly broad CLI-corpus test was stopped at its owned Nox child; its result is unknown and supplies no P1 acceptance. The intended manifest-only checks passed (645 inventory paths and one local WinTrek dry-run). No game result is inferred from that dry-run.

P1 now starts with the public regressions Diablo demo and HeroesIII demo, then CaesarIII and ElastoMania. Runtime modules must consume published main source, not these preserved uncommitted proposals. Memory/emulator locks and the8GB disk floor still apply.

P0 follow-up: the browser helper startup blocker was removed by a process-local Chrome session-bus environment correction. Its actual authored delivery/Stop/Worker/EOF test and full locked build pass; tools/web-input-probe.js plus its supporting helper/test are now ready to land. See [the fresh proof](browser-session-bus-startup-20261220.md). This reduces the original blocked tracked set to14; other blocked proposals remain untouched.
