# MDK2 fixed-work route: browser container prerequisite implemented

The current browser has **no supported whole-session snapshot or WARP capture
entry point**. This task implements a missing browser-side WASNAP container
writer, with maintained interoperability and failure tests. It does not create
an MDK2 capture or perf-suite entry. CPU, guest/simulation FPS and busy-speed
qualification remain **null/unknown**. No original was launched.

The successful default browser gameplay/audio/input/normal Quit/finish in
`df479075c` remains the relevant gameplay evidence: second platform
state10/plat02, 59.2072s unpaused fire and advancing nonzero audio. It was not
repeated. Guest input/read-only binary inspection, if needed by this route,
is Windows98 emulator compatibility engineering; this task used source and
authored host fixtures only.

Evidence: `scratch/runs/P1-mdk2-fixed-work-route-20261224/`.

## Current supported API boundary

Initial strict pull reached `5e4f93cc4279e65da532add7f46409cce358c939`.
The source/API inventory subsequently pins published
`696276f4def750d7c7802a194d20aace77b82d1f`; concurrent coordinator changes
did not alter the inspected runtime files. The inventory stores Git blob and
SHA256 identities, rather than a source-tree copy.

| Source/API | What is supported | Missing browser connection |
|---|---|---|
| `host.js`, `WineAssembly.init`, including direct instantiate around line3630 | Normal browser host, main instance and Worker execution | No `createSnapshotSession`, `snapshot-save`/`snapshot-load` control, or WARP recorder installation |
| `lib/guest-thread-host.js`, `snapshotSettle`, `snapshotSave`, `snapshotAdopt` | Worker snapshot primitives and free-run boundary settling | No browser whole-session owner invoking them alongside main/host/renderer/audio state |
| `lib/snapshot/session.js`, `createSnapshotSession` | CLI orchestration, exact module/config fingerprint, registry/parts, save/restore/verify | Node `fs`/`crypto` plus CLI process-tree and format dependencies; not a callable browser session |
| `lib/snapshot/format.js` | Node WASNAP file writer/reader with raw, zstd and deflate codecs | Node `fs`/`Buffer`/`zlib`/`crypto`; no browser storage writer before this change |
| `test/run.js`, recorder setup around lines6176–6230 | CLI `--replay-record`, `--replay-window`, original crossings and boundaries | Explicitly rejects `cliObservation` and `WORKER_THREADS`: `--replay-record needs the cooperative (non --threads) path` |
| `tools/wasm-replay/record.js` | Node WARP recorder, memory/import/export effects, instance order, SNAP/MARK/END | Node file/resource implementation and no supported browser main/Worker caller |

Shared GPS journals, audio graph serializers and Worker snapshot primitives
exist. Their presence does not establish a browser entry point. The existing
`docs/snapshot.md` Gaps section explicitly records that distinction.
WARP has its own memory/global SNAP event; a direct browser WARP integration
would also be possible in principle, but there is currently no supported
caller for it. A WASNAP writer alone establishes neither route.

The CLI default-service guard is already accounted for by
[the CPU-policy investigation](../perf/mdk2-default-service-video-card-guard-cause-and-fix-20261208T2108.md).
It was not reinvestigated. Historical
`current-main-playable-20261218T8056.json` uses module
`abfdc0b628e0760f934b660823da4d72ba866855bb1270f8104f2889dae8cd9d`
and explicit tick-ms-per-batch20; its saved state is not current/default
evidence. No historical snapshot, faster service, batch time, quality/input
rate change, game exemption or alternative drawing backend was used.

## Concrete implementation and checks

`lib/snapshot/browser-writer.js` supplies a browser-global/CommonJS
`writeSnapshot(chunks, sink, limits)` API using WebCrypto and Web Streams.
It writes the existing WASNAP v1 framing, per-chunk SHA256 and trailer, raw
codec0 or zlib-wrapped deflate codec2. It processes one raw chunk at a time,
stabilizes that chunk before yielding, drains compressed output under the
remaining byte allowance, and requires explicit output/chunk/count bounds.
The sink stages privately and publishes only on close; errors/cancellation
abort it. Write and abort failures are both retained. No sink, browser
download, server endpoint, execution hook or resource policy is installed.

