# Fog attrib restoration inspection, 2026-12-04

Outcome: **STOP_EQUIVALENT**. Production remained read-only. No new test,
emulator execution, build, or defect repair was attempted. The assignment
requires a concrete missing nested or selective-mask behavior and explicitly
requires stopping when equivalent tests exist.

The contract was checked against Microsoft's
[glPushAttrib](https://learn.microsoft.com/en-us/windows/win32/opengl/glpushattrib)
and [glFogf](https://learn.microsoft.com/en-us/windows/win32/opengl/glfogf)
documentation on this date. GL_FOG_BIT saves enable, mode, color, density,
start/end and index; GL_ENABLE_BIT saves fog enable without its parameters;
GL_HINT_BIT owns the separate fog hint.

Existing coverage is concrete:

- `test/gl-fog-attrib-cases.js:56–73` exercises fog, enable-only, unrelated,
  combined and all masks, enable restoration after an intervening draw,
  restoration to disabled, mixed nested fog/enable frames, and two nested
  fog frames with different enable/mode/color values. Both nested fog pops
  draw. Getter expectations are explicit saved/changed objects.
- Lines 21–40 derive expected pixels independently from documented linear,
  exponential and squared exponential fog equations at constant eye distance.
  They read one RGB pixel from a 64×64 software drawable with tolerance 2.
- Lines 42–49 guard complete float/double/boolean getter outputs with prefix
  and suffix canaries. Lines 74–84 cover context isolation and deletion with
  outstanding fog/lighting frames. Later cases cover stack limits, illegal
  Begin/End commands and immutable queued draws.
- `test/test-gl-fog-attrib-public.js:8–30` resolves public DLL exports and
  invokes actual x86 thunks, checks bounded return, stdcall ESP, input-stack
  preservation and registers (including the callee-saved registers).
- `docs/re-notes/gl-fog-attrib-20261106.md` records the earlier reproduced
  defect, repair, and historical focused results. Those are historical
  evidence, not fresh passes from this inspection.

Limitations matter: the existing restoration colors are blue, green and
yellow with different alpha values, not fully distinct fractional RGBA
channels. The draw oracle is neither a whole tiny literal image nor an alpha
oracle. Getter guards do not establish full framebuffer guards. The public
wrapper creates a DC and DIB and inserts an early return after the fog cases;
this inspection does not establish complete public teardown of every resource.
These are oracle and harness limitations, not a newly identified nested or
selective-mask behavior. Adding another restoration matrix solely to improve
these properties would violate this task's selection constraint.

Also inspected: `test/test-gl-attrib-stack.js` (mirror-only, not a public
acceptance oracle), `test/test-gl-period-server-state.js`,
`test/test-gl-software-ortho-fog.js`, and
`test/test-opengl-integer-light-material-fog.js`. No passing ABI, guard,
cleanup, rendering, Windows-reference, browser, GPU, game or performance
result is claimed for a new run.

Evidence: `scratch/runs/20261204-refill-1417-gl-fog-attrib-restoration/`.
The source manifest records the inspected Git revision, source hashes and
relevant working-tree diff. No module, media or source-tree copies were made.
Only this note is published; the reserved test path was never created.
No emulator locks, workers or Boat boxes were used. Boat ID, state, expiry
and stop receipt are null.
