# SimCity first postlaunch state caller, 2026-12-29

Owner1054 Windows 3.0 SCW v1.0. Evidence namespace:
`scratch/runs/P1-simcity-first-state-after-picker-20261229/`.
Guest input and read-only original inspection serve Windows 98 emulator
compatibility testing.

The new caller corrects the observation which failed in the permanently closed
[predecessor](simcity-candidates-current-20261229.md). Current production
`Win98Renderer` does not initialize `_keyboardPressOwners`. The complete
`handleKeyDown` method creates its Map lazily; keyup and process retirement
retain null entries as fences. This is a valid renderer lifetime contract.
No production defect or production change is established.

Capture and subsequent state queries now use the same serialized state
function. It accepts actual field absence without initializing the field;
a present undefined, null or other non-Map value fails. Native Map inspection
accepts cross-realm Maps and rejects iterable impostors. Malformed keys/owners
fail, and property getter exceptions propagate. The other lazy initial field,
`_physicalKeys`, accepts absence while requiring an object of boolean values
when present. `inputQueue` must remain the production constructor's Array.

Run-local tests execute the actual production constructor, complete published
keydown, keyup and process-input retirement methods, the actual capture body
and the exact serialized capture/state expression. Six positive cases cover
initial absence, held owners, released fences, retired owners, an empty Map
and a cross-realm Map. Twenty-four negative cases cover malformed field
values, entries, queues, physical keys and a throwing getter. External UI
focus, wake, modal and device-notification services use allocation-free seams;
no guest module or browser is needed for these caller controls. An initial
LIGHT test adaptation omitted its expressions binding; the failure and
correction are retained in `authored-errors.json` before READY.

The rest of the small caller is audited in `initial-state-audit.json`.
Maintained canonical localhost `?debug&candidates`, visible picker and ordinary
Launch remain. Actual compiled-module bytes are persisted before verification.
Final acceptance still requires the maintained complete 16-host/7-alias and
input censuses, durable raw observations before assertions, same-scope mode
evidence before ordinary Quit, awaited actual `client.finish()` and all normal
native/client/browser/desktop/whole joins. No reduced census substitutes for
these requirements.

LIGHT preparation authenticates the maintained 43 nonmusic originals with
`--verify`, Music=No, all 196 canonical static pins and actual current P0
after-upstream-merge result, normal build summary, 167 compiler inputs, facts
and physical/retained modules. Tail SHA256 is
`cce0305e5b769bb1870100aa3e37e2f6ee75b495d1ef1f523fcd1d7443032d57`;
compatibility SHA256 is
`45b0fb9150075b15d98cf42a63298a08cd2f4f2556544b782c98de748b66803f`.
The current source is `6cd9edaeb9b41a4a0e868d743b5e869fbb24dc1d`,
documentation-only after P0's author-tested build. No changed production
source requires requalification. SCWMUSIC.TSF is excluded; no music is
retrieved or generated. Historical scopes, receipts and the rejected temporary
file removal remain untouched.

ROOT's distinct 03:10:42 native-and-browser handoff authorized exactly one
fresh original. The caller binds ROOT's genuinely new finite guard context
`P0-P1-future-guards-20261229T024519/context.json`, whose two observers expire
at 06:06:24 UTC; the older context and its expiry are unchanged. The full
30+10+5-minute route/cleanup/whole window is retained. Admission uses 3 GB
available RAM, 6 GB free disk plus 256 MiB reservation; ongoing guards retain
the 2.5 GB floor, at most two models below 3 GB, 6 GB disk, finite deadlines
and bounded output. No test box was created: box ID, state, expiry and stop
receipt are null.

## Actual ordinary original

RealTTY 57299 completes with actual exit 0. Native lifetime is
03:11:25.667–03:15:38.089 UTC on the source/modules above. Maintained Threads
OFF produces actual process 1000/mainWorker=false and same-scope cooperative
mode evidence; default Worker parity is not claimed. Canonical picker,
ordinary Launch and actual cce0 browser compilation pass. The first guest
capture succeeds and durably records both keyboard fields as absent before
first keyboard input, an empty queue and no held owners. This directly
validates the new caller correction against the original.

Ordinary Start New City, typing RIVER and Easy/OK create the terrain window.
Personally reviewed `river-first-ui.png` shows Funds $20,000 / Jan 1900;
`river-raised.png` shows Mar 1900. Two ordinary road-tool/terrain clicks place
two connected gray road tiles. `save-city-dialog.png` shows them with the
pointer away, Funds $19,980 / Dec 1900 and the ordinary **RIVER saved**
acknowledgement. Despite that artifact's filename, it is an acknowledgement,
not a save-file dialog. Later reviewed dates reach Feb 1901, Mar 1901 and
Mar 1902. Thus current-canonical construction and visible simulation/date
advancement are established without guest/save/clock patches, imported city
or snapshots. Status panels and overlapping map rendering retain visible
quirks; no additional rendering defect is diagnosed here.

**Reload fails.** Ordinary File → Load City lists RIVER.CTY. Typing that name
and choosing Load displays “RIVER.CTY does not exist, please try again.”
After ordinary dismissal, selecting the actual listed row and choosing Load
produces the same message. The two results are retained in
`river-reloaded-roads.png` (an unsuccessful reload despite its filename) and
`listed-city-load-result.png`. No further load attempt follows. The retained
read-only resident-file observation returns rows=[]; its allowlist covers
only root RIVER/P1ROAD paths, so this is not a complete VFS file census or
proof that no city file exists elsewhere. No exact earned-city bytes were
captured. The UI acknowledgement alone does not establish a durable/reloadable
save. Underlying pathname/file cause is unknown; no production fix is
established. Whole P1 and successful save/reload remain open. No audio
availability/quality, FPS, busy performance or perf-suite claim is made.

The still-healthy original returns from its ordinary dialog via OK/Cancel,
then File → Exit → Yes exits naturally with code 0. The complete raw
16-host/7-alias and input census is durably saved before assertions, with
all capabilities absent, zero memory bytes, no pending input, all physical
keys false and null held-owner fences. Cooperative mode's actual raw
runtimeRetired=false is preserved and checked through the maintained
same-scope mode-aware contract. No Worker retirement is fabricated.

Actual `client.finish()` is awaited once and returns. Native, queue client,
browser stage, Chrome, Xvfb/openbox, launch and independent finite watchdog
have actual normal joins; native termination/sweep is null and leaked=false.
Both whole pipes reach EOF, gzip finish and fsync. The tool reports exit 0;
its explicit EOF field is unavailable and remains null. Endpoint-free
closure audit verifies 38 recorded PIDs absent, all seven leases simultaneously
reacquired/released, unchanged frozen source/module pins and reverified 43
nonmusic originals. Minimum sampled available RAM is 3,199,131,648 bytes,
native disk minimum 7,446,380,544 bytes, maximum tree RSS 2,489,556,992 bytes
and maximum allocated output 13,582,336 bytes. No resource guard triggers.
Maintained normal workspace cleanup removes its private workspace after
actual joins; it retains no download. Source/runtime ownership is released
only after this audit at 03:15:52. No endpoint is contacted afterward.

This bounded assignment publishes the tested caller correction and honest
mixed route result, then stops. Normal whole closure does not convert the
failed reload into a pass. Exact Git identity, relevant binary diff, owned
new-file patches, source/media recovery recipes and selected reviewed
captures are retained, with `result.json` written last.
