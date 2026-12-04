# VFS notification close/delete contract

The retained `test/test-vfs-notify-reentrant-delete-1907.js` covers normal-return
notification listeners that close the initiating handle and delete its file
before create/write returns. It uses both create APIs with dispositions 1, 2,
4 and 5, plus a three-byte write. All nine cases and their literal assertions
are unchanged from the released 1907 worker. This is Windows 98 emulator
filesystem compatibility coverage for guest games.

The contract checks the returned numeric handle/result, committed bytes and
cursor visible inside the listener, no resurrection after return or rejected
write through the retired handle, retained closed tombstone identity, zero
owner refs/locks, nested deletion notification pending state, and independent
replacement entry/handle with usable locks and literal replacement bytes.

Static inspection found no demonstrated production defect: createFileResult
and writeFile complete their mutations before notification and return their
completed results after a normally returning listener. No production changes
were made or foreign filesystem WIP adopted.

Fresh continuation evidence:
`scratch/runs/20261204-refill-20261204T193839-vfs-notify-delete/`.
The single admission inside `/tmp/wine-build.lock` found 5,844,697,088 free
bytes, below the 6,000,000,000 hard floor and 6,300,000,000 build headroom.
It exited 75 without launching the compiler. Required validation and publication
remain incomplete; no historical PASS is claimed as fresh validation.

Pending focused and adjacent checks, after resource recovery:

```sh
node test/test-vfs-notify-reentrant-delete-1907.js
node test/test-vfs-create-notification-lifetime.cjs
node test/test-vfs.js
node test/test-vfs-browser-child-merge-lifetime.cjs
node test/test-find-close-change-notification.js
```

These checks and the mandatory serial locked full build were not run in this
continuation because of the disk stop. Test and note remain uncommitted. No
emulator/browser routes or boxes were started; box ID, state, expiry and stop
receipt are null. Exact owned new-file patches and the relevant foreign
filesystem diff are retained for recovery; Git remains the source archive.

The 201906 continuation checked the released 193839 successor first and found
no published successor. Its single admission under the global build lock found
5,993,652,224 free bytes, below the same hard floor and build headroom, and
exited 75 before launching the serial build. All nine test cases remain
unchanged. Focused, core and notification regressions were not run afresh;
no historical PASS transfers. No production change, staging, commit or push
occurred. Recovery patches and fresh resource evidence are retained in
`scratch/runs/20261204-refill-20261204T201906-vfs-notify-delete/`.

The 204532 continuation read the released 201906 result and exact patches
first, then checked the newest board entries, result paths and local Git
history; no newer publication was found (remote was not fetched). Its initial
disk check found 5,998,845,952 free bytes, below the 6,000,000,000 hard floor.
Validation stopped immediately without a readiness retry: focused and adjacent
tests and the locked build were not run. All nine literal cases are unchanged;
production and the shared index were untouched. No historical PASS is claimed,
and no commit or publication occurred. Exact owned patches and the relevant
foreign filesystem diff are retained in
`scratch/runs/20261204-refill-20261204T204532-vfs-notify-delete/`.
No emulator routes, locks or boxes were acquired; box ID, state, expiry and
stop receipt are null.

The 225529 continuation read both released completions and exact patches,
verified the original test SHA-256 unchanged, and fetched origin/main; neither
local nor fetched path history showed publication. Initial free disk was
7,986,167,808 bytes, above the hard floor. Fresh validation did not launch:
the worker incorrectly supplied relative durations `900 15` to
`native-supervise.cjs`, whose deadline arguments require absolute epoch seconds.
The supervisor rejected the invocation with exit 1 before spawning a child.
Following the required stop-once rule, no corrected invocation or test/build
retry was attempted. All checks remain unvalidated in this continuation;
no commit or push occurred. Production and the shared index were untouched.
Exact recovery patches and the invocation failure are retained in
`scratch/runs/20261204-refill-20261204T225529-vfs-notify-delete/`.
The next authorized continuation must use absolute epoch deadlines for fresh
focused/adjacent checks and the mandatory locked build. No emulator locks,
routes or boxes were acquired; box ID, state, expiry and stop receipt are null.

The 230059 continuation corrected the supervisor invocation using future
absolute epoch-second deadlines and a sampled 6,000,000,000-byte disk guard.
Fresh host-only validation passed: the original normal-return test 9/9,
creation-notification lifetime 18/18, core VFS 46/46, and browser-child merge
lifetime 25/25. The original nine-case test also passed with the committed
`HEAD:lib/filesystem.js` loaded in memory, without a source copy or filesystem
edit; its contract does not depend on unrelated filesystem WIP. Its SHA-256
remains `c054a8c0e4beddad0dc3d10084437595a88d9171e097765ad924b9aea13ceed5`.

The WaveOut author repaired the common callback-census prerequisite and
published `33ff440427b8238a52c526540cbd27946e612e57`. That author's passing gate
and build were checked before queuing this worker's own fresh serial build
under `/tmp/wine-build.lock`. This worker's fresh serial mandatory build
passed, including callback census and canonical/compat compilation. The guest
FindClose notification adjacent check then passed under emulator slot 2:
directory notifications signal, latch, rearm and close. All native scopes
exited 0 with `leaked:false`; minimum sampled build free space was
7,732,891,648 bytes. The build waited for the global lock; that contention
was not a failed gate. No earlier PASS is substituted for fresh validation.
Only this test and note are published; production and foreign WIP are preserved.
No boxes were created: box ID, state, expiry and stop receipt are null.
Current evidence: `scratch/runs/20261204-refill-20261204T230059-vfs-notify-delete/`.
