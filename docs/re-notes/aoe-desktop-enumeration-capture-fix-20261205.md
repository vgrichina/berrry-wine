# AoE1 foreground enumeration capture repair, 2026-12-05

Published code: 0af3b573fdee919ee245bef7454e726ccd7bcf93. Evidence: scratch/runs/aoe-desktop-enumeration-capture-fix-20261205T200858/.
This work implements Windows 98 emulator Win32/window/input compatibility for guest games, not real-user input capture.

## Responsible caller and change

The historical incomplete WARP contains 5,322 foreground_window imports and 1,367,713 wnd_lookup_slot exports, all nested under run > foreground_window. Two fresh captured stacks identify the retained module's function4369, handle_GetForegroundWindow, reached through ordinary Win32 dispatch. The guest query is required. Its host wrapper called snapshot(), which published the complete desktop directory and walked257 slots for each query. The work was redundant directory observation inside a scalar foreground query.

The bridge now asks the desktop authority for foreground-query. Authority checks the accepted live process/window generation and returns the foreground HWND or0. Mutations still publish their real rows; explicit directory consumers still snapshot/publish. Foreign activation, destroy, HWND reuse and peer retirement retain authority semantics. No guest calls were suppressed, no FULL comparison weakened, and no renderer-cache foreground fallback was added. Foreign child/z-order edits in the same file remain uncommitted and were preserved.

## Verification

The new focused regression fails before the fix (131 walks instead of3), then passes with128 foreground reads causing zero added directory walks. It covers foreign activation, destroy/reuse, peer retirement and explicit enumeration. The maintained AoE bounded-controller test and locked tools/build.sh pass. The independent host-window-related test fails at its existing GW_ENABLEDPOPUP expectation (410 versus400); it does not import the changed desktop bridge. No claim that all focused window tests pass.

Before either game launch, an actual harmless CLI fixture rejected grouped3+3 steps before transport, acknowledged13 steps as5/5/3, exercised balanced keyboard and mouse controls with persistent nonce-tagged requests, proved WARP END and writer FD closed BEFORE quit, then exited0 with both EOFs. This is a transport nonce tag, not a guest nonce echo.

A separate real foreground bridge/WAT fixture retains all128 guest foreground imports with zero extra directory walks. Strict FULL V8 15.7.57 and SpiderMonkey C158 replay both pass: all64KiB memory, all3 globals, one instance, both endpoints, no loose settings/flush/guest hash. This qualifies the causal fixture only, not the AoE gameplay capsule. CPU collection was disabled.

## Two bounded game scopes and remaining blocker

Both scopes reused the original136 pins, retained module and exact normal S6402 recipe. Both restored byte-identical rendered images and saved quiet startup checkpoints exactly at WARP start6402. Original136 after-hashes all match. Source paths were reused from the predecessor list rather than recensused; authenticated in-memory source buffers and dirty/new-file patches retain recovery, but package/worker bytes were not independently frozen.

The first full-memory recording did not acknowledge a two-batch request promptly. It was explicitly closed, ended137 with both EOFs and no tracked leaks. This is UNKNOWN capture latency, not a guest failure or admission timeout. Its partial WARP is not a replay.

The second used the predecessor's bounded scan policy and reached6407. Ordinary balanced controls selected a Hunter (25/25, carrying4 food); personally inspected screenshots at6405 and6407 show a small position/animation response to a nearby right-click move order. This does not establish a completed resource action or sustained playability. Five50ms batches provide only0.25 guest seconds, far short of the requested8–12 seconds. The frozen process was deliberately signalled SIGTERM at its acknowledged boundary and closed normally, exit0, both EOFs. No quit was sent before a complete writer.

The complete second log contains17,496 required foreground imports and zero wnd_lookup_slot exports, directly removing the original fanout. It still reports75,000 scans,384,434ms scan time, and34,906 midi_stream_service imports. Remaining recorder scanning dominates this scope; these counts do not assign per-import timing. WARP END is present, but the globals sidecar contains only the start endpoint (512MiB, two instances); the planned6602 endpoint was not reached. It therefore cannot qualify as representative strict FULL gameplay, and no canonical capture was queued or changed. The new specific blocker entry records CPU null. No third run or quiet CPU box was created.

## Cleanup and exclusions

All13 recorded owned process identities are absent; owned watcher stopped, global flock descriptors closed, disk stayed above1.5GB. The first killed scope's exactly recorded desktop directory was removed after its recorded processes were absent; fixture and second directories closed normally. Historical unassigned desktop cleanup timing remains UNKNOWN and was neither assigned nor changed. No historical endpoint or rejected action was retried. Box ID/state/expiry/create/delete/stop receipt are all null.

See RECOVERY.md, original136-after.json, caller-audit.json, actual-caller.json, fixture-writer-before-quit.json, foreground-fixture/strict-results.json, second/partial-audit.json, second/gameplay.warp.json and cleanup-audit.json. Evidence result.json is written last.
