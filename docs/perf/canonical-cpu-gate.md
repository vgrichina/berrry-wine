# Canonical three-game quiet CPU gate

Run with Node 24 (the retained snapshots require native zstd):

```sh
/home/user/.nvm/versions/node/v24.18.1/bin/node tools/canonical-cpu-gate.cjs plan
/home/user/.nvm/versions/node/v24.18.1/bin/node tools/canonical-cpu-gate.cjs run scratch/runs/NEW_ID
```

The maintained manifest `tools/canonical-cpu-gate.json` pins the existing RA95,
BG2 and Solitaire recipe/module/WARP/segment/work identities, strict FULL hash
and both all-global endpoints. Planning rehashes original capture evidence,
WASNAPs and modules using `perf-suite.js`; the queue must contain all three
games before allocation. No game admission or source checkout goes to Boat.

One `wine-bench-*` box runs five repetitions per game on each of V8 and
SpiderMonkey, sequentially. `bench-box.js` enforces the global two-box cap,
independent finite watchdog, server TTL below three hours and verified archive.
Only WARP inputs, WASNAPs, modules and standalone replay tools are uploaded.
Every remote result is SHA-256 sealed and its download checked before STOP.
Retained evidence includes CPU model/core count, engine ELF hashes/versions,
module hashes, create/expiry/stop timestamps and stop operation receipt.
No scheduler is installed.

CPU is the median of five integer wait4 USER+SYS receipts for the whole engine
process and all threads. Startup, compilation, restore, tier-up and verification
remain included. USER and SYS shown alongside the median come from the same
middle receipt. Normalization uses original SNAP/END guest-clock and audited
presentation deltas: RA95 10032ms/146 events; BG2 9820ms/296 events; Solitaire
10000ms/two GDI changed-display publications. Solitaire logical game frames
are null. Publication cost is explicitly labelled; it is not logical FPS.

The first invocation establishes a three-game baseline, with no historical
regression or optimization claim. Existing two-game baseline records are not
rewritten. To compare a later invocation against that baseline:

```sh
/home/user/.nvm/versions/node/v24.18.1/bin/node tools/canonical-cpu-gate.cjs run scratch/runs/NEW_ID scratch/runs/PREVIOUS_ID
# Recheck retained results without allocating or executing any engine:
/home/user/.nvm/versions/node/v24.18.1/bin/node tools/canonical-cpu-gate.cjs compare scratch/runs/NEW_ID scratch/runs/PREVIOUS_ID
```

Comparison re-admits raw process custody, termination, FULL correctness and
both global endpoints, hashed perf-suite records and remote transfer proofs;
it does not trust stored medians. A strictly greater than 3% increase is a
regression (exit 1), with the invocation Git commit range in every row. Exact
3% passes. Changed module/capture/work/engine ELF/version/flags, CPU host class,
runner, counter or CPU scope is incomparable (exit 2), with no percentage or
improvement claim. Default jsvu releases are recorded and checked against the
manifest's immutable engine identities; an updated release cannot silently
become a comparable result. A new approved cohort requires a deliberate
manifest update and new baseline. A completed first baseline or passing
comparison exits 0. Setup/admission failure exits 1 and never qualifies CPU.

Tests use synthetic data only:

```sh
node --test test/test-canonical-cpu-gate.cjs test/test-bench-box-globals.cjs
node test/test-bench-box.cjs
```
