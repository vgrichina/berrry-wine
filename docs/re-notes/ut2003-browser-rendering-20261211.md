# UT2003 browser rendering investigation (2026-12-11, task 3184)

No new rendering defect was proved and no emulator fix was made. Exact main
`d37b087d2` reached Antalus and joined with a textured world, weapon and HUD;
its outer supervisor status remains UNKNOWN. The newer exact-main first-match
route remains incomplete. This is not a claim that the remaining owner
report, every material, or browser fog on other devices is fixed.

This investigation is Windows 98 emulator graphics/API compatibility work.
Guest state inspection only identifies what the emulator must implement.
No game binary patches, fabricated menu states, driver/capability overrides,
clock calibration changes, Wine reference runs, or new exactcapture records
were used.

The original registered `ut2003_demo` media was used, including the executable
with SHA-256
`97e027dc9765f048beacfa461bc93c71ba1831cd3e8dff0cd7d71c1b478f88a2`.
The browser URL explicitly supplies `app-args=-d3d%20-window`, removing the
registry's `-nosound` argument to exercise original audio. WebGL and the
browser's default threaded policy remain selected. `--threads` on the public
browser probe selects that browser default; the probe otherwise defaults to
the older cooperative route. `debug` and `candidates` expose logs and the
registered app. No audio gain or renderer state was overridden.

## Observed route and limits

The ordinary browser route uses trusted input from
`tools/web-input-probe.js`: Launch, Instant Action, Enter, the existing Play
button, then a held Fire input at the join prompt. The route ends at the
initial world/HUD inspection; it does not pursue score, deeper play, timing
measurements, or an exact capture.

An initial run using the current working build reached a textured DM-Antalus
join prompt. The saved PNG was inspected: terrain, cliff materials, foliage,
an orange sky gradient, and the join overlay are present. This observation
does not identify a remaining fog discrepancy against a Windows reference.
The build included concurrent user32 text-reader changes and is pinned
separately from committed-main runs.

The longer 65-second menu/65-second map route on exact committed
`d37b087d24f132c89a2209f729b516f66af8836b` also saved the initial Antalus
world and the joined first-person scene. Both `main-world.png` and
`main-joined.png` were inspected: textured cliff/ground materials and a light
orange sky are visible; the joined image adds the textured rifle and legible
HUD. No specific remaining fog/material discrepancy was established.
Its end-only sample reports 1,718 presents, 35,395 draws and zero GL errors.
The sampled state has fog disabled, so it cannot characterize fog for all
world draws. Guest/render retirement and memory release are recorded by
the page before browser close, although the enclosing scope's native receipt
is missing as described below.

The installed Chrome wrapper injects `--use-gl=angle`,
`--use-angle=swiftshader`, and `--enable-unsafe-swiftshader` even for a visible
browser. Its reported Intel UHD620 renderer string therefore does not prove
native Intel rendering. These observations cannot establish Safari/M1 or
another owner's hardware-driver behavior.

After upstream runtime changes merged, the final ordinary run rebuilt exact
main `dd3a5328cbf4ca938604c96ec6c133573e11eb93` in memory from 157 Git
compiler inputs and served it at the normal module URL. Module SHA-256:
`9bd8319b8dcf5ec6507a5a6845470114e056dc5107333f1d6935f0d27159ccd9`
(2,762,591 bytes). No source or module archive was made. This run used shorter
30-second menu/35-second map waits to bound the investigation. The saved
`latest-world.png` and `latest-joined.png` were both inspected and show the
Server Browser menu with textured background and legible text, not Antalus
or a joined HUD. The coordinate route selected a different menu entry; the
filenames are step labels and do not establish the intended scene.

The final end-only readout reports 685 presents, 14,786 draws, WebGL1 and
zero GL errors. The non-atomic shared-state sample has FOGENABLE=0,
FOGTABLEMODE=3, black FOGCOLOR and zero START/END. Those values describe
the sampled menu state and cannot establish world-fog behavior. The audio
context is running with a playing guest voice; this is not an audible-output
measurement. The readout then calls `stop`: guest and render workers retire,
memory is released, no forced retirement or errors are reported. The native
supervisor exits 0 with no tracked leaks. There are no further startup runs.

The remaining reproducible input is a current-build, menu-confirmed
Instant Action -> DM-Antalus scene showing the specific bad world, HUD,
material or fog result, together with the actual browser/device/driver flags
and a description of the expected difference. If the expected appearance is
uncertain, obtain the corresponding real Windows reference from the owner.
The orange sky in the earlier image alone is insufficient to invent a fog
fix. No dynamic failing vertex-color/shader/raster relation was established.

## Producer and focused controls

D3D8 `SetRenderState` dispatches to the common D3D9 state handler through
`src/api_table.json`. D3D8 vertex-shader/FVF binding and retained
`SetIndices` base-vertex handling remain in `src/09ac-handlers-d3d8.wat`.
The GPU producer's `$d9g_raster` in `src/09akg-d3d9-gps.wat` gates fog on
FOGENABLE and gives FOGTABLEMODE precedence over vertex fog. LINEAR table
fog transports the float START/END words. The WebGL fragment epilogue in
`lib/gpu-stream-webgl.js` evaluates the table formula at fragment device Z,
after alpha testing and before RGB fog blending. These are source-path
observations, not a new game-frame causal failure.

