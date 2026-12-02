# Tomb Raider II: excluded current module, 2026-12-02

Task T-3446ed2f ends **preparation only**. No accepted current gameplay,
snapshot A/C/R, complete WARP, performance denominator or quiet replay queue
is claimed. This is original-game compatibility, input and rendering work
inside Wine Assembly. No emulator code or game configuration was changed.

Evidence: `scratch/runs/20261202-tomb-raider-2-current-gameplay/`.
The suite entry `scratch/perf-suite/tomb_raider_2_demo/recipe.json` is explicitly
`game-preparation`; the normal measurement loader refuses it.

## Original media preflight

The existing `tr2_demo_02.exe` is 3,781,120 bytes, SHA-256
`7dfa3e85e8302323c5673be3490fe54933478735a46ce472bae3d6fbe5e2470f`.
All five extracted payloads match their archive members byte for byte.
The registered inputs are:

| File | Bytes | SHA-256 |
|---|---:|---|
| `TOMB2.EXE` | 909824 | `0811efa84bfab8c458b9e29976088152db4c14601a99ca4910c75a2d009233aa` |
| `DATA/DEMOPC.DAT` | 2064 | `e1bdd5776e1946420e0eeb9e1a4da12f16ea2bbfb7c3909b414372b100ff51bd` |
| `DATA/BOAT.TR2` | 5920318 | `e710716fcaf039fb3462e26e33f0ead8eb45bd01c8bbfa036c455a1d19823d9e` |

`provenance.json` attributes the archive to Tomb Raider Chronicles; this task
verified the retained local archive, not a new remote publisher digest.
No download was necessary. The missing original `test/binaries/dlls/comctl32.dll`
was restored from an existing local Army Men stage only after matching the
577808-byte fixture and SHA-256
`28a41e6a35c4509924a32a99841a815cf49e1d3ee6912ec26a823e45472edfa4`.
`test/binaries/dlls/SOURCES.md` traces it through the VC6 redistributable,
`vcredist.exe`, `50comupd.exe`, and the Win9x member `comc95.dll`.
No original media, assets, saves or configuration bytes were edited.

## Module admission error and scope closure

The worker missed the task's historical GetCaps exclusion before building
and running. The retained base module is SHA-256
`34d4c7e827dc175315dfd36f694bf61d2e6cd870b16f9355762573dc62d5a183`.
Its compiler inputs identify `src/09a8-handlers-directx.wat` as
`e5fa6a0dd880ee3413005fe60f8303d8397f104c3c6c8c65aadbe45e9078427f`,
the frozen task-excluded GetCaps WIP, whereas inspected Git HEAD's file is
`cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7`.
This was recognized from the newly published
[Alpha Centauri admission note](alpha-centauri-current-gameplay-20261202.md).
**All runtime observations below are disqualified.** The passing full locked
build and focused input/refusal checks do not override the module exclusion.
There was no new automatic-review rejection in this task; the historical
rejection and the owner's explicit exclusion remain binding.

The active recording was stopped. Its cleanup selector also matched the
owning launcher, whose exit was 143, so no final native-supervisor receipt
was produced. The exact-one assertion failed; the recording scope is
`UNKNOWN_CLOSED`, not a clean successful recording. Independent `/proc`
inspection found no remaining task runtime or supervisor. No control endpoint
was ever created, and no stale endpoint was contacted. The incomplete WARP
has no demonstrated END, end denominator or strict replay proof and is excluded.
No further emulator, build, replay or recovery-module attempt followed discovery.
Foreign WIP was preserved.

Read-only reproducer:

```sh
node scratch/runs/20261202-tomb-raider-2-current-gameplay/admission-check.cjs
```

It exits 2 and refuses execution. If its observations change, that does not
constitute module admission. This task prescribes no way around the exclusion.
An independently admissible module and matching provenance are the prerequisite
for any future authorized gameplay/capsule task.

## Retained observations, excluded from acceptance

The original was launched with the default WAT software D3D raster,
registered truecolor seed, default batch/tick, and `--branch-clock`.
Native COMCTL32 DllMain returned 1; Venice was visible at batch 300 without an
options-sheet click. Full 640x480 captures were personally inspected.
Left 1000..1300 changed Lara's facing; Up 1300..2300 moved her down the other
alley. Right 2300..2600, Up 2600..3600 and Alt 3600..3650 were balanced.
The dog approached and later bit Lara, with reduced health visible at 5500.
All keys were released at 3650; no mouse buttons were pressed. The Alt pair's
delivery is logged, but a separate airborne capture was not established.
Combat completion, audio and browser behavior were not evaluated.

The earned S5600 snapshot and A/C/R through 5650 reported matching full-memory
hash `171e5d73:1aef6338`, 33002 import crossings and matching digest,
19 host parts, one instance, equal end PNGs and all non-META roundtrip chunks.
Those results and screenshots remain only an honest record of the excluded
module's execution. They do not qualify a capsule. The attempted heavy WARP
5600..5650 retained only its start boundary (guest time 1120266, main frame-end
counter 92); an end boundary and denominator must not be inferred from A/C/R.

The recipe records this blocker. No CPU timing was sampled or quoted, no FPS
was invented, and no quiet replay was queued. No workers, Wine, Python,
benchmark boxes or deployment were used. Box ID, state, expiry, creation,
deletion and stop receipt are all null.
