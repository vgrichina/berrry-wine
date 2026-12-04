# Public x86 stencil depth-fail transition (2026-12-04)

This is Windows 98 emulator OpenGL compatibility work. Production files remained
read-only; no defect was reproduced in the focused software-renderer run.

The missing case is `test/test-gl-stencil-depth-fail-transition-1440.js`.
Inspection covered `test-opengl-stencil.js`, `test-opengl-color-mask.js`,
`test-gl-stencil-write-mask-clear-1408.js`,
`test-gl-stencil-write-mask-transition-1433.js`, `test-wgl-copy-context.js`,
and the GPS stencil scenes. They cover individual operations, internal attachment
checks, masks, copied state, or CPU/GPU transitions, but not this public x86
KEEP → INCR → KEEP depth-fail sequence with independent later color reveals.

The [glStencilOp contract](https://learn.microsoft.com/en-us/windows/win32/opengl/glstencilop)
assigns its second argument to stencil-pass/depth-fail fragments. INCR increments
the unsigned stored value with saturation. With depth testing disabled, passing
stencil fragments use the third argument instead. The
[glDepthFunc contract](https://learn.microsoft.com/en-us/windows/win32/opengl/gldepthfunc)
defines LESS as incoming depth strictly below stored depth.

One public initial clear sets depth to .25 and stencil to zero. Identity
`glRectf` fragments have depth .5 and fail LESS. The first KEEP preserves zero;
INCR changes the two middle columns to one; restored KEEP draws across all four
columns and preserves both the incremented and untouched values. Magenta drawing
with all color channels enabled must leave a blue image after each rejection.
Subsequent EQUAL-zero/red and EQUAL-one/green draws reveal the retained stencil
without resetting it. Depth testing is disabled for these observations; zpass
and stencil-fail remain KEEP throughout, and observations never reset zfail.
Only color is cleared between phases. Six whole 4×2 literal RGBA images include
every pixel and alpha byte, with guarded output allocations.

All graphics calls resolve through LoadLibraryA/GetProcAddress and execute x86
stdcall thunks. The test checks export identity, argument counts, complete caller
stack and guards, EBX/ESI/EDI/EBP, immutable input/code allocations and guards,
whole integer-query buffers, and zero guest-span cursor/overflow. Cleanup
detaches and deletes the GL context, verifies null current context/DC, releases
the DC, destroys and checks the window, unloads DLLs, and frees guest allocations
even after assertion failure. The harness selects WAT software rendering with
GPS disabled; it does not replace graphics calls with host rendering.

Evidence: `scratch/runs/20261204-refill-1440-gl-stencil-depth-fail-transition/`.
The initial focused run passed 148 public calls, all six images, guards, ABI and
cleanup against module SHA-256
`945c15bf374bb0d846d064b6fa4276eee88d77c87ace43790b45c68e3403bbdb`.
The required `flock /tmp/wine-build.lock bash tools/build.sh` did not pass:
the native supervisor terminated it with SIGTERM when its 100 ms disk guard
sampled 5,996,171,264 free bytes, below the 6,000,000,000-byte floor. Its receipt
reports no tracked process leaks. No build retry or post-build runtime was run.
The whole-task disk floor was not maintained. At that run's closure the test
remained uncommitted WIP and only this explanatory note was published. The run
retains an exact new-file test patch and relevant production diff (empty at
initial capture).

Completion evidence:
`scratch/runs/20261204-gl-stencil-depth-fail-finish-1710/`.
The adopted fixture is byte-identical to the released run's test patch; its
independent oracle and cases are unchanged. A fresh mandatory
`flock /tmp/wine-build.lock bash tools/build.sh` passed, followed by focused
normal and compatibility-module runs. Each passed all 148 public calls, six
whole literal RGBA images, stack/register/allocation guards and cleanup.
The loaded normal module SHA-256 was
`29bb6f7440bebd14fe88c474bb9957f5e76d0f129da7a45b1b12cb751f93d5b8`;
the compatibility module was
`1902f5ff3d98ae0c1c69050b9efd1b4660a2feb0c3151dba3b20a78680891dd8`.
Fresh adjacent write-mask clear (1408), write-mask transition (1433), and original
`test-opengl-stencil.js` passed. The original test's intentional oversized
allocation refusal is expected. All six supervised scopes exited zero with
no tracked leaks. Their lowest sampled free disk was 6,124,236,800 bytes.
Production remained read-only; no defect was reproduced. This completion
publishes the existing fixture together with this updated note.

Limits: software execution only; no browser/GPU, real Windows reference,
performance, saturation-boundary, or general game compatibility claim.
The shared worktree contains foreign WIP. A module hash identifies loaded bytes;
it is not an atomic source-provenance claim. Disk guards provide sampled minima,
not continuous proof. No Boat box was created (ID/state/expiry/stop receipt null).
