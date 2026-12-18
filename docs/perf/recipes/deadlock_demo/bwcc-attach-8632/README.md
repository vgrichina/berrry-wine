# Deadlock BWCC attach preparation — 2026-12-18, worker 8632

UNREADY for measurement. No gameplay snapshot, verified restore, WARP or CPU
measurement exists for this task.

Reuse only the original downloadable demo 1.20 authenticated in
[run 8568](../../../../re-notes/deadlock-demo-8568-20261218.md): retained
`scratch/runs/deadlock-original-demo-8568-20261218/dlddemo.exe`, 7,305,599
bytes, SHA-256
`fff4b2d08229bac59498a5dfc67571c7b8ce8c496da4925cdc615a1d5937b8b4`.
Its 13 installer files and complete 135-member catalog remain the source.
Do not redownload, substitute editions, or launch an offline-extracted game.

The route is the genuine `C:\DLSETUP\SETUP.EXE`, default installation,
created desktop shortcut, README-documented CD-prompt Cancel, new colony,
owned construction and turn consequence, then normal game Quit. Respect all
original demo restrictions; do not fabricate installation, saves or API results.

The retained run-local controller is
`scratch/runs/deadlock-bwcc-attach-8632-20261218/baseline/browser.cjs`.
It uses explicit `/opt/google/chrome/chrome`, Threads Auto, normal clocks and
quality, the existing browser/controller and native supervisor. Its finite
600-second admission queue requires 1,950,000,000 free disk bytes and
2,621,440 KiB available RAM. Below 2.2 GB it takes existing emulator locks
1, 2 and 3 ascending, nonblocking with full release on contention. Runtime
disk guard is 1,750,000,000 bytes; owner floor stays 1,500,000,000 bytes.

Before a future original launch, verify the recorded canonical Git/module/map
facts again. The run-local `observer.cjs`, `loader-observer.patch` and
`observer-source.json` describe the exact optional loader diagnostics. The
existing browser API tracer is capped at 256 calls around shortcut launch.
`observer-controls.cjs` checks arguments, return values, receiver and caller
context restoration in main and actual Worker paths. These authored controls
are not original-game validation. Capture installed VFS path/hash before the
shortcut, and correlate it with the loader module identity and entry frame.

The known original blocker from run 8616 is real BWCC32 process attach
returning zero. Its underlying cause and exact installed path remain unknown
until a fresh original diagnostic establishes them. A second original is
reserved solely for a causally proven, tested production repair. Never force
attach success, stub BWCCRegister, suppress unwind, or patch the guest.

See the [dated task note](../../../../re-notes/deadlock-bwcc-attach-8632-20261218.md)
and the run's final result for the admission outcome. Before measuring, earn a
gameplay checkpoint, verify its snapshot restore, and record fixed useful WARP
work. Installer or menu timing cannot supply that evidence.
