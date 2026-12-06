# LF2 / Solitaire native profiles: default retention gate

No shared interpreter hot path was established. Run
`scratch/runs/lf2-solitaire-native-hotpath-profiles-20261206T1823/`
closed before allocation with **zero native profiles**. No function, native
disassembly, implementation hypothesis or performance gain is claimed.

The read-only preflight observed **1,506,779,136 bytes** available on `/home`.
`tools/wasm-replay-profile.cjs` uses `packClosedEvidence`'s default
**1,560,000,000-byte** guard; availability was below even that guard.
Four capture allowances of 10,893,247 bytes, 2,000,000 bytes for metadata and
a 4,096-byte write cushion require **1,605,577,084 bytes**, a
**98,797,948-byte shortfall**. The four allowances form a 43,572,988-byte
batch cap, based on the retained single-SM proof, not a demonstrated size
bound for this batch. Future captures could exceed it. The earlier 1735
planning threshold of 1,545,577,084 bytes omitted the default retention
guard and cannot admit this task. Neither guard nor owner floor was lowered.

The queued-by-description batch is authentic LF2 stock combat plus unchanged
Solitaire1656, each under V8 and SpiderMonkey, on one quiet box. No remote
queue was submitted. `inputs.json` freshly verifies 46 referenced files,
including exact recipes, modules, replays, snapshots, segments and sidecars.
Recipes remain the 1710 LF2 entry and 1656 Solitaire entry, not older reduced
canonical captures. Both module schemas contain 4,412 actual mutable globals;
both sidecar endpoints retain one actual instance, all 4,412 global entries
and the expected full 536,870,912-byte memory digest. Hashing and schema checks
did not instantiate either module or alter any input, ABI or expectation.
Strict runtime checks are inherited from the 1710 batch's 20 verified samples,
including both memory/global endpoints and strict FULL replay verification;
they were not rerun. Two-word memory digests are not collision-free equality.

Existing CPU baselines include startup, compilation, restore, tier-up and
verification across all engine threads. They cannot establish replay function
cost. An admitted native batch must preserve acknowledged monotonic enable
bounds after initial state observation and disable bounds before final state
observation/END verification. Compiler-thread samples inside those bounds
still need separate attribution. No phase attribution exists in this run;
native sampling support on a fresh box remains untested. Static disassembly
cannot replace these missing profiles. Retained phys80 candidate060039 remains
**WITHDRAWN** for an incompatible canonical suite.

Validation: the run-local `preflight.cjs` passed all 46 streamed identity
checks and module/endpoint schema assertions. Documentation only; no build
required. Box ID/state/create/expiry/STOP receipt/deletion/watchdog are all
**null**. No game, local timing, emulator slot, worker, remote action, cleanup,
credential read or public deployment occurred. Next admission must cover the
unchanged default guard plus the entire four-capture retention plan before
arming an independent watchdog and creating a box.
