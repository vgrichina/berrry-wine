# Entryless TLS completion 5868

Windows 98 emulator compatibility using authored PEs. Evidence:
`scratch/runs/entryless-tls-completion-20261214T5868/`.

This author adopts released 5640 entryless startup DLL TLS and 5592 native
callback target validation together. The startup TLS recipe is registered
before clone construction and process-attach callbacks; an absent entry point
never becomes a DllMain invocation or successful BOOL attach transaction.
Exact sealed ordinal, module generation, owner and native continuation guard
callback admission and restored notification frames.

The prerequisite fixture repairs and named-event cleanup helper are committed
locally in 4966bb22e (5864). The actual default 5640 and 5592 suite entry points
now await that maintained helper on success and failure. The first assertion
object survives a concurrent cleanup failure. A narrow integration test throws
after actual checked guest initialization in each driver, checks client and
authority Worker exits and terminate-Promise joins before the actual error
terminal, and reverses exactly the invocation hunk to restore the missing joins.
The 5864 helper and its independent controls are unchanged.

The existing entryless causal controls and 25 validator cases are retained.
Historical 5592's distinct older timeout remains UNKNOWN; 5852's returned-TID
readiness cause explains the newer 5640 configuration only.

Final gates, proposed source dependency evidence, commit and ordinary publication
attempt are recorded below when complete. No original, Wine, browser, remote
box, deployment, agent or worker session is used. No CI, performance,
clean-module or Windows/browser parity claim is made. Remote box ID, state,
expiry, stop receipt and watchdog are null.

## Final gates and source evidence

Sixty-five focused gate/control invocations pass: 38 initial final checks,
seven lifecycle/profile-2 checks selecting the proposed module explicitly,
16 retained entryless controls, the verified exact validator reversal and the
final six-case cleanup integration run with supervisor PID/start receipts,
and two final checked-load caller gates.
The 25-case validator suite includes unchanged target refusal CPU/frame/stack
assertions. All four native 5548 combinations pass with the repaired committed
fixture and unchanged limits. Entryless cooperative, primary CPU Worker,
armed Sleep/fresh snapshot, native serial/parallel and public normal/suspended
child routes pass. Relevant 5576, 5516, 5548, DLL lifecycle/rollback/serialization,
native-primary snapshot, codec/refusal and checked-load gates pass. The final
Node 24 PATH locked full build passes.

The proposed module SHA-256 is
`2ff19c7760ed2dc2d361922f03d6b66bda53f75ba1f1793c596cdfb1bcf681d6`.
Every compiler source was read from the index. Runtime tracked JS is checked
against Git blob identity and reads the index when physical WIP differs.
Consumed SHA-256 rows and explicit exclusions are retained. The physical full
build is separate and includes unrelated WIP; it is not the proposed-source
runtime qualification. The adopted released producer review accompanies the
loader and validator rather than repairing any foreign review anchor.

First failures remain retained. An initial cleanup control threw before lazy
heap services existed; the corrected control acquires the actual client/domain
before its assertion. A Git-per-source observer delayed a native child past its
parent's unchanged 15-second wait: parent failed, child later passed at 18.759s.
Replacing per-source subprocess reads with verified Git blob reads preserved
all generated inputs and consumed source hashes; the child completed at 2.185s.
Observer overhead is inferred from that mechanism/timing, not an exact runtime
reversion, and no deadline was extended. The first validator reversal artifact
also consumed a physical helper fragment; its semantic denial is retained but
excluded from exact-source proof. A fresh reversal compilation verifies every
source, differing only in the owned validator fragment, then reproduces real
primary rejection with actual Worker exit/terminate joins.

Both repaired default drivers have complete observed service Worker exits and
terminate joins. Earlier expected cleanup-negative controls retain their missing
joins. The unrelated inherited 5504 driver still lacks its two service joins
in each of two observed invocations; its semantic passes are not broad cleanup
qualification. No foreign fixture was repaired. Native closure is sampled,
with actual waits/close, both EOFs and retained PID/start evidence; it is not an
exhaustive kernel/isolate census. Five retained TLS oracle/probe/parser files
are byte-unchanged. The final result records the exact local commit and one
ordinary strict-SSH publication attempt.
