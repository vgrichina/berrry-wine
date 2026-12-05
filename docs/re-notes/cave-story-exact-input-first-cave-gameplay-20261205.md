# Cave Story exact S2700 restore, 2026-12-05

Tasks T-797f7d86 / T-c2cdfca7. Evidence:
`scratch/runs/cavestory-exact-input-first-cave-gameplay-20261205T195040/`.
The exact original S2700 restored successfully and ordinary guest movement
reached the right-hand shelf in Start Point with health 3. First Cave entry,
a new aligned checkpoint and a canonical gameplay replay remain incomplete.
CPU_NULL. The sole fresh game scope closed after an incoming SIGTERM to its
native supervisor; the sender is UNKNOWN. No second game was launched.

This is Windows 98 WebAssembly emulator compatibility engineering. Left,
Right, Z and Up are ordinary emulated guest keys. No guest patch, Wine
reference run, worker, benchmark box or public deployment was used. No
maintained emulator or harness code changed; this documentation-only change
therefore does not require a new locked code build.

## Exact input and reused closure

The immutable input is
`scratch/runs/cavestory-current-gameplay-perf-20261205T182441/S.wasnap`,
SHA-256 `2c80be7f3cfd810817c3c92b4a693db7d63e640daf2afa3d70ea665cbb7c08ba`.
The retained module is
`15217e722d8331b58623307ce79915eaf2ea03c893d89eafdc4908bcda69db83`.
The preceding recovery's complete 9,166-file pin inventory and four pinned
supplemental files were reused. Five unrelated Heroes III/Pinball files
changed in the shared tree; their prior pins were retained, and none was
observed as a dependency of this game. No generic source audit was repeated.

Each output flag was set individually. The exact final argv input was
required to exist, match its expected absolute path and SHA-256, and differ
from every output, both before admission and immediately before native
launch. Outputs were required to be absent. The run-local regression accepts
the correct vector and rejects both the prior accidental input rename and
an output aliased to the original input. The original 98 historical files,
436 media pins and canonical recipe remain byte-exact. All historical
UNKNOWN and rejected scopes remain unchanged.

The harmless original CLI fixture passed nonce checks, balanced Left/Right/Z/
Up edges, a batch-10 checkpoint and a heavy replay spanning batches 10–12.
Durable END and closure of its WARP descriptors were checked before quit;
it exited 0 without tracked leaks. Both worker_threads aliases ran the pinned
scanner and exited 0. Production input source checks and all 215 recorder
terminal-boundary checks pass. These fixture results do not qualify gameplay.

## Observed game and precise blocker

One 512 MiB game acquired global slot 1 at 19:53:00 UTC, with 180-second
admission, 600-second native runtime and a 780-second overall timer. The
normal snapshot loader reports batch 2700, 4,343 pages, two instances and
19 host parts. The persistent controller checked the run nonce on every
request. Selected actual DirectDraw screenshots were personally viewed:
`restored.png` shows the character on the central platform; `shelf.png`
shows it on the right shelf beside the refill/save objects; `upper-jump.png`
shows the final jump attempt. This remains Start Point, before First Cave.
Health remains 3. No door transition or weapon progress is claimed.

At 19:54:16 UTC the native supervisor recorded an incoming SIGTERM, forwarded
SIGTERM to its child, and observed exit 3 with no tracked leaks. The last
acknowledged batch is 2821. The deadline had not expired and the disk monitor
did not trigger; game minimum free space was 3,768,070,144 bytes. Node's signal
callback supplies no sender siginfo, so no sender attribution is made.

A controller limitation also remains explicit: although each step action was
at most five, requests grouped multiple step actions before one external ACK,
exceeding the requested five-step ACK-chunk bound. The forced close left Z
held; a later intended release/movement request was refused locally before
fetch because the close receipt existed. The screenshot helper likewise
refused locally. No stale endpoint was contacted. The retained original
controller is unchanged. `next-control-preparation-only.cjs` adds a total
five-step request guard, with seven regression checks; it was never launched.

The scheduled checkpoint at 3200 and WARP start at 3200 were never reached.
`window.warp` is only a 32-byte header, has zero calls and no END; its globals
sidecar is empty. The planned 3200–3700 range supplies no measured duration
or presentation count. Strict FULL memory/all mutable globals/all instances/
both endpoints checks in V8 and SpiderMonkey, loadRecipe and projectCapture
were not run because no checkpoint or captured window exists. Status is
EXCLUDED_INCOMPLETE, not a canonical measurement. CPU is null.

## Closure and recovery

Native child/supervisor PIDs are absent, output descriptor scans are empty,
listeners are gone and owned slot descriptors are released. Persistent control
processes and tool launchers completed. Guest output used direct log
descriptors; independent guest pipe EOF was not measured. No private roots,
sockets, watchers or boxes remain. Box ID/state/expiry/create/stop receipt are
all null. Historical signal senders remain unknown.

`recovery-plan.json` references the previous exact source recovery, retained
module/snapshot/facts/mirror/media pins, actual argv, fresh Git identity and
relevant binary diff. `result.json` is written last. Any further game requires
new authorization and fresh endpoints. Investigate the external termination
separately, use one ACK per at most five total steps, finish ordinary door
navigation, and require an actually aligned checkpoint and both original WARP
boundary observations before strict replay and canonical qualification.
