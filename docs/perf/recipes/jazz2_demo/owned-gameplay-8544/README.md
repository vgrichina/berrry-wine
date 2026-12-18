# Jazz2 owned gameplay preparation — 2026-12-18, worker 8544

Gameplay and normal application Quit **PASS** on original `jazz2_demo`.
Performance **UNREADY**: no gameplay WASNAP, restore verification, WARP or CPU
measurement. This is an inventory preparation, not a runnable benchmark row.

Validate the local inventory:

```sh
node tools/perf-suite.js validate --suite=scratch/perf-suite/jazz2-owned-gameplay-8544
```

Expected: 0 validated measurements, 1 preparation. A measurement invocation
must refuse this entry. Evidence and the exact local drivers are in
`scratch/runs/jazz2-owned-gameplay-8544-20261218/`; see the
[dated findings](../../../../re-notes/jazz2-owned-gameplay-8544-20261218.md).

Recovery uses canonical `e8226737c1f829e834ce7eb7de6399ac37c4abd8`, unchanged
registered assets and `baseline.wasm`/`region-map.js` copied under the build
lock. Source-read, build and HTTP receipts bind the tested bytes. No source
tree archive or duplicate media tree is needed. All44 registered paths hash
identically before/after. The executable SHA-256 is
`c94745941bb4db59f3b713ae676b00ff748ee9486a86726a0b4634b65667ff67`;
authentic 5538-byte `uninst.j2` is
`d03c7242ae1fdf3b3e22d9b4e70b147231b660ce27babc8f70059c208e2c523d`.
Rehash the actual closure; recover only genuinely missing assets by the
[existing installer recipe](../default-20261218/README.md).

For a future authorized fresh route, use a new output directory, normal
registered Launch, `Share1.j2l -nonetwork`, ThreadsAuto, ordinary clocks/audio
and app-default quality. Dismiss visible intro/title screens with balanced
Escape/Enter, inspect each settled menu, then New Game → Single Player →
shareware episode → Jazz → Medium. Defaults are arrows, Ctrl jump, Space fire.
The proven short gameplay segment moves Right450ms, jumps with Ctrl+Right650ms
over the low column, then fires Space2500ms. Capture during and after holds;
check Jazz, projectiles and the turtle-hit score000000→000100. Release every key.
Timings describe these observed inputs, not deterministic batch or CPU work.

Quit the level through Escape → Quit → YES. At the subsequent Main Menu,
select actual Quit after inspecting its highlight. Enter opens the shareware
pages, Escape reaches the final credits page, and Enter exits. Verify actual
guest ExitProcess0 and retirement before host Stop; do not mistake returning
to the title for application exit. The full command log preserves intermediate
information-page navigation that a clean future route can omit.

The browser controller does not serialize CLI WASNAP. With separate future
authorization, earn this state using maintained snapshot support, save at the
first quiet point with a finite slide, and verify exact restore before WARP
capture. Do not substitute attract DEMO, screenshots, memory dumps or guessed
work counters. Measure only on an admitted quiet benchmark box after several
real workloads are prepared. No box or performance result exists for this task.
