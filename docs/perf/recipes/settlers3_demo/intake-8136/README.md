# Settlers III original demo preparation, 8136

**UNREADY**: original local gameplay, responsive input and earned
WASNAP/WARP/restore/CPU evidence are not established.
The original NE bootstrap stops with Error 112 while decompressing its
InstallShield engine, before the setup wizard. No emulator repair was earned.

See [the investigation](../../../../re-notes/settlers3-demo-8136-20261218.md)
and ignored evidence `scratch/runs/settlers3-8136-20261218/`.
Actual perf-suite preparation entry:
`scratch/perf-suite/settlers3-intake-8136/settlers3_demo/recipe.json`.
It uses the existing `game-preparation` schema and is not a measurement recipe.

Recover the unchanged 29,703,680-byte package from
`https://archive.org/download/S3multidemoeng/s3multidemoeng.exe`.
Require MD5 `f763532db0ee17c2917f637b94b6f3d5`, SHA-1
`c17c27aebd8e6c13fd1510534143e1372b40284e` and computed SHA-256
`f7a2c2cc25d81cf712e628597114afebf4e3a988d4f5b8d89cd6cb17bbd4f3f4`.
Archive identity is verified; publisher authentication remains unknown.
Original media lives in `test/binaries/candidates/settlers3-demo/` and is
ignored. List/test the ZIP, reserve 57,854,015 bytes for its extracted source
and space for normal installation above the disk floor, then run original
NE `SETUP.EXE` with its real InstallShield child. The English readme and
actual tutorial/single maps are present; do not infer working gameplay from
those alone. No game files are published here.

Validate the preparation with:

```sh
node tools/perf-suite.js validate --suite=scratch/perf-suite/settlers3-intake-8136
```
