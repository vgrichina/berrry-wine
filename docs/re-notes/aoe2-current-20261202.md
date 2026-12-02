# AoE II trial: current DirectX startup blocker, 2026-12-02

**Superseded startup result:** the emulator component provisioning repair now
passes this exact check and reaches Trial Coastal Map gameplay. See
[DirectPlay provisioning and current input qualification](aoe2-directplay-provision-20261202.md).
The original observations below describe the preceding unversioned placeholder.
They remain evidence of that failure, not the current startup outcome.

Task `T-5c9f3a19-89da-446c-be49-50d369ae1a83`, app **`aoe2`**.
Current original-game execution stops after the EULA with **“Age of Empires II
requires DirectX 6.1a or higher.”** Gameplay, responsive units, snapshots and
performance remain unqualified. This is emulator compatibility engineering;
the original executable was inspected only to identify its startup requirement.

Evidence: `scratch/runs/20261202-aoe2-live/`. The retained `tested.wasm`,
`source-before.json`, source diff and original-media hash manifest identify the
tested shared checkout, including foreign WIP. This is not a clean-tree claim.
The original EXE and all 95 registered payload files exist and were hashed;
there was no missing game-media failure or fixture download.

## Reproducer and observed branch

The literal argument vector is `startup-command.json`. Run through the common
slot helper and `tools/native-supervise.cjs` with finite deadlines:

```sh
node test/run.js --app=aoe2 --no-build --no-close --quiet-api --quiet-blocks \
  --max-seconds=75 --max-batches=100 --batch-size=50000 \
  --tick-ms-per-batch=100 --repaint-every=10 \
  --trace-api=GetModuleHandleA,GetModuleFileNameA,GetFileVersionInfoSizeA,GetFileVersionInfoA,VerQueryValueA,MessageBoxA,DirectPlayCreate \
  --input=30:click:161:433,90:png:scratch/runs/20261202-aoe2-live/startup.png,91:stop
```

The EULA Accept click is ordinary CLI input. `startup.png` was personally
viewed and shows the exact error. `startup.log` records:

- `DirectPlayCreate` returns zero at caller landing `0x00464f93`.
- `GetModuleHandleA("dplayx")` returns a nonzero handle.
- `GetModuleFileNameA` returns `C:\WINDOWS\SYSTEM\dplayx.dll`, length 28.
- `GetFileVersionInfoSizeA` returns **zero** at `0x00465012`.
- `MessageBoxA` at `0x0047b2c5` displays the DirectX requirement.

`startup-branch.txt` records the original instructions: the version-size result
is moved to ESI at `0x00465012`; comparison with zero and the branch at
`0x00465016` take the failure path `0x00465153`. The intervening DirectPlay
QueryInterface failure path returns before the module/version lookup, so this
trace has advanced beyond the historical Unicode-interface failure. It does
not independently trace that interface's returned object or all its methods.

## Precise open task: AOE2-DPLAYX-VERSION-PROVISIONING-20261202

The shared boot helper mounts a 1,024-byte `staticModule` DPLAYX placeholder
with no RT_VERSION; DPLAYX has no entry in `DIRECTX_MODULE_VERSIONS`.
`placeholder-inspection.json` records its hash and zero resource directory.
The registered app does not provision an installed DPLAYX version resource.
The API returning zero for that file agrees with the current focused tests.
Consequently, a version-reader defect has **not** been established.

Resolve the emulator's DirectPlay component/version provisioning contract:
either establish the implemented component capability and a truthful general
module identity, with positive/negative version and interface tests, or supply
verified original runtime prerequisites through the maintained provisioning
route. Merely adding the historical benchmark's `[4,6,3,518]` tuple would hide
this prerequisite and is not an implemented compatibility repair. No guest
patch, successful stub, fabricated installed file, registry override or
capability override was used here.

Done means the ordinary registered app passes this exact check, reaches its
original Trial Coastal Map through the maintained first-run route, and units
respond to ordinary selection/movement input. Then prove snapshot A/C/R
memory, PNG and all non-META parts, record an actual 8–12 guest-second complete
WARP, verify full hash/counts/segments and exact module twins, and count actual
presentations across all instances before queuing a quiet benchmark.

`scratch/perf-suite/aoe2/recipe.json` is explicitly **game-preparation**;
`perf-blocker.json` contains the open task. There is no qualified capsule or
benchmark queue entry. No CPU, FPS or performance estimate is reported.

The bounded startup scope exited zero after the scripted stop and reports
`leaked:false`; this process exit does not turn the visible startup failure
into a gameplay pass. No box was created (box ID/state/expiry/stop receipt are
all null). No emulator source was changed; only this note is published.

Focused validation: `node test/test-static-dx-version.js` passed 61 checks;
`node test/test-directx-system-files.js` passed. Both ran sequentially under
one common emulator slot and a finite native supervisor, exit zero with no
leaks. These compile the real source, without the source-fixture option.
No code commit or locked-build qualification is claimed for this docs-only
blocker publication.
