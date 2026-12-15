# Native profile2 startup DLL TLS target authentication (5592)

This change authenticates the single startup DLL TLS callback path implemented
by 5576. It is emulator guest DLL callback tracing for compatibility engineering;
it does not install host hooks or capture host input. The supported fixture has
one startup DLL with static TLS and an entry point, and a main EXE without TLS.
This does not extend the Stronghold observer's original-game coverage.

## Diagnostic seam

`lib/dll-loader.js` now carries the sealed callback ordinal alongside module
index/generation in startup and scheduled notification rows. `dllMainSteps`
selects `pending_context_loader_tls_begin` only with that identity. Admission
requires the module's current lifecycle generation, startup-root ownership,
initializing/live state, static-TLS table generation and recipe slot binding,
a bounded sealed callback count, and the exact callback at that ordinal. Image
membership and the mutable guest callback array provide no authority.

The native frame retains the existing owner, thread incarnation, native process
epoch, invocation root, serial token, sentinel/stdcall return and parent EIP/ESP
checks. Its tag distinguishes DllMain from TLS and binds TLS ordinal and reason.
Completion resolves the sealed recipe again. The original DllMain admission
function remains byte-identical; its BOOL initialization result is unchanged.
The authored TLS callback deliberately returns EAX=0 and remains a void callback.

A parked notification records callback kind, identity and diagnostic epoch as
plain data. Restore checks the current row/cursor, generation pins, gate owner,
callback kind/ordinal, reserved argument, saved context shape and native token,
parent EIP/ESP, target, reason and epoch before adopting the existing frame.
A TLS row relabelled as DllMain must match the module entry point and is rejected.
No function serialization, new refusal, global metadata relaxation, general
address allowlist or production TLS ordering/lifetime change was introduced.

## Authored evidence

Evidence is in ignored `scratch/runs/native-tls-callback-target-validator-20261214T5592/`.
The maintained authored test is `test/test-native-dll-tls-validator-5592.cjs`;
its default suite has 25 isolated cases and uses the existing 5576 PE generator.
Run it with Node 24 and the built module. `QUERY_WASM` selects an explicit module;
`EVIDENCE_DIR` retains generated inputs and native child-process receipts.
The existing 5548 Worker observer can be preloaded for labelled exit/join receipts.

* First real production primary CPU Worker RED: checked PE load, TID1, exact
  sealed target and generation, but profile2 status0/reason5 with zero entries
  and returns. The corrected harness reports the intended assertion. The first
  harness also had a post-stop null-link error; both failed scopes are retained.
* Fixed primary CPU Worker: status1/reason0, two authenticated entries/returns
  (TLS then DllMain). Exact WAT reversion, compiled in memory from the original
  Git form without changing the shared tree, reproduces the same real Worker
  denial. Reversion inputs/module and closure receipts are retained.
* Negative cases cover zero, another in-image target, DllMain-as-TLS, generation,
  module, reason, reserved, ordinal, kind, owner, stale epoch, duplicated/skipped
  continuation, saved parent EIP/ESP, token, reason and module. They fail closed.
* An armed primary diagnostic driver parks inside the real authored TLS Sleep.
  A fresh instance restores its native frame and operation, then produces exact
  memory/globals. Changing both host reason fields, epoch, token or saved parent
  is rejected. This driver explicitly resets the authored primary template and
  counters before reason2; it is a validator control, not a claim about Windows
  primary-thread lifecycle semantics.
* The ordinary cooperative scheduler parks a real secondary TLS notification at
  Sleep, rejects 13 invalid saved operations, and restores a fresh runtime with
  identical public suffix, complete memory and globals through TIDs1..16.
  The guest callback array is changed after sealing; the sealed target still wins.
* Public native CreateProcess normal and CREATE_SUSPENDED/ResumeThread routes
  accept startup TLS+DllMain, run the complete 5576 guest through TIDs1..16, and
  retain child actual-wait/both-EOF and all 15 secondary Worker exit/join receipts.
  The CLI child primary is cooperative; the separate primary CPU Worker cases
  above exercise `GuestThreadHost` and `lib/guest-worker.js` directly. No claim
  of continuous profile2 coverage on all created threads is made.

Focused regression records include 5576, 5548, 5516, 5504, lifecycle, native
suspended-primary, native profile2 invalidation, codec/refusal and checked-load
callers. Node24 PATH-locked `flock /tmp/wine-build.lock bash tools/build.sh` is
required before the own-path commit. The historical MDK2 pending-context test
could not import its missing retained runtime-pins file and never executed a
guest; that prerequisite failure is retained, not counted as a pass. Earlier
native-child observation attempts watched the synchronous loader while the CLI
uses `loadDllsAsync`; their failed coverage assertions and closed receipts remain
failed. Nonblocking slot misses launched no runtime.

The five retained TLS oracle/parser/probe files are byte-unchanged. No original
game, browser, Wine, real-Windows reference, performance run, remote box, worker
agent or subagent was used. No cross-DLL order, dynamic TLS, unload, process
detach, abnormal/sparse/Characteristics or native-Windows semantics claim is
made. Shared foreign WIP remains present: no clean-module or CI claim. The final
result records the exact local commit, strict normal publication attempt and
artifact hashes; no alternate publication or foreign repair is authorized.

## Final check blocker and disposition

The final-source module is
`b5077505a8ba44d6f4aa78db39c7360b4552d5ba56ea172f0d2447dd724bf729`.
Its complete 25-case authored suite passed, including labelled primary Worker
exit/terminate-Promise joins and both public native child-primary routes. The
final locked build passed with all 160 current compiler inputs matched. The
final focused repetition passed 5576/5516/5548/5504 cooperative, DllMain,
generated profile2 invalidation, codec/refusal/load-PE and native 5516 checks.
Native 5548 passed serial-1-false, serial-2-true and parallel-1-false, then its
parallel-2-true case reached the existing 30-second CLI limit with active sleeping
threads instead of its completion marker. The focused test correctly failed.
Its child and supervisor exited, both EOFs arrived, and all labelled Workers
joined. This is an unresolved guest-completion failure, not unknown process
custody. The earlier complete 20-command regression pass is retained separately
on the prior diagnostic module; it does not erase this final failure or establish
its cause. No extension, retry, stale-endpoint contact or foreign repair followed.

The validator implementation, authored test, review and this note remain
**uncommitted WIP** because the final required regression is not green. No
publication command was invoked. Resolving that specific native 5548 completion
failure is the prerequisite to committing; no clean-module, CI, Windows parity
or all-regressions-pass claim is made. Ownership is released and task5592 stops.

## Author completion 5868

The released validator and entryless implementation are adopted together by
5868. The actual default suite and leaf entry points await the maintained
5864 client/domain cleanup helper. Existing bad-target cases additionally
check unchanged EIP, ESP, native depth, entry/return counts and argument-stack
words after refusal. The distinct historical 5592 timeout remains UNKNOWN;
the later returned-TID cause is not retrospective qualification. Current
staged-source gates and disposition are in
[the completion note](entryless-tls-completion-5868-20261214.md).
