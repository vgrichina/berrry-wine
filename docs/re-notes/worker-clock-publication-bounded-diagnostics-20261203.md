# Bounded GuestRPC clock observations, 2026-12-03

The opt-in typed-timing diagnostic now copies actual signed i32 ticks at the
existing broker publication stores and Worker `get_ticks` load. This is
Windows 98 emulator diagnostic compatibility tooling. It changes no clock
semantics and makes no performance or Heroes III runtime claim. The earlier
hidden-pause and freeze/boot fixes are not repeated or modified; foreign
`host.js` work remains untouched.

The existing recorder format gains `clock-publish` and `clock-read` kinds,
using the existing detail/slot/endpoint fields. Two unused header words hold
saturating observed-read and bounded attempted-read counts. The first
`capacity` reads per endpoint attempt recording; subsequent reads increment
only the saturating count, without timestamps. Ring overwrites remain possible
even within this initial sample. Failed attempts consume the read budget.
No rearm replenishment exists; configuration is captured at construction.

One broker-owned recorder of the same type observes shared-block stores,
including the initial startup publication. It is returned alongside existing
host/Worker rings by `WorkerLink.timingSnapshot`, or directly by
`broker.clockTimingSnapshot`. Normal publication has block slot 0 and no
Worker endpoint. Explicit advancement retains the request slot and the actual
receiving link identity; it does not trust an echoed endpoint. Stop retires
only broker observation before existing teardown. Fresh owners and endpoints
get fresh buffers. Worker reads remain owned by the existing Worker lifetime;
the final snapshot needs its ordinary join, not a newly invented handshake.

Producer records occur after the actual store, and consumer records after the
actual load, with existing diagnostic timestamps. They are never an atomic
publication/read pair. Equal ticks can represent many stores and reads;
timestamp proximity cannot authenticate a join. All clock records explicitly
report `publicationCorrelation:uncorrelated`. Ring sequence exhaustion,
recording errors, overwrite, a live snapshot race, initial-only read sampling
and eventual counter saturation limit conclusions. Suppression after saturation
is a lower bound. Node CPU-service overrides and cooperative direct clock
readers are outside this observation.

`test/test-midi-host-service-timing.cjs` exercises actual factories, shared
recorder reconstruction (the same buffer/capacity descriptor used by Worker
init), WorkerLink message dispatch, and GuestThreadHost start/stop with authored
values. It proves ordinary service replies leave ticks stale, equal-valued
stores remain separate, input-only publications are excluded, explicit advance
publishes before response, signed i32 values and existing slice context survive,
and disabled paths allocate no diagnostic buffers or read timestamps. Controls
also count exactly one existing tick load per read, bound timestamps/read
attempts, expose overwritten records, keep failure/exhaustion harmless, retire
the broker observation and start a fresh owner over the same shared memory.
Existing MIDI service identity/error controls remain in the same maintained
test. No tracked test reads a retained run.

All 14 typed-timing groups pass on Node 24.18.1, as do the existing import-throw,
broker error-observer and inert bootstrap-cleanup suites. The ordinary full
flock build passes on recheck with every gate enabled and the budget unchanged.
Its first attempt passed source gates/compilation but missed the compile CPU
calibration ceiling by 0.7% (357.01 versus 354.53 units); both logs are retained.
This is build validation, not a performance result. The initial 200 MB build
reserve forecast left 6.049 GB. A repeated reserve check failed, but a shell
continuation error still launched the second build; observed free-space samples
remained above 6.17 GB. This guard error is retained explicitly in the evidence.

Evidence is in
`scratch/runs/20261203-worker-clock-publication-bounded-diagnostics/`:
actual source hashes, relevant Git diffs/new-file patches, focused synthetic
logs, ordinary flock build and publication receipt. `result.json` is written
last and states the actual tested revision and limits. No game, browser, WASM
instance, replay, timing experiment, download, media copy or child worker is
part of this task. No Boat box is created: box ID/state/expiry/create/delete
and stop receipt are null.
