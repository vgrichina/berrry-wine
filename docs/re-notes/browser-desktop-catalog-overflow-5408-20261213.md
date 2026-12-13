# Ordinary desktop catalog scrolling (5408)

The ordinary browser desktop now scrolls a catalog taller than its display.
Only `index.html` prelaunch CSS changes. Icons retain their existing sizes,
labels, order, double-click behavior and registered catalog membership.

At 937×773, the previous `/index.html?candidates` desktop placed NetHack at
y=980 and the last registered app at y=2564. Closing the visible Read Me
window did not make these icons reachable: the page and screen wrap clip
overflow, and the grid had no native scroll surface. The launcher helper
correctly refused the offscreen target before sending input.

`resizeCanvas()` already gives the grid a backing-size width/height and a
transform into display pixels. The fix keeps its padding inside that bounded
box (`border-box`), enables vertical overflow, and gives empty grid space its
own pointer surface above the canvas. Its z-index 2 stays below Read Me (3),
the taskbar and dialogs. No sizing or guest input JavaScript changes are
needed. The existing no-debug prelaunch canvas rule already declines pointer
input; the older canvas click/touch forwarders remain untouched. After an
app starts, this new rule no longer applies and the existing window stack
and real canvas input bridge retain ownership. The single-app scrolling
rules and all fullscreen rules remain unchanged.

## Authored Chromium regression

Run `node test/test-desktop-catalog-overflow.cjs` with the repository's normal
resource admission and finite native supervision. Optional
`DESKTOP_CATALOG_UI_OUT` saves reports and three selected screenshots. The
test reads production source and registry, never retained runs or game bytes.

The test uses actual production HTML, scripts, bootstrap and catalog. It
denies guest binaries, media and WASM, replacing only the shell's allocation
boundary with a selected-app/count fixture. Initial device metrics are set
before navigation; every browser page retains `defaultViewport:null`. No
viewport resize or zoom, forced DOM scrolling, direct-launch URL or hidden
control is used to reach or launch an icon.

Three positive routes exercise:

- 937×773 ordinary candidate desktop: visible Read Me Close, trusted wheel
  scrolling through empty desktop space, last registered app, two trusted
  clicks and exactly one launch intent.
- 390×664 mobile candidate desktop: trusted touch drags and one trusted tap.
- 390×664 normal curated mobile desktop: the same public touch route without
  exposing unpublished candidates.

The independent checks retain all registered icons in order; require the
last app to begin below the viewport; refuse offscreen, hidden and covered
targets without an intent; and verify production Read Me, progress and error
windows stay above the catalog. The actual `browserInput` bridge is wired to
an authored renderer spy before scrolling: desktop gestures must not reach
it. After the launch boundary, trusted wheel/pointer input must reach that
bridge without scrolling the desktop or launching another app. An authored
return-to-desktop state verifies scrolling with the bridge still wired.
The ordinary desktop also receives a trusted touch drag after that return,
so touch coverage does not depend solely on the older single-app rules.
These are UI/input-boundary assertions, not emulator or guest acceptance.

Six negative controls must fail that same oracle: exact removal of the new
CSS block, hidden overflow, empty-grid pointer loss, grid below canvas,
unbounded grid height, and a deliberately wrong in-memory helper that invokes
the launch handler while reporting a hidden-choice error. The last control
proves that an error alone cannot conceal a forbidden fallback launch. The
exact CSS reversion's source hash matches the retained preedit source hash.

## Validation and limits

Evidence: `scratch/runs/browser-desktop-catalog-overflow-20261213T5408/`.
The preedit RED records the actual inaccessible layout and clean browser
closure. The final report records three positive cases and six killed
controls. Existing `test/test-browser-launch-ui.cjs` remains unchanged and
passes all 25 UI checks, including its maintained `web-input-probe` routes
and four helper mutations. Focused launcher, progress, lifecycle-boundary,
input, single-app, fullscreen/consent and LoadPE caller checks pass.

The task also requires the Node 24 locked full build before publication;
its terminal receipt and exact qualified/final pins are in the run record.
An initial build was stopped by the concurrent worker's pending callback
review of `lib/thread-manager.js`; that worker owns its resolution. An
owner-written review refresh then allowed the Node 24 locked full build to
pass, with no change to foreign files by this task. An
initial slot admission miss started no browser. An exploratory active-rule
mutation was equivalent under the existing canvas stacking order, so it is
not counted among killed controls. Earlier reports remain retained.

No original game, NetHack retry, emulator, guest memory, frame clock or audio
was exercised. Stop and memory release are N/A, with null ACKs. Browser
process exit, both pipe EOFs, profile removal, server closure, finite native
supervision, actual outer waits and sampled tracked PID absence are recorded
separately. Sampled process discovery does not prove unsampled descendants.
No remote box, deployment, Windows oracle, Wine, Python, Telegram, worker or
subagent was used. Shared/frozen WIP remains outside this change and its
publication; qualified source pins are distinct from final repository pins.
