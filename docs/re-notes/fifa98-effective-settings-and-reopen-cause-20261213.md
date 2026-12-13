# FIFA98 accepted settings apply and natural reopen (2026-12-13, 5124)

Indicators reaches a real settings-apply destination, then the original game's
accepted-OK initialization resets that destination before callback return. One
natural reopen displays Off/Off. No emulator defect is established, so no
production emulator change, speculative instruction repair, or postfix original
was made. This is Windows 98 emulator UI/input/x86 compatibility investigation;
read-only game tracing/disassembly was used only to establish that boundary.

## Executed boundary

The scoped observer was armed before either toggle, on actor TID 1 / endpoint 1
(window creator 2 was not the actor). It followed executed Options, Apply,
initialization, copy and rebuild paths. True returns included matching ESP.

| Actual execution | Observed result |
| --- | --- |
| Indicators toggle calls `43a8e0`, returns `44e40e` | Source byte `5a8af7` becomes 0; actual apply destination DWORD `52bd2c` changes 0→1. |
| Optional Numbers toggle, apply return `44e43c` | Row byte `5a8af9` becomes 0; Indicators destination remains 1. |
| One footer OK, tag `6f6b2020`, branch `44d7a8` → `44d578` | True return `44d7b9` retains rows 0/0 and destination 1. |
| `44d7c2` → `43a2c0` → `43a3c8` | Original initialization restores rows 1/1; true returns `43a2e1`, `44d7c7` match ESP. Destination is still 1. |
| Apply `43a8e0`, true return `43a48f` | Reset row 3 is read and destination changes 1→0. Options callback returns at `43c8c2` with matching ESP and destination 0. |
| One natural reopen, copy `43ac44`, true return `44d41d` | The executed source-to-saved copy (`5a8ad4` → `5a8a6c`) leaves the two observed saved-row fields `5a8a8f/5a8a91` at 1/1. |
| Rebuild `44d894` → row setter `445564` | Actual row 3/5 calls return to `44dc5f/44dc89`, each with value EBX=1; reviewed current capture shows Off/Off. |

Only six path-derived scalars were observed: page, two row bytes, their two
saved-copy counterparts, and the apply DWORD. No whole settings buffer, private
controller/device arrays, broad heap/API observer, guest writes or game override
was used. The output address is established by the executed apply load/branch/store,
not its name or a zero value. A subsequent match-renderer read was not observed.
The independent applied destination for Numbers remains unidentified. Neither
selected-player control nor real Windows behavior is qualified; comparison needs
the owner's real Windows VM, never Wine.

## Exported helper and live result

The actual exported `main → route → stages → kickoff → visible-ui → options-apply`
chain was tested before the original, including actual kickoff. Eight finite
Options cases cover 8/20-second delayed reopen, transitions/Unknown, cursor delay,
nonfatal no-effect, optional Numbers failure, failed persistence, and balanced
release on cancellation. All seven real command gates reject closed, failed and
expired scopes without writes. Current target/renderer identity, immutable review
captures, actor 1 rather than creator 2, finite nonfatal diagnostics, and
`defaultViewport:null` on every connection were checked. Retained actual images
were reviewed and used as row-classifier references. Transition screens remain
pending until the fixed deadline; recognized new screens receive settlement time.
No arbitrary capture-age/full-page-equality or diagnostic callback gate is used.

One original used balanced 650ms current-target navigation, 350ms pause and the
natural introduction. It visibly reached On/On, accepted exactly one footer OK,
then reopened exactly once as Off/Off. Failed persistence was recorded without
aborting the healthy cause investigation or retoggling. The scope stayed live for
narrow diagnosis after reopen and then received ordinary Stop. No Resume or opposed
movement was attempted because persistence did not work.

Preparation history is retained: one foreground helper-check process received
SIGTERM (sender unknown), before any original launch; two authored delayed-reopen
checks exposed a settlement review-gate error, corrected before final green checks.
These are not live game failures. The previous 5112 four-second Pause timeout and
simulation-only repair remain historical evidence, not this run's result.

## Pins, closure and evidence

Evidence: `scratch/runs/fifa98-effective-settings-and-reopen-cause-20261213T5124/`.
Key records are `effective-boundary.json`, `diagnosis.json`,
`original/options-persistence.json`, `closure-audit.json`, `postflight-pins.json`,
`options-checks.json`, `entry-apply-entry-checks.json`, and `all-command-gates.json`.
Named actual screenshots retain before, On/On, accepted Pause and reopened Off/Off.

The original used published commit `8274e78b82b47e05bfde3ef4698aa8ad21c38ab2`,
canonical module SHA-256
`a42678477882caa1e1ec95c4a0380e968f44ee95988ac418f70192d1c713e3e6`,
160 source inputs, nine compiler inputs and all 231 media pins. Node 24 preflight,
postflight and LoadPE caller gate passed. Normal worker 512MiB, expanded cache,
audio, clock, CPU/backend, SwiftShader and private VFS were unchanged. This is a
documentation publication; no production fix/build/exact-reversion was warranted.

The single input deadline was 13:58:57.689Z–14:10:57.689Z with a separate 30-second
Stop reserve, never extended. Normal native closure completed at 14:06:40.204Z:
native/outer/Chrome exit 0, signals null, no leak; recorded native PIDs absent,
server closed, temporary profile removed, keys up, queue empty, capture/mask zero,
pointer lock false and Stop memory released. Runtime ACK reports ok; individual
render/audio ACK, separate native EOF and independent forced-retirement verification
remain null; raw `guestRuntimeForced` is `{}`, not a proved false value.
Observer callback counts are not instruction totals; no missing-site absence claim
is made. Final actor-only observations have zero errors/drops/pending returns.

No box was created: box ID/state/expiry/create/delete/stop receipt are all null.
All frozen actions and foreign WIP were preserved. No public deployment or Windows
reference run occurred.
