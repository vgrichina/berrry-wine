# Original Civ II: character handoff investigation stopped by output cap

Run: `20261203-civ2-win16-character-release-handoff`, 2026-12-03 UTC.
**This sole ordinary transaction is incomplete.** Return positively reaches
Win16 TranslateMessage and the original window procedure, but enabling Win16
tracing floods the retained output with PeekMessage calls and trips the
controller's 12,000,000-byte cap during its first ten-batch step. The controller
then requests SIGTERM. Keyup, ordered-probe retrieval, final capture and explicit
quit are never sent. Character callback, release store and turn advancement
remain UNKNOWN. This is an observer failure, not a demonstrated game hang.

This task observes emulated guest input and original guest instructions solely
for Windows 98 emulator compatibility. No real input capture, synthetic WM_CHAR,
alternate key, forced call, guest/save patch, Wine reference, restart, snapshot,
replay, timing, browser, download, box or worker was used. No production code
changed. The established word-command rejection and its tables were not
reinvestigated.

## Positive upstream boundary

The maintained tutorial route reaches English, heralds off, TUTORIAL.SAV,
Chieftain/Abe Lincoln, Build New City, Washington, advice, Barracks selection,
city exit and the earned end-turn prompt at batch 2280. The personally inspected
last retained capture, `before-enter-2280.png`, shows Washington size 1,
10,000 people, 4000 B.C., 50 gold, End of Turn (Press ENTER).
**It precedes Return and is not a final transaction capture.** No post-input
capture exists; final pixels cannot be assessed.

Raw `stdout.log`, `commands.ndjson`, and the small `positive-boundaries.txt`
retain these synchronous observations:

| Boundary | Positive observation |
| --- | --- |
| CLI input | One `keydown:13` is queued and ACKed at batch 2280. |
| Host dequeue 58 | `msg=0100`, `wParam=000d`, `lParam=001c0001`; focus `0001000b`. |
| USER.113 TranslateMessage | MSG pointer `04ef:a6ea`, copied tuple `(011f,0100,000d,001c0001)`, return `0051129a`; next return record AX=0, DX=0. |
| USER.114 DispatchMessage | Same copied MSG tuple; return address `005112a4`. Matching tuples alone are not immutable correlation IDs. |
| Original wndproc `64:70a4` | Executing CS=`0207`, SS=`04ef`, ESP=`00aca6dc`, BP=`a6fe`. |
| GetWindowLong return / `64:70e6` | DX:AX=`0277:904c`, parent frame BP=`a6da`, ESP=`00aca668`. |
| Original wndproc continuation | Detailed trace reaches the keydown return and `64:7c1f`; no character handoff is positively retained. |
| Last control ACK | First step finishes at batch 2290, `ran=10`, `steps=10`, `frozen=true`. It arrives after the output cap has already fired. |

The current source's `$win16_TranslateMessage` consists of storing AX/EAX=0
and returning four argument bytes. It neither examines the MSG nor enqueues a
character; its comment delegates translation to host input decoding. The exact
bounded source excerpt is retained as `translate-source-excerpt.wat`.
The CLI `keydown` action calls `renderer.handleKeyDown`; a character is supplied
separately only when an explicit character action/argument is requested. This
permitted transaction requested only keydown, matching the earned route.

Consequently, a **positive upstream translation gap** is identified: the
observed ordinary Return keydown reaches a no-op Win16 translator. This is
stronger evidence than a zero character counter. It does not establish complete
character absence elsewhere in the truncated execution, final release state,
callback/object lifetime, Windows reference behavior, or a completed fix.
No alternative character input was tried. No fix is claimed or published.

## Probe preparation and evidence limits

Live resolution before Return finds focus `0001000b`, wndproc `0207:70a4`,
original-segment index bias 0 and stack selector `04ef`, base `00ac0000`,
byte size `a754`. Original segment numbers here are decimal; offsets and
selectors are hexadecimal. `live-resolution.json` retains live segment bases,
limits and selectors for 11, 64, 78, 85, 92 and 95. Sixteen first-byte instruction
anchors match loaded memory via the current translator. These are anchors,
not complete live-span verification or an allocation lease.

