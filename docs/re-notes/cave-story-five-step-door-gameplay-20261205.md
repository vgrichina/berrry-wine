# Cave Story request-wide five-step ACK repair, 2026-12-05

Tasks T-797f7d86 / T-c2cdfca7. Evidence is
`scratch/runs/cavestory-five-step-door-gameplay-20261205T200038/`.
The maintained controller repair is published in `7707c17aa`. The single fresh
normal S2700 restore passed and ordinary input responded in Start Point with
health 3. First Cave and the canonical gameplay capture remain incomplete:
the native supervisor received SIGTERM at 20:11:08 UTC, sender UNKNOWN,
and closed the game at batch 2772. CPU_NULL. No second game was launched.

This implements ordinary Windows 98 guest input compatibility inside the
WebAssembly emulator, never real-user capture. No guest patch, Wine reference,
worker, benchmark box or public deployment was used. Historical UNKNOWN
attributions and rejected scopes remain unchanged.

## Maintained repair and verification

`tools/cave-story-controller.cjs` validates the complete copied outbound
request before transport: total step credits must be at most five, including
all grouped step commands. Invalid groups are rejected, never split and
executed. Steps require explicit positive safe integers. Unsupported actions
and non-game key commands are refused. A nonce-only request checks identity
before each action request grants any credits. A pending ACK excludes another
request, and transport uncertainty, identity failure or ordinary quit closes
the controller permanently. A move can hold ordinary keys over several
separate five-credit requests, each acknowledged and logged before the next;
it releases keys and consumes a final one-credit batch at the action boundary.

`test/test-cave-story-controller.cjs` covers grouped 6/40-credit rejection
before any transport, malformed credits, unsupported free-run actions, nonce
failure before guest credits, balanced movement, serialization and closed
scopes. Focused controller tests and `flock /tmp/wine-build.lock bash
tools/build.sh` passed before the explicit own-path code commit and immediate
strict SSH pull/push. Production input source checks and all 215 recorder
terminal-boundary checks also passed. A first terminal-test invocation used
an incorrect `.js` suffix; the actual `.cjs` test passed afterward.

The first harmless fixture queue expired after 180 seconds without acquiring
a slot, starting a guest or opening an endpoint. Its receipt remains separate.
A distinct harmless scope later acquired slot 2. Its automatic driver tested
the maintained controller against the actual original CLI: both grouped 6/40
requests were rejected before any fetch, the initial batch remained zero,
balanced Left/Right/Z/Up pulses advanced to batch 20, and every actual request
granted at most five total steps. A normal checkpoint saved at batch 10.
The tiny heavy WARP spans 10–12; END and closed writer descriptors were
verified before ordinary quit. Native exit 0, no tracked leaks. Both scanner
worker aliases passed independently. These fixtures do not qualify gameplay.

## Exact input and observed fresh game

The immutable input remains
`scratch/runs/cavestory-current-gameplay-perf-20261205T182441/S.wasnap`,
SHA-256 `2c80be7f3cfd810817c3c92b4a693db7d63e640daf2afa3d70ea665cbb7c08ba`.
Each output flag was changed individually. The final argv input had to exist,
match that exact path/hash, and differ from every absent output, both before
admission and immediately before native launch. The rename/collision regression
passed. Reused the prepared 9,166-file inventory and four supplemental pins;
nine changed inventory entries are unrelated tools/tests, with original pins
retained. Actual runtime reads remained pinned. No generic source census,
source-tree snapshot, media copy or module copy was made.

The game acquired slot 2 at 20:10:36 UTC, weight one, 512 MiB, with limits
180 seconds queued / 600 seconds runtime / 780 seconds overall. The normal
loader restored batch 2700, 4,343 pages, two instances and 19 host parts.
The persistent controller granted 30 batches of Right+Z through separate
five-credit ACKs, released both and consumed one release batch, then granted
20 Right batches, released it and consumed one release batch, followed by
20 quiet batches. Last acknowledged batch: 2772. All key edges were balanced.
Every actual request had at most five total credits.

Personally viewed `restored.png` (despite its filename, it is the post-jump
observation at 2731) and `shelf.png` at 2772: the character moves right from
the central platform toward the lower step beside the refill/save shelf.
Both images remain Start Point with health 3. No First Cave door transition,
weapon pickup or enemy consequence is claimed. The later leftward movement
and capture helpers refused locally because the close receipt already existed;
neither contacted the closed endpoint.

## Termination, exclusion and recovery

The current receipt records incoming SIGTERM to supervisor PID 1852778,
parent worker 1821318, then outgoing SIGTERM to its owned child 1853040 and
child exit 3 without tracked leaks. It occurred 31.9 seconds after launch,
before the 600-second deadline. Disk trigger is null; sampled minimum free
space is 3,316,953,088 bytes. Node supplies no sender siginfo. Offline checks
of prior/current receipts, parent identities and scoped supervision logs
establish no sender; coincident worker completion is not attribution. The
prior sole game remains normal-restore PASS followed by incoming SIGTERM at
2821, sender UNKNOWN, with its historical held-Z limitation unchanged.
A first read of a still-open gzip event stream failed; a finite partial-stream
read retained complete available events and established no matching target.
No closed endpoint was contacted during this investigation.

The scheduled checkpoint/WARP start 3200 was never reached. `window.warp`
is a 32-byte header, zero calls, no END, with empty globals sidecar and no
boundary observations. No useful aligned checkpoint or 8–12-second window
exists. Strict FULL memory/all mutable globals/all instances/both endpoints
in V8 and SpiderMonkey and canonical loadRecipe/projectCapture therefore
have a concrete missing-input blocker, not a pass. The separate perf-suite
entry `five-step-door-gameplay-20261205.json` records EXCLUDED_INCOMPLETE and
CPU_NULL; the original recipe is untouched. No quiet box was created.

Recovery uses Git plus relevant binary diff, the owned controller patch,
prior exact recovery references, original source/media inventories and the
four retained supplemental files. All original 98 historical files, 436 media
pins and original recipe remain byte-exact. Cleanup and the final checksummed
manifest are recorded before `result.json`, written last. All owned process
scopes close, listeners and writer descriptors are gone, and owned slots are
released. Guest output used direct log descriptors, so independent guest pipe
EOF was not measured. Box ID/state/expiry/create/stop receipt are all null.