The caller still must quiesce the whole session and own a complete,
consistent state through completion. Per-chunk copying cannot synchronize
live Workers, freeze the browser clock, or capture input arriving between
chunks. Storage limits do not prove RSS, runtime or MDK2 capture affordability.

`test/test-snapshot-browser-writer.js` runs the actual script in a realm with
Web APIs and no `require`, `Buffer` or `process`. The maintained Node reader
decodes its deflate containers, including Unicode IDs, empty chunks and an
authored input-bearing HOST payload. Raw output is byte-identical to the
existing Node writer. Tests also cover exact output bounds, chunk/count
limits, invalid inputs, capability absence, sink write/close/abort failures,
cancellation and Buffer-alias mutation during hashing. These are host-only
fixture checks using Node's Web APIs, not an actual Chromium execution or an
original input-consumption/capture proof. The new test is in the unit tier.

Node24.18.1 with NODE_OPTIONS unset passes the new test, existing
`test-snapshot-format.js`, `test-snapshot-refusal-allowlist.js`, test-tier
validation and normal physical locked FULL:
`flock -n /tmp/wine-heavy-runtime.lock flock /tmp/wine-build.lock bash tools/build.sh`.
FULL includes every ordinary gate and compilation; it is not compiler-only.
The shared physical module is2,954,889B; its hash and complete build-step
receipt are retained. It includes foreign WIP and is **build validation only**,
not an authenticated current-published gameplay module. All17 pre-existing
tracked WIP binary diffs remain identical and are excluded from this commit.
No legacy Python-coupled MDK2 runtime test was run.

## Exact remaining blocker and next action

**MDK2-DEFAULT-BROWSER-CAPTURE-ENTRYPOINT-20261224:** browser whole-session
snapshot orchestration and main/Worker WARP recording are not wired. The
smallest next integration is an opt-in browser snapshot owner that acquires
the existing main/Worker boundary, prepares the exact snapshot module before
instantiation, registers the actual browser host/input/audio/GPS parts, and
feeds a complete quiescent state to this bounded staged writer. It must keep
ordinary browser defaults and input semantics, release its boundary on every
failure, and prove save/restore against the original browser continuation
before it can serve as capture authority. A supported WARP caller must then
record the actual ordered main/Worker crossings and host memory effects;
serializing the whole run or selecting cooperative execution is not proven
equivalent to successful default browser execution.

An actual input-bearing fixed-work window, complete replay verification,
command/data/readback proof for any null-GPU replay, and separate genuine
rendering evidence remain necessary. Final CPU belongs to a later adequately
batched quiet benchmark. This report supplies no launch recipe for the missing
APIs and does not change suite admission. If the owner instead chooses CLI
capture, resolving its CPU-policy/reference decision precedes a new original;
the existing guard must not be hidden with a clock workaround.

## Resources, closure and recovery

ROOT1951273/start194752750 was verified live; its registered expiry
17:11:28.382Z covers the entire16:04:18.469Z assignment deadline and was left
untouched. Host-only verification ran under finite native supervision.
Both five-job sequences exit0, unsignaled, `leaked:false`; both streams have actual EOF,
gzip completion, full decompression and fsync. No browser/game/owned runtime
lease survives. Other workers' runtime leases and ROOT guardian are untouched.

Sampled minima across both passes are7,753,809,920B free disk and
3,589,885,952B available RAM; maximum scoped RSS1,033,297,920B. Initial-pass
scoped output peaks at274,432B; final-pass output peaks at86,016B. The final
index records whole-task retained bytes. No guard triggers.
Floors/caps remain exactly6e9 disk,2.5e9 RAM,3584MiB RSS and256MiB output.
There was no original admission, so game media/final caller/socket/finish
preflight and game Quit/finish are not claimed for this task. No worker,
Boat box, deployment, `/dev/shm` or manual recovery was used. Box id/state/
expiry/stopReceipt are null. ROOT terminal extrema/receipt remain ROOT-owned.

Git plus the explicit own-file patch recovers the implementation. The run's
`RECOVERY.md`, source/API inventory, preservation check and native receipts
recover its validation. Artifact hashes/fsync precede `result.json`, written
last after publication. This is a completed storage prerequisite with an open
runtime integration gate, not a P1 release or measured perf entry.
