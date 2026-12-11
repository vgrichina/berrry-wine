# GetWindowPlacement on a live foreign HWND (2026-12-11)

This is Win98 emulator guest USER API compatibility work. Tests use ordinary
public API calls with valid allocated guest metadata, without real input
collection, fuzzing, Wine reference runs or security research. They preserve
the existing emulator LastError policy; no native Win98 error-number parity
is claimed.

## Failure and bounded repair

GetWindowPlacement admitted foreign HWNDs through renderer existence, but read
wnd_min_get/wnd_max_get in the observer instance. Consequently the owner could
report a minimized/maximized placement while the observer returned SHOWNORMAL
and lost WPF_RESTORETOMAXIMIZED.

Only handle_GetWindowPlacement in 09a5b changes. After the existing HWND and
exact 44-byte length checks, an admitted nonlocal, non-desktop target reads the
already supported get_window_info selectors 7 and 8. Their live-owner USER bits
supply showCmd (2 for minimized, otherwise 3 for maximized, otherwise 1) and
flags (2 only when both bits are set). Local windows and the desktop keep their
existing local getters. A renderer-only record has no authoritative show bits
and keeps normal/zero flags. Known local retirement still rejects before host
admission. Unknown, exited, rendererless and desktop policies are unchanged.

There are no new imports/selectors/exports, no shared helper, class,
registration, conversion, publication or lifetime changes. Current rectangle,
normal-position and min/max-point policies remain as implemented; this is not
a redesign of placement persistence or coordinate conversion.

The shared-renderer child control exposes an existing coordinate difference:
owner rcNormalPosition is (31,47,111,107), while the foreign query reports the
screen rectangle (62,94,142,154). It is present before and after this repair
through maximize/minimize/hide/restore. This is disclosed and left unchanged;
the ProcessDesktop matrix uses the existing published rectangle policy.

## Public regression

The final unchanged full-module baseline reports 3,328 PASS / 600 FAIL,
exclusively foreign show-state output. The candidate and retained locked-build
module each report 3,928 PASS / 0 FAIL. Restoring only the original handler, or
disabling selectors 7/8, each restores the same 600 failures. The paired ABI
matches and only function body 4417 changes; the retained build has the same
candidate body and all other compiled bodies as the candidate.


`test/test-placement-desktop.js` loads the complete production module, resolves
literal public APIs through a synthetic PE, and uses two actual ProcessDesktop
Worker/socket clients. Owner-local literal placements and independent
IsIconic/IsZoomed calls establish the expected show state. Both directions and
a separate shared-renderer pair cover normal, maximize, minimize from normal
or maximized, hide/show, restore-to-max and restore-to-normal; hidden custom,
builtin, Unicode, child, owned and zero-WNDPROC targets; independent parent
state; live WM_DESTROY/WM_NCDESTROY queries; local retirement before renderer
unpublication; process retirement and numeric HWND reuse.

Outputs are valid allocated normal, HEAP_SHARED and deliberately nonaffine
split-page 44-byte structures. Complete output bytes, guards, inactive outputs,
spacer backing pages and an unrelated allocation are checked. Expected
showCmd/flags and fixed points are literal; the main owner/observer matrix
checks rectangles against independent current renderer/publication metadata.
Special-policy controls log or retain existing rectangles. Exact-length
rejections preserve all output bytes and make no selector-7/8 reads. Guest
continuations, stdcall cleanup, nonvolatile registers, code/stack guards,
owner metadata and observer USER/renderer/callback state remain checked.

Run with Node 24:

```sh
node test/test-placement-desktop.js
WINE_TEST_WASM=/path/to/module.wasm node test/test-placement-desktop.js
PLACEMENT_DESKTOP_NEGATIVE=1 node test/test-placement-desktop.js
```

The negative corrupts only selectors 7/8 and must fail foreign show-state
checks. A separately compiled disabled-handler module restores the original
getter in the same captured production closure. Paired ABI and function-body
comparison limits the code difference to this getter.

The initial fixture incorrectly expected a shared live USER window without a
surface to be admitted. That control was corrected to preserve the existing
renderer admission policy; its initial failures and closed scope are retained. A subsequent fixture
misclassified an out-of-client-range renderer-only HWND as locally admitted;
explicit local-range admission and foreign-range rejection controls correct
that expectation without changing the source. Those failures are also retained.
Queued resource-timeout/admission-adjustment scopes provide no runtime verdict.
No rejected automatic-review action or frozen Unicode3404 artifact was touched.

Evidence, exact Git/diffs/input and module hashes, before/after/disabled logs,
focused regressions, Node 24 locked build, publication and cleanup receipts are
in `scratch/runs/placement-desktop-fix-20261211T3412/`; result.json is written last.
All 17 focused regressions passed, covering placement length/invalid-target/
shared output/roundtrip/mapping/client/notifications, minmax, activation, desktop
lifetime/foreground, class mapping/registration and Unicode. Two Node 24 locked
builds passed. There is no implemented Win16 GetWindowPlacement adapter; actual
NE class (USER.404, four cases) and minmax (USER.31/272, 28 cases) bridge checks
provide adjacent coverage.