A bounded 64-record synchronous ValueProbe recorder was armed for the wndproc,
P+39 call arm/return, `11:17ef`, byte-handler gates and `11:143e` release path.
Specs include copied stack arguments, saved parent P/frame and six state gates.
`64:755c` is the block leading to the interior call `64:7562`; `11:1480` is
the continuation after the interior store `11:147a`. These distinctions matter:
an interior probe count would not prove store execution or nonexecution.

The report command was **never sent**, and no exit recorder summary is retained
after truncation. Thus ordered records, counts, suppression, parent/argument
copies at those probes, actual `(HWND,0102,000d,lParam)`, P+39 byte `0d`,
`11:17ef`, `11:1ac7/143e`, gates and `78:90dc` release outcome are UNKNOWN.
Arming successfully is not evidence that those copies were retained. No zero
counter or missing log is used as absence proof. The originally requested
complete character/release observation and final capture were not achieved.

## Build, inputs, closure and recovery

Qualified Node `v24.18.1`, libuv `1.52.1` and caller clock-domain qualification
are retained. The full ordinary
`flock /tmp/wine-build.lock bash tools/build.sh` passes; its process closes
before gameplay. Selector checks: 52 PASS. Ordered-recorder checks: 8 PASS.
Maintained control-session tests pass, including eighteen elapsed-deadline
precedence cases. These passing checks do not qualify the failed game route.

The actual canonical module is `build/wine-assembly.wasm`, 2,624,624 bytes,
SHA-256 `f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
Current strict build provenance and postflight hash match; the unique module
and build facts are retained. Git HEAD, relevant binary diff, untracked source
patches and source pins preserve recovery. No pinned source drift was detected
over admission/game scope; this does not assert immutability outside that scope.

Original CIV2.EXE, 1,741,824 bytes, SHA-256
`c5fce7d293d7825e6f9c5a96ee9c5bb4c7f5428646af037f15cdbdc56268e54f`,
and all 350 original media pins match before/after. The maintained `cli-mounted`
standard inventory selects 27 actual inputs and verifies unchanged; absent
optional localOnly stdole32 remains unselected. No dependency-closure claim.

One weighted slot (1), max step 2000, CLI 780 seconds/10,000 batches,
90-second ACK limits, actual action deadline start+690 seconds and quit
deadline start+720 seconds bound the controller. Quit's nominal allowance is
60 seconds, limited by that absolute deadline. Native route scopes have finite
independent cleanup bounds; the outer scope also covers build admission.
No endpoint is contacted after closure and no game retry occurs.

All 127 sends have matching client replies. There is **no keyup, quit ACK or
observed stdin finish**. The requested SIGTERM does not appear as a child-close
signal: CLI PID 3013561 actually closes code 0, signal null, with both stdout
and stderr EOF observed. Controller exits 1; native game, queue and outer scopes
exit 1, `leaked=false`. Code 0 from the CLI does not erase the observer failure.
All 80 tracked PIDs, including the joined board watcher, are absent. The owned
flock process is absent; a later free-slot probe returns 1 because another PID
holds slot 1, recorded explicitly rather than claiming the slot remains free.
The native sampled minimum disk free space is 7,175,233,536 bytes, above 6 GB.

The initial cleanup assertion incorrectly required the released global slot
to remain free; it was corrected to record the later foreign lock and verify
owned-process absence. No foreign process was touched. An exploratory excerpt
starting mid-instruction was replaced by an aligned bounded byte-handler span.
No emulator defect was inferred from either analysis error.

Evidence is confined to the named ignored run directory. Publication and
artifact readbacks precede `result.json`, written last. No box was created:
ID, state, expiry, creation/deletion times and stop receipt are all null.
