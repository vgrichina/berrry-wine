# Rival Ball original installer: first real post-throw blocker — 2026-12-19

Evidence: `scratch/runs/rival-installer-continuation-10036-20261219/`.
Windows 98 guest C++/API/input compatibility only; no Wine reference, security
objective or real-user input capture.

The unchanged original publisher installer was actually run after throw-ABI
commit `1d5e20e60`. It reached the default Welcome, licence, components,
destination and Start Menu pages through ordinary mouse clicks, then entered
Installing. Its real exception dispatch now reaches **__CxxFrameHandler3**,
which fails fast. This is the first concrete subsequent emulator blocker.

The retained log records `.?AVexception@@`, object `0x7e7efd2c`,
throw EIP `0xa8dc04`, ThrowInfo
`0xa90698`, and caller return `0xa8bccd`. The subsequent fatal API is
`__CxxFrameHandler3`, EIP `0xa8dc0a`, ESP `0x7e7efccc`, EBP `0x7e7efdc0`;
EAX is `0xa90db8`. Thread 1 traps with `unreachable`. The last parked
observation precedes the Install click at batch440400; shutdown statistics
report440500 batches. No exact fault batch beyond that bracket is asserted.

The prior static finding remains intact: `DATA/ID_GDF_XML` does not satisfy
`DATA/__GDF_XML`. The actual throw site and object/type agree with9856/9872.
There was no resource alias, swallowed throw, fabricated catch, guest patch or
runtime repair. Typed catch selection/unwind, ordinary installer Finish,
installed first board, game controls and guest Quit remain **UNPROVED**.
The supervisor's orderly SIGTERM and host exit0 are cleanup, not guest success.
No endpoint was contacted after failure was observed.

## Tested source and ordinary route

WIN16-10032 explicitly handed off the module at20:04:18 UTC after its required
locked full build and publication. All163 compiler inputs were independently
matched through a Git-only reader to
`3cbf5a57f` (full commit in `lease.json`). Normal module SHA-256:
`545a0f80652bfb92f3e133a9ed8a9a9aaf709d836bfd0f44070c8a5b91fbd19e`.
The module stayed unchanged throughout these two runtime scopes and the first
release verification. A later peer build was authorized after handoff; it is
not the module tested here. No build or code change was made by10036.

The original input remains the retained6,144,240-byte installer under run8800,
SHA-256 `451bd58080e4afa7e08fb02116cfd8d303777c3271864e6a876706228d01f5cf`.
`command.json` records frozen CLI control, native-supervise, build/weighted
emulator flocks,600s CLI and610/630s native deadlines, real child execution
with memory transport, and save-vfs/reg-export armed before launch into the
existing9560 destinations. No incomplete export was imported or launched.

An earlier scope is honestly retained under `first-scope/`: its controller's
500x100-batch bound stopped at unpacking11%, not an emulator defect. TERM
initially reached a forking flock wrapper; the verified owned supervisor was
explicitly terminated and every owned PID closed. Its partial export changed
three files, and a large recovery delta exceeded the planned cap. A separate
fresh ordinary scope used no-fork flocks and20,000-batch unpacking steps.
It reached the actual blocker above and restored **all98 original file hashes,
sizes, inodes and private link counts**:97 VFS files/41,365,430 bytes plus
82 registry entries/17,924 bytes. Export mtimes refreshed. Verified prefix and
747-byte registry XOR recovery also preserve the first scope's partial state.

## Storage and publication boundary

9944's complete41-member/39-exact-hash proof was reused: publisher-member
incremental growth is0 over the full retained baseline. The temporary partial
export required a separately charged12,070,912-byte restoration allowance;
actual regrowth was12,075,008 bytes, with no added paths. Second-scope planned
whole peak was14,004,224 bytes, including that restoration, bounded outputs
and small sequential Git allowance. Actual complete future generated-output
growth was unknown, not presented as an exact upper bound. No obsolete13.6MB
publisher duplication or two3MB-index charge was used.

The v4 split index is41,803 bytes. After complete export, measured free space
was1,500,168,192 bytes. A new re-notes tree alone needs about200,704 allocated
bytes (410,008 raw/198,444 compressed), exceeding the168,192-byte margin before
index temporaries and remaining closure evidence. The first publication
preflight therefore stopped before Git mutation. The coordinator subsequently
archived additional closed idle sessions; the final closure-boundary measurement
was1,504,722,944 bytes free, allowing a fresh documentation-only publication
step. `result.json` records its final commit/push receipt. The exact new-file
patch is retained. No cleanup or resource polling was performed by this worker.

The native disk guard did not trigger, but it stopped sampling at incoming
TERM before shutdown export; its pre-export minimum is not claimed as the
whole-run minimum. The separate post-export measurement above is retained.
All29 selected protected proof/map/helper/archive identities remained unchanged.
Other WIP, exports,10028 archives/maps/helpers, holds and donors were preserved.
No downloads, asset/module copies, workers, settings changes, deployment or
external boxes. Box ID/state/expiry/stop receipt are all null.
