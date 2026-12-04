# D3D9 fog enable transition prerequisite inspection — 2026-12-04

Stopped before adding `test/test-d3d9-fog-enable-transition-1440.js`:
the requested **advertised** public x86 fixed-function fog path lacks its
capability prerequisite. Production remained read-only; no defect was
reproduced and no runtime, pixel, ABI, cleanup or build pass is claimed.

`src/09ad-handlers-d3d9.wat`, `$d3d9_fill_caps`, gathers and zeroes all
304 bytes of D3DCAPS9, then fills selected fields and writes the entire
structure back through `guest_span_writeback`. It never writes RasterCaps
(byte offset 36). Thus RasterCaps remains zero for every branch of this
writer, including software programmable rendering. Neither vertex nor table
fog is advertised. Both parent and device GetDeviceCaps use this writer.
This is a source inspection finding, not a measured runtime caps result.

Existing transport and draw coverage inspected before stopping:

- Device9 SetRenderState/GetRenderState handlers delegate to the shared
  state implementation and remove 16 stack bytes (return address plus
  `this`, state, value/output). GetRenderState's successful public contract
  is one DWORD. `test/test-d3d9-shared-renderstate-output.js` exercises
  asymmetric TEXTUREFACTOR output, allocation guards, nonvolatile registers,
  stdcall and span cleanup; it is not a fog pixel transition test.
- `src/09akg-d3d9-gps.wat` transports FOGENABLE (28), FOGCOLOR (34),
  FOGVERTEXMODE (140), FOGSTART/END/DENSITY (36/37/38) and RANGEFOGENABLE
  (48). `$d9g_raster` selects vertex-alpha fog and converts the fog color.
  `$d3d_fixed_fog` in `src/09aj-d3d-fixed.wat` supports supplied-factor and
  calculated vertex fog. Enabled nonzero FOGTABLEMODE (35) explicitly
  returns decline 11 from the public draw admission path. Flat-shaded
  transformed vertex fog has an additional decline, covered by
  `test/test-d3d9-gps-flat-vs.js`.
- `test/test-d3d9-fixed-cascade.js` directly supplies backend draw snapshots
  and covers disabled/enabled state authority, calculated modes 1/2/3,
  supplied factors, table fog, alpha preservation and ordering, and
  interpolation. These are existing lower-level tests, not evidence that
  the public device advertises fog. `test/test-d3d9-gps-caps.js` and
  `test/test-d3d9-shared-devicecaps.js` provide existing caps coverage.

The missing advertisement is sufficient to stop under the assigned task.
No capability repair, alternate unadvertised route, duplicate matrix or
new temporal fixture was attempted. Full guarded public outputs and resource
cleanup for a new fog fixture therefore remain untested. Existing tests
were read, not rerun. No Windows reference, game media, module copy,
emulator lock, build lock, worker or Boat box was used.

Evidence: `scratch/runs/20261204-refill-1440-d3d9-fog-enable-transition/`.
It records the inspected Git revision, source hashes and relevant binary
diff, static caps checks and publication outcome. Source reads are not an
atomic fleet-wide snapshot. Disk samples do not prove continuous free space.
