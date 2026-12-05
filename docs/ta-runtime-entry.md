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
Nested process starts are refused. Worker starts are refused except for the
explicit fresh desktop startup probe described below. Further nested routes need
explicit integration with the authenticated closure.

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

`run({entry: root + '/test/run.js', args: [], startupProbe, ...})` advances
past that rendering validation to the original registered CLI startup. Supply
`startupProbe: {arguments, module, snapshot}`. `arguments` pins the retained
original argv JSON with absolute `file`, `bytes`, `sha256` and `base64`;
`module` and `snapshot` are absolute file pins with `bytes` and `sha256`.
All three must also be present in `create`'s `inputs`. The parent verifies
them before spawn, the launch digest authenticates their transfer, and the
child independently hashes the named module and checkpoint. The original
argv's `--require`, historical helper path and `test/run.js` prefix are parsed
as data; that helper never executes. The remaining arguments pass unchanged
to the unmodified original CLI, subject to a finite startup option allowlist.

The original registry, CLI, failure cleanup and snapshot-session functions
execute through the private source Map. A wrapper observes the original
snapshot constructor's arguments and calls it unchanged. The result records
the registered EXE, required HPI mapping, original snapshot path, active session
and clock fingerprint. The CLI filesystem has no live-source/media fallback:
only existence checks for the authenticated module succeed, and its module
read throws a unique fence error. Qualification requires the original error
handler to receive that exact error. No module bytes reach the CLI, no guest
memory is allocated, and the snapshot is never decoded or restored. Snapshot
content compatibility, input dispatch, later media mounting and nested runtime
transfer beyond the desktop startup probe remain OPEN. The launch uses the adapter's sanitized current
environment; historical environment identity remains UNKNOWN.

Focused loader checks:

```
node --experimental-vm-modules tools/ta-runtime-entry.test.cjs
```

`prepareSystemData({root, records, readFile, exists, codePage})` resolves the
original authenticated `process-boot` and `font-substitutions` modules together.
It prepares the original system-data list, bitmap fonts, substitution config,
scalable faces and available optional code-page faces. It returns fresh launch
pins (bytes, SHA-256 and base64) and explicit absent optional system files;
required read failures are collected before launch. The caller must enforce
those pins and absences in its filesystem wrapper. A caller recovering fonts
from Git can supply `readFile` and `exists` without consulting live font bytes.
These are current launch identities, not invented historical data pins.

`sourceFilesystem(records, fallback)` authenticates the complete source set
before exposing `fs`. Pass that filesystem as both `fs` and `node:fs` overrides
to `sourceLoader`. Exact absolute source paths return copies of the original
authenticated bytes through `readFileSync`, including string/encoding-object
forms; `existsSync` recognizes those same paths. Hashing does not strip BOMs,
normalize line endings or add final newlines. Duplicate, mismatched and
noncanonical identities refuse. Record mutation and returned Buffer mutation
cannot change future reads. `accesses` returns an independent audit copy;
`close()` retires reads and releases the private byte Map.

Unknown paths delegate only to the caller's separately restricted data
filesystem. Omitting that fallback refuses unknown reads; this helper does not
grant access to live source files, packages or media. The caller must enforce
its data pins and filesystem policy independently. Source identities remain
the original recovered pins; new data or helper dependencies need explicit
fresh identities.

The December 5 authenticated-source run audited the original runner and
observer hashes together with all 14 `comRuntimeSourcePin` members. All 16
reads used authenticated original bytes. The unmodified original CLI reached
its first `WebAssembly.Memory` constructor, where a deliberate fence prevented
allocation; its original catch received the exact fence. All 27 system mounts
also succeeded. A separate single supervised game scope restored S25896 and
returned exact ping and PNG ACKs. Its enclosing execution then exited 143 and
the native supervisor recorded incoming SIGTERM before gameplay input. The
sender is unknown; no retry or Hammer consequence is claimed. See
[the source bridge note](re-notes/ta-authenticated-source-startup-20261205.md)
and [the earlier system-data note](re-notes/total-annihilation-system-data-startup-20261205.md).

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

