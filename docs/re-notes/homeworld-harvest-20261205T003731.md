# Homeworld resource income and harvest objective, 2026-12-05

Evidence: `scratch/runs/homeworld-harvest-20261205T003731/`.
This is Windows 98 emulator compatibility testing using original game controls
and reviewed images. No guest disassembly, private memory probes, patches,
cheats, Wine, WARP capture or CPU measurement was used.

The retained normal S6482 checkpoint from
[the preceding fleet action](homeworld-fleet-action-20261205T001430.md)
restored with all 19 host parts and three cooperative instances. Its SHA-256
remained `7a35f667f40491a1a2219cd1d1ac047e5c052ae858323f26982682dddb03f1aa`.
The exact retained base module was
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.

The selected Resource Collector already had the ordinary **H** harvest order.
This task issued no additional fleet or camera commands: it allowed that order
to progress in one bounded run. At S6982 the taskbar still showed RU750 and
Harvest asteroids incomplete. At S7482, `progress-7482.png` shows **RU1350**,
the **DOCKING** indicator lit and **[COMPLETE] Harvest asteroids**. The increase
is **600 RU**. S7782 and the restored S7803 retain RU1350 and the completed
harvest objective. This establishes resource income and objective advancement;
the conclusion does not depend on movement or a plume. Destroy Target Drones
using a formation and Construct a Research Ship remain incomplete; the whole
mission is not complete.

`fleet-progress.wasnap` saved at **S7783**, 14,684,177 bytes, SHA-256
`19ecf41d81d0cc83fd3aa88282b6832da28ab396680430d004b3ebbe67eb9f14`.
The supported container reader verified its chunk/trailer hashes. The original
run advanced 20 further batches and captured `baseline-7803.png`. A fresh
supervised process normally restored S7783, advanced the same 20 batches and
captured `restored-7803.png`. These PNGs are byte-identical. Both processes
exited 0 with native `leaked:false`; all 129 observed loaded-source identities
match between the two scopes. No whole-memory continuation hash or import
crossing digest was compared, so this is a normal restore/image check rather
than the three-arm snapshot VERIFY protocol.

`RECOVERY.md`, runtime argument vectors, loaded-source hashes, Git commits,
relevant binary diffs, untracked loaded-source patches and actual compiled
modules preserve the tested inputs. All 19 media/provenance identities were
checked unchanged. The fingerprint-required `.sav` export path was retained
verbatim; neither runtime exported a save file into the predecessor directory.
No ordinary Load Game menu test is claimed. Predecessor checkpoints, modules,
closed scopes and open-comparison inputs were preserved untouched.

The new whole-batch reservation replaces the obsolete ordinary budget lock.
Each runtime acquired one globally flocked emulator slot (exactly 512 MiB
decoded memory), with a finite 60-second slot wait under native supervision.
Native deadlines were finite, with 15 seconds for cleanup. Actual free-space
guards sampled every 100 ms and would stop below 6.05 GB, above the 6 GB floor;
the combined recorded minimum was 9,088,233,472 bytes. The own-allocation guard
stopped above 95 MB, below the hard 100 MB cap. Runtime sampled allocation
peaked below 25 MB; final allocation is recorded in closure metadata. Sampling
does not prove unsampled instants. No new large staging or benchmark box was
needed: box ID, state, expiry and stop receipt are all null. All owned runtime
processes, slots and the board watcher were released, with `result.json` last.
