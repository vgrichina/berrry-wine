# Heroes III owning-Worker walk observation

This diagnostic observes the original demo's emulated `timeGetTime` API calls
inside the CPU-owning Worker. It helps investigate emulator compatibility and
walk pacing. It does not modify the guest image or install x86 debug probes.

Enable it explicitly when constructing `GuestThreadHost`:

```js
const host = new GuestThreadHost({...options, heroes3WalkObservation: true});
// After the normal host.start() and guest initialization:
await host.observeHeroes3Walk('arm', {maxRecords: 64, timeoutMs: 5000});
// Let the existing scheduler run ordinary slices and the reviewed walk route.
const report = await host.observeHeroes3Walk('status');
await host.observeHeroes3Walk('stop');
```

Only the main Worker (slot 0) receives the option; additional guest threads are
outside its coverage. Without the option, the observer helper is not loaded and
the existing API logging policy remains. Normal browser launch flag wiring is
pending separately; this API currently requires the explicit constructor option.

The caller must verify the loaded original Heroes III demo image before interpreting
records: `h3demo.exe`, SHA-256
`fd9e66162d6632abdcfa686188bde15a1fd2a0fba8324da92a25be6cbaf754e3`.
The helper checks the API name and stack return target `0x474850`; those checks
alone do not authenticate the loaded image. Worker initialization precedes
`loadExe()`, so authenticate `wine._exeBytes` immediately before capture and
retain the same app, image, memory, instance and Worker endpoint across awaits.
Reject missing bytes, a hash mismatch or an owner replacement. Retain the module hash, source
revision and uncommitted patch, browser version, arm configuration, route and
endpoint identity with every measurement.

Each record pairs the API entry with its post-handler import. It includes the
entry/exit ESP and EIP, hero ESI, ordinal EDI, stack duration/count, yield reason
and host timestamp. A `handler-completed` record requires no yield, ESP advanced
by four bytes and unchanged handler EIP. Only then is EAX reported as `tick`.
This boundary precedes executing the guest return instruction; it is not proof
that `0x474850` executed, nor that a rendered frame or whole tile step completed.
Incomplete or redirected handlers have a null tick and must not be counted as
completed substeps. See the [game notes](re-notes/heroes3-demo.md) for the walk's
distinct visual substeps and speed selectors.

Arming accepts 1–256 records and a finite 1–30000 ms timeout. Re-arming an active
capture fails. Capacity, deadline, an intervening command, CPU trap/service
handoff, Worker error or retirement stops collection. Status returns detached
copies, a stop reason and any unfinished pair. Endpoint identity is checked on
both the Worker and host; an endpoint replacement rejects the request. Retirement
removes hooks only if they still belong to this observer.

API logging stays enabled throughout an opted-in Worker's lifetime, including
after stopping capture. The module has no API-log getter with which to restore
an arbitrary previous value. Use the same enabled baseline for every benchmark
arm and measure observer overhead separately; a dormant capture still retains
its import wrappers. Do not mix these measurements with ordinary logging-off
runs or describe them as uninstrumented performance. API logging overhead and
post-handler timing do not establish the cause of a pacing difference.

Run the authored WASM and production Node Worker controls with
`node test/test-heroes3-walk-observer.js`. They exercise wiring, finite capture,
pairing, invalid completion, errors, deadlines, endpoint checks and retirement.
These controls do not substitute for a real browser walk or a quiet-box benchmark.
