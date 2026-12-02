# Arcanum current-source execution, 2026-12-02

The registered original `arcanum_demo` route is currently blocked during loading
by sparse heap backing exhaustion. No gameplay or responding gameplay input was
qualified, and no performance measurement or promotion was made.

This is Windows 98 emulator compatibility engineering: execution of the original
demo and its normal input route tests the emulated Win32/DirectX environment.
No Wine reference behavior or guest state changes were used.

Evidence: `scratch/runs/20261202-arcanum-current-exec/`. Original installed media
plus manifest: all 37 paths match retained SHA-256 pins, 268,229,946 bytes.
No media fetch, install, or modification. Exact original EXE SHA-256 is
`7a08deec1e919ffcf2293df4ca218876e3ea84a93554ae49ddc764423057bad9`.

Both fresh executions loaded the current-source canonical 2,607,590-byte module
`c343bec435d201d9c9864b593bfa3aba1a316bf5ccddc3b8080f96efdae68644`, Node
v20.20.2 on Linux, software rendering, default 512 MB memory, 50,000-block batches.
Initially this was an explicitly unqualified compiler-only artifact; the later
full locked build passed after the coordinator repaired the callback census and
produced the exact same module. Initial build failure and later pass are retained.
Exact Git identity, working patches, added dependency patches, source hashes and
the tested module are retained. Earlier October gameplay is historical evidence,
not evidence of current gameplay.

The ordinary frozen-control run received `ping`, then `step n=16100`, following
the maintained historical route. It exited with guest code 0 at batch 15666,
before the requested step completed. Repeated allocation refusals preceded exit:
1,048,576 bytes at guest EIP `0x00575370`, 1,376,256 bytes at `0x00575960`,
1,343,496 bytes refused by all heap arenas, and finally 960,072 bytes at
`0x005193b6`. This is a startup-route failure despite the normal process status.
Its supervisor receipt records normal exit 0 and no leaked processes; that scope
was closed and never contacted again.

A separate fresh diagnostic used:

```sh
flock -w 1200 /tmp/wine-goal12-emulator.lock \
  node scratch/runs/20261202-arcanum-current-exec/diagnostic-launch.cjs
```

That retained script starts a finite `tools/native-supervise.cjs` scope around:

```sh
node test/run.js --app=arcanum_demo --no-build \
  --wasm=scratch/runs/20261202-arcanum-current-exec/tested.wasm \
  --quiet-api --quiet-blocks --batch-size=50000 \
  --max-batches=15000 --max-seconds=300 --no-close --dump-virtual-maps \
  --png=scratch/runs/20261202-arcanum-current-exec/diagnostic/pre-exit.png
```

The reviewed 800×400 capture is the train artwork marked **LOADING ARCANUM**,
not the menu or gameplay. The diagnostic independently reproduces the initial
allocation failures. At batch 15000 the sparse-map census reports 296 records,
`backing_top=0x19ffd000`; the canonical primary backing pool ends at
`0x1a000000`, leaving only 12,288 bytes at its high-water end. The final mapped
1 MB arena ends at `0x19ffd000`. Heap counters: 231,319 allocations, 21,242
frees, 4,465 free-list entries. This establishes backing exhaustion at the
observed failure; allocation lifetime, fragmentation/coalescing, and whether a
larger-memory profile is appropriate remain unproved. No allocator or registry
change was guessed. Diagnostic termination was normal with no leaks.

- [ ] Resolve Arcanum loading heap backing exhaustion
  id: ARCANUM-HEAP-20261202
  parent: T-c2cdfca7-6fdf-4927-aa08-823742849143
  status: ready
  next: Reproduce with the retained original media/module and diagnostic command; explain the sparse allocation lifetime and free-space distribution, then implement and test one evidenced correction before retrying the maintained menu/dialogue/movement route.
  done: Loading reaches the main menu and crash-site gameplay with ordinary responding input, without unexplained allocation failures; retain focused regression evidence and original-game logs.

- [ ] Restore maintained snapshot/WARP capture for Arcanum performance
  id: ARCANUM-CAPTURE-20261202
  parent: T-797f7d86-2926-4c12-9343-2d1e89762b43
  status: ready
  next: Coordinate with perf-live/coordinator on current test/run.js and host snapshot wiring; runner source has no snapshot-save, snapshot-load, replay-record or replay-window support. Recovered replay helpers alone do not capture a game.
  done: After gameplay is demonstrated, verify a bounded B+N representative gameplay snapshot restores exactly, capture about 10 guest seconds of WARP work and actual presented frames, then record engine-child CPU/termination receipts for both engines.

Both actual engine binaries and their `.jsvu/bin` wrappers are installed and
hashed in `capture-prerequisites.json`; neither engine was run by this worker.
CPU ms/guest-second and CPU/presented-frame remain null for both engines.
The earlier suite recipe remains preparation only; no `.wasnap` or WARP was
fabricated. Ten focused browser-driver/counter/sample tests pass. The released
uncommitted stale-owner-gate driver fix and its tests remain untouched.

No external box was created: box ID, state, expiry and stop receipt are null.
No public deployment or release-gate change was made.
