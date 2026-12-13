# Browser main join investigation (5440, 2026-12-13)

The intermittent public join-main failure remains **unresolved**. Two fresh,
separately closed authored browser scopes passed; no causal wrong production
operation was established, so this task changes no runtime or tracked test.
Evidence: `scratch/runs/browser-main-exitthread-join-cause-20261213T5440/`.
This is Windows 98 guest-thread emulator lifetime engineering using authored
PEs only. No original game or real-system interception is involved.

## Retained failure, inspected before new execution

The [5400 note](native-ipc-suspended-primary-thread-5400-20261213.md) retains
`checks-postmerge2/browser5232-one`. Its guest literals are `TID:1`,
`before:thread259:process259:wait258`, `TID:2`, `all-initialized:2`, then
`FAIL:join main 0`. The assertion closes on the original 45-second lifecycle
observation deadline. Main still reports `active` and the process is running;
there are no retained host lifecycle rows. Only a slot-0 Worker appears in the
closure record. Stop releases memory without pinning, terminates that Worker,
and removes the browser profile. Chrome exits 0; the native test exits 1 with
both output EOFs and no tracked leak. The old failure is preserved unchanged,
with selected receipts copied and their original paths/hashes recorded here.

This is a guest comparison failure preceding a harness observation timeout.
It is not merely a missing successful console observation: the public fixture
actually emitted its failure branch. That literal does not retain the actual
WaitForSingleObject return value or elapsed guest time. `TID:1` proves primary
guest instructions executed; it does not prove execution in a Worker.

## Mechanisms distinguished

In `host.js:_maybeStartGuestWorker`, a rejected Worker startup is retired and
can fall back to cooperative execution, with a specific existing log message.
The original browser test's `logToUI` filter excludes that message and the
ordinary Worker instantiation messages. Therefore its empty retained rows do
not establish why the main Worker did not start. A startup error, readiness
deadline or fallback is a plausible explanation, **not an established cause**.
There is no retained Worker message/error timeline for that failed scope.

`ThreadManager.waitSingle` resolves a live main-thread alias as pending, and
completion as signaled independently of the exit DWORD. Worker startup,
`startPendingWorkers`, cooperative `spawnPending`, `exitThread`,
`completeMainThreadExit`, retirement, and `worker-imports.adoptThreadPrimitives`
were inspected without edits. The explicit main completion boundary belongs
to the owning Worker's exit reply. A cooperative fallback has a different
scheduler path; it cannot be assumed to have exercised that boundary. The old
one-Worker closure is consistent with fallback, but is insufficient to identify
the startup operation that failed or prove a sibling-semantics regression.

## Bounded fresh checks

`scope1` derives the existing [5232 test](main-exitthread-browser-contract-5232-20261213.md)
without changing production calls, return values, fixture PEs or deadlines.
It retains all existing host log rows and at most 256 scalar Worker
message/error/startup observations. It records both actual Worker readiness
messages, successful Worker startup, actual guest TIDs 1 and 2, main exit 37,
the sibling's successful join/query and `continued:2`, then `last:joined` and
last-thread process exit 41. The observed readiness messages arrive about
186 ms and 164 ms after their respective Worker construction observations;
these describe this scope only.

`scope2` runs the unchanged tracked test with `--case=one` and passes the same
public contract. Each uses Node 24, `defaultViewport:null`, a fresh profile and
server, one nonblocking emulator slot, RAM admission of at least 2500 MiB and
a /home free-space floor above 1.5 GB. Each native runtime has a fixed 100-second
deadline and 115-second cleanup deadline; actual scopes finish in under 20
seconds. The test's 45-second observation and 20-second Stop bounds are
unchanged. No endpoint is contacted after its scope closes. Exactly two of
the allowed four diagnostic scopes were used; no further execution follows.

Both scopes close with native/outer exit 0 and both stdout/stderr EOFs.
Stop releases memory without pinning, retires every captured link, terminates
both Workers and rejects late publication in the existing retirement control.
Chrome exits 0, server closure is awaited and profiles are removed. Each
native receipt tracks 24 PIDs, all checked absent afterward. Process discovery
is sampled; these receipts do not prove an exhaustive historical fork journal
or independently qualify nested audio/render acknowledgments.

All 208 artifacts served in the retained failure match both fresh scopes
byte-for-byte, including the authored PE, host, scheduler, Worker code and
WASM `65dc3733d05955c42575a2a7c432342e375287b3a3ae0334144b70254663978e`.
Qualification starts at Git `537c2e3588231b93205684efaba1c18ee3b2918a` with
the physical shared tree, including foreign frozen WIP. This is not a clean
published-module identity claim. Pins, the relevant physical diff, retained
module, authored PE, observer/recovery recipe, closure receipts and artifact
hashes identify the actual checks separately from the later notes commit.

## Limits

No concrete causal RED or deterministic wrong operation was obtained. No
repair, timeout increase, forced completion/readiness, skip, scheduler rewrite
or deterministic repair regression is claimed. A separately authorized future
failure needs its startup outcome/error, Worker readiness timeline, selected
backend and actual public join return to distinguish startup fallback from a
wait error. These two passes do not erase or resolve the earlier intermittent
failure. `waitMultiple` and all stopped 5348 validation, other automatic-review
freezes, unqualified 5356 presenter/test and physical zzz WIP remain untouched.
Notes-only publication requires no build. No Wine, Python, Windows oracle,
workers/subagents, Telegram, remote Boat box or deployment was used. Remote
box ID/state/expiry/create/delete/stop receipt are all null.
