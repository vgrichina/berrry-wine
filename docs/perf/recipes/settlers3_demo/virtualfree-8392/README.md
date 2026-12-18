# Settlers III original demo, worker 8392

UNREADY: gameplay, owned action, normal Quit, gameplay WASNAP/WARP and restore proof remain unverified.

The [investigation](../../../../re-notes/settlers3-virtualfree-8392-20261218.md) repairs generic VirtualFree operation validation. The authored public-API regression fails on baseline and passes after repair. Original call29 VirtualFree(0x8420000,0xd600,2) returns0 and passes the deallocation-error branch. The next blocker is a premature loader exit after exceptions with zero code spans at0x7b321e and guest handler0x7b2e56; their producer remains unproved.

Recover with the existing original 81-file package and source-assets manifest, Git plus the owned patches, and retained exact modules/maps. Follow the normal SETUP/FileConverter/s3Demo route. Evidence: `scratch/runs/settlers3-virtualfree-8392-20261218/`. Preparation: `scratch/perf-suite/settlers3-virtualfree-8392/settlers3_demo/recipe.json`. Validate with `node tools/perf-suite.js validate --suite=scratch/perf-suite/settlers3-virtualfree-8392`.

No runnable performance entry or benchmark number is claimed. No benchmark box was created.
