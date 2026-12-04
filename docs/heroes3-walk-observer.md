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

Each armed report also includes `presentation`: detached cumulative `startTotal`
and `endTotal`, their `delta`, Worker-local monotonic `startMs` and `endMs`, and
the same endpoint, slot 0 and capture generation. The source is the existing
owning WASM instance's `get_present_frame_ends` export (`src/13-exports.wat`),
which reads `$present_frame_ends`. `$present_frame_end` in
`src/09a8-handlers-directx.wat` increments it before pacing, even with no cap.
For DirectDraw this counts completed Flips, qualifying primary Blts (more than
half the target area), and whole-primary Lock/Unlock frame ends. Other callers
include GL swaps, D3D presents and selected GDI frame boundaries. This is the
emulator's detected guest frame-end census, not every `dx_trace` kind 5,
rendered animation frame, display/compositor presentation, rAF or canvas upload.
It excludes other guest threads. It must not be relabeled as the HUD's
`presentsTotal`, which follows a different host-import event stream and can reset.

Arming requires that export; a missing source fails explicitly. Status samples
the counter while active; each handler record carries its sampled
`presentationTotal`. Every stop path freezes the final counter endpoint before
the next command can execute, so later slices or resets cannot change an ended
capture. The only production write resetting this counter is the exported
`test_present_frame_reset`; invoking it via Worker commands first stops the
capture. Re-arm takes a fresh baseline and generation. An observed unsigned
decrease (including wrap), instance replacement, invalid counter or backward
clock invalidates the delta permanently for that capture. Endpoint or main-link
replacement rejects the asynchronous host request. A valid delta describes only
these counter endpoints; it does not prove route success or associate a specific
presentation with a handler's guest return.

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
They also cover real WASM counter increments with the production Worker
transport, disabled-default counting, frozen stop endpoints, reset/re-arm,
wrap refusal and replacement while a reply is pending.
These controls do not substitute for a real browser walk or a quiet-box benchmark.
