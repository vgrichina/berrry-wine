# Captain Claw: compact checkpoint snapshot, 2026-12-02

Run `scratch/runs/20261202-claw-compact-checkpoint-snapshot/` reconstructs the
ordinary La Roca route from `c9f1fb5a8`, saves its own fresh checkpoint, and
passes the maintained full-state save/restore verifier on Node **20.20.2**.
This is compatibility testing of the Windows 98 WebAssembly emulator using
original game media and normal guest input. No historical module, foreign
save, guest patch or cheat was executed. Reaching the already established
black skull flag again is preparation, not new flag progression.

## Save, exact restore and visible continuation

The scheduled input is a transcription of the first-checkpoint controller's
ordinary click, arrow, Space and Ctrl requests, preserving order and batch
positions. At **2009**, `checkpoint.png` shows the raised black skull flag,
living Claw beside its barrel, health **65**, ammunition **10**, score
**24000**, and two lives. This capture was personally inspected.

The maintained CLI request is `--snapshot-save=2010+20:.../verify/S.wasnap`.
It saved at **2010**, without sliding or any refusal. The retained snapshot
is **6,551,880 bytes**, SHA-256
`643c36b5300190ed0018f3bb9ce5df9eb8673152103de971144621134d19ee27`.
Node 20 uses maintained portable codec 2, zlib-wrapped DEFLATE, from
`3e03159d4`; schema, refusal, fingerprint and hash checks were unchanged.

`tools/snapshot-verify.js --at=2010 --k=20 --slide=20` passed all three
maintained scopes: A boots and saves, C restores only this fresh S, and R
restores S and saves an immediate round trip. A and C stop at **2030** with:

- identical full 512-MiB memory hashes `f2dcb7da:b1c9798b`;
- **23,956** guest import crossings and digest `660dac2f:635802c6`;
- identical digests for **19** registered host parts and identical end PNGs;
- round-trip equality of every non-META chunk, including all **4,322**
  mutable globals in **each of the two actual instances**, main and cooperative
  thread, and the complete sparse memory image, including zero-page state.

The run-local check additionally compares META after removing only `savedAt`;
all other META fields match. It retains all 23 chunk hashes and both META
timestamps. The verified duplicate S2 was removed after comparison; S remains.
This is duplicate retention cleanup, not omission of a failed comparison.

Ordinary Right down at **2012**, up at **2020**, produces the personally
inspected `verify/C.png`: Claw stands further right, the same raised skull
flag is visible to the left, health remains **65**, ammunition **10**, and
score becomes **24200**. `verify/A.png` is byte-identical. Movement after
resume is established; respawn behavior and level completion are untested.

The snapshot contains that queued, balanced 2012–2020 movement. Future routes
must account for it; it is not an input-free parked save. The exact original
input schedule is retained as `input.txt`, with invocation in
`verify-command.json`. To resume without replaying the approach, from this
checkout use the same execution settings:

```sh
node test/run.js --no-build --app=captain_claw_demo \
  --wasm=scratch/runs/20261202-claw-compact-checkpoint-snapshot/current.wasm \
  --screen=640x480 --batch-size=10000 --tick-ms-per-batch=100 \
  --entropy-seed=42 --wall-clock-ms=946684800000 --repaint-every=1000000 \
  --quiet-api --quiet-blocks --no-close --stuck-after=0 \
  --snapshot-load=scratch/runs/20261202-claw-compact-checkpoint-snapshot/verify/S.wasnap \
  --max-seconds=650 --max-batches=2031
```

Any later execution still needs its own disk reservation, available weighted
slot and finite native supervision. The command above is a recovery recipe,
not an authorization to start another scope after this task stops.

## Provenance, checks and resources

The full locked current-source build passed. Its fresh module is
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
All 152 compiler inputs match the compiler facts. Current allowed DirectX
source matches `cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7`.
All four original media files match their pins before launch, at actual reads
in A/C/R, and afterward. Source/module read observations, relevant binary
diffs, compressed compiler facts and exact input are retained; no media or
source-tree archive was copied. The CLI's ordinary import relocation is not
a game modification.

Format/compression/corruption, codec, refusal allowlist, bounded slide,
session fingerprint/schema rejection, census configuration, maintained
control save/restore, control-session lifecycle, VFS settle and thread settle
checks passed. An additional untracked shared
`test/test-keyboard-state-snapshot-contract.cjs` failed to compile its extracted
fixture: unknown `$input_sync_toggles`. That failure is preserved in
`focused.log`, reported on the board, and was neither retried nor edited.
It is not represented as a passing full test suite or a Claw runtime fault.

The released-worker-space-recovery board outcomes and durable receipt were
checked within the finite 60-second coordination window: **20,279,296 bytes**
reclaimed without deleting unique evidence. Before game launch, free disk
was **1,565,192,192 bytes**, exceeding the reserved **12,000,000-byte** retained
cap plus **1,530,000,000-byte** guard. The native integrated disk monitor's
minimum was **1,550,008,320 bytes**, with no trigger or error, above the
1.5-GB hard floor. The verifier temporarily wrote the duplicate S2 needed for
the exact round-trip comparison; it is not retained. All selected captures,
snapshot, fresh module, scripts, diffs, logs and final metadata together stay
within the 12-MB retained cap.

One non-bigMemory app used one available global flock slot, with A/C/R
serially supervised **17:44:50.194–17:45:08.879 UTC**. Each CLI scope had a
650-second internal bound; native supervision was bounded below 12 minutes.
A/C/R exited 0; the supervisor exited 0, `leaked:false`, and every tracked PID
is absent. The slot is released. Scheduled CLI actions use no external
control endpoint or outstanding request promises. No stale endpoint, queue
yield, browser, profile, download, worker, benchmark box or deployment.
Box ID/state/expiry/create/delete/stop receipt are all null.

## Preparation only

All **127** pre-existing files in `scratch/perf-suite/captain_claw_demo/`
remain byte-identical, and the canonical measurement recipe still loads.
The new nested `compact-checkpoint-snapshot-20261202/captain_claw_demo/recipe.json`
is explicitly `game-preparation`; default measurement loading refuses it,
and explicit preparation loading accepts it. It borrows no prior timing.

This S-only save/restore is **not WARP or performance qualification**. No
WARP, WARP END, original WARP guest-millisecond denominator, presentation-event
denominator or quiet-engine CPU receipt was produced. Those values remain
missing. The established canonical WARP alone is **27,180,628 bytes**, larger
than this entire retained cap; a smaller full WARP fit was not established,
so none was allocated. No CPU timing or FPS result is claimed from this box.
