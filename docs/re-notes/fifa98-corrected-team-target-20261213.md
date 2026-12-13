# FIFA 98 corrected Team Select mapping, 2026-12-13

Run `fifa98-corrected-team-target-20261213T4848` corrects the run-only pointer
mapping and demonstrates a natural hit on the rightmost visible footer
button. Its sole original stops before confirmation because of an overly
strict new harness guard. Controller Select, keyboard assignment and selected
player response remain untested. No emulator defect or production fix was
established, and no second original ran.

This is original-game compatibility engineering inside the Windows 98
WebAssembly emulator. The observer copies only authorized executed mouse/menu
scalars and naturally tested target rectangles, flags and callbacks. It does
not write guest state, inspect private controller arrays or capture real-user
input. The previous 4840 evidence and its rejected temporary-cleanup action
remain intact; that cleanup was not retried or reached through another route.

The original serves published source
`1ce12b2970e7e9c4fa08624cc4bdc22f0d29f08f`, canonical module
`08a17f626e0f36f90b0d4b27af0c43e7d1b774c5e231da0b3010250d2676de97`,
all 160 source inputs, published compiler files, all 231 media files and the
pinned manifest. The module includes the canonical layout section and matches
the existing build byte for byte. Preparation initially omitted that inert
section; it was corrected before the original. No production source or build
output was changed. Normal `viewport:null`, Worker deadline clock, running
22050 Hz audio, ordinary CPU/input settings and a run-only VFS/profile were
preserved. Source changes belonging to other workers were not served.

4840's DOM-normalized point was not guest-normalized: browser `(578,641)`
became guest `(608,426)`, below the button's exclusive bottom 419. The new
exported `guestPoint` helper uses the renderer's actual inverse at the desired
guest pixel center, then the current output canvas's CSS content rectangle.
It accounts for `object-fit:contain`, object position and the renderer's
exclusive presentation viewport. Four authored cases exercise the actual
exported helper through published browser-input code and actual renderer
mapping: nonuniform CSS fill, percentage containment, FIFA's letterbox, and
a separate presentation canvas with pixel positioning. The tests do not
duplicate the forward mapping as their oracle. One initial authored page
omitted the region-map dependency; it closed with an error before correction.

The single original reaches Demo Match, Escape, Main Menu, Friendly and
England/Italy Team Select. Its current geometry is logical 640×480, element
`(10,198,597,537)`, with presentation destination `(0,44,597,448)` in a
597×537 output. Requested guest `(610,394)` maps to browser
`(579.48203125,610.2)`. Ordinary events actually produce guest `(609,393)`;
this small quantization difference remains comfortably inside the button.

| Global ordinal | Actual executed evidence |
| --- | --- |
| 16 | Owner TID 2 mouse-writer return copies mask 0, X 609, Y 393, with matched return ESP. This is hover, not a button release following confirmation. |
| 18 | Main TID 1 mouse-reader return outputs `[0,609,393]`, with matched return ESP. |
| 19–20 | Natural hit test at `0x43b008` tests target `145454304`, rectangle `(590,370,40,49)`, flags `(2,0)`, callback `0x43f13c`. Actual return `0x435dbe`, ESP `122682772` equals expected ESP, EAX `0x101`, **AL 1**. |
| 24 | Later ordinary main-reader return outputs `[0,609,393]` and reports `hoverTarget=145454304`, sample mouse `(609,393)`. |

The actual point is 19 pixels from the button's left edge and 23 from its top.
The raw hover and final images show the rightmost footer icon hovered and the
“Friendly” footer label. These establish the target hit; the control's
confirmation/transition semantics were not exercised in this run.

The harness incorrectly required the successful hit-return row itself to
already contain the new hover pointer. That row still contains the previous
hover object `145451496`; the game's later reader row records its update.
With no new pointer movement, the game need not repeat hit testing. The
1.8-second bounded guard therefore throws despite the retained successful
hit and later hover assignment. This is an authored route-guard error, not
an emulator RED. Zero Team Select confirmation clicks, Digit1, Ready, Play
or directional inputs followed. There is no post-confirmation window to
qualify; the raw final image, released keys and closing observers were retained
before ordinary Stop.

After closure, the run-only guard was corrected to accept a paired successful
hit followed by a later ordinary main-reader receipt for the same target and
coordinates. The actual exported predicate passes an offline replay of this
original and eight negative controls, including wrong ESP, AL 0, no callback,
missing assignment, wrong coordinates, reversed ordering, held mouse and the
old footer miss. **This correction has not run in an original game.** Exact
original helper bytes remain in `executed-stages.cjs`; the revised helper is
separate evidence, not substituted for the executed script.

The fixed 240-record budget retains 24 original records with zero record,
sampling, pending, API-budget or trace-budget drops. Irrelevant hit rectangles
are counted without retaining them; relevant footer hit returns survive.
Seven live Worker observers close without errors or pending pairs. The
reused fresh-pair/key/window controls and LoadPE caller gate pass. A compact
current-module public PE establishes ordinary trusted input, actual writer
and consume returns and bounded sampling. It exits 1 on an inherited assertion
expecting record drops, because the new sampler suppresses before that cap;
all preceding input assertions were checked offline against its retained
receipts. That scope was closed and not retried. No cap-exercised claim, full
16-thread rerun, fresh full production build or CI success is made.

Both primary native scopes exit 1 for harness assertions, without signal,
guest/page fatal error or tracked leak. Both acknowledge memory release;
Chrome exits 0 with both EOFs, controller pipes reach EOF, servers close and
owned profiles are removed. All 68 recorded runtime PID identities are absent.
The small geometry tests await browser closure but have no separate native
supervisor receipts. Separate native EOF and individual render/audio ACKs
remain unobserved. No Boat box exists: ID, state, expiry, creation, deletion
and stop receipt are null. Ignored evidence holds the module, exact helpers,
receipts, selected images, recovery recipe and final seal; `result.json` is
written last. The keyboard/player objective remains unachieved.
