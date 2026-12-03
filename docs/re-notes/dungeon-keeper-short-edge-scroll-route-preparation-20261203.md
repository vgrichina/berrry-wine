# Dungeon Keeper: one short left-edge diagnostic — 2026-12-03

**Prepared only; no execution.** Retain the reviewed route through batch462,
then try one left-edge excursion for at most three batches and return inward.
The missing observation is whether this excursion moves the heart/room landmarks
right on screen and reveals eligible touching floor formerly beneath the left
UI. The retained benchmark proves short edge scrolling works, but does **not**
establish that direction or floor access from this construction view. This is
original guest input compatibility engineering, not real-user input capture.

Headroom cleanup3201447 ended with its >=8GB target unmet; any later gameplay
still requires >=8GB free. No gameplay is authorized by this static preparation.
Do not contact or restart the predecessor endpoint: outer143 closed that scope;
quit/EOF/native final remain UNKNOWN despite absent recorded PIDs/free slot.

## One future delta

Use a separately authorized fresh ordinary run, unchanged original164-request
boot and reviewed379-request prefix through407, then predecessor command files
1–4 through462. Keep its assertion failure at288 (`bottomOrange262`) and all
thresholds unchanged. At462 expect gold4900, two connected placement locations,
the upper red outline and the heart-side **Dungeon Heart** blocker. Recorded
last cursor is (315,277), host (465,220) at454, followed by eight passive batches.
Compare a fresh frozen462 capture before admitting the delta; mismatch means quit.

Send these existing `test/control-session.js` `session.send(...)` commands,
awaiting each ACK; PNG paths must belong to the future run:

1. `{action:'png',path:FUTURE_RUN+'/before-edge.png'}` and the predecessor's
   read-only cursor query below. Require an inward cursor matching the landmark.
2. `'relmousemove:-400:0'`, then `{action:'step',n:3}` (462→465).
3. Read cursor without stepping. Require left edge x<=4 and non-corner y near277;
   otherwise `{action:'quit'}` immediately, with no second movement attempt.
4. On that confirmed left edge only, send `'relmousemove:300:0'`, then
   `{action:'step',n:1}` (465→466). Read cursor and capture
   `{action:'png',path:FUTURE_RUN+'/after-edge.png'}` while frozen. If cursor
   did not return inward, quit immediately; do not extend the dwell or retry.
5. Inspect, then `{action:'quit'}` immediately if no visible eligible floor.
   This preparation ends at that same capture/quit even if eligible floor appears;
   no placement is included. Preserve quit ACK, stdin finish, both EOFs and close
   receipts in that future run; an UNKNOWN command closes its scope without retry.

Existing passive query, copied by reference from predecessor `controller.cjs`:

```js
{action:'eval',code:'({x:exports.guest_read32(0x761378),y:exports.guest_read32(0x76137c),hostX:renderer._mouseX|0,hostY:renderer._mouseY|0,batch:tickState.batch})'}
```

Keep construction selected: movement requires no button, and its green/red
outline helps inspect eligibility. No key or button is pressed in this delta;
the retained prefix has balanced releases. Mode exit is unnecessary. The original
`installed/LEVELS/MAP00001.TXT:77` documents RMB to stop building, corroborated by
`dungeon-keeper-tutorial-trigger-static-20261202.md`; this delta does not add it.
No panel arrow is an established dismissal control.

Inspect the two room-floor/coin-pillar locations left/below the bright heart,
especially the outer edge near the left UI x<140 and bottom panel y>=355 in
`connected-second-tile.png`. Success requires recognizable touching floor newly
outside those panels, **Claimed area** plus a green placement outline when visibly
identified; generic ground, darkness, red outline, **Dungeon Heart**, or landmark
motion alone does not establish eligibility. If no such hover/outline is visible
at466, eligibility remains unproven and the route quits. Camera-left/landmarks-right
is the hypothesis to check, not a retained measurement or a compass direction.

## Exact retained support

- `scratch/runs/20261130-bench-more-apps/routes/rtb.json`, key
  `dungeon_keeper_demo`:500 `relmousemove:-400:0`,503 `relmousemove:300:0`.
  Same640×480/batch200000/tick100/repaint1 as predecessor. Other excursions are
  450/453 right,550/553 top,600/603 right; none is added here. The route and
  `docs/re-notes/dungeon-keeper-demo.md:130–135` report panning/Claimed area at525,
  wall at625 and darkness on long dwell, without isolating this delta's direction.
- `scratch/runs/20261203-dungeon-keeper-connected-treasure-room-progress/`:
  `controller.cjs`, `cli-command.json`, `command-1.json` through `command-4.json`,
  `actions.jsonl` requests444–446, `command-4-complete.json`, `observations.json`;
  personally viewed existing `adjacent-floor.png`, `connected-second-tile.png`,
  `heart-side-blocker.png`. No copies or new captures made.
- `docs/re-notes/dungeon-keeper-connected-treasure-room-progress-20261203.md`
  (published39caad60f):432 debit50 to4900;446/462 ineligible; no3×3 claim.
- Maintained `test/control-session.js` string/object framing and
  `test/run.js` frozen input enqueue, `step`, `eval`, `png`, `quit`, and
  `relmousemove` branches support the exact syntax; queued ACK is not guest
  consumption. `rclick` support exists but is unused.

Static checks and reference hashes only:
`scratch/runs/20261203-dungeon-keeper-short-edge-scroll-route-preparation/`.
No source/tools changes, build, emulator, browser, replay, benchmark, endpoint
contact, guest writes, forced calls, patched save, workers or deployment.
No box: ID/state/expiry/create/delete/stop receipt all null. Evidence <=5MB,
free disk >=6GB; metadata last. Only this note is published; release and STOP.
