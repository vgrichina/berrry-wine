# WinHelp failed command with an already visible popup, 10488

P0 landing review, 2026-12-20: this existing change group now has a passing
Node 24.18.1 locked full build and focused tests on the canonical normal and
compatibility modules. See the [current validation and limits](native-winhelp-hc30-10380-20261220.md#p0-landing-review-2026-12-20).
Earlier uncommitted/below-floor statements below describe the historical runs.

2026-12-20. Functional Win98 Help emulator compatibility only. Explicitly
adopted all seven released 10480 paths (core, presentation, HC30 parser,
HC30 test/note, failed-command test/note). Additionally own the previously
unchanged `src/09c9-winhelp-ui.wat`, new
`test/test-winhelp-popup-failed-command-state.js` and this note. DCPOSSIGN10484's
Win16 source/tests and all offline5/Rome5/CAPS11/nativecleanup2/test-repair WIP
remain unadopted and untouched.

## Before-change public proof

The [navigation transaction](../winhelp-wat-design.md#navigation-transaction)
requires the old page to remain visible until resolution, decoding and layout
succeed, without corrupting history. This is the project's failure policy;
no Windows invalid-file/error-code parity is inferred. Read the callback
ownership rules and [10480's precise no-live-popup scope](winhelp-failed-command-state-10480-20261220.md)
before investigating.

Fresh public guest WinHelpA and WinHelpW reproduced a failure before any
10488 production edit. Authored HC30 data first opens valid Contents, then
valid context 300 as the primary, then valid context 100 as a popup. Context
200 resolves but its second topic has a rejected phrase reference. Both APIs
returned **TRUE with error 13**, changed reference 12 to 2040 and mode 2 to 1,
destroyed popup HWND 65538, and changed Back count 1 to 2. Thus the prior
no-popup repair did not cover this path. Before-edit RAM module SHA-256:
`3730fc28c974f2eda962b3fbb6541217b0a91fcccfb34d3348daed2309f2cf53`.
It includes shared WIP; it is not the canonical disk artifact.

## Repair

Same-document primary commits now prepare the actual candidate while the live
popup and detached primary still own their existing resources. An explicit
retirement argument reaches the existing typed-view builder. Only after all
fallible decode, allocation, font/bitmap materialization and layout steps
succeed does publication reunite the primary, release the popup, release the
old primary and transfer candidate roots. History records the detached primary
as its source, never the transient popup. Failure uses the existing candidate
cleanup and returns FALSE/BAD_DATA with the decoder error retained.

The existing three-argument typed-view entry remains a non-retiring wrapper
for popup presentation, reflow and tests. The new primary path is guarded by
same-document identity. Cross-document transactions are out of scope. No broad
snapshot/rollback, decoder bypass, hidden error, callback-frame restoration,
token/generation change or suspension/owner-retirement change was introduced.
The adopted HC30 parser remains byte-identical at SHA-256
`6ed88cc71013729d598d5949fde8bfc706d8e64fe5952362baba0b085b0f9241`.

## Checks actually completed

Node 24.18.1, current-source RAM candidates in normal and compatibility modes:

- New discovered e2e test: 18 cases per mode, A/W x three lazy topic refusals
  (invalid phrase index, truncated phrase code, inconsistent expanded length)
  x dismissal/valid-navigation/Quit continuations. Each starts with populated
  primary history and nonzero primary scroll, then a different valid popup.
  Unknown context, unsupported command, repeated malformed replacement and
  foreign Quit return FALSE with their actual diagnostic status. Exact popup
  HWND/shadow/owner/style/geometry, raw/run pointers and bytes, font/metrics,
  document/path, session/mode/cursor/scroll/history and GDI/heap footprint remain
  unchanged. Detached primary bytes/runs and font stay live. Public SendMessage
  Escape restores the exact primary; public Back, later valid navigation and
  owner Quit work. A live-popup Quit and successful navigation free each popup
  window once; every final Quit matches a primary-only heap/GDI lifetime and
  retires both font handles. All generated guest calls check stdcall ESP,
  seeded registers and stack canary. Tests require no assets or scratch input.
- Three independent RAM faults caught at the intended behavioral assertion:
  accept before preparation gives BOOL 1 instead of 0; early popup retirement
  changes retained state; omitted rejected raw cleanup increases live heap by
  65,544 bytes. Compilation/setup failures are not counted as negative proof.
- Existing 10480 failed-command suite passes in both modes, including Key,
  Contents/Finder/UI Contents, initial refusal, scroll, Back, owner and cleanup.
  Existing HC30 suite passes all eight A/W format/geometry/ABI cases, genuine
  phrase/literal/high-index/odd-space/cross-block/multitopic cases, seven
  HC31/MVB/phrase neighbors and 22 malformed controls.
- Original WinRisk and Alien Force archives fetched only into RAM; pinned ZIP
  and HLP sizes/SHA-256 and HLP ZIP CRC verified. Public A/W in both modes pass
  WinRisk's exact 1261/1188-byte bodies, original link/Back/owned-source/ABI/Quit,
  and Alien's exact 1233-byte raw hash, five fonts, 452 runs, failed-command
  retention/ABI/Quit. No game executable was run or persisted.
- Selected maintained owned-popup section from `test-winhelp-wat-parser.js`
  passes 12 unchanged checks per mode: owned popup/shadow geometry, hotspot/API
  opening, history, Escape, WM_CLOSE, background click, focus loss and Quit,
  plus the two semantic-JS exclusion checks. Executed its actual helpers and
  assertions in RAM with a real VirtualFS context, not the missing-asset suite.
- Complete current-candidate callback suspension matrix passes both modes:
  eager/lazy A/W, nested A/W, unrelated pending read, termination before/after
  provider fill, interrupted Sleep, sibling/child tokens, thread retirement,
  process replacement and in-place replacement including terminated predecessor.
  Callback ownership's 25 cases/17 mutation negatives and native-path checks pass.
- JS syntax, four fragment balances, logical i32.and, no-Python,
  scratch-dependency, scoped whitespace and test-tier checks pass. The new
  `test-*.js` is discovered in e2e (3839 total tests at validation time).

Tested final RAM module SHA-256s (include foreign WIP):
normal `fbc01ea350bdf0a071e19cbdb1cc0f30a53cd2217c26dc3c2e2482f66e2f47e4`;
compat `c82b7f78a46e3c0ff5ab50faad479e4c8aaab774e452347d2b6fdb249c77e3d0`.

## Exact limits and publication

Base `aec78a900e4a098c8d1aff74d17742e124d7c2e9`. The task starts below the
1.5 GB disk floor and prohibits capacity polls, cleanup and run allocation.
Only RAM-focused checks and tiny text edits were performed. No full build,
commit, pull or push occurred; all ten paths remain uncommitted WIP. Required
normal Node24 `WINE_SKIP_COMBINED_WAT=1 flock /tmp/wine-build.lock bash
tools/build.sh`, focused checks on the canonical build, and explicit-own-path
strict-SSH publication remain pending safe headroom. RAM compilation is not
reported as that build. Exact owned Git/new-file patches are retained in-session.

`scratch/runs/winhelp-popup-command-state-10488-20261220/result.json` was not
allocated below the floor; absence is reported rather than inventing evidence.
The full missing-asset parser suite was not rerun or claimed passing. Separate
owned-document lazy loading still lacks `freecell.cnt`; no substitute was made.
CHIPEDIT6855/FatalExit6858/SC6871/ClipTiming6876 and owner proposal6848 remain
pending, without repeat requests or execution. No Wine, Python, workers, boxes,
game/browser run, persistent module/source copies or deployment. Box ID/state/
expiry/stop receipt are all null. All focused subprocess scopes exited.

Telegram completion API accepted message **6883**; owner read status unknown.
