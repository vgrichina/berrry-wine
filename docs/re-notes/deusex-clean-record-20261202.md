# Deus Ex demo: fresh named Training recording, 2026-12-02

A fresh original-media run reaches the UNATCO Training hall, walks to the first
unlocked door, opens and closes inventory, and retreats into the hall. The worker
personally viewed all six retained consequence images. Fresh snapshot A/C/R and
strict FULL WARP checks pass. The canonical `deusex_demo` suite is prepared for a
later quiet native-engine batch; this task takes no CPU, wall-performance or FPS
measurements and creates no benchmark box.

This is Windows 98 emulator compatibility evidence. Ordinary emulated keyboard
and mouse input controls the guest game; no game binary is patched. No emulator,
compiler, recorder or snapshot source was changed.

Run: `scratch/runs/20261202-deusex-clean-record/`, with successful gameplay in
`fresh/`. Requests: T-c2cdfca7 / T-797f7d86. Registered application:
`deus_ex_demo`; requested canonical suite: `scratch/perf-suite/deusex_demo/`.

## Fresh compiler and loaded inputs

The naming-support release `3a97fa57d` was published before admission. A new
`WINE_WAT_NAMES=1 flock /tmp/wine-build.lock bash tools/build.sh` passed, followed
by a separately audited task-local `tools/build-compile-wat.js --names` compile.
The compile-time HEAD is `cc97c8c007fd084bf04f82b7924aa08f9f35c229`;
`source.patch` and `runtime-new.patch` retain relevant shared-tree differences,
without a source-tree copy. All 152 actual compiler input hashes and the actual
four-source compiler fingerprint are retained. The fingerprint is
`559b8fe961a0f3060e460b51099f9cc8f3eeb4d5ebae1f1dd01c5448dc3e313a`.
Actual and committed DirectX source both hash to
`cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7`.

| Fresh artifact | SHA-256 | Names independently checked |
| --- | --- | --- |
| `base.wasm`, 3,133,406 bytes | `9ff1e81a2f7c973649231fb434ee916dcdb46fc025e743e12e57b5c8b4838b8d` | 18,092 functions; 6,110 globals |
| `snapshot.wasm`, 3,189,132 bytes | `390fa221b88ef47d25adeded291eff01ab3758ddf1f28270f45db5187e157625` | 18,093 functions; 6,111 globals |

The snapshot twin was freshly derived using maintained `prepareModuleBytes`.
Raw name-section validation proves complete, unique, contiguous function and
global identities; these hashes were measured, not accepted from naming hints.
The twin has 4,323 mutable globals. Historical c343bec4/08c54b76 and
withheld d2632d50/24eb6a40 capsules were never compiled, instantiated, restored or
replayed. Only historical route text and non-executable identity metadata were
consulted. Old canonical artifacts remain unchanged, with the old recipe retained
as excluded evidence before atomically replacing the canonical recipe.

The original 112 media files and 14 native DLL pins were checked locally before
execution and remained unchanged; nothing was downloaded or overwritten. The
successful scope additionally pins all 125 existing installed-tree files,
including its existing `system/msvcrt.dll`:
`e390b0529fb9ee1214bb68302a4658b578134d92ab76bc5eb48f3badd843d210`
(277,776 bytes). It differs from the old shared VC6 CRT and was not substituted.
Prelaunch admission covers 6,042 runtime paths. Actual file reads, compiled
JavaScript, native dependencies and WebAssembly compilation are journaled and
checked before consumption against those pins. The final audit covers 2,965 actual
records, 309 unique files and six exact WASM compile/construction observations.
Later foreign edits to `src/07d-uop-engine.wat`, `src/07e-uop-compiler.wat`,
`test/test-uop-compiler.js` and `test/test-uop-opt.js` are disclosed as postflight
drift; they were not consumed by this retained module or its replay. Exact inventories and actual
compile receipts are retained; missing shared `shell32`/`ole32` warnings remain
in the logs, so this is not a claim that every optional dependency is installed.

The first ordinary verifier scope closed with exit 3 and no snapshot: its audit
had omitted that already installed CRT, and the DLL graph caught the audit's
throw as a load failure. It is permanently closed and retained as a harness
failure. The separately authorized fresh scope admits the complete existing tree
and exits immediately on any admission violation, which the graph cannot swallow.
No emulator fix or historical capsule was used to recover.

