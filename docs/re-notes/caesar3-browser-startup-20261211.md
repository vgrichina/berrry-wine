# Caesar III original browser startup (2026-12-11)

Run `caesar3-browser-startup-20261211T3092` reaches the original registered
**title → main menu** in visible Chrome 151 on current main. One ordinary
balanced browser mouse press/release dismisses the title. The final image
shows **Start new game, Load saved game, City only mode, Exit**. No menu
choice was selected, and no startup/API/input/audio defect was reproduced.
No runtime repair or synthetic regression is justified by this observation.

The fresh isolated profile opened the desktop at
`http://127.0.0.1:8322/?debug&candidates`, without an app URL or autostart.
The harness asserted `#app-select === caesar3_demo`, the selected label and
the original registry entry before the trusted Launch click. The default
Worker, render, audio, configuration and media settings were used. The
existing registered name-entry profile remained enabled; no extra guest
memory, EXE, INI or registry edits were made. The toolbar's default Skip intro
checkbox does not supply a Caesar-specific intro skip.

The reviewed title was ready before the single title click at browser
viewport `(381,575)`. Native trusted pointer edges were about 189 ms apart;
renderer input tracing maps them to guest `(390,374)` and reports matching
DOWN/UP delivery to hwnd `0x10001`. Runtime input logs show `WM_LBUTTONDOWN`
and `WM_LBUTTONUP`. The menu was visible by the next reviewed observation
and remained visible at shutdown roughly eight seconds after the click.
These are observed brackets, not required startup delays or a timeout policy.

The default main guest Worker and one guest audio thread Worker both ran;
the page reported shared 512 MiB memory, worker backend, deadline clock and
cross-origin isolation. The default 2D presentation used the page's
`screen`/`screen-present` canvases. No separate render Worker was observed.
The GPU dropdown remaining WebGL does not turn this DirectDraw startup into
a D3D/WebGL-rendering qualification.

The browser audio path progressed normally after initial startup: a running
22050 Hz AudioContext advanced to 22.430 s; the mono 8-bit looping voice
used an AudioWorklet, its node progress reached 494080 bytes in epoch 1,
and a parallel analyser attached to the existing voice master measured a
peak magnitude up to 0.415. This adds browser graph/consumer evidence to
2940's established `Setup.wav` producer result; it is not another CLI PCM
proof. It does not establish physical speaker audibility, uninterrupted
playback, movie decoding or full audiovisual synchronization. No movie was
added to the original manifest.

The actual HTTP module is SHA-256
`65c9a976157f2c95fa8e4b42309cc4b0d45df58ac0af759af0a5198c48b30799`,
matching preflight and canonical compiler metadata. All 157 compiler inputs
and 406 pinned runtime/compiler source files match Git
`1cee7abbd0e61fd41cdd28b8680e1fd79a095429`; they remained stable through the
post-run check. All 114 local media files match the earlier 2940/2872 pins
before and after this run. Available response bodies include the module,
144 JavaScript responses, `title.555`, `C3title.555` and `Wavs/Setup.wav`.
EXE and SMACKW32.DLL response bodies were unavailable/aborted to page CDP;
their original registered URLs reported HTTP 200 and their local pre/post
hashes are pinned. Do not claim browser body hashes for those two files.
An unavailable optional `stdole32.tlb` and aborted metadata/icon fetches did
not prevent startup; no guest error or worker/render failure appeared.

The bounded supervised scope exited 0 with `leaked:false`. Both observed
guest Workers were destroyed, guest retirement completed, memory released
without force, and browser/server/profile cleanup completed. All sixteen
tracked process identities were absent at verification; the emulator lock
was released. No Boat box was created (box ID/state/expiry/stop receipt null).

Run-local `analyze.cjs` checks module/source/media identity, trusted balanced
input, default Worker/audio progression and closure. Selected title/final
menu PNGs were visually reviewed. Small evidence and `result.json` are in
the run directory; source and media recovery use Git and the existing
installer recipe, with hashes rather than archives. This browser pass does
not isolate a cause for any historical or CLI failure. There is no New Game,
city gameplay, performance, exact-record or movie-decoder claim.
