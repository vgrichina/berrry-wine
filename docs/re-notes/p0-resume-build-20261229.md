# P0 resumed daily full build — 2026-12-29

Current Node 24.18.1 normal locked FULL **PASS**, exit 0, on main
`282193dc2b0630525148c04440eb16a84e515f29`. A fresh strict-SSH fetch of
`origin/main` matched that commit before testing. Evidence:
`scratch/runs/P0-resume-build-20261229/`. This is a new December 29 result;
the December 27 result is historical.

## Actual failure and repair

The first normal build failed `callback-census`: `$uop_run` had a mismatched
review hash, and `$uop_dfold` / `$uop_dfold_quantum` were stale producers.
Compilation was cancelled and 38 steps did not start. The log and exit 1
are retained as `full-build.log` / `full-build.exit`.

Two **untracked** files in `tools/callback-ownership-reviews/` caused the
failure: 255-byte filenames consisting of 249 tildes followed by `g.json`
and `k.json`. They describe the closed CPU7648/7684 and CPU7984 experiments,
whose code is absent from current main. Current `$uop_run` hashes to
`b9fb450a885d25aeb76c90513babad48ce581779e15c20a3da6bea945be03c2f`, exactly
the preceding reviewed hash. Current `$uop_dfold` has no inventoried EIP
write; `$uop_dfold_quantum` is absent.

After announcing exact ownership, the author moved only those two files
outside the live loader into this run as `closed-CPU7648-7684-review.json`
and `closed-CPU7984-review.json`. Verified byte lengths and SHA-256:

| Preserved review | Bytes | SHA-256 |
| --- | ---: | --- |
| CPU7648/7684 | 2645 | `cf8411198661008bb097d3d8db6bac3275e65fbcc709d92202ff8d61f86b2774` |
| CPU7984 | 952 | `1a4a462dc14da16423d3408dee81bc4e563657f820a74c44f8d3780c084ebc97` |

`quarantine-receipt.json` records exact original paths and preservation.
Recovery requires explicit owner authorization to move the preserved files
back; they must remain outside the live census while those experiments are
closed. No tracked emulator source, review hash, gate or budget changed.
The WIP branch and stashes were not adopted.

## Current validation

All focused checks exited 0:

- `node tools/callback-ownership-census.js`: 495 source boundaries unchanged;
  nonlocal APIs remain disabled and ownership remains pending.
- `node test/test-callback-ownership-census.js`: source inventory and mutation
  controls pass.
- `node test/test-callback-ownership-review-chain.js`: anchored chain and
  refusal controls pass.
- `node test/test-callback-review-revisions.cjs`: 14 revision controls pass.

Then, with `/home/user/.nvm/versions/node/v24.18.1/bin` first on PATH:

```sh
flock /tmp/wine-build.lock bash tools/build.sh
```

The full build exited 0; `repaired-full-build.log`, timestamps, exit status
and `repaired-build-steps.json` retain the actual result. Budget check:
55 processes, compiler peak RSS 281.7 MB, source reads x48.11, compile
284.7 calibration units (20.1 seconds / 70.45 ms), wall 29.6 seconds.
The normal wall-time warning fired; no budget was altered or bypassed.
All five region-shake layouts place; canonical layout hash is
`3d2f65d128b11c05`. Compiled data segments have no overlaps.

## Fresh modules for ROOT handoff

| Artifact | Bytes | SHA-256 |
| --- | ---: | --- |
| `build/wine-assembly.wasm` | 3000691 | `bd92fc70f3a8269ba62dac7a2f3cd5fd2f154fb32bb2e96be2d83e00ac709623` |
| `build/wine-assembly.compat.wasm` | 3003772 | `3add67b5cbf89ff08f2af4a1467d2bb09e5948d71c2e0beab1bce27e91985188` |

Both exact modules are retained in the run and match their canonical files.
They differ from the pre-build modules recorded in `before.json`; those old
modules are not current build authority. Rebuild from the tested source
commit with the command above and the untracked closed reviews excluded.
`build-summary.json` records module identities and compiler-facts digest;
the final result records publication HEAD and evidence hashes.

No game, browser, runtime lease or test box was launched. Box ID, state,
expiry and stop receipt are all null. SimCity receives the first runtime
handoff from ROOT after publication; this build does not establish gameplay,
sound, input, Quit or performance acceptance.
