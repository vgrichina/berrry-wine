# CLI EIP tracing across a late snapshot restore

Run `trace-restore-arming-and-return-fire-collision-20261207T0948` fixes the
diagnostic arming defect identified by RF0932. A requested trace window is
applied once at the first resumed execution loop, after strict snapshot restore
comparison. Future windows wait, expired windows stay off, and ordinary exact
start/end transitions and late module resolution retain their existing paths.
No option adds no arming call. This is a diagnostic fix; a gameplay defect
requires independent evidence.

The focused source regression covers late/equal/future/expired/no-option and
unresolved requests, plus once-only arming and propagation arguments. The
maintained EIP observer and input source tests cover unchanged callback and
input behavior. Native qualification uses the exact RF0560 module and immutable
historical runtime with only this retained arming hunk and a read-only observer.
It saves an authored native fixture with tracing OFF and strictly restores full
512 MiB memory, all 4417 globals and all 19 saved part digests before STEP and
arming. Late/equal/future windows must observe two allocation generations at
one address, live movement, retirement, collider 0/1 and nested contact/damage
returns with actual PC/ESP. Independent guest writes supply counters and health.
Expired/no-option controls must record zero events. Ordinary fixture input,
serialized queries, PNG CRCs, atomic handoff, split-seven-byte ACK transport,
save/continue and normal quit are checked on actual native execution.

Historical native-v1 qualifier failure is retained: fixture input had moved
the second position from x16 to x20, while its authored expectation still said
x16. Native-v2 corrects that expectation in a new directory. Native-v3 validates
the final production arming hunk while preserving all historical directories.
The first locked build exceeded its calibrated CPU budget; its log is retained.
The unchanged second build passed. Final source validation and publication
receipts are in the run folder.

Original read-only game inspection and ordinary guest input are solely Windows
98 emulator compatibility engineering. Frozen LF20320 producers, protected UT
input, foreign WIP, automatic-review rejected actions and parts, and historical
failures remain unchanged. No Wine, Python, workers, worktrees, heavy captures,
profiles, benchmarks, guest writes, forced calls, remote box or deployment.
CPU/FPS are null because no valid performance measurement is made. Boat ID,
state, expiry, creation/deletion times and stop receipt are null.

The bounded Return Fire investigation and final recovery/closure receipts will
be appended after its separately gated single original runtime closes.
