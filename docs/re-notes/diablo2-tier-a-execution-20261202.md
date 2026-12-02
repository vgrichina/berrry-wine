# Diablo II: current-source name-entry route blocker

Task T-c2cdfca7, evidence `scratch/runs/20261202T0711-diablo2-exec/`.
This was original-game execution and guest-input investigation for Windows 98
emulator compatibility. No Wine reference, media edits or public deployment.

All 25 installed media files match `diablo2-fixtures-20261019.json`.
The tested module is 2,607,590 bytes, SHA-256
`c343bec435d201d9c9864b593bfa3aba1a316bf5ccddc3b8080f96efdae68644`.
The initial locked full build failed the shared callback inventory; the
coordinator repaired that prerequisite. This worker's subsequent
`flock /tmp/wine-build.lock bash tools/build.sh` passed, and its canonical
module matches the tested diagnostic module exactly. Exact source commits,
working patches, original-media pins, logs and process receipts are retained.

## One corrected route blocker

The maintained `test/test-diablo2-demo-gameplay.js` reached the actual main
menu at batch 214, but expected the removed log text
`[LoadLibrary] d2direct3d.dll loaded`. Current `process-boot` instead reports
the dynamic module's import bindings and initializer completion. The test now
requires the final `d2direct3d.dll` binding followed by its successful
`DllMain` result. The app stages this DLL as a file, rather than a startup
DLL. Mapping without initialization, a failed initializer, another backend,
and the obsolete success text all fail the new check. Eight focused controls
pass, and the check accepts the actual first-run log. No emulator code changed.

## D2-NAME-ENTRY-20261202: fresh original still blocked

The changed maintained route ran in a new process at 07:17:41 UTC. It passed
the backend check and reached the rendered Barbarian character-name screen.
The normal field click at batches 382/384/386 was followed by `keypress`
84, 69, 83, 84 at batches 392, 394, 396, 398, with two steps after each.
At batch 400, `typing the character name changed nothing` failed. The named
and pretyping PNGs are byte-identical (139,970 bytes), visibly an empty name
field. Input submission is logged; character consumption and the underlying
guest/host cause are unknown. This is a reproduced maintained-route failure,
not evidence that a specific Win32 input implementation is defective.

Reproduce after building:

```sh
flock -w 1800 /tmp/wine-goal12-emulator.lock env \
  DIABLO2_FULL_ROUTE=1 DIABLO2_SCREENSHOT_DIR=/absolute/owned/run/shots \
  WINE_ASSEMBLY_WASM=/absolute/path/to/verified/module.wasm \
  node test/test-diablo2-demo-gameplay.js
```

Use the retained `launch2.cjs` for independent finite process supervision.
Both original scopes ended with child exit 1, signal null and `leaked:false`.
Neither was contacted again. Follow-up: determine whether the guest has
finished entering its name-edit loop and whether the four WM_CHAR events are
consumed, using bounded existing input/message tracing. Then demonstrate a
visible name, normal character acceptance, actual town and ground-click
movement. Do not infer input loss from submission logs or change the emulator
without causal evidence. No second fix was attempted in this task.

## D2-CAPTURE-INTEGRATION-20261202: performance not measured

Current `test/run.js` has no snapshot-save/load or replay-record/window
integration. Perf-live recovered replay helpers, but confirmed that the
current host still lacks the snapshot parts and recorder wiring across the
runner and host modules. Passing unknown flags would not capture anything.
Follow-up belongs to that shared integration owner: restore the current-host
capture hooks with exact module identity and snapshot verification; after
D2-NAME-ENTRY is resolved, capture a bounded gameplay `.wasnap` and 8–12
guest-second WARP window for actual app ID `diablo2_demo`.

Both V8 and SpiderMonkey shells are present under `/home/user/.jsvu/engines/`
(wrappers `~/.jsvu/bin/v8` and `sm`). They were not launched for this game.
CPU ms/guest-second and CPU/presented-frame are **not measured** for either
engine. No snapshot, WARP window, gameplay qualification or promotion is
claimed. The suite recipe remains explicitly incomplete. Historical missing
evidence is lost evidence, not a current regression.

No remote box was created: box ID/state/expiry/stop receipt are all null.
