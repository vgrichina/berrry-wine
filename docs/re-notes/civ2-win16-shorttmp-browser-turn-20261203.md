# Original Civ II short-temp browser route: end-turn prompt not reached

Run `20261203-civ2-win16-shorttmp-browser-turn`, 2026-12-03 UTC.
**The single local Chrome launch succeeds with a short disk-backed temporary
directory. The original tutorial reaches Washington, Barracks selection and
city exit, but the inspected map captures never show the end-turn prompt.
No Enter was sent; character delivery, release and turn advancement remain
UNKNOWN.** This is a bounded gameplay-route blocker, with no established
emulator defect or source change.

This is guest Windows input compatibility work, not real-user input capture.
The earlier [browser attempt](civ2-win16-browser-enter-turn-progress-20261203.md)
failed before opening a page because its TMPDIR exceeded Chrome's singleton
socket length. This separately authorized attempt corrects that harness
configuration from its first and only launch; no rejected action was retried.

## Observed route and stopping boundary

The maintained `tools/web-input-probe.js` launches the genuine `civ2_win16`
application through the current page's visible launch controls. Its ordinary
input continuation uses trusted browser canvas clicks with logged live canvas
geometry. Each next choice follows personal inspection of the current screen:
English, heralds off, skip intro with ordinary Escape down/up, Load Game,
`TUTORIAL.SAV`, Chieftain/Abe Lincoln confirmation, tutorial advice, Orders →
Build New City, default Washington name, founding confirmation, first-city
advice, Change → Barracks → OK, then city Exit. No private handlers, guest
commands, forced calls, game patches or alternate end-turn keys were used.

Selected captures (all retained captures were personally inspected):

- `05-difficulty.png`: Chieftain, Emperor Abe Lincoln of the Americans,
  4000 B.C.
- `13-barracks.png`: Washington, 4000 B.C., population 10,000, treasury
  50 gold, Production 3, Barracks selected. This proves selection, not
  completion or accumulated production after a turn.
- `14-before-enter.png`: city closed; map and Status show Viewing Pieces
  (Grassland), 4000 B.C., 50 gold. No end-turn instruction is visible.
- `15-earned-prompt.png`, `16-prompt-check.png`, and
  `17-final-prompt-bound.png`: later sparse observations still show that
  date/treasury/status and no visible `End of Turn (Press ENTER)` instruction.
  The `earned-prompt` filename names the intended landmark; it does not prove
  that the prompt appeared.

City exit is acknowledged in command 11 at 04:24:36.415Z; the final five-second
wait and capture finish in command 14 at 04:25:31.412Z. These are execution
timestamps and bounds, not performance measurements. The final image was
inspected, then command 15 requests normal browser closure. No additional
gameplay action follows the missing-prompt determination. Sparse screenshots
do not establish continuous prompt absence between samples, internal game
state, a causal API failure, or a render/input defect. No downstream guest
recorder was armed and no known table was redisassembled.

The sole recorded keyboard pair is trusted Escape down/up targeting `screen`
during intro skip. There is no Enter down/up, receiving WM_CHAR, P+39 handoff,
release-store or turn-consequence evidence. The
[browser-versus-CLI contract](win16-return-character-translation-contract-20261203.md)
remains controlling: browser input owns the character producer; raw CLI keydown
differs, and USER113's no-op alone proves no bug. No translator fallback or
speculative emulator change is justified by this route.

## Build, module, media and environment

Preflight HEAD is `67b253f717e33458a71d668470d3db55b7c3db7f`.
`source-before.json` plus `source.diff.gz` preserve the selected source pins
and relevant dirty Git patch. Those pins match postflight. Additional browser
runtime files have postflight-only pins and a binary diff against that HEAD;
this is not an exclusive source lease or a preflight attestation for every
JavaScript dependency. Existing untracked browser-key test WIP was executed
without modification; its exact patch and dependency pins are retained.

A later sealing check detects a shared `host.js` edit **after** the successful
04:26:29 postflight and after this route closed at 04:25:40. The board records
another worker acquiring clock-only host hunks at 04:27:48. The first seal
stops before writing `result.json`; `post-publication-drift.json` and its
binary diff preserve that later state. This does not relabel the tested
source or justify repeating the game. Final evidence distinguishes the
matching runtime/postflight pins from the subsequently edited shared tree.

The ordinary full `flock /tmp/wine-build.lock bash tools/build.sh` passes.
Focused browser reentrant key ownership, 52 selector-value checks, maintained
control framing/deadlines/cleanup (including 18 elapsed precedence cases),
and browser HTTP whole-file/range checks pass. The build lock is released
before the game route. No production source or maintained test was edited.

Canonical `build/wine-assembly.wasm` is 2,624,624 bytes, SHA-256
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
The final resource readout records a network transfer of that canonical path
with the matching encoded body size; pre/post module hashes match. No override
or module copy is used. This is path/size plus stable local-file attribution,
not an independently hashed browser response body.

Original `cd/CIV2/CIV2.EXE` is 1,741,824 bytes, SHA-256
`c5fce7d293d7825e6f9c5a96ee9c5bb4c7f5428646af037f15cdbdc56268e54f`.
The existing browser manifest, its files, executable and optional codec are
pinned in place in `media-before.json`; all match postflight. No dependency,
source or media download, media copy, Wine reference, WARP or timing/FPS run
occurred.

Environment: installed Node 24.18.1, Puppeteer 25.7.0, installed
`/usr/bin/google-chrome` 151.0.7922.108 stable; real local **headless Chrome**,
1000×800 viewport, cooperative guest, live canvas 660×610, default software
presentation. No broad PeekMessage/Win16/EIP trace flags were enabled; the
shipping sparse runtime diagnostics remain in the console log. Local 404s
for optional shell/auth/bundle paths are preserved, not treated as a startup
failure: the game visibly loads and the tutorial/city route renders.

## Bounds and cleanup

First launch uses task-owned `mkdtemp('/tmp/c2t-')`, actual
`/tmp/c2t-UPLmnv`, with `--disable-dev-shm-usage`; no `/dev/shm` scratch.
The maintained probe has 60-second application launch, 30-second launcher and
protocol bounds, and a 420-second continuation deadline. Each submitted
continuation has an independent 45-second acknowledgement bound. Native
supervision separately enforces a 540-second runtime, 565-second cleanup
deadline, five-second TERM grace, and 250-ms 6,000,000,000-byte disk guard.

The route ends normally: browser page closes, native exit 0, no signal,
`leaked=false`, no deadline escalation. All 25 tracked native descendants and
the launch supervisor PID are absent. The static server was in the closed
probe process; no stale endpoint was contacted. Weighted slot 1 is released
and its postflight free-lock probe passes. Chrome removes its profile; the
remaining empty task temporary directory is removed with `rmdir` and verified
absent. No regular temporary artifact needed deletion.

Sampled native disk minimum is 6,167,134,208 bytes, above the 6 GB floor.
Evidence is about 4 MB, below the 80 MB cap, with 17 sparse route/landmark
captures and no frame series, module/media copies or source-tree snapshot.
The temporary profile's peak size was not independently sampled. Exact
commands, captures, source/media pins, patches, build/focused logs, native
receipt, postflight verification and publication evidence are retained in the
run. `result.json` is written last. No remote box was created: box ID, state,
expiry, creation/deletion times and stop receipt are all null. No workers,
public deployment or automatic-review rejection occurred. Ownership and all
owned processes, temporary storage and locks are released at task close.
