# DirectDraw palette snapshot restore, 2026-12-04

No compatibility defect reproduced. Production files remained read-only; no
source function ownership was claimed. One narrow regression lives in
`test/test-snapshot-directdraw-palette-restore-1308.js`.

Inspected `docs/snapshot.md`, the snapshot design's GDI metadata contract,
`lib/snapshot/host-parts.js`, `wasm-state.js`, registry/codec behavior, the
production `gdi_surface_create`/palette refresh/upload paths, and the public
DirectDraw handlers. Existing indexed-flip, palette-format and palette-rebind
tests cover live colors and mutation but do not save/restore the attachment.
No duplicate flip matrix was added.

The GDI part serializes the palette address/count alongside surface geometry,
storage and target metadata. Restore recreates the presentation from restored
memory and marks it dirty. The renderer part resolves its canvas token after
GDI restoration. DirectDraw classification and decoded palette tuples are
reconstructed by `gdi_surface_create`; they need not be serialized separately.
`SetEntries` subsequently presents the primary when the mutated palette is
its attached palette.

The fixture generates a PE in memory, resolves public DLL exports and calls
published COM vtable thunks through compiled x86. Its 8x2 indexed primary has
two non-gray literal colors: `(17,34,51,255)` and `(68,85,102,255)`. An 8x2
mode is accepted by the emulator's width-multiple-of-eight validator; this
does not establish that physical Windows 98 offers this display mode.

It uses the production snapshot twin and memory/global save/restore helpers
plus registered GDI, renderer, DirectDraw fallback-presenter and keyboard
parts. After saving, the fixture changes entry 17 to `(23,57,202,12)` in
PALETTEENTRY layout and observes literal RGBA `(23,57,202,255)`. Restoring
recreates the canvas, restores its original literal colors before another
guest present, and restores every registered host-part digest and mutable
global. Public `GetPalette` returns the same palette object. Repeating the
one-entry mutation after restore produces the same literal full 16-pixel
frame. Every index byte and all other palette bytes remain unchanged.

Checks include complete stack guards, exact stdcall cleanup, nonvolatile
registers, public thunk identities, complete object/GetEntries output guards,
Lock outer guards, input preservation and final COM/window/mode/DLL/guest
allocation/span/audio cleanup. Palette flags are checked as data, while the
ordinary display conversion remains opaque.

Evidence: `scratch/runs/20261204-refill-1308-snapshot-directdraw-palette-restore/`.
The focused fixture passed against base module SHA-256
`687e671f72ba66b822e40570d1146457ec0787bc96510153cd5b41486b76cfd7`
and in-memory snapshot twin
`39f403946c872374c406406de18b3f7e18f2e41d5a531a90da97e4cb3f84247f`.
Its 19 setup/check calls precede teardown. Snapshot memory held 129 nonzero
4KiB pages. No module, media or source copies were retained.

The final locked build also passed. Concurrent unrelated source work changed
the module to SHA-256
`fb5165c2ca378d9da7c8c2d8a64d719d0d31079ce9976d5944d84434f5446e61`;
the same focused test passed again afterward (snapshot twin
`6cfafdf5003f84c176f93f2c483f5314fc401feda8b75a23478a95b867063528`).
The snapshot codec/registry test passed. Native supervisor receipts report
exit zero, no tracked leaked processes and sampled free disk above the
6,000,000,000-byte floor. These are compatibility observations, not timing
measurements.

Scope limits: restore occurs over a continued instance after a deliberate
palette mutation, rather than in a newly booted process. This tests the real
memory/globals and host-part reconstruction, not WASNAP file framing, CLI
fingerprints, cross-process restoration, browser/native display or an original
game. It uses no retained-run input. No reference Windows or Wine run, bench
box, workers, performance claim or public deployment was involved.
