# Total Annihilation runtime entry

`tools/ta-runtime-entry.cjs` connects a recovered dispatcher to an actual child
under an authenticated `tools/native-supervise.cjs`. Its original
`test/control-session.js` attaches to that supervisor's existing pipes; it does
not spawn a second runtime. The dispatcher owns command validation, exact ACKs,
batch continuity and terminal send retirement. The adapter owns source loading,
identity verification, transfer, cancellation and independent closure collection.

`create({root, records, dynamicImports, node, inputs, dispatcher, control, native,
guard})` requires authenticated records with absolute `file`, `sha256`, `base64`,
optional `bytes`, and `format` (`cjs`, `esm`, or `json`). It copies records into a
private Map and uses private module caches. Relative imports cannot read the
working tree or global require cache. Builtins use the pinned Node executable;
unprepared packages fail. Every dynamic import and ESM static edge must explicitly
pin `{from, specifier, to, sha256}`. Matching paths alone grant no dynamic edge.
Node needs `--experimental-vm-modules` for these imports.

`run({entry, args, plan, outputRoot, runDirectory, totalMs, ackMs, signal})` is
one-shot. `totalMs` must be finite and at most180000. The original source records
are checked again in the child after a one-shot fd3 pipe transfer, before entry
execution. Node, module, snapshot, media and recovery-input hashes supplied as
`inputs` are rechecked before launch; the child also checks the Node version.
No source tree or transfer file is written. Inherited Node preload options are
cleared. Nested process and Worker starts are refused because they would lose the
authenticated closure. Any future route requiring them needs explicit integration.

`guard(bytes)` must be a sticky measured-allocation guard. The adapter reserves
the transfer size plus262144 bytes for native receipts before launch and calls
`guard(0)` at read-only boundaries. The native receipt directory must be fresh.
The caller owns admission policy and must acquire any required emulator slots
before an authorized game run; this entry does not acquire slots. The output
directory and any screenshot storage must also be admitted by that caller.

Closure observers and an independent watchdog are installed before fallible setup.
Failures carry `error.result` with dispatcher and native receipts and observed
close, stdout EOF, stderr EOF, kill0 absence and Linux `/proc` absence. Cancellation
retires later sends, terminates the child and awaits those observations. No
failure sends an extra control command. Before-spawn failures have no child.

Focused loader checks:

```
node --experimental-vm-modules tools/ta-runtime-entry.test.cjs
```

The exported `authenticSuite` accepts recovered source records and fresh storage
and receipt paths from its caller. The1542 evidence run reconstructs115 guest
and4 native records from original Git plus retained patches (118 unique original
paths), and authenticates the final1534 dispatcher bytes. Eight actual children
exercise the181-command25896..33653 plan, ACK drift, exit, timeout, cancellation,
setup failure, denied dynamic import and missing private source. Original native supervisor/proc, control
session and guest-clock functions execute. Other recovered sources, including the
full guest runner and child-observation helper, are authenticated but not executed.
The authored child returns protocol fixture values and creates no images.

This verifies the runtime loader and adapter integration without a game boot or
snapshot restore. It establishes no gameplay, target identity, order consequence,
new kill, performance measurement or full guest-route qualification.
T-797f7d86-2926-4c12-9343-2d1e89762b43 remains linked as recovery preparation;
the frozen perf-suite recipe is unchanged. Current CPU timing is unavailable.
Qualified inputs and all OPEN, UNKNOWN, refused, SQLite and rejected-action scopes
are preserved. No slots, boxes, workers, media copies, WARP or new snapshots are
needed by these finite fixtures.
