# SimCity ordinary Save Changes decision and Quit

Evidence: `scratch/runs/P1-simcity-save-changes-quit-20270101T0055/`.
This task concerns original SimCity's Windows API behavior inside the emulator.
The preceding `P1-simcity-confirmation-settlement-20270101T0033` original is
permanently closed FAIL: construction and the first Yes were proved, followed
by the actual second “Save changes before exiting?” MessageBox, type0x23.
Its caller incorrectly expected immediate Exit after the first Yes.

The new ignored caller keeps both dialogs frozen. File Exit and the first Yes
each receive five bounded frozen steps, followed by a current capture review.
Before the second decision it requires the exact prompt text, the live modal
identity and focus, and actual Yes/No/Cancel children. The ordinary No click
must fall inside the enabled current No button. It discards this unsaved test
city; it does not demonstrate Save/reload. Only that decision may resume the
CLI. A matching native process exit receipt and actual CLI absence are required
before the separate queue finish. Queued acknowledgments alone prove neither
input consumption nor Exit. Failed or unknown scopes are never resumed.

Fifty-five same-author Node24 controls pass using the maintained session
serializer and durable file queue with authored streams and no guest runs.
They cover frozen ordering, current modal/button/text/focus checks, wrong
coordinates, stale state, premature finish, forbidden operations, mutation
isolation, EOF and exact wire archives, plus negative native exit identities.
The430 preparation pins verify current compiler/canonical files,43 nonmusic
original assets, maintained helpers and shipped `da57c0bd`/`05e4f1fb` modules
against the published `c7d51d7e4` build evidence. Delphi2009 qualification is
explicitly SKIP. No tracked emulator/runtime code changes are required.

ROOT separately granted one fresh local registered CLI original at00:56:46,
using a nonblocking emulator slot and `native-supervise`. It loaded the same
shipped module and original assets. Personally inspected captures prove an
Easy city with $20,000, Coal selection:$3000 and visible construction reducing
funds to $17,000 at690, then Nuclear selection:$5000 and both visible plants
with funds $12,000 at900. The first map click activates the map without a charge.

Ordinary File Exit at930 reaches the first confirmation at frozen935. The
reviewed Yes `(356,337)` is consumed at935, and five frozen steps reach940.
`12-save-changes.png` personally shows the second prompt with Yes/No/Cancel;
the actual log confirms type0x23. The current modal is `0x10053`, generation83,
and the live No button is `0x10056`, generation86, control ID7. Ordinary No
`(397,337)` is admitted and consumed at940. The guest then logs `[Exit] code=0`
and finishes at941 batches, well below the unchanged200,000 cap.

The maintained native exit receipt matches the new invocation token, CLI PID,
start token and boot ID. Actual CLI absence is observed before the separate
finish at01:00:26. Both the operator and outer native wrapper actually join0;
the native owner and CLI exit0/null without cancellation or termination. All240
durable exchanges match the actual stdout response values. Both pipes reach
EOF, finish gzip and fsync, with full decompression/SHA readback verified.
All430 pins remain exact. Six exposed process IDs are absent, the task temporary
directory is gone and slot1 is free. Complete unexposed reader PID discovery
is not claimed. Sampled RAM stays above3.45GB and disk above8.28GB.

This proves construction and ordinary two-dialog discard/Exit with actual
finish on the shipped module. Save/reload, power connections/growth, sound and
performance are outside the demonstrated result. The preceding failed scope
remains failed and closed. No state patch, forceExit, fake acknowledgment,
batch-cap change, API/browser/remote/native qualification campaign, download
or box was used. Box ID/state/expiry/stop receipt are all null.
