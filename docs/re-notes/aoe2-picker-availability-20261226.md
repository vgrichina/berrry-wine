# AoE II pre-guest picker availability — 2026-12-26

The failed original in `P3-aoe2-current-light-preparation-20261226` remains
failed and permanently closed. It launched no guest. Its maintained launcher
rejected `aoe2` with `app has no available choice` before selection input.
No endpoint was contacted and no browser or game was started for this analysis.
This is Windows 98 emulator compatibility and emulated guest UI input work.

## Concrete cause

The actual same-run HTTP receipts identify `index.html` SHA-256
`62efb8122901a2b459c605082807a26b473c4c2e5b482af8d7d17b426cafb8cc`,
`lib/apps.js` SHA-256
`7fc06b53676cd3293d545f45e77c84ed6e835b6a69d97e456e27128963a0d312`,
and `lib/debug-app-picker.js` SHA-256
`eaf2d515f27f9db641541c32bcb3307eecb9645fd08623eff906b1f0c3d58565`.
All match Git `3974c5936016dbc3e166df05668bb4994daca5e0`. The retained
`00-picker.png` was personally inspected: idle teal shell, Notepad label and
visible Launch, with no guest shown. Its JSON and browser events establish
`http://127.0.0.1:33697/index.html?debug&candidates`. Debug mode was present.

The retained commands are exactly Boot, personal review, launcher-step. The
actual submitted launcher expression ends with the argument `aoe2`; the
registered-app guard precedes the failed availability guard. `APPS.aoe2`
exists and is the only registry ID pointing to its `EMPIRES2.EXE`.
There is no alternative registered alias that the caller should have used.

Although HTML initially contains one `aoe2` option, that ID occurs in none of
`DESKTOP_APPS`, `LOCAL_CANDIDATE_APPS`, or `DEBUG_ONLY_APPS` at the served
revision. `index.html`'s real `initAppSelector()` removes every option outside
the selected catalogs. Even the actual localhost debug+candidates route
therefore removes AoE II. `debug-app-picker.js` builds its catalog from the
remaining select children and cannot recover that missing entry. The
maintained launcher correctly refuses the missing choice.

The same-run raw option flags were not retained. The source-determined removal
is reproduced by executing the real initializer offline, rather than inferring
availability from the 96 local file paths. No media or music was fetched or
played, no guest state was patched, and no launcher refusal was bypassed.

## Narrow repair and validation

Add `aoe2`, labeled `Age of Empires II (demo)`, to the local-candidate catalog.
The existing localhost opt-in and `prod` exclusion govern it. Public and debug
without candidates still omit this game. The app manifest, guest configuration,
caller ID, launcher and picker implementation are unchanged.

`test/test-aoe2-picker-availability.js` fails before the repair with zero AoE II
options, then passes after it. It executes the real selector initializer and
local-host policy, the real picker catalog/search functions, and the maintained
launcher's real pre-input predicate. It stops at the first visible-control
hit-test without delivering input or simulating a successful launch. Checks
cover the actual recorded URL, localhost, public/prod/remote exclusion,
disabled select/option/group, hidden option/group and duplicate refusal.
The new test is discovered in the normal unit tier. Existing desktop selector
catalog and selector-option checks also pass.

The first normal locked full build stopped at the callback ownership census:
the registry is pinned as a whole host file. The required dated review
`tools/callback-ownership-reviews/20261226T061930Z-aoe2-local-picker.json`
anchors the previously reviewed registry hash to the three-line catalog-only
change. Callback code, producer shapes and pending ownership assertions remain
unchanged. The initial failed build is retained separately from the subsequent
complete build.

The subsequent entire normal build passes with
`WINE_BUILD_JOBS=1 flock /tmp/wine-build.lock bash tools/build.sh` (exit 0,
no signal, 2026-12-26 06:19:31–06:20:14 UTC). Every pre-existing modified
source checked by the build wrapper remains byte-identical. This validates
the physical shared checkout, including its recorded foreign WIP; it does
not claim a new clean published guest module or guest execution.

An attempted broader `test-debug-dropdown-manifests.js` check cannot run because
the unrelated Black and White 2 installed `.wine-assembly-browser.json` is
absent. No unrelated asset was fetched. That broader fixture failure is
retained independently of the passing focused checks and complete locked build.

Evidence is `scratch/runs/P3-aoe2-picker-availability-light-20261226/`:
`analysis.json`, the reproducible `analyze.cjs`, before/after focused logs,
selector checks, unit discovery, owned patches and publication/build receipts.
Git supplies the source archive; the original captures remain at their named
prior-run paths.

Post-fix live visibility, original launch, gameplay, audio, ordinary Quit,
retirement and actual finish remain unvalidated. Any eventual original requires
a distinct grant and belongs to this fix's author; the earlier failed scope
provides no validation authority. No external box was created: box ID, state,
expiry and stop receipt are null.
