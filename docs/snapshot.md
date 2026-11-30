# Snapshots: save, load, verify

Full-state snapshot and restore of a CLI (`test/run.js`) process. You save
at the top of batch N and load later to continue from N. The continuation
is identical to the run that never stopped, and VERIFY proves this for every
app in the corpus. The design, open questions and rationale are in
[design/host-snapshot.md](design/host-snapshot.md). This page covers how to
use snapshots and what they cover today.

## Flags

| flag | what it does |
|---|---|
| `--snapshot-save=B:PATH[,B2:PATH2]` | save at the top of batch B |
| `--snapshot-save=B+:PATH` | save at the first quiet batch at or after B (a refusal slides) |
| `--snapshot-save-exit` | stop after the last save |
| `--snapshot-load=PATH` | boot, restore at the loop top, continue at the saved batch |
| `--snapshot-verify-at=M:OUT.json` | at the top of batch M, write the memory hash, the import-crossing digest and per-part digests, then stop |
| `--snapshot-crossing-log=FILE` | write the crossings themselves, to find the first divergent one |
| `--snapshot-info=PATH` | print the chunk table and META, then exit |
| `--entropy-seed=N` | host entropy (`entropy_u32`, the shared-heap generation) comes from a seeded xorshift, so two boots match byte for byte |

A load must use the same app, the same execution flags and the same wasm.
The fingerprint in META covers these. Flags that do not change execution may
differ between the save and the load. These include `--png`, tracing,
`--max-batches`, `--input` after N and `--replay-*`; `NON_EXECUTION` in
`lib/snapshot/session.js` lists them.

Without a `--snapshot-*` flag, a snapshot run costs nothing at runtime:
- no gexport twin is compiled;
- no imports are wrapped;
- the batch loop runs one `snap.active` test per batch.

The parts are registered at boot, which is cheap.

Example: save Heroes II at batch 1700, then replay the next 120 batches from
the snapshot.

```sh
node test/run.js --app=heroes2_demo --quiet-api --snapshot-save=1700+:h2.wasnap --snapshot-save-exit
node test/run.js --app=heroes2_demo --quiet-api --snapshot-load=h2.wasnap --max-batches=1820 --png=h2.png
```

A `--replay-record` run that starts from `--snapshot-load` records a window
that starts at the restored batch. `tools/wasm-replay.js` replays it like
any other window, so a game state reached after minutes of boot can be
benchmarked from a few seconds of replay.

## How it works

**Restore over boot.** A loading process boots exactly like the saving one
up to the batch loop: PE load, DLL resolution and the host factories. Then
the loop top does five things in order:
1. Overwrites linear memory.
2. Overwrites every instance's mutable globals.
3. Restores every registered host part in `after` order.
4. Checks each part's digest against the saved one.
5. Continues at batch N.

There is no second "skip the loader" path to keep in step with boot.

**Globals.** When a snapshot flag is present, the wasm is recompiled with a
gexport twin at load time: one `__wrg` export reads and writes every mutable
global by index (`lib/snapshot/wasm-state.js`). The WATX compiler is not
changed. A run without the flag compiles the normal module.

**Format.** WASNAP is a chunked file holding these chunks:
- META: fingerprint, batch, instances, schema hash;
- MEM: zero pages are skipped;
- GLOB per instance;
- one PART chunk per host part;
- DIGS: the per-part digests.

`lib/snapshot/format.js` defines it. A part version change or a part-set
change refuses the load. It never loads half a snapshot.

**Parts.** A part is a registry entry (`lib/snapshot/registry.js`). Most
parts are one line, `registry.state(id, objectOrGetter, opts)`. The codec in
`lib/snapshot/codec.js` handles these shapes:
- Map, Set, typed arrays and cycles;
- array holes;
- listed classes;
- `replace`/`revive` tokens for live objects such as canvases or exports.

`assignInPlace` refills live containers, so closures that captured them keep
working. A part with live resources writes `save`/`restore`/`digest` by hand.
A part whose live state cannot be saved returns a reason from `quiesce()`,
and the save refuses (or slides, with `B+`).

