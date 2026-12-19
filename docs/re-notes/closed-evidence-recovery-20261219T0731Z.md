# Closed evidence recovery and MCM media, 2026-12-19

This housekeeping restored enough disk room for the fresh Motocross Madness
task while preserving the original evidence bytes. No emulator code changed,
game behavior was validated or performance improvement measured by this work.
Active game inputs, canonical replay capsules, snapshot/RAW dictionary donors,
existing recovery maps and frozen actions were excluded.

| Scope under `scratch/runs/` | Work | Allocated-space result |
| --- | --- | ---: |
| `coordinator-idle-rollouts-20261219T0731Z` | Eight terminal, processed worker logs, idle at least 120 minutes, archived as standard gzip | 14,622,720 bytes net before final receipt/publication metadata |
| `coordinator-closed-drakan-texts-20261219T0736Z` | Three closed text/log files archived losslessly | 6,799,360 bytes gross before metadata |
| `coordinator-claw-derived-warm-20261219T0739Z` | Two decoded working copies retired after comparison with their already retained compressed recording | 28,540,928 bytes gross before metadata |

Each scope retains its inventory, helper and durable recovery map. Full byte
comparison in an independent child precedes raw retirement. Stable file
identity, a single link and a privileged process-FD census with zero errors
and no readers are required. The parent then independently decodes every
retained archive and checks complete length and SHA-256. Separate `-postcheck`
directories hold these checks. No global before/after free-space delta is
claimed while other workers write.

## Reading and restoring old evidence

For the eight mapped Codex rollouts, `zcat -f` and `zgrep` can inspect either
plain or gzipped logs. Before resuming a thread, `gunzip` its exact mapped
`.jsonl.gz`, as in AGENTS.md. All opaque original bytes, not just parsed
events, passed cold comparison and the parent's complete gzip CRC/hash check.

Three historical Drakan paths now require explicit restoration before an old
artifact verifier or other raw consumer:

- `drakan-current-world-9152-20261219/archive-list.html`
- `drakan-loading-api-9168-20261219/stdout.log`
- `drakan-loading-api-9168-20261219/controls.jsonl`

Their prefixes are `scratch/runs/`. Restore one exact absolute path with:

```sh
node scratch/runs/coordinator-closed-drakan-texts-20261219T0736Z/recover.cjs ABSOLUTE_RAW_PATH
```

The helper refuses an existing destination, corrupt bytes and insufficient
space. It restores the recorded mode, owner and timestamps. Previous result
files and their historical hashes remain unchanged; their raw inputs must be
restored before rerunning a consumer.

For Claw, only these two derived working copies were retired:

```text
scratch/runs/claw-perf-suite-20261215T6396/raw-warm/window.warp
scratch/runs/claw-perf-suite-20261215T6396/raw-warm/window.warp.s1
```

The complete `capture-warm-v2/window.warp.gz`, `.s1` and transport manifest
remain unchanged. The maintained gzip reader authenticates both compressed
segments, verifies their linkage/END and recreates all **28,530,112 raw bytes**.
The child compared every byte with the old working files before retirement;
the parent checked both complete decoded hashes afterward. The selected
canonical `raw-suite48-default` replay and all RAW dictionary donors were
untouched. No replay semantics were revalidated or warm/cold equality claimed
by this storage operation. Restore both old working paths before use:

```sh
node scratch/runs/coordinator-claw-derived-warm-20261219T0739Z/recover.cjs
```

That helper requires space for the complete restored chain above the owner
floor plus its reserve. It verifies all retained input hashes before writing.
The initial retirement attempt used only the newer completion supplement;
the older Claw completion was correctly present in the central ledger. The
lookup was corrected to check both ledgers before any raw file was changed.

## Original Motocross Madness prerequisite recovered

The previous 8536 task had no registered media. A different public
[Archive.org trial package](https://archive.org/download/MotocrossMadnessDemo/MotocrossMadnessDemo.zip)
now supplies all **311 original cabinet members**, 45,460,823 expanded bytes.
ZIP CRC and the complete original cabinet integrity check pass. This does not
establish publisher authentication or prove gameplay.

Evidence: `scratch/runs/coordinator-mcm-media-20261219T0728Z/`.

| Item | Bytes | SHA-256 |
| --- | ---: | --- |
| Retained `MotocrossMadnessDemo.zip` | 19,711,156 | `57489edca8a2e25c96fd64056950b7e531d39bc9719747379550f2876d309756` |
| Original ZIP member `msmcm.exe` | 19,928,112 | `28bdaf2ca25312dc8ebd52947c37ceebacc77dfbe681d25c460141f596f12ed2` |
| Game `MCM.EXE` | 1,029,632 | `f0370d1d526be46eaf6ea5f941f185a393a8432baec695e1529f8672a314a71b` |

The game EXE exactly matches the historical registered identity. The root
checked it in RAM without running it or the installer. Worker 9184 restored
and hashed all 311 assets in the registered hierarchy, then separately started
the finite gameplay task. Its result owns any gameplay/closure claim.

The unpacked SFX is itself an exact derived ZIP member. The root cold-restored
all 19,928,112 bytes to a control file and compared them before removing only
that control. Worker 9184 later retired the derived SFX after closing its
reader and recording zero-FD, stability and recovery-map checks. The ZIP is
retained. Before any future raw-SFX consumer, restore it with:

```sh
node scratch/runs/coordinator-mcm-media-20261219T0728Z/recover-sfx.cjs
```

The separate `coordinator-mcm-sfx-recovery-20261219T0733Z/result.json` records
this recovery proof and the distinction between root testing and worker
retirement. Preserve the ZIP and every referenced map/helper. Old scopes and
their guards were unchanged; no blocked download challenge was bypassed.
