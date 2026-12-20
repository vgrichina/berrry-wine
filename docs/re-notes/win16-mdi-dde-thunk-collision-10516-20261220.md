# Win16 MDI / DDE continuation collision — 10516, 2026-12-20

Functional guest Windows API compatibility. No real-system hooks, security
research, Windows VM oracle, original-game support or performance claim.
Explicitly adopted released10504 ALL21; this task adds its test and this note.
All foreign WIP remains unadopted and untouched.

## Cause and minimal repair

Both WIN16_CONT_MDICREATE and WIN16_DDE_PUMP were 0xff70 in the shared thunk
selector. win16_dispatch tests MDICREATE first, so a publicly parked DdeConnect
reentered the MDI creation state machine with a DDE caller's stack. This is
not a missing DDE endpoint or a reason to reorder dispatch.

Only src/09e-win16-api.wat's MDICREATE constant moves to unused 0xfff0, with
one explanatory comment. Header and DDE source remain unchanged. All 45
synthetic declarations were enumerated across the actual include closure;
test-win16-thunk-offsets.js passes unchanged, with no exception or removed
assertion. Ordinary imports use 2048 slots at offsets 0..8188, below these
synthetic entries. Builtin class procedures end below WIN16_CONT_OFFSET.

Actual paths inspected: MDI failure/destruction/activation continuation
records and far callback returns all use WIN16_CONT_MDICREATE symbolically.
The distinct MDI CWP continuation remains ff6c and still drops ten scratch
bytes. DDE's win16_dde_park saves the public caller return, drops its Pascal
frame, loads the thunk selector and parks at DDE_PUMP. Far calls/RETF in
05c-seg16-ops.wat and parked thunk reentry in 13-exports.wat reach the same
win16_dispatch. win16_pump_parked still classifies DDE_PUMP for the CLI. No
producer, classifier, dispatch order, retry, cancellation, reentrancy, queue,
retirement, generation check, retained record or data lifetime policy changes.

Candidate 09e SHA256:
57eddd8057e833136b4b224d9ddf13b930678bb69633fc56ceef89de48ac0632.
Reversing only this slot/comment gives adopted predecessor exactly:
40ef2d59fe0d6ee4a535939e7d3491b182eda6526b6ada5e712f4f2cb26f0cc7.
Header: 02c51f720cc9cc5789fb02aece37860560457a64b76e9fd5be0359b39c5a2d65.
DDE: 00bab423d807187097d1ddd5b03a61b3c0cdfbaeefab85fa04ef576b8d80810c.

## Public regression and causal controls

New unit test test-win16-mdi-dde-thunk-collision.js reuses the authored public
DDE PROGMAN NE fixture as a non-shell client and the public MDI creation
fixture. An authored NE server registers COLLISION through DdeInitialize,
DdeCreateStringHandle and DdeNameService, creates real reply data through
DdeCreateDataHandle, and enters its real USER.GetMessage loop. Two isolated
memories exchange finite in-process frames through host imports; no external
network, media, test-only DDE state setup or production routing seam is used.

BEFORE the source edit, public connect resumption trapped at the explicit
DDE routing assertion; unchanged uniqueness failed on the exact ff70 pair.
After the repair, public DdeConnect and DdeClientTransaction return, the
server executes real far Pascal CONNECT/REQUEST callbacks, REPLY NUL crosses
as data, and public DdeGetData reads those six exact bytes after disconnect.
Tests check far stack cleanup/perimeters, full EBX/ESI/EDI/EBP, six caller
selectors, output guards, callback counts, disconnect and rejection of the
retired conversation. Each guest execution is bounded by finite run(1) slices.

The MDI control publicly creates a frame/client/child, queries IsWindow,
GetParent and active child, then destroys it and verifies retirement and
Pascal cleanup. A second control publicly installs/removes a guest
WH_CALLWNDPROC filter: NCCREATE records return slot ff6c, the actual thunk
selector and same child HWND. The actual NCCREATE window procedure records
its real far return at fff0 in the thunk selector in both controls. This exercises the retained scratch drop and
subsequent relocated creation continuation without changing hook policy.