| part | holds |
|---|---|
| wasm (session) | memory, globals of every instance |
| clock | batch clock epoch, tick/PIT/CMOS/startup state, service-clock readers |
| run-loop | scheduled input, queues, counters, stuck-detector state |
| threads | cooperative thread table, per-thread instances (created before memory), spawn and queue state |
| named-events | named event authority (`[handle, name, manual, signaled, refs]` through a read-only `peek`) |
| storage | registry/INI store, registry handles, COM class registrations |
| vfs | a diff against the boot baseline: handles (as `{file: path}` tokens), counters, written files |
| desktop | process desktop session |
| gdi | surface bindings and region presentations (rebuilt through `gdi_set_region_bands`) |
| renderer | windows, z-order, titles, menus, cursors, presentation state |
| di-keyboard | DirectInput keyboard buffers |
| audio | shared audio state, voices, MCI and MIDI state (the headless audio clock is the guest clock) |
| gps | software GPU stream executor tables (their data is already in wasm memory) and bridge stats, for Glide, D3D IM, GL and D3D9 |
| net | socket event records |

## Refusals

A refusal is reported as `part: reason`. With `B+` the save slides to the
next batch where every part is quiet. A save that never becomes quiet before
the run ends reports the last reason.

| reason | why it is not data |
|---|---|
| main yield 3/4/5 (COM DLL, help, LoadLibrary load) or 10/17 (cross-thread SendMessage) | the resumption is a JS continuation |
| cross-thread SendMessage continuation in flight; thread spawn pending | the same, on the thread side |
| a guest thread runs in a Worker | stage B adopt is not built (see Gaps) |
| a named-event wait is pending, or the event is shared with another process | the waiter or the peer is outside the snapshot |
| child process live; other processes on the desktop; cross-process COM or messages | a process tree is out of scope |
| WebGL GPU stream executor | the S10 texture re-upload is not built |
| render-Worker GPU route; GPU stream dump tee | a live Worker or file |
| a live AudioContext; DirectSound notify pump; an MCI wall timer | browser audio nodes and wall timers. Headless, MCI sequencer, waveaudio and CD plays end on the guest clock (the per-batch completion pump) and hold no timer |
| a parked lazy file read (IO_WAIT); a resumable read; a directory change notification | an async host read |
| virtual LAN wire attached | the room peers are outside the snapshot |
| `--real-ticks` | the clock is wall time |
| guarded input ticket pending | it has a wall deadline |
| `--control` session | snapshot through `--snapshot-save` only |
| DrawAnimatedRects animation; a GPU frame layer on a window | a wall-clock animation; GPU-resident pixels (S10). A software DirectDraw frame layer is saved as pixels, and a button/hover hold is guest-clock data (a headless host arms no wake timer for it) |

## VERIFY

`tools/snapshot-verify.js --out=DIR --at=N --k=K -- <run.js args>` makes
three runs:
- **A** boots and runs to N+k;
- **C** loads S@N and runs to N+k;
- **R** loads S and saves again at once.

It compares these between A and C:
- the memory hash;
- the import-crossing digest since N;
- every part digest (the first differing field is named);
- the final PNG.

It also requires `save(load(S)) == S` chunk for chunk.

Only guest-caused import crossings count: those with the guest `run` export
on the JS stack. The host also calls exports on its own schedule (the
compositor reads window origins, input maps points, the desktop publishes
rows), and a restored run repaints on its own schedule; those crossings are
host presentation. Memory and part digests still cover what they write.

The compare point N+k need not be quiet, only encodable. When a part cannot
be digested there (heroes3 attaches a DirectDraw frame layer between N and
N+k), the row is REFUSE with the quiesce reason and "(VERIFY compare point)".

`tools/snapshot-corpus.js --out=DIR [--only=..] [--heavy]` runs VERIFY over
the corpus rows and writes `corpus.json` and `corpus.md`. The verdicts are:
- PASS;
- REFUSE (the part and reason);
- FAIL (the first difference);
- ERROR.

The tests:
- `test/test-snapshot-corpus-gameplay.js` (e2e tier) pins the light rows;
- `test/test-snapshot-codec.js` (unit tier) covers the codec and the registry;
- heavy rows (gameplay routes) run on the bench box.

## Coverage gate

