# UT2003 browser audio startup: mounted private DLL binding (3076)

The original audio-enabled browser launch trapped on `ov_open` before the
menu. Fixing the browser's application-directory lookup lets the native
Vorbis dependency load, and the original menu music fade completes with
nonzero DirectSound and browser graph output. No clock calibration or guest
audio implementation change is needed for this browser defect.

`launchAppInner` derived `mountedExeDir` only from a drive-qualified
`app.exe`. Registered HTTP executables instead declare their installed
identity through `exeGuestPath`. UT2003's mounted `c:\system\vorbisfile.dll`
was therefore excluded by `isMountedPrivateDll`, although `Core.dll` imports
it. The unresolved import became an unimplemented API thunk. The browser
failed at 39.978 seconds with `UNIMPLEMENTED API: ov_open`, opening
`..\Music\KR-UT2003-Menu.ogg`. Logo sounds had already produced nonzero
DirectSound samples and browser graph output; that did not prove menu music.

The change selects `app.exeGuestPath || app.exe` before deriving the existing
mounted directory. It preserves builtin-only DLL exclusions, static-module
placeholder exclusion, exact explicit paths, lazy materialization and the
existing native dependency graph/loader. It neither seeds a game-specific
DLL nor substitutes an audio driver. The production resolver regression in
`test/test-browser-mounted-dll.js` fails against Git `6e60aa0ae` with an empty
private audio graph, then passes for direct and transitive mounted imports
after the change. Existing uploaded-child and fallback controls still pass.

Both ordinary browser scopes use a fresh visible Chrome 151.0.7922.108
profile, default Workers/WebGL, windowed D3D, the normal browser deadline
clock and trusted Launch input. A single recorded launch configuration
override removes only `-nosound` from `-d3d -window -nosound`; production
registry defaults remain intact. No INI/media/guest changes, gains/caps,
render switches, synthetic clocks, service prices, timeout increases or
deeper gameplay are used. The repaired scope requires no further guest input.

Read-only observations find the ALAudio object through Core's exported
`UObject::GObjObjects` array and its original exported vtable. Its source
array has 0x54-byte records; the established fields at +0x34/+0x38/+0x3c/+0x40
hold base gain, fade duration, elapsed and state. The original three-second
menu fade advances and completes at elapsed **3.009006 seconds**, state zero,
base gain **0.1**. The native OpenAL source named at record +4 has gain **0.1**
at source +0xd8, as identified from the original `alSourcef` implementation.
The 32768-byte stereo 16-bit 22050-Hz DirectSound ring contains nonzero
samples. Its AudioWorklet is active, AudioContext is running and advancing,
and an analyser branch from the existing master bus observes nonzero output.
The branch has no destination connection and changes no existing gains or
connections. Physical speaker audibility is unverified.

The reviewed final PNG shows the original Single Player / Play On-Line/LAN /
Host Multiplayer / Instant Action / Settings menu. No menu item is selected.
Stop retires guest and render resources, releases memory and closes audio,
browser, server and the temporary profile without forced retirement.

Actual HTTP module hashes differ: before `4ac39a63724478d6e898cefe9d82e8593771023aaecbe84963714b13b17597ad`,
after `65c9a976157f2c95fa8e4b42309cc4b0d45df58ac0af759af0a5198c48b30799`.
Other workers' SetTimer/SetMenu work was compiled concurrently. The browser
shell bodies, source patches, compiler inputs and all 1782 media/manifest/EXE
pins are recorded. Of 182 JavaScript responses, 178 available bodies match
the pinned files; CDP could not retrieve four worker-related bodies. No module
or media archive was made. This is not a
single-variable full-emulator A/B. The unchanged-module resolver regression
isolates the omitted dependency; the original browser run demonstrates the
bounded repaired outcome. The prior CLI delta=1/strict-less-than-1 result
in task 2932 remains separate. These passive browser samples do not observe
instruction-bound deltas or establish the sole cause of the CLI difference.

The initial harness used an app URL that auto-started before trusted Launch;
it was stopped and closed, then replaced by the desktop-first ordinary
route. A later lock miss spawned no browser. Neither scope was reused.
Focused resolver, launch-options, builtin execution-policy and process-boot
checks pass, as does the Node 24 locked full build. An additional untracked
`test-browser-shell-launch-failure.cjs` probe reports the same 11 failures
against the unchanged Git browser shell; those are disclosed, not waived or
repaired here. The first build correctly rejected a stale whole-file callback
census hash; an anchored lifetime review covers the directory-only change.

Evidence: `scratch/runs/ut2003-browser-audio-20261211T3076/`, including
before fatal logs, repaired fade/ring/graph observations, source and HTTP
identities, focused FAIL-before/PASS-after, selected PNGs and native receipts.
No Boat box was created; box ID/state/expiry/stop receipt are null.
