# SimCity Coal placement investigation: caller failure before gameplay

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