The existing focused controls pass:

- `test/test-d3d9-gps-table-fog.js --webgl`: public COM calls, indexed draws,
  software and native WebGL pixels, narrow depth intervals, table precedence,
  programmed/fixed shaders, alpha testing, and blending.
- `test/test-d3d9-table-fog-web.js --no-sandbox --swiftshader`: analytic
  Chromium WebGL1/2 fragment results and malformed-state rejection.
- `test/test-d3d9-basevertex-indexed-draw-1310.js`: indexed base-vertex control.

These tests support the specific existing fog/indexed paths. They do not
prove all UT2003 materials, original guest vertex colors, or all viewpoints
correct. No new graphics regression test or emulator change is justified
without an observed failing state/geometry/pixel relation.

The latest Node 24 `flock /tmp/wine-build.lock bash tools/build.sh` passes.
Its working-tree module includes concurrent user32 text-reader edits and is
distinct from the exact committed-main module served in the final browser.
Focused controls ran before this final upstream rebuild and passed against
the earlier working module; they are not an acceptance claim for every
newly merged runtime change.

## Closed diagnostic scopes

The first native Cua input scope failed to deliver a balanced guest mouse
release; it was stopped with guest/render retirement and memory release.
A subsequent public-input run reached Antalus but rejected an unsupported
queued `down` step and closed with exit 1 and no leaked processes. The same
step is supported in the tool's initial step list; queue validation is
narrower. This was a harness error, not a game crash.

A later passive Puppeteer connection unexpectedly applied its default
800x600 viewport, shrinking the desktop and invalidating route coordinates.
Its blank final desktop and menu-only raster histogram are explicitly
altered-route diagnostics. They are not default browser rendering evidence.
The exact committed `d37b087d2` module was then rebuilt in memory and served
at the normal module URL. Its outer shell returned 143 without a native
supervisor receipt, so its supervision status is UNKNOWN. A subsequent
filesystem inspection found the completed scene PNGs, readout, clean
page-level retirement and browser-close log. They remain valid observations
of what was saved, not proof of a successful enclosing supervisor receipt.
No endpoint was reused and all surviving process identities were checked
absent. Module SHA-256 was
`3b382d190182d2d1bc0b1ecf3d3068971d1a34f45b582d81af69dcb08e96b922`.

Evidence and recovery recipes are in
`scratch/runs/ut2003-browser-fog-rendering-20261211T3184/`.
No module/media/source-tree archives were retained. No Boat box was created;
box ID, state, expiry, creation/deletion times and stop receipt are null.

## Player death does not crawl on main (2026-12-11, ut2003-death)

Owner report: "WebGL slows to a crawl when the player is killed". Not
reproduced on main `d9cb86606` on the M1 (ANGLE Metal, a real GPU, not
SwiftShader), in five routes: headful Chrome with Threads, WebKit with Threads,
Chrome cooperative (`?no-threads`), all driven through the agent hub, plus a
trusted-Playwright-input Chrome Threads A/B. Deaths covered: console
`suicide`, link-gun and plasma bot kills, a rocket fight, a death lasting more
than 2 minutes, and three deaths in one session.

The trusted-input A/B uses `god` for the alive phases, then `suicide`, with
20 s per phase:

| phase | presents/s | kblocks/present | draws/present | upload KB/present |
|---|---|---|---|---|
| alive, still | 4.4 | 2215 | 244 | 164 |
| alive, mouse | 6.1 | 1533 | 152 | 117 |
| dead, still | 11.4 | 822 | 56 | 123 |
| dead, mouse | 11.2 | 791 | 53 | 113 |
| respawned, mouse | 8.2 | 1194 | 76 | 109 |

In every phase the counts were: 0 GPS readbacks, 0 executor `readPixels`
(readbacks, copyReads, occlusion), 0 GL errors, about one `getError` per 20 s
(the periodic PRESENT check), and at most one GPS sync. The guest Worker is
saturated throughout (about 965 ms/s in slices); render drain is 2-10 ms per
present. Presents/s therefore follow guest work per frame, and the death cam
(scoreboard plus corpse) is the *cheapest* phase. Nothing in it reads back to
the CPU: no render-target Lock, GetFrontBuffer or CopyRects readback reached
the executor.

The shared `:8080` server was then at `e860cf0ab`, non-isolated, which means
cooperative. That build traps at startup in `$d9g_decline` 11 (LINEAR table
fog, D3D8 DrawIndexedPrimitive; a2ec9631a fixed it). So a UT2003 session on
`:8080` before 03:25 PT never reached a death. If the report comes back,
record the URL, browser, Threads state and build stamp, and the
`D3D9 GPS/frame: rb` HUD line during the death cam.

`tools/web-hold.js` samples now also carry the executor's readbacks,
copyReads, occlusionQueries, glErrorChecks/glErrors and per-op record counts.
Evidence: `scratch/runs/20261211T1100Z-ut2003-death/`.
