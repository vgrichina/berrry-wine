# WinHelp rejected primary topic transaction, 10480, 2026-12-20

P0 landing review, 2026-12-20: this existing change group now has a passing
Node 24.18.1 locked full build and focused tests on the canonical normal and
compatibility modules. See the [current validation and limits](native-winhelp-hc30-10380-20261220.md#p0-landing-review-2026-12-20).
Earlier uncommitted/below-floor statements below describe the historical runs.

Functional Windows 98 emulator API compatibility only. No Wine, game run,
security investigation, worker, box or deployment. Explicitly adopted the
released native3 WIP: `src/09c7-winhelp-hlp.wat`,
`test/test-winhelp-hc30-native.js`, and
`native-winhelp-hc30-10380-20261220.md`. Causal additional ownership:
`src/09c6-winhelp-core.wat`, `src/09c-help.wat`, the new
`test/test-winhelp-failed-command-state.js`, and this note. All other WIP,
including RGNSIGN10476's Win16 work, remains unadopted.

## Contract and actual before-change proof

[WinHelpA](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-winhelpa)
and [WinHelpW](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-winhelpw)
document nonzero success and zero failure. Those primary sources do not
specify the exact invalid-topic retention behavior under test here. The
project's [return/lifecycle rules and navigation transaction](../winhelp-wat-design.md)
require failed malformed-topic preparation to retain the valid old view and
history. Error 13 in these checks is the emulator's topic-record diagnostic,
not an invented Windows invalid-file/GetLastError parity claim.

Read 10468's note and exact session observation in
`01a29260-3c9c-7eb0-8a2e-03d55149d28a`. Fresh actual public guest calls
reproduced it **before this worker's production edits**, using current-source
RAM module SHA-256
`5dd3ed70f34a1844c362dd8e9d7f61bb17c38c346cec981e4d78c1c79d7b6d5f`.
That module already contains adopted and foreign WIP; it is not the canonical
on-disk module. Both A and W initially returned BOOL 1 at reference 12,
visible topic 0 and Back count 0. A rejected context 200 then returned BOOL 1,
error 13, session reference 2040 and Back count 1. The old visible topic and
raw pointer survived (A: 202940; W: 202956). Owner Quit returned 1.
No known canonical HC30-header failure is being relabeled as this new bug.

## Change

The primary topic commit now prepares the actual candidate through the
existing bounded decoder, font/bitmap materialization, allocation and layout
builder before publishing session topic, mode, owner or history. The builder
already retains the old typed view until its final successful publication.
The preparation helper now accepts the candidate index directly, rather than
requiring the session cursor to be changed first. Newly allocated caption and
history storage remain local until candidate success and are freed on refusal.
Existing captions, runs, fonts, scroll and view roots survive failure.

Only after success does the shared primary helper append the source topic
to history. Presentation recognizes the already prepared view, avoiding a
second fallible decode/allocation after commit. Back peeks until its candidate
succeeds, then consumes the old entry; command zero suppresses recording the
return trip. The window selector resets at successful topic commit rather
than before a potentially failed request. Context, Contents, exact Key,
Finder's no-keyword fallback and UI Contents use that shared commit.

There is no state-snapshot/rollback framework, substituted decoder, hidden
error, or callback-frame restoration. This synchronous preparation runs no
guest callback. Invocation tokens, generations, suspension, in-flight
retirement and registered-routine ownership are unchanged. Popup detach and
cross-file document transactions retain their existing separate paths; this
fix qualifies ordinary primary topic replacement with no live popup, not a
new malformed-popup/cross-document transaction guarantee. Valid popup close
and exact primary-view/resource restoration are exercised as neighbors.

## Validation

Node 24.22.1, current shared-source RAM candidates, normal and compat:

- New discovered e2e `test-winhelp-failed-command-state.js`: public guest A/W,
  three authored HC30 topics, ordinary supported phrase/literal data and a
  lazily rejected replacement (bad phrase index, truncated code, inconsistent
  expanded length). Before failure it earns a nonzero scroll and populated
  Back history. Context, Contents, Finder fallback and public SendMessage UI
  Contents return failure/error13/BAD_DATA while retaining exact raw bytes,
  positioned runs, pointers, font handles/metrics, session cursor/index/mode,
  keyword/contents state, document/path identity, owner, scroll and history.
  Exact allocated footprint (heap cursor minus all free blocks) is unchanged
  after each failed candidate. Public Back reaches the original valid topic,
  the next valid command succeeds, foreign Quit fails, and owner Quit releases
  the document, views, fonts, bitmaps, history and owner. Separate exact Key
  A/W cases use a real supported z24 keyword tree and guest A/W strings.
  Initial invalid candidate returns FALSE without claiming owner/view state.
  Every generated guest call checks actual stdcall ESP, seeded registers and
  stack canary. Valid popup-close neighbors restore the exact primary view.
- Existing HC30 suite: eight public A/W geometry/format/ABI cases, genuine
  phrase/high-index/odd-space/literal/two-topic/header-straddle/navigation,
  seven HC31/MVB/phrase neighbors, 22 malformed controls pass in both modes.
- Original WinRisk ZIP/HLP fetched only in RAM, size/ZIP SHA and extracted HLP
  SHA checked against existing pins. Public A/W in both candidates retain
  both exact 1261/1188-byte bodies, titles and format payloads; original link,
  Back, VFS ownership, ABI, failed-command retention and Quit checks pass.
  No game executable or source/module copy was persisted.
- Three independent RAM faults caught at exact intended assertions:
  accepting before candidate preparation (BOOL), writing history before
  candidate success (retained state), and omitting candidate raw cleanup
  (live heap footprint). Setup/compilation failures are not counted.
- Existing callback ownership: 25 cases and 17 mutation negatives pass;
  native-path resolver passes. Complete current-candidate suspension matrix
  passes in both modes: eager/lazy A/W, nested A/W, unrelated pending read,
  termination before/after provider fill, interrupted Sleep, sibling/child
  token mismatch, thread retirement, process replacement and same-instance
  replacement, including a terminated predecessor. No stale endpoint reused.
- Fragment balance, logical i32.and, no-Python, scratch-dependency, syntax,
  e2e discovery and scoped whitespace checks pass. No tracked scratch input.

Tested RAM module SHA-256s (include foreign WIP; not canonical artifacts):
normal `cb258b8396d56d204ee4c80007534c2fe37e236f4356c9d8821bc17fd810d519`;
compat `bdf286d375c850573de329e471198fbc64dab186fb5f2186452aecb92f6a0119`.
The adopted parser source remains unchanged by 10480 at SHA-256
`6ed88cc71013729d598d5949fde8bfc706d8e64fe5952362baba0b085b0f9241`.

## Publication and evidence limits

Base `aec78a900e4a098c8d1aff74d17742e124d7c2e9`. The known 1.5 GB disk floor
is breached; the task explicitly prohibits a capacity poll, allocation,
cleanup or waiver execution. No full build, commit, pull or push was done.
Required normal Node24 `WINE_SKIP_COMBINED_WAT=1 flock /tmp/wine-build.lock
bash tools/build.sh` and strict-SSH publication remain unrun pending safe
headroom. All seven owned paths remain uncommitted WIP, with exact scoped
Git/new-file patches and relevant dependency identities retained in-session.

Conditional `scratch/runs/winhelp-failed-command-state-10480-20261220/` and
`result.json` were not allocated below the floor; absence is reported rather
than fabricating run evidence. Missing CHIPEDIT6855/FatalExit6858/SC6871 and
ClipTiming6876 requests remain pending; no repeat request or substitute
fixture. The previously incomplete full parser and separate missing-CNT
lazy-document suite are not newly claimed as passing. No full game/browser
or native Windows parity qualification. Box ID/state/expiry/stop receipt null.

Telegram completion API accepted message **6880**; owner read status unknown.
