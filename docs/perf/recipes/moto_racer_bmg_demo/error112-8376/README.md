# Moto Racer BMG original: preparation only

Worker 8376 repairs DOS AH43 get-attributes losing DIRECTORY (10h): mask27h
becomes37h. Authored real-loader NE KERNEL.102 and INT21 baseline FAIL/fixed
PASS, file/callback/broadcast controls and locked canonical build pass.

The verified fixed original installer passes Error112 but stops at Error101:
unable to find a hard disk location for temporary files, requesting723KB.
The child diagnostic transport misses sequence301–500; the exact operation
behind Error101 is unproven. Installation, solo race, driving/progress and
normal Quit remain UNREADY. No gameplay WASNAP/WARP or CPU/FPS measurement.

Recover only the sixteen original setup members with stage.cjs and verify
staged.json from scratch/runs/moto-racer-error112-8376-20261218. Reuse retained
MOTORACE.rar in the original intake run, preserve original SETUP.PKG and do
not bypass installation. Original run3 served immutable fixed module/map,
verified by independent HTTP hashes before launch. Run2 mistakenly served
baseline and is recorded honestly as baseline; run3 was explicitly authorized
by the coordinator. All scopes are closed. Foreign host birth/join WIP untouched.

See [cause, validation and next blocker](../../../../re-notes/moto-racer-error112-8376-20261218.md).
External box ID/state/expiry/stopReceipt are null.