## Personally reviewed input consequences

The fresh route uses Escape842, mousemove1267, relative move1437 and a held center
press1500..1540. `hall.png` at2040 shows the Training hall and distant door.
W2050..2180 moves toward it: `movement.png` at2190 shows the door filling the
viewport, an Unlocked target label and Jaime Reyes's transmission. I2200..2201
opens inventory at2250 (`inventory.png`: Credits500, Keys0); Escape2260..2261
returns to the door and HUD at2320 (`inventory-closed.png`). S2350..2370 retreats:
`acr/A.png` at2390 shows the door receding into the hall and the incoming
transmission HUD. `record-end.png` was also personally viewed; it is captured one
batch after the recording endpoint and is not used as the exact endpoint proof.

All events, including the later tick-step and S events, are retained in the
canonical `full-input.txt`; `input.txt` alone is only the earlier route. This
establishes controlled movement and inventory UI consequences, without an item
transfer, door-opening, combat or game-completion claim.

## Snapshot and strict recording

Fresh S is saved at2340, followed by A/C/R50 to2390. All runs pass. Full-memory
hash is `29ece4b4:74cee421`; all 2,514,415 crossings and their digest match. All
19 host parts, exact A/C end PNG (`66ded33d68eab98120d33f7704d8d2b6`) and every
non-META snapshot chunk in the save/load/save roundtrip match. S is 23,825,203
bytes; both S and the roundtrip snapshot are retained.

A bounded two-batch calibration first passes complete-END, strict FULL memory,
every crossing and every mutable-global word at both boundaries. The full fresh
window then records2340..2390 with maintained heavy/impure synchronization and
full pure-import probes, without promotions or relaxed comparisons:

| Full recording fact | Result |
| --- | --- |
| WARP | 154,813,116 bytes, complete END, one segment |
| SHA-256 | `af69ee6c4939a2957176d4d7c80766aacb06106bc2d1cd055ef3dd9f11df41ec` |
| Crossings | 7,927 exports; 2,514,092 imports |
| Memory | 330 MEM events, 29,190 bytes; strict FULL end hash matches |
| Work | 313 `run` calls; 51 MARKs |
| Globals | Every 4,323 mutable globals × four instances × both boundaries matches |

An independent grammar parser verifies complete END, balanced crossings, exact
segment bytes, counts and sidecar consistency. Maintained replay runs with
`hash:'full'`, empty settings/loose lists, no flush and correctness clock
`now:()=>0`. A changed-global-word negative control is refused. Strict replay
passes, including a second successful replay with actual loader/compile auditing;
the repeat closes the missing provenance journal in the first successful replay,
without changing the capsule or replay comparisons.

Guest time is independently reconstructed from S's saved clock and the exact
A/C end clock part: 58,475 to68,300 = **9,825 guest milliseconds**. The frame-end
getter is parsed to its actual global slot; start counters come from S GLOB and
end counters from strict replay. All four instances agree with the original
recording ledger: main730→751, T1/T2/T3 zero→zero, totaling **21 presentations**.
The 51 MARKs are not frames. No logical game-frame or performance rate is inferred.

## Retained suite and limits

The canonical recipe points to `clean-20261202/` and binds exact source patch,
full input, S, named twin, WARP and reviewed capture evidence by SHA-256.
`loadRecipe` and `projectCapture` validate the immutable measurement recipe
SHA-256 `0d839e519d2d2504102fdbf7ab0da879f56750281fedf197dd3f76e43442e3b3`.
`quiet-queue.json` requests later authorized V8/SpiderMonkey work on a quiet box;
no timing or engine comparison was taken here. The retained recovery instructions
use Git, exact patches and dependency/media hashes, not copied source trees or
media bundles. `node --test test/test-perf-suite.cjs` passes all 70 tests.

Finite native supervision and common weighted emulator locks cover every game
and replay scope. Successful scopes close with exit0/no leaks; the earlier
exit3 harness scope remains disclosed. No control endpoints were created. Final
cleanup and publication receipts, artifact hashes and `result.json` are in the
run directory. All box ID/state/expiry/create/delete/stop-receipt fields are null.
This evidence makes no browser, WebGL, audible-quality, cross-build qualification,
optimization promotion or Tier A completion claim beyond the reviewed Training
route and strict recording above.
