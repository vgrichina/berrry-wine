# Disciples II: completed-render observation remains unqualified — 2026-12-25

**Stopped at the pre-guest qualification gate. No measured guest ran.** The
registered FRAME address counts renderer entries, and the proposed Flip verifier
counts API returns before the HRESULT check. Neither is, by itself, a qualified
successful completed-normal-frame counter. The alternate no-Flip path and error
returns prevent promoting the old entry/presentation counts to completed frames.
The actual game cap across normal gameplay and other screens remains unproved.

Evidence: `scratch/runs/P1-disciples2-busy-cadence-20261225/`. This was read-only
inspection of the original game's code and retained state for Windows 98 emulator
compatibility. No real-user input was captured. There were **zero new originals,
zero native fixtures, zero endpoint commands and zero save staging operations**.
The conditional onward-gameplay grant was not activated.

The [earned victory and +25 XP](disciples2-earned-battle-finish-20261225.md)
and [subsequent onward movement, new ordinary Save, audio/input, ordinary Quit,
independent census and actual client.finish with normal whole joins](disciples2-retirement-onward-20261225.md)
remain functional successes from their named prior runs. This task adds no new
gameplay, sound, Save/Quit, finish, busy-speed or perf-suite acceptance.

## Original bytes and conditional renderer paths

The inspected `discipl2.exe` is **4192256 bytes**, SHA-256
`adba242a0a3563651baffa6ec7d9a6c0978b7ae844a1cccedb2a1f4e8eb7b1f8`, matching
the retained installation/authentication chain. No game bytes were changed.
`qualify-static.cjs` checks **24 exact instruction-byte anchors** and records
**16 conditional path deductions** covering both dirty-list flags, both output
branches and both HRESULT signs. These are static deductions, not executed native
fixtures or claims that a particular error occurred during gameplay.

The pointer at original VA `0x6c1af8` is indeed `0x647da0`, offset `0x24` from
the renderer vtable base `0x6c1ad4`.

| Original location | What the original code establishes | Limit for completed-frame counting |
| --- | --- | --- |
| `0x647da0` | Function entry, before either conditional dirty-list flush | Counts an attempt before its work or API result |
| `0x647da9` / `0x647dbf` | Flags at `this+0x9c` and `this+0x120` gate the two flush calls | Entry alone does not establish which work occurred |
| `0x647dde` / `0x647de4` | Flag at `this+0x164` selects Flip or branches to `0x647e1e` | No-Flip is a real alternate Blt path, not necessarily a missing frame |
| `0x647def` | Calls surface vtable slot `0x2c`, with null target and flags **1** | A Flip request precedes the result check |
| `0x647df2` | Compares the returned HRESULT with zero | Both successful and negative Flip results reach the verifier |
| `0x647df4` | Nonnegative Flip results branch to `0x647e84` | A negative result instead calls the error reporter and returns at `0x647e1d` if the reporter returns |
| `0x647e65` / `0x647e68` | Calls surface Blt, flags `0x01000000`, then compares HRESULT | This complete branch bypasses `0x647df2` |
| `0x647e6a` / `0x647e7f` | Nonnegative Blt branches to the common tail; negative Blt calls the reporter | A returned Blt error also falls through to that tail |
| `0x647e84` / `0x647e8f` | Clears `this+0x178` and returns | The common tail therefore does not independently prove successful output |

Moving the one unconditional marker to the common tail would still count a
returned Blt error. Moving it to the Flip return would omit the Blt branch and
count negative Flip results. Neither substitution was made. Error reporting may
also throw; no return from that reporting function is assumed unconditionally.

The October stack addresses are useful leads, not a complete control-flow proof.
`0x401297`, `0x504700` and `0x4014cc` are return sites in the current original;
their immediately preceding calls target `0x4012c9`, `0x51a79b` and `0x545085`.
At `0x54764c` an indirect callback is invoked; `0x54764e` converts its return
byte, and `0x547653` loops back to `0x547614` to process more callbacks. The
container can also be empty. This does **not** prove repeated calls of the
renderer itself: the dynamic callback identities, registration and scene-specific
cardinality remain unqualified. A historical stack sample does not settle them.

No proof was obtained that all ordinary gameplay iterations complete exactly one
renderer transaction, which callbacks can return early, or which renderer mode
is selected in menus, loading, paused screens and busy map/encounter work. No
scene classification was inferred from historical counter rates. The pruned
October run directory was unavailable here; its documented rate remains historical
and explicitly lacked verifier confirmation.

## Observation cost and conditional display pacing

The current published source is `ddd5c2f99899b7d4e495285d786936efc366fffd`.
All 16 examined maintained source paths are byte-equivalent to `ef6471b5f`.
Published Git objects, rather than the shared tree's foreign WIP, supply the
retained source excerpts and observation conclusions.

The registry still names `verifier: 0x647df2`. In `host.js:configurePerf`, plain
`?perf` **sets the effective verifier to zero** unless `perfVerify` and an enabled
HUD are both present. The prior sealed menu scalar independently records FRAME
at `0x647da0`, verifier **0**, and `presentCap: 0`. Registry configuration and
effective runtime configuration are different here.

