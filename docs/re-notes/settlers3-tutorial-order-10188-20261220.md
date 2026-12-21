# Settlers III tutorial and middle-button contract — 2026-12-20

**A real browser input defect was repaired; an owned order, world consequence
and ordinary guest Quit remain unproven.** Both original-game scopes are
closed. This is Win98 guest game/input/rendering compatibility work, without
real-user capture, security research or Wine reference behavior.

The normal source SETUP/default destination/FileConverter/installed-game route
reached Tutorial, instruction pages and the owned-HQ description. No download,
payload mount, generated bitmap, guest patch, seeded configuration, registry,
save or snapshot was used. All 81 source files still match 8712's ledger. The
29,703,680-byte installer remains SHA-256
`f7a2c2cc25d81cf712e628597114afebf4e3a988d4f5b8d89cd6cb17bbd4f3f4`.
Publisher authentication remains **UNKNOWN**.

## Actual defect and repair

A trusted browser middle press reached the original guest as left:
WM_LBUTTONDOWN/UP (`0x201/0x202`) and MK_LBUTTON (`1`). DOM button 1 means
auxiliary, while the renderer deliberately retains numeric 1 as a legacy CLI
left-button alias. The browser now forwards explicit `middle` identity at
down, up, lost-button and cancellation boundaries. The renderer supplies
WM_MBUTTONDOWN/UP/DBLCLK (`0x207/0x208/0x209`), MK_MBUTTON (`0x10`), VK_MBUTTON
and the existing DirectInput middle edges. Left-only control and chrome routes
do not consume that identity. Existing numeric left/right callers retain their
semantics; no new callback, observer, timer or input owner was introduced.

This follows the [DOM button contract](https://www.w3.org/TR/uievents/#dom-mouseevent-button)
and [Win32 middle-button contract](https://learn.microsoft.com/windows/win32/inputdev/wm-mbuttondown).
The authored host regression first failed on actual left versus expected middle
messages. After repair it exercises real browser wiring and renderer queue,
coordinates, held/consumed-once key state, DirectInput edges, chords, blur,
lost-up, capture outside and legacy left/right neighbors. It is discovered in
the unit tier. The repaired original also logs `0x207/0x10` and `0x208/0`.

**Attribution correction:** the board's initial “middlepan instruction” wording
was a misreading. The actual tutorial says **right mouse button (RMB)**. The
middle-button defect is independently real, but is not established as the cause
of this tutorial stall. Do not treat its repair as an earned tutorial advance.

## Original-game result and limits

The first original scope ran 00:29:08–00:32:44 UTC and was stopped after the
middle-message first cause was recorded. The distinct repaired scope ran
00:37:05–00:44:47. Both used the shipping browser Shell/launcher, the same
genuine installer route, current runtime files and unchanged canonical module.
No old endpoint was contacted after closure.

Ordinary balanced middle and right drags, paced held-button drags and arrow
keys were tried. A camera displacement was visible; Tutorial remained on its
navigation instruction. Candidate blue-unit left selections and a right-click
destination did not establish selection ownership, execution or displacement
attributable to an order. Ambient soldiers/settlers moving are not order proof.
Escape, the visible computer-menu click and balanced Alt+F4 did not establish
guest Quit. Both scopes ended by an explicitly requested supervisor SIGTERM,
not guest exit. No lifecycle acceptance or gameplay-complete claim is made.

One auxiliary Puppeteer connection omitted `defaultViewport:null`, incidentally
changing viewport/guest presentation geometry during the repaired scope. Later
connections preserved the viewport. This ordinary-driver flaw further limits
the negative navigation/control result; no additional emulator bug is inferred.
The game continued animating with no reported renderer/yield failure. Existing
caught C++ timeout diagnostics occurred in both scopes and are not newly
attributed here. No performance number, WARP or eligible snapshot was earned.

## Source, build and finite resource controls

WINTREK10184 explicitly released its tested push `e03d9bee1` before launch.
The canonical module is SHA-256
`53bedb6ae8eb536270c62cd19060808d8c282b1eb476ad840efd00c741dc9611`.
All 163 current source inputs matched that worker's actual passing build facts,
including pre-existing foreign WAT changes. An initial preparation assertion
incorrectly expected pure Git HEAD bytes and failed on existing FPU WIP; the
shell continued into the first scope. That mistake is retained in
`preparation-initial-failure.json`. The subsequent explicit current-input audit
matched the passing module/facts. No source view or module copy was made.

The required Node 24.18.1 full build passed with
`WINE_SKIP_COMBINED_WAT=1 flock /tmp/wine-build.lock bash tools/build.sh`, all
gates, current source and unchanged module. The first build correctly stopped
at callback census pending the substantive ownership review added with this
repair. Seven focused tests pass. Two legacy neighbors fail identically with
the unmodified HEAD browser-input implementation: relative-lock recency and
reentrant-cancel release ordering. Their baseline controls and assertions are
retained; neither test was weakened or changed.

Each distinct scope made one admission check: startup at least 1.65 GB, RAM at
least 2.5 GiB, all three emulator locks, disk-backed profile, 600-second browser,
650-second native supervisor plus 20-second cleanup and independent finite
watchdog. Runtime disk guard remained 1.51 GB above the absolute 1.5 GB floor.
Actual startup free bytes were 1,727,795,200 and 1,708,998,656; both RAM checks
passed. Both native receipts report no leaks, owned profiles were removed and
watchdogs observed closure. Final source/archive/module and foreign code diff
audits pass. No capacity polling, cleanup campaign, config waiver, benchmark
box or deployment occurred. Box ID/state/expiry/stop receipt are all null.

Evidence: ignored `scratch/runs/settlers3-tutorial-order-10188-20261220/`, notably
`source-audit-start.json`, `preparation.json`, `first-cause.json`, host RED/GREEN
logs, `focused.json`, `neighbor-baseline.json`, `build-2-receipt.json`, both
`native/receipt.json` files, `fixed1/bounded-stop.json`, `final-audit.json` and
selected named screenshots listed in `media-retention.json`. Git archives the
source; the run retains exact owned patches and foreign binary diffs rather
than source copies or frame series. Recovery uses the unchanged 8712 source
ledger and ordinary route. `result.json` is written last after publication,
notification and ownership release.
