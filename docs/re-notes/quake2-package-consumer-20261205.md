# Quake II original pngjs consumer

Evidence: `scratch/runs/quake2-package-small-20261205T1534/`.
This is rendering compatibility engineering for the Windows 98 emulator.

The original `lib/raster-canvas.js` imports pngjs 7.0.0 using authenticated
package bytes in memory. Its PNG encoder and decoder round-trip two authored
RGBA pixels. These pixels are test input; the consumer and all 22 imported
package modules are authentic recovered imports, with zero authored fixture
module imports. This does not qualify the game route.

Minimal source recovery uses Git
`ab55c712f16488bd5c85878008ab862be8680e86` for `package-lock.json`,
`package.json`, and `lib/raster-canvas.js`. All five retained original0532
runtime/lib patches were checked: none touches these three paths, so the
minimal recipe has zero selected patch hunks. The raster source independently
matches its original0532 length/SHA-256 census. The lock's Git blob and SHA-256
are recorded in validation.json. Historical1546 helper hashes match their
receipts; those helpers and closed1634 records were read as data only.

The original lock pins
`https://registry.npmjs.org/pngjs/-/pngjs-7.0.0.tgz`, integrity
`sha512-LKWqWJRhstyYo9pGvgor/ivk2w94eSjE3RGVuzLGlr3NmD8bf7RcYGze1mNdEHRP6TRP6rMuDHk5t44hnTRyow==`.
The fresh loader verifies this before bounded in-memory gzip/tar extraction.
It carries the authenticated Map into the actual CommonJS consumer, with a
private import cache and pinned-byte checks before imports, cached returns,
and the final check. No current source, node_modules, npm cache, or disk
extraction supplies the loaded source. Node builtins remain Node builtins.

Focused negative cases reject archive corruption, lock pin drift, a forged
authentication object, missing active package/source bytes, package/source
drift after authentication, and source drift after import. A fresh explicit
byte-count guard consumes measured task allocation; no historical guard runs.
Initial parser tests exposed and fixed the npm root-directory entry and
`./lib/png.js` main normalization. These failed preparation attempts did not
launch a game or contact a closed endpoint.

Eight original computed import sites still need route/environment selection:
region-map override, media-import name, GPU backend, Win16 ordinal JSON,
two watx-closure paths, region-layout's watx path, and the browser Worker URL.
The GPU alternatives being recovered previously does not resolve selection.
Data/worker reads and the optional native packages also remain unqualified.
Transfer of the authenticated Map into a supervised native child/hold remains
unimplemented; a same-process loader does not establish that seam.

Perf-suite T-797f7d86 links to the original0532 Git-plus-runtime/four-lib-patch
recovery recipe only. No CPU timing or gameplay progress is measured here.
Qualified0419, original0041, all open comparison inputs, historical unknowns,
SQLite and every rejected Quake054201 finalization action remain untouched.
No game, slots, boxes, workers, snapshots, WARP or exports were created.
