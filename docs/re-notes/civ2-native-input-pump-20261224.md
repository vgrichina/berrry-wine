# Civilization II MGE: redundant native input-pump queries

Published code: `2ee13691830aadeb7d0a7c633032e2094efce401`.
Evidence: `scratch/runs/P2-civ2-native-input-pump-20261224/`.

The renderer now skips native window queries for an already initialized
renderer window when it has no exact unacknowledged native pointer arrival.
It still enumerates the JS window list. There is no pending-window index,
cached native liveness, skipped RPC, clock change, guest patch or recorder
change. This is Win98 emulator input/message compatibility for the original
game, not real user input capture or security work.

The preceding page profile identified endpoint-local inclusive costs, not
total CPU or game FPS. This change has a call-count result, not a measured
CPU improvement. The universal engine cap and 30fps gate remain open.

## History and lifetime reasoning

An empty pump before any pointer move must still set
`win._nativeInputPumpCompletion`: `takeInput` uses that history to set the
later move's `nativePump`. An unconditional empty-pointer-map return would
lose this behavior. The new guard therefore requires existing completion
history on each individual window. An ineligible window is retried on later
pumps until it can initialize. New and replacement JS window objects enter
the original initialization path without an invalidation subscription.

After initialization, a pump can change input state only for an exact-window
native arrival whose `polled` is not already `true`. Every such arrival still
uses the original memory-buffer, owner TID, process-exit, visibility, native
liveness, HWND/WS_CHILD ancestry and generation checks. Thread-only and
mouse-excluding queries still return before the loop. Owned popups remain
excluded from child filters. The move is reread after native eligibility
checks, exactly as before; no record is retained across callback completion.
An earlier nonnative move remains nonnative. Button holds, starvation bounds,
release ordering and wakeups are unchanged.

The omitted exports do not enter guest callbacks or write guest input/message
state. Window lookup can update per-instance search hints; those hints validate
HWND identity before use and fall back to the full table. Their raw values are
not asserted equal after removing queries. Neither the differential fixture nor
this report claims complete WASM-global or recorder-state equivalence.

## Maintained regressions and physical build

`test/test-renderer-native-input-pump-idle.js` is discovered in the normal unit
tier. It checks first-empty initialization of 42 windows, repeated empty and
redundant pumps, later real coordinate arrivals, failed initialization/retry,
memory/TID/range/thread-only negatives, visibility/exit/native retirement,
generation reuse, replacement/new windows, child/grandchild/sibling/popup/cycle
filters and balanced DOWN/UP after hover.

All requested focused suites pass: native hover pump, native nested callback
readiness, AoE consumer contract, renderer button hold (98 assertions), and
AoE CPU capacity, plus the new unit and tier validation. Actual authored x86
USER tests retain PM_NOREMOVE, nested callback returns, exact original DOWN,
message-filter and lifetime controls. Public sample/return history still does
not prove authoritative consumer completion.

The existing AoE capacity test initially failed with `WM_LBUTTONDOWN` (513)
where it expected `WM_TIMER` (275). It failed identically with the original
renderer, and also with the predecessor's published module. Its slow-CPU
30000-iteration work loop ran seconds past the existing 250ms hover starvation
release. The fixture now uses three paid 300-iteration loops for that negative
and explicitly bounds its age below 200ms. The registered-capacity work and
real timer checks remain unchanged. The corrected test passes with both the
original and changed renderer; no production clock or release bound changed.
Initial failures are retained, not relabeled passes.

