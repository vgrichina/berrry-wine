# Elasto Mania: freshly earned Warm Up and two checkpoints

One fresh original run completed **Level 1: Warm Up**. The reviewed final
640×480 image at batch 2290 shows its result menu, **Play next**, and
**00:40:05**. The exact flower-contact batch was not observed. Flat Track
was not entered. Evidence: `scratch/runs/elasto-mania-playable-route-and-earned-checkpoint-20261207T1116/`.

**An input-limit requirement failed:** the controller capped balanced decision
packets at 24, rather than individual key presses. Seven packets contained
43 presses and 43 releases, including 15 Up pulses selecting Warm Up. This
exceeded a 24-individual-gesture bound. The executed controller and explicit
`input-bound-audit.json` preserve that discrepancy; the gameplay result does
not make the run fully compliant. There were 2331 advances, eight original
PNGs, one original launch, no restart and no additional original qualification.

This was Windows 98 WebAssembly emulator compatibility work using ordinary
guest input. The original manual specifies Up throttle, Down wheel brake,
Left/Right rotation and Space reversal; food/flower contact requires a wheel
or helmet. No guest patch, forced call, binding change or timing clamp was
used. Historical routes supplied instructions only. Their failures, frozen
LF20320/legacy producers, libgdi/UT input, rejected actions **and parts**, and
foreign WIP were preserved. No emulator defect or physics explanation was
established, and no source fix was made.

The fresh route used the registered `elasto_mania` manifest, 200000-block
batches, tick 16, copy-superops, seed 42, cooperative execution and 640×480.
Title batch 120 and level selection batch 540 were reviewed; the latter
showed 16 New Wave. Ordinary selection reached the Warm Up riding scene at
1050. The historical wall approach reached 1349, with no apple visible there;
that image alone was not treated as collection proof. The return and early
brake reached upright supported riding at 1570. The first useful quiet save
was taken immediately afterward. Further riding crossed the valley and
reached the starting tree at 1793.

At 2110 the fresh scene **still showed the flower approach**, so the old
route's completion batch was not adopted. Up 2110–2170, with Right
2135–2137, then coast to 2290 produced the reviewed completion menu. This
fresh consequence is the completion evidence. Exact serialized commands and
ACKs are in `original-journal.ndjson` and `original-streams/stdout.gz`;
`view-01.png` through `view-08.png` retain all eight reviewed original images.

| Checkpoint | Quiet batch | Bytes | SHA-256 |
| --- | ---: | ---: | --- |
| `first.wasnap`, upright return before the ridge | 1571 | 2021505 | `c03deca7764e65178c7b4475b7861b473c8a51780cb7781c9314430834db5657` |
| `best.wasnap`, earned Warm Up result menu | 2291 | 2064676 | `b05441fc5e5e47c2d9f2d75c69da703b16a783df4ee16c70a147f0149d062116` |

The same original process continued beyond first+40, then exactly another
40 batches after the best save, ending at 2331. Both containers were decoded
offline: full 512 MiB sparse memory including implicit zero pages, one
instance with all 4417 base mutable globals, and all 19 host parts. **Neither
original checkpoint was loaded again.** Reusability has an actual native
fixture restore proof, plus original save/continue and container validation;
it is not an actual-original restore/continuation equivalence claim.

Before the sole original, a newly authored native PE exercised every planned
Enter/Space/arrow down/up edge. All 12 edges were actually dequeued and
dispatched. Both serialized read-only queries, eight exact PNG destinations,
quiet save and 40-batch continuation passed. Its PNGs decoded at 640×480 but
showed a plain teal desktop; they establish capture plumbing, not guest-game
rendering. A separate actual fixture load checked every byte of 512 MiB,
4417 globals of its one instance, and **all 19 canonical host digests** at
the actual post-restore boundary before STEP, then continued 40 batches.
An initial offline inspector incorrectly counted the twin's additional,
derived run-depth global. Its failure and source remain unchanged;
`offline-container-v2/` corrects the expectation to the session's base-global
inventory. It did not affect any native scope or cause a guest retry.

Absolute Node was `/home/user/.nvm/versions/node/v24.18.1/bin/node`.
The current available module was authenticated once against maintained build
provenance (153 WAT inputs), then retained as `current.wasm`, 2649814 bytes,
SHA-256 `ed2fda46078a2214c7b74229b93ee93c4d28c4430eb98038fa8b4694c9371454`.
All 223 runtime inputs were recovered from tested Git
`5ae5d9d542b9c9b5fabf2a9de1ad10f39100363f`, exact diffs and pinned npm files,
then installed as immutable bytes in the CLI and its Workers before guest
execution. Recovery also verifies 164 compiler/build paths. All 513 original
media files, including EXE/resource/manual/`state.dat`, matched after closure.
No media download or copy, source-tree copy, Wine, Python, worker, worktree,
WARP, video, profiler or timed benchmark was used.

For concrete future recovery, first OWN a **new** run directory, then run:

```sh
/home/user/.nvm/versions/node/v24.18.1/bin/node \
  scratch/runs/elasto-mania-playable-route-and-earned-checkpoint-20261207T1116/recover-plan.cjs \
  scratch/runs/NEW-OWNED-ELASTO-RESTORE best
```

This only prepares `entry.cjs` and `command.json`; it launches no guest.
It verifies Node/module/media/checkpoint and reconstructs the exact pinned
runtime/compiler inputs. The prepared argv uses the retained module and
`--snapshot-load=.../best.wasnap`, with instrumentation output redirected to
the new directory. Run it through a detached joined controller and
`native-supervise.cjs` under one weighted slot, finite 900-second admission
and a bounded lifetime. Await `[snapshot] loaded` and all strict checks before
STEP, use ordinary input only, then release inputs, normal QUIT, join both
EOFs/gzip finishes/fsyncs and release the slot. The plan was generated and
checked offline; a future actual-original restore still needs its own proof.
`source-recovery.json`, the two source patches, `records.cjs`, `pins.json`,
`owned-inputs.patch.gz` and the retained exact module are the recovery archive.

The detached controller survived foreground return under PID 1. H31108's
actual two-slot release was verified before taking slot 1, with no preemption.
All three VM scopes quit normally with exit 0, inputs up and observed queue
zero. The controller and outer supervisor joined both EOFs and finished,
fsynced gzip logs; all 71 tracked process IDs were nonrunning and the slot
was released. Sampled minimum free home space was 7179177984 bytes.

Only this brief note is committed and immediately strictly pulled/pushed.
There was no code change or new full-build claim. The unique per-game perf
entry keeps CPU/FPS null and measurement readiness false. No benchmark box
was created: box ID/state/expiry/create/delete/stop receipt are all null.
Evidence metadata is published last; the single worker then releases ownership
and stops.
