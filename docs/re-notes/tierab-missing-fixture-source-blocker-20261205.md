# Tier A/B fixture recovery: no eligible alternate source

Task T-12552c6e, run
`scratch/runs/tierab-next-missing-fixture-recovery-20261205T194507/`.
This is Windows 98 emulator compatibility engineering. No emulator,
installer, worker, box or network request ran in this assignment.

The 40 registered routes named by the December 2 Tier A/B tasks were checked
with the current `tools/fetch-fixture.js` planner, including registered DLLs
and local browser inventories. Only `unreal_special_demo` reports missing
registered files or inventory. Manual planners reporting `local-partial-sync`
for other games have no missing registered inputs in this check; that status
also expresses incomplete provenance and must not trigger a duplicate fetch.
Presence and recorded-size checks do not qualify gameplay or authenticate
every installed byte. Civilization III is a separate candidate without a
registered launch route, addressed below.

## Exact remaining laptop-sync requirement

Restore the complete original prepared tree at
`test/binaries/candidates/unreal-special-edition/installed/`, retaining its
original assets and renderer/configuration files, plus the inventory at
`test/binaries/candidates/unreal-special-edition/.wine-assembly-browser.json`.
The registered seed paths are:

- `installed/system/unreal.exe`
- `installed/system/core.dll`
- `installed/system/engine.dll`
- `installed/system/window.dll`
- `installed/system/msvcrt.dll`

These paths are relative to `test/binaries/candidates/unreal-special-edition/`.
The recursive check found zero surviving files there. Seed DLLs alone are
insufficient: the registered inventory must enumerate the full prepared game.
The historical installed EXE SHA-256 is
`5fbc5853a8669a802446ac12e102351053bc6a5ce9f554b03483eb634269f408`;
complete installed per-file hashes are not recorded here.

The sole recorded original package is
`https://archive.org/download/unreal-special-edition.-7z/UnrealSpecialEdition.7z`,
128,609,961 bytes, SHA-1
`f3f25896a51cbf37dcdb94833198b86f394d8853`. Its SHA-256 is unknown.
The earlier run `fixture-recovery-next-tierab-20261205T184348` records a
120,000 ms deadline failure, not a verified archive. This assignment expressly
excludes repeating that request. No alternate URL or hash was invented.
The archive holds installation media; the recorded recipe invokes an
emulator installer, which is also outside this assignment. See
[the original recovery note](unreal-family-demos.md).

After laptop sync, inspect without running the game:

```sh
node tools/fetch-fixture.js unreal_special_demo --plan
```

This is a readiness check, not an automatic recovery command. No supported
automatic Unreal recovery command exists yet.

## Civilization III source gap

The `civilization-3-demo` candidate has `packages: []` and no registered app.
Its source page is
`https://www.gamepressure.com/download/sid-meiers-civilization-iii-game-of-the-year-edition-demo/zfaf8`.
The recorded original trial `Civ3-GameoftheYear.exe` is 398,157,168 bytes,
SHA-256 `d0207027cf0ace1818d299db8c2b65f3a57067867cbe756d4dc6fa6d3aa96aad`.
The missing acquisition input is a current session-generated gameplay.pl
download URL, not a fabricated stable URL. Installed mapping, dependency
closure and trial activation are still unverified. Recover the unchanged
original installer to
`test/binaries/candidates/civilization-3-demo/Civ3-GameoftheYear.exe` from a
retained copy before a separately authorized preparation task. This document
does not assert that a prior volatile copy survives or scan/use `/dev/shm`.
See [the source record](civilization-3-demo.md).

The A–D collection is 7,169,873,753 compressed bytes, larger than the current
roughly 4 GB free space before extraction; it is unsafe to fetch here and is
not a targeted Tier A/B recovery. Liquid War and other missing non-Tier-A/B
games were not substituted. No existing fixture bytes changed.

All 93 focused fetch-fixture checks pass. No code changed, so no build was
required. Recovery remains OPEN, with `EXCLUDED_NO_GAMEPLAY_CAPTURE`, CPU
null, no speed claim and no runtime regression inferred from absent media.