Final regression passes normal and compatibility modules. Negative RAM-only
reversion of the MDI constant to ff70 fails the intended DDE routing assertion
in both modes; evaluating the unchanged uniqueness test with that same source
reversion fails its intended collision assertion. Setup failures receive no
mutation credit. The initial fixture's hand-coded EXECUTE branch distance was
corrected with labels; one orchestration Promise capture was corrected after
module.exports replaced it. These were ordinary fixture/tool errors, not
production findings or automatic review rejections.

Full-source RAM module hashes (include foreign shared WIP; not canonical builds):
normal fc4b167a735cbdc599f99f67d74b5c31ea4081b2941a92e4354794637815dc99;
compat 106b2c1ebf44b328276a91ea7bc39ea12fe729d057122236358f3ce98bafe43a.

All ten adopted public NE suites pass both exact modules: palette, debug,
region box, message time plus mixed backend, signed SetRectRgn, region
point/offset, DC position, window position, deferred position, and LineDDA.
Neighbor validation and final receipt are recorded below at closeout.
Callback census remains 497 boundaries. win16_dispatch source and maintained
review hash both equal
0f9a97167d58640a560eede1f49c2d99da19a89a8b51429af3ed8d83d85b2a91;
no review adoption, census exception or review-file edit is necessary.

## Publication and evidence restrictions

Known disk remains below the required floor. No capacity polling, full build,
module files, source views, games/media, cleanup, reservation changes or run
directory allocation. Required Node24 WINE_SKIP_COMBINED_WAT=1 locked
tools/build.sh is UNRUN. Tests use installed Node20.20.2 with experimental
return_call and RAM source modules. All23 paths remain uncommitted WIP;
commit/pull/push are UNRUN pending safe headroom and the required build and
focused checks. No build waiver or successful publication is claimed.

Conditional scratch/runs/win16-mdi-dde-thunk-collision-10516-20261220/result.json
is not allocated; no fabricated result file. Exact owned Git diff/new patches
are retained through the task session; no binary diff exists because no module
was written. Git plus the new-file patches recover the source. Rebuild only
with matching complete source inputs to recover the reported module hashes.
No workers, boxes, Python, Wine, CPU levers, deployment or DESKTOP_APPS.
Box ID/state/expiry/stop receipt: null. Pending real-Windows/CHIPEDIT requests
were not repeated.

Closeout checks: unchanged public MDI creation and DefMDIChildProc matrices,
MDI system accelerators, legacy DDE broadcast/ACK/reentry, malformed DDE frames,
EXECUTE transport, callback queue/data ownership, DDE initialization, deferred
far/nested/busy transactions, Z-order/current-position, USER334 queue status,
null DispatchMessage, RoundRect, shared MDI defaults, Win16 window-position
defaults and modal-timer routing pass BOTH modes. Process/thread callback
invocation retirement/reuse passes BOTH modes. Only RAM module selection,
compiler mode and async-entry Promise capture differ; assertions are unchanged.
The optional public PROGMAN test itself fails BEFORE instantiation in its
unadopted detached host (_helpCtx.kernelHandleInformation); no tracked repair
or green claim. Its authored client is independently exercised by the new test.

Manifest, fragment balance, logical AND, handler ESP, stub pins, no-Python,
no tracked scratch dependencies, syntax, scoped whitespace and unit discovery
pass. New regression is discovered as unit. No automatic review rejection.

Final Telegram completion API accepted message6892; read status unknown.
Final actual-return regression and slot reversion pass/fail at the intended
assertions in both modes. All focused subprocesses exited; no own watcher,
temporary file, endpoint or box exists. Ownership released in final board entry.

Recovery chain: inherit unchanged 10504 FINALFULLSESSION8parts (RAW222566B
SHA256 2bdcfe10553d7d14f4000167e7e54d681fd07749e74bd51218000438abe8b82f;
Brotli41937B SHA256 861f1fb9829f6ee9fdab1e54f7444cd8d90ab86fddd2b07d17e88759e9424777).
This session retains a delta package with exact current tracked 09e Git diff,
both new-file contents and hashes of the inherited20 unchanged new files;
no duplicate source-tree snapshot is written. Apply Git diff to the recorded
HEAD and restore new files from this chain. No binary patch exists.
