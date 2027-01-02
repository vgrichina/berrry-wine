# SimCity: guarded TTY launch, powered commercial growth, Save/reload and Exit

The fresh `1145` scope **passes** the requested route on unchanged runtime
`472a52633ee24583676bb2dbb5be0b1dbd1d31b48e9f247a12ab31e671a588bf`.
Evidence: `scratch/runs/P1-simcity-tty-coal-20270102T1145/`.
The earlier `1135` batch-zero failure remains failed and closed below.

## Concrete caller correction and controls

The ignored run-local `launch.cjs` now requires actual
`process.stdin.isTTY === true` before loading local helpers, constructing a
queue, writing a launch configuration, or allocating a native/guest process.
The same persistent TTY process performs preflight, starts a detached finite
native owner, waits for its fresh queue readiness and loads the interactive
client. The client also checks its actual TTY before queue construction.
The original EOF-before-finish abort, AbortController and maintained queue
cancellation safeguards remain in place. There is no production emulator edit.

An actual non-TTY subprocess exits **2**; queue, native, driver, configuration,
admission and launch paths are all absent. Actual `exec_command tty:true`
preflight exits **0**, observing `stdin.isTTY: true` at 11:45:05 UTC. The actual
combined launch repeats that check before allocation at 11:45:51. Maintained
input-command tests pass, including malformed-before-write, cancellation,
timeout and no replay. The actual CLI source controls pass flag availability,
balanced input and dequeue/route/dispatch observation. No queue from a failed
scope is reopened. The predecessor's four recorded process IDs are absent
before this original starts.

Current HEAD `8953d7231e233c8bf7f080676a415aa4ea29ee08` matches all 168
compiler inputs and the relevant runtime/helper Git paths. ROOT's retained
`P0-ci-perf-followup-20270102T1135/result.json` records normal locked Node24
FULL, CI-scope and perf-report tests passing on the same runtime; no code
commit or worker rebuild is claimed. This original actually uses **Node20.20.2**,
cooperative threads, an 800×600 viewport and frozen bounded steps. All 43
original nonmusic assets verify before and after; Music=No stays configured.
Input and read-only state observation serve Windows emulator compatibility.
No Wine reference, guest/save patch, music asset or benchmark is used.

## Actual original consequences

The real-TTY client stays alive throughout the original. Ordinary held
mouse-down / bounded-step / mouse-up gestures open New City and create an
Easy Simwhere city. The attempted raw key-down/up name entry does not rename
it; that is not credited as successful text entry. The final save keeps the
ordinary dialog's default name.

Coal selection visibly reads **$3,000**. Gestures at (205,221) and (300,240)
produce **“Area must be bulldozed first”** with unchanged funds, establishing
tool handling and an obstructed footprint. Clear-terrain placement at (360,250)
then produces the plant sprite and **$20,000 → $17,000** at batch8521.
`06-coal-selected.png`, `07-first-map-gesture.png` and
`09-coal-clear-terrain.png` retain the distinction. The narrow Win16 trace is
enabled only for batches8040–8200; queue counters drain and buttons release.
No current emulator no-effect-click defect is inferred from those refused
placements. This scope does not independently prove a first-click activation
requirement on unobstructed ground.

Ordinary zoning, connected roads and power lines produce residential houses
and industrial development. The game advances January1900 → October1905.
The commercial zone immediately below the Coal plant, originally an empty
C outline at x334..382/y284..332, develops visible buildings at batch55251
(`31-city-development.png`). This is powered commercial simulation growth,
not merely plant placement. The separate commercial zone to the plant's left
remains empty and is not credited as developed. Ordinary Auto-Bulldoze is
selected before placing that second zone over a tree footprint. No population
census or quantitative performance result is asserted.

File → Save City As retains SIMWHERE.CTY; the Save button produces the visible
**“SIMWHERE saved”** notice at batch55411 (`34-save-result.png`). The earned
file is `c:\simwhere.cty`, 27,248 bytes, SHA-256
`4ca5b7d9797b27ebd273122343be2292db03bccf8adb582b9b68dd2d7866e1e2`.
A separate host process reads and fsyncs the exported file and its directory;
it differs from the bundled city. The first relative export instead resolved
to `c:\city\simwhere.cty`, and the comparison correctly refused to credit
those original bytes. That mistaken export is retained separately as
`saved-simwhere.cty`; the earned export is `saved-earned-simwhere.cty`.

Ordinary File → Load City lists the saved root file. An ordinary list selection
fills SIMWHERE.CTY, and the Load button completes. The viewport resets; ordinary
scrollbar input returns to the earned scene. `42-reloaded-earned-scene.png`
at batch59700 personally shows the Coal plant, developed commercial/R/I,
network and subsequent March1906 simulation. The post-Load export and final
CLI exit export are byte-identical to the earned disk file. This proves an
ordinary **same-lifetime reload**; fresh-process reload is not claimed.