`tools/check-snapshot-coverage.js` runs inside the `wat-js-constants` build
step. It runs a regex census over the `require` closure of `test/run.js`
under `lib/`. It matches three patterns:
- `this.X = new Map/Set/WeakMap | [] | {}`;
- `ctx.X =`;
- `const|let X = new Map/Set/WeakMap`.

Every match must be classified in `tools/snapshot-coverage.json` as one of:
- a part id;
- `wiring`;
- `derived`;
- `transient`;
- `unclassified` (the pre-gate inventory, which is a ratchet: it may only
  shrink).

A new holder fails the build until it is classified. `--write` adds new
holders and drops stale ones; `--stats` prints the counts.

## Wasm globals that are process state (S12)

Wasm globals are per instance, so under `--threads` every guest thread has
its own copy. A process-wide global therefore needs one of two treatments:
- it lives in a STATE memory region;
- it is on the per-thread keep list.

There are two tools:
- `tools/globals-census.js [--json OUT] [--only=PREFIX]` reports, per
  mutable global:
  - its writers;
  - direct or local-mediated read-modify-write;
  - whether a writer is reachable from a guest-thread export;
  - a suggested sharing-policy tag.
- `tools/globals-to-state.js tools/state-moves/NAME.json [--write|--check]`
  moves the globals a manifest lists into an allocator-placed region. It
  refuses a global in each of these cases:
  - it has no policy tag (`local|rmw|owner|invariant|f32`);
  - it is `per-thread`, `$nuc_*`, `$gl_*` or `$glg_*`;
  - it has a non-zero initializer;
  - it is an rmw global written outside its single `$<g>_fetch_add` writer.

The first move is `tools/state-moves/clipboard.json`. It fixed duplicate
`RegisterClipboardFormat` ids across threads; the regression test is
`test/test-threads-shared-counter.js`.

The second is `tools/state-moves/help.json` (`$HELP_STATE`, 48 bytes).
`$help_scroll_y`, `$help_back_count` and `$help_client_width` first got one
writer each (`$help_set_*`, 29 sites). The move takes the help globals whose
policy is settled: scroll_y, back_count, session_owner, vfs_root, vfs_token
and macro_owner_root as `owner` (atomic load/store), kw_fail_a/b as `local`.
`$help_client_width` stays a global because its initializer is 400. The other
~285 help globals are tagged `review` by the census (reachable from guest
threads through the dispatch table) and stay globals until each is tagged.

## Corpus results (2026-11-30)

Light rows, laptop: sol, notepad, mspaint, skifree, taipei, win16-sol,
win16-winmine, d3d-boids, d3d-twist, ddraw-donuts, audio-winamp-mod and
threads-smoke all PASS.

Heavy rows, bench box (`--heavy`, saves slide to the first quiet batch):

| row | verdict | reason |
|---|---|---|
| spelunky_classic | PASS | |
| starcraft_shareware | PASS | |
| red_alert_95_demo | PASS | |
| heroes2_demo | REFUSE | touch button hold timer pending |
| heroes3_demo | REFUSE | touch button hold timer pending |
| glide-nfs2se | REFUSE | DirectDraw frame layer attached to a window (stage C) |
| diablo | FAIL | restored renderer digest: a window's `_parentSnapshot` canvas comes back with alpha 0 where it saved 255 |
| gl-hexen2 | FAIL | crossings 0 != 2 after load (undiagnosed) |
| audio-moorhuhn3 | FAIL | vfs handle `c:\debug.txt` pos 3328 != 45 (a closed handle; undiagnosed) |

Allowing a save under the hold timer was tried: heroes2 then diverged by two
import crossings, so the timer stays a refusal.

## Gaps

- **Stage B Worker adopt.** `--threads` saves only while no guest thread
  runs in a Worker. A Worker thread's instance would be adopted from its
  SNAP plus a descriptor (design S8), which is not built yet.
- **WebGL executor and texture re-upload (S10).** This case refuses. The
  software executors are covered.
- **MCI and MIDI wall timers** refuse while they run. They are not yet on
  the guest clock.
- **S12 beyond clipboard.** The help subsystem is next. The census marks
  most help globals `review` because the help window procedure is reachable
  from guest threads through the dispatch table. They need hand tags, and
  `$help_scroll_y`, `$help_back_count` and `$help_client_width` need one
  writer each before they can move as `rmw`.
- The browser host (stage D) is out of scope.
