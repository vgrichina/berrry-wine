# D3D9 palette shared output prerequisite check, 2026-12-04

Stopped at the requested prerequisite gate. No fixture or production change
was made. This is Windows 98 emulator guest API compatibility work.

At inspected HEAD `dd8800a5ecc9039f7bd00507e747e31f9d370658`,
`src/09ad-handlers-d3d9.wat` has no working palette round trip:

- `handle_IDirect3DDevice9_SetPaletteEntries` sets EAX to zero and advances
  ESP by 16, without reading the index or entries and without storing state.
- `handle_IDirect3DDevice9_GetPaletteEntries` calls `crash_unimplemented`.
- Both names are registered in `src/api_table.json` as three-argument stdcall
  APIs (IDs 2764 and 2765) and reach those handlers through generated dispatch.
  Registration does not establish implemented palette support.

Searches of existing `test/test-d3d9*` found no SetPaletteEntries or
GetPaletteEntries tests. Indexed vertex-blend shader palettes and P8 decode
refusal tests concern different contracts; GDI palette tests exercise separate
handlers. The neighboring shared-material fixture is not equivalent coverage.

The requested one-index, asymmetric 256-PALETTEENTRY, exact 1024-byte
HEAP_SHARED versus linear comparison cannot be interpreted as a shared-output
defect while ordinary palette storage/readback is missing. Per the task's
stop-on-missing-prerequisite instruction, no test was authored, no runtime
was launched, and no handler ownership was claimed. Documented palette flags,
HRESULT behavior, allocation/inactive-buffer/stack guards, ABI preservation,
span checks and heap/DLL/device/guest cleanup remain untested. There is no
rendering or performance claim and no Windows/Wine reference run.

Evidence: `scratch/runs/20261204-refill-1150-d3d9-palette-shared/` contains the
static inspection, exact relevant Git diff, source hashes and this new-file
patch. Tested module and box fields are null because none was used. A build
and focused runtime tests were not run for this documentation-only stop.
