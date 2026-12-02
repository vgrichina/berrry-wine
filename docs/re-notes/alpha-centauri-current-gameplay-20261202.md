# Alpha Centauri demo: current module admission, 2026-12-02

Task T-5289186c is **preparation only**. No current gameplay, snapshot,
A/C/R, WARP, presentation denominator, quiet replay queue or CPU measurement
was produced. The runtime attempt stopped before building or executing the
emulator because no admissible module was established. This is original-game
compatibility/input/rendering work inside Wine Assembly.

Evidence: `scratch/runs/20261202-alpha-centauri-current-gameplay/`.
The maintained suite inventory is
`scratch/perf-suite/alpha_centauri_demo/recipe.json`, kind `game-preparation`;
the normal measurement loader must refuse it.

## Original registered media

The existing registered demo uses
`test/binaries/win98-games-a-d/Alpha Centauri demo-SW/programs/terran.exe`.
All 512 manifest references existed and matched their declared sizes. Each
was SHA-256 pinned, together with the manifest and existing `smacdemo.exe`
self-extractor, in `media-provenance.json`. Nothing was fetched, installed,
extracted to disk, duplicated or modified.

The installed EXE and `sound.dll` match the self-extractor's corresponding
`programs/` entries byte for byte, using bounded `unzip -p` reads:

| Original | Bytes | SHA-256 |
|---|---:|---|
| `terran.exe` | 2768896 | `de395aadf1d46ad49dcde4db8215b2c0bd8f4ab758e6c98789d27c9e8103d6e4` |
| `sound.dll` | 389120 | `79dff0de7f554d550a8579035792e2eafa6af1b743ae538ae9cfb3171a353f1b` |

This establishes local archive provenance; a remote publisher digest was
not newly verified. Retail media was not used.

## Precise execution blocker

At inspected Git commit `325d9e8c124d9c0ffebaef1b4751a150b6e5eff0`,
the shared `build/wine-assembly.wasm` SHA-256 was
`34d4c7e827dc175315dfd36f694bf61d2e6cd870b16f9355762573dc62d5a183`.
Its associated `build/watx-facts.json` records DirectDraw input
`src/09a8-handlers-directx.wat` SHA-256
`e5fa6a0dd880ee3413005fe60f8303d8397f104c3c6c8c65aadbe45e9078427f`.
That equals the working file containing the frozen GetCaps diff and differs
from tracked HEAD's
`cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7`.
These observations refuse admission; they do not establish an accepted
module or claim that this worker built the shared artifact.

The Dec 1 note's accepted
`scratch/runs/20261130-directdraw-caps-output/baseline.wasm`
(SHA-256 `855f046c7a81f7a59fcb2db9a0742c3fda5366f712c0f7db2362512e4ac714f5`)
is absent. Missing historical scratch is not a game regression. Its old
gameplay evidence is not current evidence.

The owner's explicit exclusion of the historical automatic-review rejection
therefore prevents using the current artifact or running a full build over
this source. No GetCaps repair, test, rebuild, recovery build, alternate
source tree, handler replacement or execution was attempted. Foreign WIP
remains untouched. This docs-only publication intentionally has no full-build
claim. `module-admission.json`, `git-state.json` and the relevant binary diff
preserve the inspected state. Reproduce the read-only admission check with
`node scratch/runs/20261202-alpha-centauri-current-gameplay/preflight.cjs`;
it must stop for manual inspection if its observations change.

## Preparation recipe after the blocker is independently resolved

A future authorized task first needs an explicitly admissible module and
matching source provenance excluding the frozen work. No action to produce
that module is prescribed or authorized here. Preserve the existing media.

Use the registered demo at 1024×768 with finite native supervision, any free
common emulator slot (two if memory exceeds 512 MiB), and a disk floor above
1.5 GB. Inspect complete captures before each input. The historical Welcome
OK (345,550), Quick Start (835,362), Planetfall OK (706,738), founding-name
OK (510,344), tutorial Close (362,735) and VK 0x66 scout-east route are
landmarks, not current batch timings. Release every key/button and visibly
prove scout movement/map revelation or an ordinary turn consequence before
saving an earned gameplay snapshot. The optional base-production route is
documented in [the demo note](alpha-centauri-demo.md); no current outcome is
inferred from it.

Then prove same-origin A/C/R, including memory, crossing digest, host parts,
full PNG and snapshot roundtrip. Record about 10 actual guest seconds from
that earned snapshot with complete END, strict full-memory hash and crossing
counts, plus the all-instance presentation ledger. Keep paired immutable
modules, unique snapshot/WARP inputs and a Git-plus-patch recovery recipe.
Only a fully passing capsule may enter a later quiet replay queue. CPU/FPS
values remain unavailable here. No benchmark box was created: box ID, state,
expiry and stop receipt are all null. No runtime process or endpoint exists
for this task.
