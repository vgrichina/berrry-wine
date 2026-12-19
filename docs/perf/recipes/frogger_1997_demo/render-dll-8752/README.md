# Frogger original demo: renderer initialization, bounded8752

**UNREADY for gameplay and measurement.** One genuine default WinZip install
and normal post-exit Shell launch reproduce the default Glide/640×480 failure.
The installed 70,144-byte MRGLD16R DLL is present and hash-matched, found and
mapped. Its initializer resolves 46 required Glide procedures, then receives
NULL for `_grGlideShamelessPlug@4`; the ordinary renderer error follows with
LastError 1114. Selected static branches corroborate initializer rejection.
No no-op export, renderer/configuration change or forced load is introduced.

The first precise blocker is proper Glide logo-mode API support. There is no
production repair or second original. Error-dialog exit 0 is not gameplay
Quit. No owned level/hops/consequence, eligible gameplay window, snapshot,
WARP or CPU result exists. The preparation entry refuses measurement.

See [the dated investigation](../../../../re-notes/frogger-render-dll-8752-20261219.md)
and `scratch/runs/frogger-render-dll-8752-20261219/` for the owning public API
observations, complete installed closure, canonical locked build, 162 compiler
input/188 served-input audit, observer controls and clean terminal receipts.
