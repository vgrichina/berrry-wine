# MechWarrior 3: current browser first throttle response

Run `mechwarrior3-browser-first-throttle-response-20261212T4464` found and fixed an actual browser startup blocker, then reached the first cockpit and observed the first throttle response. This is Win98 guest API/rendering/input compatibility work.

## Cause and narrow fix

The registered browser DLL seeds included the original MSVCP50 and Mech3Msg but omitted the installer's sibling Shared_DLLs/MFC42.DLL. Unlike CLI sibling-directory lookup, browser fetch tried the absent global mfc42.dll, then trapped on MFC42 ordinal 823 (EIP 0x577096, return 0x555111). The original DLL already existed locally. Adding that exact original DLL to mw3.dlls fixes startup without changing loader policy, DLL contents or guest code.

The 1,844,224-byte original executable SHA-256 is df457ee6973f6f9d557c57aa3fc14258303486ec8b8742fd37b4369c1f37dbdc. The 954,128-byte original MFC42 SHA-256 is 5f66a4d221e24c767aadd3f43a981df53d42f3d73bdf05b518120632099e2fc8. All 34 installed payload pins remained unchanged. Only the missing readme was recovered from the exact 36,738,513-byte MW3Demo.exe source (SHA-256 97feaf6f835a69a73d2182ee58294579b0dcc815cc50e018c1b0e6bf5ddc9828), using 7z/unshield extraction. Native installer acceptance was not tested; no new terms were accepted. The shipped readme documents top-row 5 as 50 percent throttle.

## Fresh browser validation

An initial harness selection failure launched zero guests: mw3 is registered but absent from the candidate dropdown. The run-only controller adopted the existing profile-web-frames selection adapter; authored RED/GREEN/reversion verified it before guest launch. The first actual original guest exposed the ordinal-823 blocker above. Exactly one original guest was launched after the causal manifest fix. No prior capture, module, snapshot, save or generated configuration was imported. Generated pilot/configuration/registry data remained in the fresh run VFS.

The post-fix route was ordinary menu, pilot a, Accept, default Bushwacker Instant Action, Accept, then mission-map Launch after the visible fade completed. Canvas fit and public relative-pointer mapping were measured in this browser; no historical cursor scaling constant was used. Two neutral cockpit views showed 0.0 km/h and stationary fixed architecture/terrain despite animated rain/sky/reticle. One balanced trusted Digit5 pulse lasted 100 ms by attempted event timestamps (97 ms between acknowledgements). After key-up, the HUD showed positive km/h and nearby terrain advanced relative to the fixed cockpit (near-edge best match shifted approximately 6 horizontal/2 vertical pixels, versus zero neutral translation). No precise speed or distance is claimed.

The controller captured the first response with buttons up, no physical keys down and an empty input queue, then immediately normalStopped. Throttle naturally persisted after key-up; no brake or second movement control was sent. No targeting, firing, turning, objectives or deeper play occurred. Registered D3D/audio/thread/clock/CPU defaults were preserved. Actual browser rendering was ANGLE Mesa llvmpipe software fallback. No FPS, performance or audio-quality conclusion follows.

## Evidence and limits

The task freshly ran the Node 24 locked full build. Executing WASM SHA-256 cd2359db039d37b1f98202edadbf3c1ca61a94791ccf12ac0ab957991bfb3dec was unchanged by this JavaScript-only seed fix. The tested source was published base 821c9af66691d6846eb8adb82d50be1d0beb0d65 plus this owned manifest insertion. Actual served identity matched 237 static/bundle members, three bundles, 28 supplemental Git inputs, 2,185 runtime inputs and 158 compiler inputs. Subsequent FilePointer source changes were separately identified and were not served to this guest. Publication identity retains that distinction.

The new test uses the real browser fetchDll closure and shared DLL graph, with exact original fixtures when available. Removing precisely the new seed reproduces the missing-MFC graph; restoring it loads the original once without a global-MFC request. Baseline/exact-reversion RED and final GREEN are retained. The reviewed full build and nine focused checks, including load-PE caller checks, passed. An earlier legacy keyboard-readiness fixture failed because its mock lacks di_mouse_receipt; that baseline failure is retained, and that observer was not used. Authored controller controls covered pending loading, nonterminal generic 404, real PE/Worker/page failures, finite timeout, capture and balanced release.

Post-fix native and browser exits were 0; browser stdout/stderr EOF and guest memoryReleased were observed, with no leaked native descendants. Nested renderer retirement and audio memory acknowledgement details were not separately observed. Native regular-file stdio does not prove pipe EOF. The failed baseline guest and zero-guest harness failure remain separate evidence scopes. CI status is recorded separately and must not be inferred from local tests. No remote benchmark or Boat box was created.

Evidence, source recovery recipes, source pins, exact patches, selected screenshots, controller receipts and final result are retained under the run directory above; no run artifacts are committed.
