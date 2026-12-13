# USER retrieval-order source fixture repair (5172)

`test/test-input-retrieval-order.cjs` failed before its behavioral cases at
`unexpected seam shared_post_queue_enqueue_observed`. The published baseline
was `06d999b1d90e61100013afb77f05eae1e70ab819`; the exact failure was reproduced
with Node 24.22.1. This is extraction-fixture drift. No production function,
Worker integration, input receipt protocol, clock or message ordering changed.
The deliberate `52325f8` shared-FIFO ordering fix and 5160's public-FIFO versus
private-cache distinction remain intact.

The fixture now extracts the actual producer chain:
`shared_post_queue_enqueue` → `shared_post_queue_enqueue_flags` →
`shared_post_queue_enqueue_observed` → `shared_post_queue_enqueue_metadata`.
Its dependencies include extra-information slot addressing, creator-thread
lookup, queue-status row preparation, category publication and newness epochs.
The actual retention and private-post wrappers, queue occupancy and private
queue helpers are included too. Get/Peek entry and late-scan observations use
the actual queue-newness/status functions, including read-only quit lookup.
Zero configured USER/MM timer capacity and no registered paint/tracking/socket
work make the unrelated deterministic seams explicit. Unexpected calls still
fail; queue helpers are not arbitrary successful/no-op imports.

The consumer also includes its actual capture-refresh and slot traversal,
window generation lookup, capture-publication accessor and disabled-style
predicate. The authored cases exercise keyboard retrieval; mouse hit testing,
callbacks, idle-spin scheduling and console targeting remain explicit seams.
Extracting the capture-publication accessor also avoids the shared signature
scaffolding's limitation with inline exports preceding parameters. Neither
`test/message-source-fixture.cjs` nor `test/wat-source-function.js` changed.

Registry publication uses the actual `WndRecord` layout and address helpers,
sets a nonzero procedure and creator TID, initializes a distinct nonzero
lifetime generation, and publishes HWND last. The former 24-byte layout itself
was still current, and creator TIDs were already being written; neither was
misreported as the original cause. Queue metadata, private queues, newness,
status, ownership epoch, generation rows and deterministic heap have disjoint
compact fixture placements. This authored registry seam is not CreateWindow
or full loader/lifecycle coverage.

Native observation uses the verbatim `native_user_event` function with
`nuc_armed = 0` by default. Separate armed/disarmed Get/Peek routes compare exact
MSGs, queue bytes, non-diagnostic import sequences and consumption receipts.
The deterministic diagnostic clock is callable only while armed and outside
the queue lock. Native records remain trace output; only the separate actual
return-confirmation helper reaches `host_input_consumed`. The fixture now also
executes Peek's confirmation at the explicit wrapper seam and checks both
nonremoving and removing receipt arguments. Parked, incomplete, unsuccessful
and tokenless confirmations produce no receipt.

All 26 original grouped cases and the oldPath reversion coverage remain.
Added cases directly verify the formerly missing producer's creator FIFO,
flags, observed/unobserved epochs, preserved unread predecessors, overflow and
full-width extra information; registry ancestry, hotkey translation, observer
equivalence and receipt guards are checked independently. The final test has
40 grouped cases. Its internal producer mutants and original overtaking
control must fail behavioral assertions, not merely fail compilation.
Standalone run-only source overrides additionally require RED for a producer
which lies about successful enqueue, a dropped observed bit, and removal of
the early shared-input drain; the last reproduces the stuck retrieved key.

Final validation passed both Node 24 locked full builds, the repaired 40-group
test and 15 focused checks covering 5160's 27 actual-Worker cases (initialized
TIDs 1–16), routing, receipts, clock domains, lifecycle and the LoadPE gate.
All 160 full-build source inputs match the published graph; all 75 extracted
production function bodies match it too. The retained extraction module is
`6e73e1ebf66206def964a1bbf95edc79b2c9743dbbbf6219e8bec7b62db78d08`.

Earlier failures remain visible: a first capture-accessor import encountered
the inline-export signature limitation, and an added assertion initially used
an incorrect extra-information global name. Both were fixture-only errors
corrected before final validation. An evidence hash query exceeded Node's
default child-output buffer and terminated that Git helper; the corrected
bounded Git-batch reader completed the identity checks. One lifecycle run with
the suite's inherited Git-source preload failed its two actual-Worker 100 ms
retirement deadlines (25/27 cases passed) and remained alive. That failed scope
was explicitly terminated with SIGTERM and closed without endpoint reuse.
The unchanged JS-only lifecycle test then passed all 27 cases in a fresh scope
without the irrelevant compiler preload. Preload startup overhead is the
likely explanation, not a proven production lifecycle defect. The original
suite aggregate retains its nonzero exit; the fresh lifecycle pass is recorded
separately. No timeout or batching expectation was changed.

Evidence and recovery recipes are retained in
`scratch/runs/input-retrieval-order-extraction-root-cause-20261213T5172/`.
Validation results, exact module/source identities, process closure and earlier
failures are recorded there, with `result.json` written last. Runtime neighbors
compile against the immutable published source graph in memory, preserving
concurrent work. No original game, private game analysis, real-user input,
Wine, Windows parity, performance, WARP, Boat or deployment is claimed.
Hock signal attribution and the real-Windows RET reference remain pending.