The author's final normal physical `flock /tmp/wine-build.lock bash
tools/build.sh` passed under Node 24.18.1 with `NODE_OPTIONS` unset, bounded
heavy/build leases and stable source hashes. MDK2's earlier final FULL/release
preceded renderer editing. A second explicit source freeze with its successor
covered the passing physical FULL. Initial builds stopped on the changed
renderer review anchor and subsequently on MDK2's pending review anchors; each
author reviewed only owned files. No census, source reader or budget exemption
was introduced. MDK2 and held foreign WIP were not staged or committed here.

## Call census

The run-local differential check executes the actual original pump from Git
against the changed pump: 1,024 seeded scenarios, 12 calls each, including
between-call ownership/liveness/generation changes and window replacement.
All 12,288 renderer input/history state comparisons pass. This is a bounded
host-side model with pure query seams, supplemented by the actual USER suites;
it is not arbitrary concurrent-race or real-Windows reference proof.

| Work with 42 eligible windows | Original native queries | Changed native queries |
| --- | ---: | ---: |
| First empty initialization | 84 | 84 |
| Next 100 empty pumps | 8,400 | 0 |
| One later native arrival | 85 | 3 |
| Next 100 already-acknowledged pumps | 8,500 | 0 |

The later arrival is acknowledged and final renderer state matches. JS window
enumeration remains O(number of windows), and an uninitialized permanently
ineligible window still retries native eligibility. No wall-time, CPU, GAMEFPS,
cap, complete-rendering or complete-release improvement is inferred. No new
interpreter/JIT variant or native-code performance comparison was made.

## Affected original

One fresh ordinary original passed, using published source at the code commit
above and the exactly qualified renderer SHA-256
`28c7a7baad0de5e93e80a64de8eb10c86c15346324ff0a16eb6cb25b1bb2b396`.
The browser compiled the canonical 2,950,067-byte module SHA-256
`2d63a97ac8e12a138dea741a934e680a7a5ffd9d77a485bfcbfaf2efcd5b1628`;
this is distinct from the physical FULL's foreign-WIP module. Actual native-entry
success/wrong-source/cancellation/deadline controls passed before the original,
with the actual preload, queue and four inherited FLOCK descriptions. Pinned
source/compiler/HTTP readers were retained, including the native owner's raw
physical reader before preload. No source was silently taken from MDK2 WIP.

All 158 original media inputs and 12 audio tracks hashed unchanged. Only the
authentic earned Rome save from `P1-civ2-mge-native-entry-onward-20261224`
was imported into an absent `c:\ca_b3900.sav` target, with full readback:
70,451 bytes, SHA-256
`e27f22573d11e1bd0b190397ff29d6a17886a5b41ab422030c6d6b5bda206cfa`.
The original Load Game dialog restored 3900 BC. Ordinary pointer actions opened
Rome's city, returned to the map, and recentered from the minimap and unit tile.
A balanced Space order changed Moving Units from Settlers to Warriors.
ArrowLeft was delivered, but the retained image does not establish movement.
The initial pointer-only motion was not a click; Escape dismissed the herald
prompt and skipped the intro. Twenty-five complete screenshots were personally
reviewed; all passed full PNG decompression and CRC checks. Thirteen paired
captures show advancing existing audio with nonzero master samples. Physical
speaker audition and all-track audition remain unknown.

Normal Game → Quit → Yes → OK returned to startup; Cancel then produced
ExitProcess 0, no renderer windows or guest worker, released memory, unforced
runtime retirement, and no retirement error. Getters were closed before Quit,
and separate `client.finish()` joined with exit 0. Both controller streams
reached actual EOF, gzip finish and fsync, then whole decompression passed.
Thirty-eight owned PIDs were absent, six groups empty, the task's short disk
workspace removed, and all four runtime locks were free at observation. The
explicit MDK2 runtime handoff was returned before its 17:20:30 bound. Inherited
TTY EOF is UNKNOWN: the actual PTY join is not an independent descriptor receipt.
Seventeen held foreign files and their exact binary diff remained unchanged;
concurrent MDK2 edits were excluded from that assertion and untouched.

The first offline postflight expected only explicitly named captures and omitted
boot's implicit `00-picker`. That assertion failed after the successful closed
runtime; the corrected census derives both implicit boot and named commands,
and passes. The original failure and correction are retained, with no live
retry. Runtime caller pins remained unchanged. This bounded route is behavior
coverage, not a complete game/release qualification or a speed/cap result.

No snapshot, WARP, Boat box, public deployment or generated
or external music is used. Existing original media and audio are the only
audio material involved. Box ID/state/expiry/stop receipt are all null.
