# Frogger reported x87 store, bounded8832

**UNREADY for gameplay and measurement.** One genuine default WinZip install,
ordinary post-exit Shell launch and default Glide/640×480 repeat all 47
nonzero lookups. Actual owning-Worker WASM frames prove the trap is
`glide_fail` from `glide_texture`'s **mask != BOTH(3)** guard during
`grDrawTriangle`. Numeric mask/source-selection cause is not captured.
The reported FSTP EIP is stale: the guest stack holds the later triangle CALL's
return address. No CPU or renderer change is made; second original unused.

72 independent authored x86 FSTP/FST controls and six existing fault-order
controls pass. Broad unchanged-baseline fast/plain fuzz has one retained
MMX/FPU mismatch in 400 cases, not a game-causal result. Canonical full locked
build passes with the same tested module/map. Native/Chrome scopes close
without leaks or guard trigger. No level/hops/consequence/normal-Quit window,
snapshot, WARP or CPU timing is earned. The preparation entry refuses timing.

See the [dated diagnosis](../../../../re-notes/frogger-x87-store-8832-20261219.md)
and `scratch/runs/frogger-x87-store-8832-20261219/`. Retain the original media,
modules/maps/facts and recovery recipes. No benchmark box is created.
