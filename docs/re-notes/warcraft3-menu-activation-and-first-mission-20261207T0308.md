# Warcraft III menu activation and profile boundary, 7 December 2026

Evidence: `scratch/runs/warcraft3-menu-activation-and-first-mission-20261207T0308/`.
The original main menu **does activate Single Player** with sufficient time.
I personally viewed its complete profile panel at batch 902. The first demo
mission remains **unreached**: this task's controller sent raw A key edges
instead of a printable character, and the original displayed “Please give your
profile a name.” This is a demonstrated caller limitation, not an isolated
unsupported emulator contract. No production fix is justified by this run.

Original-game inspection and ordinary guest input here are Windows 98 emulator
compatibility/performance engineering only. No game patch, forced call, Wine,
Python, worker, WARP, profile, benchmark box or deployment was used. Historical
0200's absent-get_reg failure, 0236's bounded menu observation, earlier failed
scopes, foreign WIP and automatic-review rejected actions and parts are unchanged.

## Admission and actual fixture

The sole original uses the exact retained 0236 module
`ae53031bfa42c3c98c7ad392ad1204c80c9a5ca4054dbe08586816f90fcc6f0c`.
Compiler provenance passes before and after execution with 153 inputs. All
twelve registered media pins are unchanged, including authenticated `war3.mpq`
SHA-256 `9e19d7ffb65054e4bdd3add7e26d70e16f063cdc20fa5b57639f3b9b7a196f9c`.
`original/command.json` is the full argv: absolute Node 24.18.1, registered
`warcraft3_demo`, `-opengl -window`, cooperative threads, software GL/GPS,
seed 12189, frozen stdin/snapshot control, one-million-block batches and service
clock defaults. Bounds are 2,200 advances and 45 minutes under the native
supervisor; CLI max-seconds is 2,600. Input/DispatchMessage/DefWindowProc traces
and stack headers add diagnostics to the 0236 route. No timing is qualified.

Before original launch, a freshly generated actual synthetic PE validates the
exact serialized sample, real `get_eax`/`get_esp` and other required exports,
`gl_gps_stat(4)` presents versus `(0)` draws, six completed advances, balanced
mouse/key edges, physical-up state, queued/step reply shapes, the actual PNG
reply's path/batch/frozen/bytes/signature/dimensions, and ordinary quit. I read
the replies and personally viewed its 640x480 uniform teal PNG before opening
the launch gate. Both EOFs and finished/fsynced valid gzip precede original.
This fixture tested raw key delivery and reply shapes; it **did not test that
a printable profile name was produced**. That omission matters to the outcome.

## Personally reviewed route and delivery evidence

- Batch 580: readable original main menu; five GL presents.
- Single Player at (548,113): down at 580, held for 120 completed advances,
  up at 700, then two advances. Down is consumed and enters DispatchMessage
  at 682 while still held; up is consumed and enters DispatchMessage at 700.
- Another 200 neutral advances: batch 902 shows the fully rendered Single
  Player Profiles panel, New Profile edit, Create, profile list and Select.
- Grounded edit click (88,174), raw A down/up, and Create (204,174), each
  held three advances with two after release; another 100 neutral advances.
- Select (204,316), a control reviewed in the earlier panel, followed by 100
  neutral advances. Batch 1122 shows the original validation modal requesting
  a profile name. Its enabled state after Create had not been independently
  captured; this click does not establish profile selection.

This totals 1,122 original advances, five choices and three original PNGs,
within the eight-choice/four-PNG caps. There are 542 advances after the first
mouse-down and 422 after release, instead of 0236's twenty remaining advances.
No unreviewed campaign control, mission order or further original launch was
used. The run ends normally at this demonstrated caller boundary.

`input-analysis.json` retains the completed input trace and API neighborhoods.
Down DispatchMessage call 582516 is followed by call 582693 from the outer
pump at the same ESP `0x074ffd54`, return `0x0041c3a9`; up call 608505 is
followed by 609399 with that same outer-pump frame, after a nested
DefWindowProc call. Original executable inspection connects that return site
to the next pump iteration. This supports completed guest callback consumption,
rather than relying on enqueue ACKs or the immediate API-exit log alone.
It is a control-flow inference, without immutable callback pairing tokens.
The disassembly file's initial two lines start mid-instruction; only its
aligned call/return/loop section from `0x0041c395` is used.

The profile A down was queued at 907 and dispatched at 912; up was queued
at 910 and dispatched at 913. No character action was sent. The CLI's existing
parser makes `keydown:65` a raw key event; only `keytext:65:97` attaches
`charCode`, or `keypress:97` separately calls `handleKeyPress`. The current
TranslateMessage implementation expects browser-provided printable WM_CHAR,
with a separate backspace case. Raw printable key edges therefore do not
constitute a text-entry request in this harness. No speculative TranslateMessage
repair, guest write or profile fabrication was made.

After the original closed, `fixture-v2-offline/text-contract.cjs` executes the
actual production parser and injection bodies against an offline synthetic
callback sink: raw down, raw up, keytext, keypress and two malformed keytext
negatives pass. It confirms the caller distinction, not real guest text entry.
No corrected character action was sent to the original. A future original must
first validate actual text production on a new synthetic guest, not reuse the
raw-key fixture as text acceptance.

## Closure and concrete recovery

Fixture and original quit normally with exit 0, both EOFs and finished/fsynced
valid gzip. The detached driver, native supervisor and outer launcher are
awaited exit 0; the board watcher closes afterward. All recorded PIDs are
absent, and their owned slot descriptors are released. Actual admission is one
weighted slot (slot 1), with a finite 900-second queue and no preemption.
Minimum monitored home free space is 4,290,793,472 bytes. All input is up.
No snapshot was requested. CPU, FPS and box ID/state/expiry/stop receipt are null.

Recovery starts from `identity.json`'s Git commit plus
`source-diff.patch.gz`, `loaded-tracked-diff.patch.gz`,
`loaded-new-files.patch.gz` and the owned note patch. Retain the exact module,
WATX facts, generated fixture, driver/prepare/audit scripts and commands.
Restore the twelve media and other observed non-Git inputs from their recorded
paths/sources, verifying hashes in `media.json` and the read journal; do not
copy a source tree or media bundle. Source prepin/actual-read and actual-read/
postflight drift are both zero. Some test helpers and non-source dependencies
were observed rather than prepinned; the full list and audit's synchronous-read
coverage limit remain explicit in `postflight.json`.

Run the retained `postflight.cjs` offline to recheck original receipts, module
provenance, media, command balance and closed gzip. Read the log with
`gzip -cd original/output.log.gz`; never contact these closed endpoints.
The per-app preparation entry records the profile-name caller boundary and
null metrics. No maintained code changed, so no build or production-fix test
claim is made. Only this uniquely named note is published. `result.json` is
written last after closure, recovery artifacts and publication facts.