The primary marker uses decoder handler **476** and does not arm global debug
hit counting. It does create a block boundary, poison whole-block fold matching
at that block and exclude that address from micro-op programs. The counter
increments **before** the marked block's original instructions. The HUD polls
asynchronously every 500 ms, summing main and guest-thread instance counters.
These are entry-counter mechanics, not a success or scene predicate.

The separate verifier calls `set_count`. Current `dbg_recompute` places a
nonzero `hit_count_n` in both the chain and tier guards. Thus the December 18
finding still applies: verifier/count instrumentation changes execution for the
whole session. **No `perf-verify` or `--count` rate can qualify normal-play speed.**
No such instrumented interval ran here. No replacement completion observer or
its overhead was implemented or qualified. The existing primary mechanism's
local effects were identified, not measured as a new overhead number.

On the Flip branch the original requests flags 1, without NOVSYNC or an interval
override. The default emulator enables Flip vsync, queues a flip and gates a
later operation while it is pending. The nominal display model is **60 Hz**;
the browser uses compositor callbacks and divides high-refresh callbacks toward
that target, with a timer backstop. This establishes conditional **display
pacing**, not a universal exact 60-completed-game-frames/s cap. In particular,
the renderer's Blt branch bypasses Flip, the browser's clock differs from the
CLI's synthetic boundary model, and scene/callback cardinality is unresolved.
The actual game cap is therefore **UNKNOWN**, not 60 asserted from the display
constant. No clocks or caps were changed.

## Sealed functional baseline and authentic onward save

The read-only prerequisite audit reopened and rehashed **all 1809** artifacts in
the sealed retirement-onward manifest. It also checked its nine recorded native
exit-0/no-signal/no-leak receipts and found all **72** recorded runtime PIDs and
both predecessor worker/launcher PIDs absent. The actual saved final scalar still
has explicit `retainedLink: null`; the maintained strict state and independent
empty-capability census assertions accept the saved values. Prior actual finish
and queue-quit acknowledgement remain recorded; no closed endpoint was contacted.

All **45** frozen caller files match their seals. Current helper/client/browser
hashes match the sealed complete-protocol proof. The **43 self-contained units,
38 complete client/handler/queue-finish controls and 16 producer/final-handler
controls** are reused by actual source equivalence and authenticated retained
results, **not rerun or attributed to a newly adapted caller**. No live/frozen
caller was edited. The two-phase readiness invalidation, top-level/nested
normalization, strict null/undefined distinction and saved-before-assertions final
handler remain the published qualified baseline. The failed predecessor caller
was not adopted.

The exact authorized onward Save was reopened:

- Existing file: `scratch/runs/P1-disciples2-retirement-onward-20261225/post-battle-save.sg`.
- **207269 bytes**, SHA-256 `5372aed8be72d172d52ff086a0dd5cde01f16ad2970fd1642246cc928f45287a`.
- Its sealed export receipt says original guest `c:\savegame\a.sg`, ordinary
  onward Save, export only. Both receipt and bytes match the sealed manifest.
- The prior visible state was day 2, Move **12/20**. This task did not load it,
  copy it into a new guest or reconstruct any state.

All **130** retained media/support authentication rows, totaling **174967456
bytes**, also rehashed successfully. This includes the original payload and
support metadata; it is not a claim of 130 game payload files or a new publisher
authentication receipt. Existing installation/recovery provenance is preserved.

## Admission, failures and closeout

ROOT's sole-worker conditional activation, current worker/launcher start identities,
guardian `3167903/start200294131` and whole deadline **07:08:13.701Z** were checked.
The guardian's assigned expiry is **08:35:02.209Z**; it and ops watchdog 94040 were
left untouched. Admission observations had **6308696064 bytes** free disk and
**4776460288 bytes** available RAM, above the unchanged 6 GB / 2.5 GB floors.
Priority eligibility was the current published Disciples row plus ROOT's explicit
activation. Semantics, rather than resources or prior closure, denied guest
admission. No runtime resource minimum is claimed for a runtime that never began.

The first local static-check script failed to parse because it redeclared the
CommonJS `exports` binding. That failed log is retained. Renaming the local
source variable fixed the scratch-only script; the final run passes its 24 byte
checks and records 16 static cases and 13 published-source excerpts. There was
no guest, fixture, endpoint or maintained-code change in either attempt.

Only this report and its game-note link are published. No new FULL build is
claimed or required for these documentation changes. The previous locked FULL
remains evidence for its own published helper/test change. All 17 foreign tracked
WIP files are pinned before/after and preserved, with exact binary diffs. The
owned board watcher is joined at closeout; no gameplay/native supervisor, FIFO,
browser or queue was created. No Boat box was created: **ID, state, expiry and
stop receipt are all null**. Profiling, perf-suite entry, CPU/A-B numbers, WARP,
capture-cost work, optimization and deployment are **UNRUN**.

The remaining prerequisite is a qualified successful completion observation that
accounts for both output branches, early/error returns and actual scene/callback
incidence, together with the actual game cap and observation overhead. Until that
proof exists, the normal busy-cadence interval and conditional onward original
remain unrun. `RECOVERY.md`, source pins, inspection scripts, seals and the
artifact manifest retain this result without another game or media copy;
`result.json` is written last.
