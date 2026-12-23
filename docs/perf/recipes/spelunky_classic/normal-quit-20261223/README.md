# Closed fresh tutorial → original Quit route

[Outcome and limitations](../../../../re-notes/spelunky-normal-quit-20261223.md).
Evidence: `scratch/runs/P1-spelunky-normal-quit-20261223/`.

Published `56477d96a`, canonical `2d63a97a…` by reference after actual
compiler-input equivalence; normal Workers/audio/clocks/strikeRegime64.
Enter through the intro, align with START using Left/Right, then Up. In the
tutorial, Right moves to the lower floor and Z jumps. Escape opens PAUSED:
**ESC-RETURN / F1-DIE / F10-QUIT**. F10 directly produced guest ExitProcess(0),
desktop return, retired runtime/renderer and released memory. There was no
separate confirmation. The selected desktop capture's anticipatory filename
`12-quit-confirmation.png` must not be interpreted as a dialog.

This scope and its callers are permanently closed. Do not execute them or
contact their queue/profile/endpoints. The final caller sent browser cleanup
as an ordinary `action:quit`, rather than the maintained queue client's
`finish()`: final cleanup ACK is UNKNOWN and native/client exits are 1.
Physical cleanup is separately proved: Chrome wait0/bothEOF, queue bothEOF
with gzip/fsync, no leaks, all31 PIDs absent/all4 leases free and workspace
removed. This is original guest Quit success with an honest final controller
failure, not clean whole-driver acceptance.

A future separately authorized caller must use the maintained `finish()`
protocol after retaining the guest's original exit; it must never substitute
that control command for guest Quit. Preserve the 64MiB actual combined
evidence+external-workspace cap, published allocatedOutputBytes, both root
identity checks, exact6GB/250ms floor, RAM/fleet/actual leases, short private
disk TMPDIR/socket <=107 UTF-8 bytes and unchanged1800s/15s/1900s bounds.
Stop sampling after actual joins and before root removal. No old scope is
eligible for reuse. The prior unexplained parent TERM and all perf/full-speed
requirements remain unchanged. No benchmark box was created.
