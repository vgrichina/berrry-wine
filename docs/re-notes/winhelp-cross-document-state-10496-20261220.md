# WinHelp cross-document rejection, 10496, 2026-12-20

P0 landing review, 2026-12-20: this existing change group now has a passing
Node 24.18.1 locked full build and focused tests on the canonical normal and
compatibility modules. See the [current validation and limits](native-winhelp-hc30-10380-20261220.md#p0-landing-review-2026-12-20).
Earlier uncommitted/below-floor statements below describe the historical runs.

Functional emulated Windows Help compatibility only. Adopted all ten released
10488 paths, plus `test/test-winhelp-cross-document-state.js` and this note.
Win16 10492/10500 and all other foreign WIP remain unadopted and untouched.

## Policy and before-change proof

Read `CLAUDE.md`, the document/session model and navigation transaction in
`docs/winhelp-wat-design.md`, callback ownership, and the 10480/10488 scopes.
An explicit API filename starts a fresh document session and drops external
Back roots. In-document external links instead suspend their source document;
an external popup additionally retains the primary typed view. No new blanket
same-window, zero-cache, native Windows invalid-file or error-code parity is
assumed.

Before production changes, Node24 current-source RAM module
`b0dce4d91b6a6c3e5acffbf9606382c0e69323f011ff4042765177f20b390799`
showed public A/W establishing valid A, then public guest SendMessage clicking
an authored relative-file link into B. In both primary and popup routes,
malformed B retained A's exact view but reported **ACCEPTED (1), error 0**.
The actual decoder refused B's phrase reference with diagnostic 13. Existing
source-document restoration overwrote that failure with A's earlier success.
SendMessage's handled-message return was 0; that is not a WinHelp success BOOL.
The separate explicit-file tests check the actual public WinHelp BOOL.

The first suspension invalidates A's 65,544-byte owned gather cache. Its
release is intentional, not a per-request leak. Explicit filename requests
may retain parsed B after rejecting its requested topic. Small allocator reuse
also gives owned blocks an occasional unsplittable eight-byte tail; an early
overstrict footprint equality exposed this measurement issue, not a new leak.
The final tests bound settled requests by their observed warm-up peak and
require exact source-only heap/GDI footprint after Quit, with no leak budget.

## Minimal change

External primary refusals now preserve diagnostic status/error/offset across
the existing typed document restoration helper. External popup candidates use
the existing decoder, font/bitmap allocation and layout builder before session
acceptance. Its successful publication detaches the primary; failure frees
candidate locals while the primary remains attached. Popup presentation reuses
that prepared candidate rather than repeating fallible work after acceptance.

No new document/heap snapshot mechanism, callback-frame restoration, hidden
error, decoder bypass, token/generation or reentrancy change. Existing bounded
document suspension, cross-file history, explicit fresh-session policy and
eager/lazy read ownership are retained. The parser/core adopted production
changes are unchanged by this task; new production edits are confined to
`09c9-winhelp-ui.wat` and `09c-help.wat`.

## Completed focused checks

- New discovered e2e test: 36 cases per mode, public A/W, self-contained authored
  two-document fixtures. Twelve explicit-file cases cover unresolved context,
  unsupported command, three lazy topic refusals and invalid outer data. Each
  repeats six failures, checks BOOL/diagnostic/owned B bytes/fresh history,
  slash/case path resolution, next valid B and foreign/owner Quit. Twenty-four
  external primary/popup cases earn A history first, repeat three refusals,
  compare exact source view/session/document/font/run/history state, reject
  unknown target windows, check no host-window churn and bounded allocations,
  then navigate valid B and return to A by Back/dismissal. A live external-popup
  owner-Quit continuation retires both document/view ownership graphs. Every
  final Quit matches source-only heap/GDI lifetime. Guest stdcall ESP, seeded
  registers and stack canary are checked by the maintained public fixture.
- Three independent compiled RAM negative controls caught intended assertions:
  acceptance before candidate success fails public BOOL; premature popup source
  detach fails retained-state equality; omitted rejected raw cleanup fails the
  bounded heap assertion. Compilation/setup failures receive no mutation credit.
- Existing 10480 primary and 10488 live-popup failure suites pass both modes.
  Maintained native HC30 suite passes all eight public A/W format/geometry/ABI
  cases, phrase/literal/multitopic/cross-block cases, seven HC31/MVB/phrase
  neighbors and 22 malformed controls. No game executable or Wine was run.
- Maintained HC31 builders additionally exercise public A/W mixed-case named
  window selection (`gLoSsArY`), relative uppercase target filename, cross-file
  Back and owner Quit in both modes. Unknown names remain hard failures.
- Complete callback suspension matrix passes both modes: eager/lazy A/W,
  nested A/W, unrelated pending read, termination before/after fill, interrupted
  Sleep, sibling/child tokens, thread retirement, process replacement and
  same-instance replacement including a terminated predecessor. Existing
  callback ownership passes 25 modeled cases/17 mutation negatives; native-path
  resolver reuse/distinct identity and negative checks pass.
- Fragment balances, logical i32.and, no-Python, scratch-dependency, syntax and
  tier discovery pass. The new `.js` is e2e; no tracked scratch input or assets.

RAM modules include foreign WIP, and are not canonical disk artifacts.
Final cross-document pair: normal
`dffeb4f46c00fed2d671f4f691bf6e4b315f2787c19685c14bc5f549f0d1b523`;
compat `95c715b0eb47b9d22d8dd4e3bb022c3b1b513b2ca358bced65f3246a833c8952`.
Primary/popup and callback matrices used the earlier foreign-Win16 predecessor
pair `37e4411ed47b9c0dcac5eceb388603327d96678bed70db7769c17f7149b2aa6e` /
`fbb15c81cf8abc5abe5ecde1aedae0877c50b92ad73b4af92ae264040a2b9203`;
the Help implementation is identical. Native HC30 ran normal on that earlier
pair and compat on the final pair. Source comments do not alter module bytes.

## Exact limits

Base `aec78a900e4a098c8d1aff74d17742e124d7c2e9`. The assigned known disk floor
is breached; no capacity poll, cleanup, waiver, game, full build or run directory
allocation occurred. Required normal Node24 `WINE_SKIP_COMBINED_WAT=1 flock
/tmp/wine-build.lock bash tools/build.sh`, canonical focused checks, explicit
owned-path commit and strict SSH pull/push remain unrun pending safe headroom.
All twelve paths remain uncommitted WIP. Exact owned Git/new-file patches and
source identities are retained in-session; no persistent module/source copies.

Conditional `scratch/runs/winhelp-cross-document-state-10496-20261220/result.json`
was not allocated, rather than inventing evidence below the floor. The full
missing-asset parser and separate missing-CNT document suite are not newly
claimed passing. CHIPEDIT6855/FatalExit6858/SC6871/ClipTiming6876 and proposal6848
remain pending without repeats, substitute assets or execution. No Python,
workers, boxes, original-game qualification, deployment or desktop app.
Box ID/state/expiry/stop receipt: null. Completion receipt is recorded on the
append-only board; Telegram owner read status remains unknown.

Telegram completion API accepted message **6885**.
