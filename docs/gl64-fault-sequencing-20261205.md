# Qword read fault sequencing

`gl64` now checks whether translation changed `eip_redirected` before
probing the last byte or reading either fallback dword. An asynchronous SEH
redirect abandons the access and returns zero; the decoded FLD's existing
redirect check prevents a destination write. The entry value is compared
rather than assuming zero, since exception dispatch can itself read memory
with the redirect flag already set.

A synchronous guest pager can invalidate the prefix mapping while resolving
the last byte. The existing mapping epoch check still forces fresh dword
translations. Shared-heap authority retains priority over image-relative
aliases; the shared branch and `gl32` are unchanged.

Run `node test/test-gl64-fault-sequencing.cjs`. This compiles the full production
module with test exports, executes guest SEH handlers, and covers 60 helper and
decoded-FLD redirects with first/second-page faults and every crossing split.
It checks one AV, no termination, skipped successors, guest continuation, and
unchanged x87 values, tags, control/status, physical images and metadata.
Another 32 cases execute a synchronous guest pager that decommits the prefix
and remaps a moving window, including entry redirect values zero and one.
Shared reads cover three aliased image bases, a crossing qword and retirement.

The seed deliberately materializes all physical slots, then calls
`phys80_sync` before taking a byte-level baseline. Materialization alone
publishes each slot but retains stale-mask bits. A dedicated assertion proves
that sync clears those bits without changing the values or physical image
payload; this is also the normalization performed by `run` on return to the
host. Comparing an unsynchronized seed with a completed continuation falsely
reports destination mutation.

Evidence: `scratch/runs/gl64-sync-fixture-correction-20261205T1746/`.
The predecessor's 56 repeated-AV cases and 28 terminations are historical
data, not a fresh run here. The predecessor recipe links for Captain Claw,
Cave Story, Elasto Mania, Caesar III, Deus Ex and Disciples II remain associated
with T-797f7d86; this correction makes no game or CPU-performance claim.
