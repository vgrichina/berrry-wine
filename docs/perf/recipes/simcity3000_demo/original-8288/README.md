# SimCity 3000 original demo recovery

**UNREADY for performance.** The original city and a paid construction are
visible, but no verified gameplay WASNAP/WARP is retained. The final ordered CLI run reached normal Exit/main exit 0, but its audio
worker trapped and the emulator released a held section first. This is a
shutdown blocker, not clean normal Quit. Browser city simulation also advanced. See the
[dated investigation](../../../../re-notes/simcity3000-gameplay-8288-20261218.md).

Reuse the ONE retained archive:
`scratch/runs/coordinator-sc3000-package-20261218T1814Z/sc3000_demo.zip`.
Require 123,939,643 bytes, MD5 `b5fe863a81c03ff3ff3247106dbd1d47`, SHA-256
`3d8f1e949a171487b4827d18c723c5ab37b7084cda81cd33f886a7b1496928be`.
Recovery source, only if retained input is lost:
`https://www.classicdosgames.com/files/games/maxis/sc3000_demo.zip`.
Mirror identity is checked; period publisher byte equivalence remains unknown.
Preserve original notices and private compatibility use; no asset deployment.

The archive is the unpacked original Windows demo, with only
`SC3/sc3demo.exe`, not an installer. Mount its complete original tree lazily at
`C:\SC3`, and direct-launch that EXE with cwd `C:\SC3`. Its SHA-256 is
`eafc6ef62a3b2e78ec00f580a8b66f2ae28c85aff0ecfd818afef2ffff61d07f`.
For CLI host PE loading, stage only the EXE and adjacent original DLLs; verify
each against the retained full-package `files.json`. Avoid `--zip-exe`, which
writes the full 170 MB media tree onto host disk. Browser MediaImport with the
existing HttpByteRangeProvider/ZipMount needs no expanded host media.
Do not seed registry/INI/save state or alter clocks, quality or guest binaries.

Preparation metadata:
`scratch/perf-suite/sc3000-original-8288/simcity3000_demo/recipe.json`.
No CPU/FPS or runnable benchmark claim. External box fields are null.
