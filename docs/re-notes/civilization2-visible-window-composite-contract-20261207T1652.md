# CivII visible-window paint contract — 2026-12-07, worker 1652

Run: `scratch/runs/civilization2-visible-window-composite-contract-20261207T1652/`.
Guest inspection and ordinary input here implement Windows 98 emulator compatibility.

## Demonstrated generic defect and repair

`BringWindowToTop` published a raise to the renderer and activated the window,
but did not change the native sibling rank. Native `GetTopWindow`/`GetWindow`
and the GDI `WS_CLIPSIBLINGS` visible region consequently retained the old order.
A custom child could execute `WM_PAINT`, `BeginPaint`, `BitBlt`, and `EndPaint`
successfully while its destination pixels remained clipped behind its former
upper sibling. Update the native rank with `wnd_z_set_after(hwnd, HWND_TOP)`
before publishing the existing host raise. No guest calls or paints are injected
into CivII, and no display overlay, guest patch, or compositor workaround is used.

`test/fixtures/bring-window-paint.cjs`, called by the existing
`test/test-bring-window-to-top.js`, authors custom Win32 window procedures through
public x86 API thunks. Two coincident children have explicit native BOTTOM order.
The hidden child receives no paint; the shown lower child really paints but
preserves the blue upper sibling; then `BringWindowToTop` must make the pixel
green and agree with native traversal. Independent `SetWindowPos(TOP)` succeeds
even on the failing baseline. Lower-sibling repaint and clean `UpdateWindow`
are additional negative controls. Handles, bitmaps, DCs, brushes, and allocations
are released.

Before the fix: top=65538, next=0, blue pixel, two guest paints, nativeAbove=0.
After the fix: top=65539, next=65538, green pixel, two guest paints, nativeAbove=1.
These are fixture observations, not stable application handles.

## Original observation and limits

Exactly one pre-fix original was admitted: the unmodified 1608 Rome-map S3557,
5,893,365 bytes, SHA-256
`86f14673b4adaacf72620d98b60cd79606b93190652af6d55f4b4dc43cfbaeab`.
Source `00b82c647a519c22c792b244cfe2990363a03792`, canonical module
`54a1a1a1ea673a95535964540893cb01ad7f49ab2e24dfacc759c9b300b16a6b`,
snapshot twin `9d8b3a949dffa100266ee72e72454d1b5e7e399f0608e1f7ea51596d7a60ce91`,
Node 24.22.1, exact inherited arguments and all 160 media entries were retained.
Before the first STEP and after all serializers, strict comparison passed all
536,870,912 memory bytes including zero pages, both instances' 4,415 globals,
and all 19 complete canonical host JSON states and every blob. The initial
exact 40 advances passed. Query shapes were prevalidated with the native evaluator;
initialized whole-game/per-request timers and the exact-40 negative control passed.

The run used 290/450 advances, 4/8 choices and 4/4 PNGs. Ordinary Rome clicking
made city 65655 visible at 3657; PNG02 still showed the map. Escape closed it.
The actual enabled Advisors City Status command was 378; ordinary mnemonic C
opened report 65719 with focus/control 65720 at 3807. PNG03 and PNG04 at 3847
still showed the map. All four PNGs were reviewed. Parent/owner, rectangles,
native and renderer order, surface/DC records, dirty/write state and hashes of
canonical pixels were queried; child windows share the main GDI destination,
so absence of a separate child canvas is not itself a defect.

Unlike a visibility-only observation, the retained `paint-trace.txt` proves
the city and report execute `BeginPaint`, successful source-copy `BitBlt` to
their paint DCs, and `EndPaint`. Static inspection of the original guest's show
wrapper identifies a conditional `ShowWindow` then `BringWindowToTop` path;
`guest-window-imports.json` resolves its real IAT entries. This run did not trace
that conditional branch dynamically, nor prove each source bitmap's intended
pixels. The generic fixture isolates the rank/clip defect, but the original
city/report cure is **OPEN**, not claimed from this evidence.

No post-fix original was launched: the saved META pins the old module and
`lib/snapshot/session.js` rejects a different module SHA before restoration.
The built fix naturally changes that identity. The exact source/module custody
cannot admit this modified runtime under the supplied save without weakening
the check or reminting, both excluded by this task. No new save was made.

## Validation and custody

- Native authored owned/child paint-and-overlap fixture passed before original
  admission. Earlier owned-window fixture assumptions failed because its update
  region was empty and its paint count zero; those attempts are retained.
- The new regression failed before repair and passed after repair.
- `flock /tmp/wine-build.lock bash tools/build.sh` passed under native supervision.
- Active-window, parent/child paint-order, sibling traversal consistency and
  ancestor `WS_CLIPSIBLINGS` focused tests passed.
- `test-wat-gdi-window-surface.js` failed at line 700, bitmap cleanup returning
  zero. Removing only this repair in the native compiler input reproduces the
  identical failure; it is retained as an unrelated existing failure.

Original shutdown was normal QUIT, exit 0, all task inputs UP, queue/buttons zero.
Original, keeper, root, watchdog, and board custody joined; stdout/stderr gzip
streams reached EOF, finished and were fsynced. Post-run native media checking
passed with all 160 entries unchanged. Finite weighted slot admission used the
latest Heroes priority and released its locks; the free-space floor was 1.5 GB.
No heavy capture, local WARP, timed benchmark, worker spawn or foreign cleanup
was performed. CPU/FPS are null. No temporary box was created: box ID, state,
expiry and stop receipt are null. Foreign WIP and protected/rejected actions and
parts were preserved; only the isolated API hunk, regression and this note are
published.

Git plus the run's entry commit, relevant binary patches and owned new-file
patches recover the source. The original save remains at the 1608 path; the
run's loader/source/media manifests and verified media recovery recipe recover
the pinned inputs without another source tree or media copy. Native closure,
publication, artifact integrity and final gate receipts live in the run;
`result.json` is written last.
