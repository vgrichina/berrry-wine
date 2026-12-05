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

`preparePngjs({root, records, lockBytes, archive, guard})` authenticates the
original Git lock's pngjs7.0.0 SRI archive using the maintained
`quake2-authenticated-package.cjs` parser. It admits at most8MB of decoded
archive and returns private source records plus exact `packageImports` edges
from `test/run.js` and `lib/raster-canvas.js`. Append those records and supply
those edges to `create`. Each edge pins `{from, specifier, to, sha256}`;
installed packages and global caches cannot satisfy a missing edge or member.
Internal package imports use the same private relative resolver. This is the
production import bridge for both ordinary `run` and finite dependency probes.

`run({entry, args, plan, outputRoot, runDirectory, totalMs, ackMs, signal})` is
one-shot. `totalMs` must be finite and at most180000. The original source records
are checked again in the child after a one-shot fd3 pipe transfer, before entry
execution. Node, module, snapshot, media and recovery-input hashes supplied as
`inputs` are rechecked before launch; the child also checks the Node version.
No source tree or transfer file is written. Inherited Node preload options are
cleared, as are inherited `WINE_*` runtime overrides. A SHA256 embedded in the
child launch authenticates the entire fd3 transfer independently of its records,
including the package edges; changing both source and its internal pin fails.
Nested process and Worker starts are refused because they would lose the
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

`run({entry: root + '/test/run.js', args: [], dependencyProbe: true, ...})`
uses that same supervisor, transfer and loader, without a control dispatcher.
It loads the unmodified original CLI with `--no-build` and an invalid
`--gl-renderer` value. The original CLI executes its top-level imports and
stops at its existing validation before auto-build or main. The probe requires
both original PNG import edges and successful original canvas/renderer loads,
constructs the original renderer and offscreen canvas, composites two authored
pixels and PNG-encodes/decodes them through authenticated original functions.
It returns `dependency` with the exact selected imports, loaded module paths,
pixels and PNG digest. Nothing is written as an image. This is dependency
qualification, with no guest execution or gameplay claim.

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
session and guest-clock functions execute. In that1542 run, other recovered sources,
including the full guest runner, were authenticated without executing them.
The authored child returns protocol fixture values and creates no images.

The1556 dependency run additionally executes the unmodified original CLI import
path:82 modules load, including22 PNG package modules. Seven supervised children
cover the selected rendering path, missing member, missing package edges,
corrupt transfer, source plus pin drift, cancellation and setup failure. Every
child has close, both EOFs and independent finite kill0 plus `/proc` absence
checks. Source corruption, wrong edge pins, input drift, pre-cancellation and
archive corruption also refuse before spawn. The eight dispatcher regression
children still pass, including the181-command plan. The historical installed
package's observed hash remains UNKNOWN: package provenance here is the
original Git lock's SRI archive. Later guest startup and child/Worker routes
remain unqualified.

This verifies the runtime loader and adapter integration without a game boot or
snapshot restore. It establishes no gameplay, target identity, order consequence,
new kill, performance measurement or full guest-route qualification.
T-797f7d86-2926-4c12-9343-2d1e89762b43 remains linked as recovery preparation;
the frozen perf-suite recipe is unchanged. Current CPU timing is unavailable.
Qualified inputs and all OPEN, UNKNOWN, refused, SQLite and rejected-action scopes
are preserved. No slots, boxes, workers, media copies, WARP or new snapshots are
needed by these finite fixtures.