The1604 startup run uses the retained original hammer-support argv and the
same115 guest plus4 native records (118 unique paths). Its finite authentic
child reaches the registered TA manifest and snapshot-session setup before the
module-read fence;87 private modules load. Seven final startup children cover
that path, missing original registry, missing snapshot process-tree source,
corrupt argv transfer, argv plus pin drift, cancellation and setup failure.
Five before-spawn negatives cover corrupt argument bytes, absent input pins,
pre-cancellation, input drift and a missing input file. Every child has close,
both EOFs and independent finite kill0 plus `/proc` absence checks. The original
181-command dispatcher regression plan remains25896..33653. This is startup
resolution qualification only; it does not qualify restoration or gameplay.

This verifies the runtime loader and adapter integration without a game boot or
snapshot restore. It establishes no gameplay, target identity, order consequence,
new kill, performance measurement or full guest-route qualification.
T-797f7d86-2926-4c12-9343-2d1e89762b43 remains linked as recovery preparation;
the frozen perf-suite recipe is unchanged. Current CPU timing is unavailable.
Qualified inputs and all OPEN, UNKNOWN, refused, SQLite and rejected-action scopes
are preserved. No slots, boxes, workers, media copies, WARP or new snapshots are
needed by these finite fixtures.

The1714 completion run authenticates the same115 guest and4 native records
(118 unique original paths) and181-command dispatcher. With
`workerProbe: {directory: freshAbsolutePath}`, startup creates one original
desktop authority and two original desktop clients, including the unmodified
CLI's prepared client. Each Worker receives an independently authenticated
private source Map. Runtime data uses Node structured clone: the authority's
ready buffer must retain its shared type, declared byte length and alias to the
separately transferred buffer. Mutable shared contents are excluded from the
metadata digest. This preserves communication while keeping repeated metadata
digests stable after writes. Worker messages retain shared views and Maps.

The transport directory stays in the admitted run root. A fresh short temporary
symlink keeps Unix socket names within the platform limit; closure removes both
the directory and alias. The original startup catch is awaited with a finite
two-second deadline, including its asynchronous desktop cleanup. The probe
qualifies a fresh current child context; historical transfer remains UNQUALIFIED
and historical environment remains UNKNOWN.

Ten Worker checks cover real shared writes and message handoff, stable metadata,
corrupt payload/source pins, lost or replaced backing, copied buffers, byte-size
and endpoint drift, throwing and stalled entries. Seven authentic Worker-startup
children, seven dependency children, seven startup-regression children and eight
dispatcher children pass, including the181-command25896..33653 plan. Every
supervised child has close, both EOFs and independent kill0 plus /proc absence
checks. No guest, snapshot restoration, battlefield observation or reinforcement
order was attempted. Gameplay remains OPEN and CPU time is unmeasured.
Evidence: scratch/runs/ta-original-startup-fix-20261205T1714/.

The December 5 argv completion supersedes the1714 probe's added
`--spawned-child` and third-client expectation. Startup now passes every original
execution argument unchanged, in its original order, after the historical
preload prefix is removed as data. The fresh desktop uses its explicit
environment endpoint. Before the module-read fence, the ordinary CLI creates
no client: the probe's original authority and client are the two Workers.
The snapshot fingerprint remains strict. Reading only the retained checkpoint's
authenticated raw META proves the unchanged argv matches its saved fingerprint;
appending `--spawned-child` does not. No guest memory or snapshot payload is
decoded by this check.

A nonzero integer child exit before the first control reply now reports
`startupFailure: {phase, code, signal, stderrTail}` on `error.result`. Its final
4096-character stderr tail is also included in the error message after stream
drain and child closure. Signal termination and ACK/total deadlines retain their
protocol errors, observed exit/signal and supervisor termination cause; they are
not classified as spontaneous nonzero startup exits. No diagnostic issues a
control command. Native supervision uses `/home` with a1560000000-byte floor.

Completion evidence and the exact qualification limits are recorded in
[the argv completion note](re-notes/ta-startup-argv-completion-20261205.md).
