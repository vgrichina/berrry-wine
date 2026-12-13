# FIFA 98 ordered-hover route, 2026-12-13

Run `fifa98-ordered-hover-first-player-20261213T4860` wires the corrected
ordered-hover helper into the actual exported route before launch. Its sole
original stops before Friendly: the finite Match Select observation ends on
Main Menu, while the subsequent closing raw image shows Match Select. No Team
Select confirmation, Digit1, Ready, Play or directional input runs. Keyboard
assignment and first selected-player response remain untested. No emulator
defect or production fix was established; no second original ran.

This is guest-game compatibility/input engineering inside the Windows 98
WebAssembly emulator. Observation uses the existing bounded public input and
executed menu/target scalar observer. There are no guest writes, private
controller-array reads or real-user input capture. The frozen 4840 cleanup
rejection, including `/tmp/fifa4840-guidance.txt`, and other rejected actions
remain untouched.

The published 4848 note and retained hover receipts were reviewed first. Its
natural actionable hit at guest `(609,393)` returns AL 1 with matching PC/ESP;
the later ordinary main-reader receipt records hover assignment. The new
`stages.cjs` uses that corrected `hover-proof.cjs`, with no same-row hover
equality requirement. Nine offline retained-receipt cases pass. A finite mock
replay through the **actual exported `run`** spies on its helper call, supplies
the retained original receipts, and reaches the first confirmation DOWN
sentinel. This proves route wiring, not a new game execution. The original
controller checks the stage hash before launch; exact executed bytes are
retained separately. The actual original never reaches this Team Select stage.

The renderer's actual inverse/content mapping remains unchanged; the old
DOM-normalized `(.952,.825)` point is absent. Existing four CSS/browser mapping
controls are reused, alongside fresh/key controls and four finite exported
confirmation-window tests. The earlier compact public PE remains **RED** on
its obsolete cap-drop assertion; preceding input/store/consume assertions pass
independently, and the cap was not exercised. No new full consumer/TID suite or
authored PE was run. The LoadPE caller gate passes.

The original serves published `41ff2191af4d15039229b17815a85f228a9fc8e5`,
canonical module
`08a17f626e0f36f90b0d4b27af0c43e7d1b774c5e231da0b3010250d2676de97`,
160 source inputs, published compiler files, 231 media files and the pinned
manifest. Preflight and postflight pins pass. Other workers' source changes
are not served. Normal `viewport:null`, Worker deadline clock, running
22050 Hz audio, ordinary CPU/input settings and a run-only VFS/profile apply.

Demo Match and Main Menu are verified after one balanced Escape. One trusted
Match Select click at browser `(180,306)` reaches guest `(182,67)`, holds for
95.940 ms and begins 1,816.440 ms after current Main Menu validation. Actual
owner TID 2 DOWN/UP dispatches return EAX 0 at the expected PC/ESP. All retained
window classifications remain outside Match Select. The named end-window
image remains Main Menu about 4,970 ms after UP; the closing raw image is Match
Select about 5,738 ms after UP. Offline scoring agrees with both images, so
this is a late observed transition beyond the finite window, not a demonstrated
classifier false negative. Exact transition time and cause remain unknown;
samples and screenshots are asynchronous. The Team Select consumer stays
unarmed, preserving its acceptance/dispatch budget. Eight ordinary API records
are retained without record, pending or trace-budget drops; no API-absence or
atomic cross-Worker claim follows.

The native scope exits 1 for the route assertion, without signal, guest/page
fatal error or tracked leak. Before Stop, raw final, released keys and all
seven closing observers are retained. Stop acknowledges memory release;
Chrome exits 0 with both EOFs, controller pipes reach EOF, server closes and
the owned profile is removed. All 33 recorded runtime PIDs are absent. Separate
native EOF and individual render/audio ACKs remain unobserved. No production
build or CI success is claimed. No Boat box was created: ID, state, expiry,
creation/deletion times and stop receipt are null. Ignored evidence retains
receipts, selected images, helpers, module, recovery recipe and final hashes;
`result.json` is written last.