File → Exit reaches the real confirmation at59760. The ordinary Yes held
gesture closes the city by59766. No Save Changes prompt appears in this route:
`44-save-changes.png` is actually the empty closing frame, despite its name.
The ordinary resume control lets shutdown complete. The invocation/PID/start/
boot-bound guest exit receipt records **Exit0 at59769**, actual guest PID
absence and no cancellation before the separate awaited client finish.
The client itself exits0; no further guest input follows Exit.

## Closure, limits and retained evidence

Native supervision runs 11:45:57.782–12:02:38.982 UTC, inside the unchanged
1,200-second CLI bound and finite native cleanup deadlines. Its receipt is
exit0, signal=null, terminated=null, leaked=false. The maintained queue report
passes with **498** consecutive durable exchanges. Both pipes reach actual
EOF, gzip finish and fsync; full decompression verifies stdout697,558 bytes,
stderr0. All four recorded TTY/owner/queue/guest PIDs are absent and slot2 is
actually reacquired/released. No resource guard fires. Slot2 is released on
the board immediately; no second original is allocated.

Raw observation counters do not cover completed Win16 wndproc dispatch; the
visible original terrain/funds/message consequences supply the actual tool
proof. Some native nonclient/scrollbar interactions required coordinate
observation; no untested geometry repair is claimed. Capture names containing
“june”, “growth”, “developed” or “save-changes” are hypotheses until the actual
review: for example `16-growth-june.png` was May1900, and the first loaded
viewport did not yet show the earned buildings. Selected reviewed captures,
exact caller patches, source/module hashes, logs, receipts, disk readback and
closure proofs remain in the run; `result.json` is written last.
Box ID/state/expiry/stop receipt are all null. Sound remains unverified.

---

## Preserved predecessor 1135: caller failure before gameplay

Run: `scratch/runs/P1-simcity-coal-placement-20270102T1135/`.

The powered commercial city, Coal placement diagnosis, earned Save/reload and
ordinary Exit were **not achieved**. This fresh original stopped at batch zero
because the author launched the interactive queue client with nonpersistent
stdin. EOF invoked its cancellation handler and wrote the queue cancellation
request. This is a caller invocation failure, not an emulator defect or evidence
about a no-effect map click.

The predecessor's preparation-only `1125` scope allocated no original before
its low-memory stop. Its retained caller, source, media and availability tests
were reused. The earlier `1112` report retains both failed/forced-closed
originals; neither is reclassified as ordinary Exit. The historical January 1
report proves a first Coal map click can activate the map and a second can
construct and charge $3,000 on that earlier module. It does not diagnose the
current no-effect gesture, whose final Win16 tool consumption remains unknown.

## Fresh scope and actual closure

Before allocation, the P0 follow-up receipt established normal locked FULL
exit zero and all 168 compiler inputs exact on module
`472a52633ee24583676bb2dbb5be0b1dbd1d31b48e9f247a12ab31e671a588bf`.
Fresh preflight on `89bd818eacab5bbcf3ba4b984498d7d5effaabe5` again verified
those 168 inputs, that module and an empty relevant runtime diff. The newer
HEAD also imports CI/performance tooling and test changes; its runtime source
remains unchanged, as ROOT subsequently confirmed. All 43 nonmusic originals passed
verification before and after the scope; Music=No remained configured and no
music asset was fetched. Input/read-only observation here serves Windows 98
game compatibility only. No Wine reference or guest/save patch was used.

Claw and LF2 had actually released their originals. The detached finite
native-supervised owner took slot 1 with a 1,200-second CLI bound, a 6 GB free
disk guard and a 2.5 GiB available-memory guard. Native supervision started
at **11:33:20.280 UTC** and ended at **11:33:27.689 UTC**. The first client
was invoked without a TTY, immediately received stdin EOF and aborted. The
queue reported `controller parent cancellation; completion UNKNOWN` and sent
SIGTERM to its guest. A subsequently opened TTY client attempted its first
ping against the already closed queue and was refused; it produced no
completed exchange and no guest input. No further endpoint was contacted.

The actual native receipt records exit **1**, signal null, termination null
and leaked=false: its child driver itself failed, rather than receiving a
supervisor termination. The guest's exit zero followed driver SIGTERM and
does not prove ordinary guest Exit. The driver records zero batches, both
stdout/stderr EOF, gzip finish and fsync. All four recorded original launcher,
owner, queue and guest PIDs are absent; slot 1 was reacquired and released.
Sampled native disk stayed above 6,963,785,728 bytes. No resource guard fired.
There was no awaited client finish, screenshot, construction, simulation
advance, city save/reload, audio or performance result from this scope.

No shared source/build change, emulator fix, external box or unchanged retry
was made. The foreign staged observer-cutoff report's index entry and working
bytes were preserved. Runtime/module/source pins, original checks, invocation
and client error logs, cancellation request and native/queue closure receipts
are retained in the run directory. `result.json` is written last. Box ID,
state, expiry and stop receipt are all null.
