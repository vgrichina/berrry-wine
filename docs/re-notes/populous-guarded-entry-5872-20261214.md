# Populous guarded entry 5872: cursor prerequisite unproven

Run `scratch/runs/populous-guarded-entry-20261214T5872/` stopped during
preparation, before an authored gate or original launch. New Game and the
guide-backed first hut remain **UNKNOWN**. There were zero guest processes,
menu gestures, button edges or placements. This was Windows 98 guest graphics
and input compatibility review; no real host input capture or security work.

The exact retained 5856 `main-menu.png` was viewed. It is 640×480, with
white NEW GAME centered near (320,143), followed by Tutorial, Load Game,
Multiplayer, Options, Rolling Demo and Quit. Its title and menu rectangles
were hashed from decoded RGBA pixels in `menu-review.json`; these are
historical expected regions, not a fresh capture or permission to click.
5856 observed the menu at batch 9888 and Loading/Bullfrog at 10189; neither
the intervening transition time nor its cause is established.

The guide's I.II supports ordinary mouse selection of New Game but does not
document a selected-option keyboard shortcut. Sections I.V/I.VI support the
Brave → building icon → white Plan → one ground placement route. The 3944
successful browser route explicitly records that its first menu click missed
because browser and guest software cursors were offset. It succeeded only
after subsequent ordinary motion guided by the visible guest sprite. That
historical success does not establish a fresh CLI cursor position.

Public CLI source review found a concrete alignment prerequisite:

- `test/run.js` sends absolute `mousemove` to `handleMouseMove`; its
  `di-mousedown`/`di-mouseup` operations carry button state without coordinates.
- `lib/renderer-input.js:handleMouseMove` gives a first absolute sample zero
  DirectInput delta when that memory has no prior absolute reference point.
  An absolute target coordinate therefore does not establish that the game's
  separate software cursor reached it.
- `handleRelativeMouseMove` delivers relative counts independently of the
  clipped Win32 cursor. A host pointer mapping or empty DI queue establishes
  neither the game's cursor origin nor its final position.
- The older CLI park/move recipe requires separate relative moves and guest
  consumption. The game note also reports a stale corner cursor sprite and
  an earlier combined park/move that left the cursor in the corner. Reusing
  that recipe without a fresh alignment observation would assume the very
  condition the task requires proving.

The menu's white NEW GAME text identifies the target but does not by itself
prove cursor location or consumed motion. No reliable fresh cursor/delivery
alignment was established in this preparation. This is an unproven
prerequisite, not a claim that public input cannot work or an emulator defect.
The task explicitly requires stopping before a click in this case. No
one-shot action producer was authored, and no changing-menu gate is claimed.
The optional maintained sampler extension and its tests were left byte-for-
byte unchanged; no code tests/build or runtime qualification are claimed.

Evidence records the exact local main commit, physical reviewed source hashes
and relevant foreign diff, retained-image/guide references, original archive
and all 385 payload hashes before/after, helper/test identity and resource
observations. The prior two empty named-event ledgers remain a historical
custody limitation; this scope neither repairs nor qualifies them. Original
configuration/save files were not written. No runtime module was compiled or
executed. No endpoint, slot or benchmark box was acquired. Fixed 600+30-second
runtime bounds were never started. Box ID/state/expiry/stop receipt/watchdog
are null. No CI, performance, clean-module, Windows/browser/audio parity or
hut construction claim is made. Frozen scopes and parked Outwars are untouched.
