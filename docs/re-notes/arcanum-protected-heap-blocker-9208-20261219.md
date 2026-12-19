# Arcanum current-default blocker — 9208, 2026-12-19

**UNREADY: no emulator fix or original run.** Arcanum is the selected Tier A
current-default regression, rather than a new first-play claim. Its historical
crash-site gameplay does not supersede the later documented default-memory
loading failure. The causal dependency remains protected shared heap work.

Evidence: `scratch/runs/open-tier-game-support-9208-20261219/`.
Initial normal pull succeeded at main
`54051ac7cd93605787b6fbb5fc2f8e1ee6927e3e`. No subworkers were launched.
This is Windows 98 emulator compatibility work. Only emulator source,
existing notes/terminal excerpts and read-only file hashes were inspected;
no game disassembly, private-state probe, patch or new licence acceptance.

## Source boundary

The [game note](arcanum-demo.md) records two December 11 original boots
exiting at batch 14,941 before menu after a SYSTEMMEMORY surface failure.
The surviving terminal excerpts independently retain the 1 MiB sparse-envelope
refusal, the 960,072-byte heap refusal, CreateSurface returning `0x8876017c`,
and the later guest ExitProcess(0). That is an error-driven guest shutdown,
not an ordinary player Quit or a successful launch.

The current canonical Git bodies of all five functions below are byte-identical
through their next function boundary to tested December 11 source
`ba9fec2f641d839b5b7733bc0ed605fb791bc99f`:

| Source | Functions and consequence |
| --- | --- |
| `src/10-helpers.wat` | `heap_arena_release_free`: releases the single-block shape, retaining carved arenas because another instance may still link into them. |
| `src/10-helpers.wat` | `heap_sparse_alloc`: attempts the existing current-arena rewind and pressure reclamation; no new retired-carved ownership mechanism. |
| `src/10-helpers.wat` | `heap_sparse_rewind`: requires complete local free-header ownership of the current arena. Zero aggregate live charge does not prove that ownership. |
| `src/09a8-handlers-directx.wat` | `dx_surface_storage_alloc` and `dx_surface_storage_free`: heap storage for the flagged SYSTEMMEMORY path, affine-span validation, existing peer-aware retirement. |

`audit.json` records exact Git/file/body SHA-256s. Equality of these bodies
does **not** prove identical whole-program behavior on today's main; no fresh
runtime regression result is inferred. Physical foreign WIP was not used as
the source of this comparison and remains untouched.

The game note explicitly says: “Those shared heap functions are protected by
the owner; they are not modified.” This worker preserves that boundary.
A safe repair must retire or invalidate every participating instance's private
links before releasing a carved reservation, preserve live peer allocations
and affine pixel storage, and remain correct across snapshots and Worker
retirement. Releasing solely on zero live charge, purging only the caller's
list, returning surface success without storage, or changing the memory/default
configuration would not establish that repair. No such change was made.

## Retained inputs and evidence limits

The installed directory contains **35 files / 268,225,552 bytes**. Each received
a fresh streaming SHA-256 with stable inode/size/mtime checks; no duplicate
media, extraction, download or guest configuration was created. Read the
retained demo EULA, including its restriction on disassembly; no restricted
game inspection followed. These hashes identify present bytes, **not** a fresh
comparison against the absent historical all-media pinset.

At the December 11 run's named paths, `media.json`, `analysis.json`,
`diagnostic/oom-samples.jsonl` and both native `receipt.json` files are absent.
Its result metadata and both terminal excerpts survive and were hashed.
The source archive named by the old preparation helper is also absent.
No opaque archive search, recovery-helper execution, historical capture
reconstruction or closed endpoint contact followed. Historical arena counts
in the game note remain reported historical observations, not re-audited raw
facts. Any existing recovery archives/maps and RAW donors are preserved.

No original was admitted: the causal source boundary is protected and there
is no tested repair to justify repeating the same boot. Initial free disk
was 1,522,331,648 bytes; the audit later observed 1,513,480,192 bytes. No
snapshot/WARP storage was admitted from that small margin above the 1.5 GB
floor. No emulator locks, native game scope, screenshot, menu, gameplay,
ordinary Quit or native receipt belongs to this task. No RED/GREEN, emulator
test or locked build is claimed for this documentation-only result.

## Follow-up and performance

The [perf entry](../perf/recipes/arcanum_demo/protected-heap-9208/README.md)
is one UNREADY preparation and zero runnable measurements. A future scoped
repair needs the protected allocator work authorized and assigned, the exact
raw allocation/ownership evidence restored or a separately authorized fresh
bounded observation, and original-media identity checked against the recovered
pinset. It must demonstrate a causal baseline RED/final GREEN and an original
loading/gameplay consequence before promotion. It must not repeat the old
closed/UNKNOWN endpoints or substitute Wine reference behavior.

All game state, defaults, guards, foreign WIP and unrelated held scopes remain
unchanged. No benchmark box or deployment: box ID/state/create/delete/expiry/
stop receipt are all null. The worker publishes only its dated note and
preparation, reports the blocker, releases ownership and seals result.json last.
