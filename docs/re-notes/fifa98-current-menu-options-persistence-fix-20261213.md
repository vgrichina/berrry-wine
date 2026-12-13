# FIFA98 current-menu activation and live verification limit

Task `FIFACurrentMenu5048`, evidence run
`fifa98-current-menu-options-persistence-fix-20261213T5048`, repairs the
run-only menu helper. Live Options persistence and marked-player control remain
**unproved**. This is emulator guest input/rendering compatibility engineering.
No emulator defect or production change is established.

5040's original failed before its first guest-menu DOWN: diagnostic work took
3022.81 ms against an inherited 3000 ms freshness cutoff. That arbitrary
ordinary-navigation permission gate is retired, without another age limit.
The exported route, stages, stable-screen, transition, reviewed activation and
manual same-image review helpers no longer require a menu younger than three
seconds. Finite transition observation windows and the primary deadline remain.

Every exported menu click now reacquires its semantic screen, recomputes its
point from current geometry using the existing mapping, and checks runtime and
renderer/output identities, geometry, stopped scope, cancellation and deadline
before DOWN. Prior geometry can be recomputed; a change during activation
refuses. Activation captures omit retention; observer/audit work precedes the
final reacquisition or follows release. The balanced 650 ms ordinary primitive
releases in `finally`. No hit, RET or hover receipt grants permission.

Six finite simulations call actual exported main/route/stage/menu code. Stable
menus proceed after 4100 ms diagnostic work; retained highlighted Main Menu
also proceeds after the correction described below. Changed screen, changed
geometry and replaced renderer refuse, and cancellation releases. Those six
tests replace only gameplay kickoff. A separate finite test calls the actual
exported main → route → stages → kickoff → visible UI → Options cycle, proving
that footer apply, transition, reopen, both-On verification and final apply are
still invoked. Three narrower Options cases retain failed-persistence without
retoggling and cancellation release. Strict clock-glyph and five opposed-input
release/menu tests pass. All are simulations, not guest behavior.

One original used published `b3d98bf42f0d797f2efa9792112269c5ef5e7aed`,
canonical module
`3208228630ffff675aa7d2183912255fef231b5d61b793a9b9eee8fa0e2b8de9`.
Node 24.18.1 entry/dependencies, 160 source and nine compiler inputs, 231 media
files, manifest, LoadPE caller gate and postflight pins passed. Normal defaults,
private VFS, Worker 512 MiB, expanded cache, audio, clock/CPU/backend,
SwiftShader and `defaultViewport:null` were preserved. Slot 1 admitted at
11:49:15.067 UTC with an unchanged 480-second primary deadline and 30-second
Stop reserve. No config, asset, candidate or guest-memory writes were made.

After natural startup/Demo Match and one ordinary Escape, Main Menu was
recognized and Match Select hovered. The final semantic guard refused before
the first guest-menu DOWN. There were zero guest-menu clicks and zero
directions; the host Launch button is the one recorded mouse click. Options,
apply/reopen, live guard, selection marker/team and movement were not reached.
The failed scope was closed; no stale endpoint, second original or postfix run
followed.

The retained post-hover frame has Main Menu heading MAE 0 and target MAE 0.
The later final frame still visibly shows Main Menu, with yellow highlighted
Match Select: heading MAE remains 0 but target RGB MAE becomes 54.0754, failing
the inherited target threshold 28. The exact rejected activation capture was
not retained, so this explains a reproducible helper false refusal and is the
likely live cause, rather than proof of that unretained frame. It is not an
emulator rendering fault.

A post-run correction retains the Main Menu heading check and permits the same
Match Select glyph shape in white or yellow. The retained highlighted frame's
red/green glyph intersection-over-union is about 0.942. The exported-entry
highlighted-delay case and changed-screen refusals pass. Future semantic
refusals retain their exact rejected frame after declining activation. These
corrections have **no new original validation**. Executed-helper recovery patch
and pre-correction postflight receipts remain separate from the final helper
patch. The next live attempt must use the final helpers and verify Options
before making any control claim.

Native/outer/launcher exit 1 with null signals and no native termination cause;
Chrome exits 0. Stop acknowledges memory release, all recorded keys up, empty
public input queue, zero mask/capture and no pointer lock. Server/profile close
and recorded process absence pass. Individual runtime/render/audio ACK,
separate native EOF and independent forced-retirement verification remain null;
the raw forced-retirement field is an empty object, without interpretation.
PID discovery is sampled. CI is unverified. No Boat box was created; box
ID/state/expiry/create/delete/stop receipt are all null. All frozen actions,
including 4840, the entire 4896 batch and exact 5008 removal, were untouched.

Evidence includes `executed-owned-helpers.patch`, `owned-helpers.patch`,
`current-entry-checks.json`, `entry-apply-entry-checks.json`,
`options-checks.json`, `semantic-boundary.json`, `original/failure.json`,
`original/post-hover.png`, `original/raw-final.png`, `original/stop.json`,
`closure-audit.json`, `executed-postflight-pins.json`, `RECOVERY.txt` and
`artifacts-sha256.json`. `result.json` is written last.
