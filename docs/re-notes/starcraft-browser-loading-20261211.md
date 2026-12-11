# StarCraft Demo: bounded default browser loading outcome

Run `scratch/runs/starcraft-browser-loading-20261211T3064/` successfully reached
the original mission briefing on main `0611bb602aa6e87001065d69d77e8e83f12f980a`.
No browser/guest loading defect was demonstrated, so no runtime fix was made.
This is emulator compatibility observation, not a performance result.

The fresh visible Chrome 151 browser used the registered `starcraft_shareware`
entry and its unchanged `ophelia terran1` arguments, default sound, Auto slice,
clock and worker selection. The registered app selects cooperative execution;
both actual main guest Worker and thread Worker backend were absent. The page
was cross-origin isolated. Only the Launch button received a balanced trusted
pointer down/up/click. No guest key, mouse click or direct state edit was sent.
The registered arguments go to mission startup rather than the main menu.

Native Storm queue samples went from 398 jobs at 4.776 seconds after Launch
to 123 at 7.010 seconds and zero at 9.232 seconds. These are diagnostic wall
observations on the shared box, not benchmark loading times. Main execution
was sampled at loader `0x004405b0` during the outstanding work. The original
63-object wait-all progressed through pending/timeouts to success; subsequent
41-, 34-, 12-, 10- and 8-object waits also succeeded. At stop the observations
contained 1,912 MPQ read calls returning 6,793,306 bytes, zero reported I/O
errors and 1,230 successful SetEvent calls. One earlier pending read return is
a cumulative observation, not an outstanding request at stop. No CLI read-byte
or audio-cursor proof was repeated.

The first active title-music job had deadline 8,451 against last returned guest
time 1,587 ms; it was not overdue at that sample. Later observations serviced
ordinary asset jobs and drained the queue. The real browser AudioContext was
running at 22,050 Hz and advanced from 0.453 to 22.698 seconds across sampled
observations. The final visible image shows the original briefing, its
"Destroy the rebel base" objective and Start/Cancel buttons. The scope was
stopped immediately after reviewing this stable route; Start was never clicked
and no gameplay verdict was revisited. Host stop acknowledged stopped=true,
running=false and memory released. Browser and local server then closed.

The actual HTTP-fetched module was 2,757,505 bytes, SHA-256
`4ac39a63724478d6e898cefe9d82e8593771023aaecbe84963714b13b17597ad`.
All 157 compiler input hashes and fetched successful JavaScript bodies match
that recorded main commit. The eleven original source files remained unchanged
against the preflight size/SHA inventory. EXE SHA-256 is
`b2461f58aca73df0af402009f2a33fae85ce57626eb938479effd12e972c1c26`;
MPQ SHA-256 is
`499655e14b20b7d63c4d4c34a126eee941dc56fb6be84322cf02cacf4aefebe3`.
Local no-store responses identify those source paths and Content-Length; media
response bodies were not separately hashed or archived. The MPQ used a whole
HTTP 200 response; no range request was observed. Missing development build
metadata, optional TLB and shell32 search candidates returned 404; the shipped
built-in shell32 import resolution continued to the briefing. No fallback or
codec change was introduced by this task.

The earlier prelaunch harness waited for network idle while the debug control
connection remained open, timed out and closed without Launch. A separate
fresh browser used DOM readiness within the same 30-second navigation bound.
An intervening lock acquisition exited before starting any browser. All three
native supervision receipts report no leaks; the successful original exited 0.
Two emulator slots were held conservatively for its 512 MiB guest memory.
No sandbox was created: box ID/state/expiry/stop receipt are all null.

Limits: partial resource strings in some samples are unknown, not filenames;
present sequence fields were unavailable. The reviewed rendered briefing is
the visual evidence. Advancing AudioContext time does not establish physical
audibility. No controlled clock/audio/worker A/B was performed, so browser
pacing is not claimed as the sole cause. The established CLI service-clock
queue starvation diagnosis remains separate and unchanged. There was no clock
calibration, service-price change, feature disable, binary patch, timeout
increase, deeper play, performance capture or follow-up qualification task.

Run-local `analyze.cjs` passes identity, trusted Launch, queue drain, wait-all
success, advancing audio and closure checks. No production code or tracked
test changed, so no new full-build or CI-green claim is made for this outcome.
