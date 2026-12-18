# Serious Sam predecessor evidence custody, CPU7536 — 2026-12-17

Run: `scratch/runs/serious-sam-custody-recovery-20261217T7536/` (ignored).
This is Windows 98 emulator performance evidence custody only. Main was pulled
first, preserving peer WIP. No production sample, game, replacement experiment,
new box, source adoption or performance qualification was started. The first
7508 box `bx_dcgbu63b` was never contacted or reopened.

Assigned box `bx_jpkr2ptu`, name
`wine-bench-sam-7508v2-202612171532`, initially reported **idle**, not archived.
The original create receipt expiry is **18:32:42.446Z**. The platform GET reports
createdAt **15:32:42.005Z**, TTL10800 and archiveAfter **18:32:42.019Z**; retain
these literal differences. Final platform state is **archived**, stoppedAt
**15:45:38.816Z**, receipt **stop_ce4fad0ff37cfbff / completed**, forced false.
The stop was requested at 15:45:01.235Z after verified recovery. Delete is null.

## Demonstrated predecessor failure

Fresh-v2 `phase.cjs` awaited the remote command before recording `command-0.json`.
Local supervised phase PID1883571/start134762504 closed SIGTERM at
15:34:22.968Z, with actual awaited close and both EOFs. The launcher cancellation
sender remains UNKNOWN; no author result is invented. `recover.cjs` then read
lease.phase `0` and immediately called `backcopy`, whose first operation requests
`results-0/production-pin.json`, without proving remote command disposition.
Normal recovery PID1886211 closed1 at 15:34:23.281Z; watchdog recovery PID1886362
closed1 at 15:34:23.676Z. The retained error is download HTTP404. The watchdog
itself exited0, but its finish pass is false and lease.cleaned is false.

Supported command history and exact process-status APIs establish the missing
remote identity: **8323 / cmd_7ax51nxlcx2n**, phase0, startedAt
15:33:06.068Z (history says 15:33:06.099Z), exited0 at **15:36:25.505Z**.
The final production pin's modifiedAt is 15:36:25.475Z, after both recovery
failures. Thus local cancellation did not establish remote termination, and
the recovery caller raced publication. Setup is **8221 / cmd_hdln3xkxo1ts**;
engine install **8090 / cmd_htsofk0vxkqs**; Node install
**8077 / cmd_z1flpepxrn9x**. All four have literal exited0 status receipts.
The remote producer reports three samples; they remain **unqualified** here.
The cancelled caller, completed0 assertion and old recovery failures are unchanged.

## Recovery and limitations

New run-local controls reject running/unknown command disposition, stream with
size/SHA bounds, recover an actual NEW path, refuse overwrite, and retain corrupt
or overflowing partials. The successful `recovery-v3.cjs` uses documented Boat
file listing, details and signed-download APIs only after command disposition.
No maintained helper or test is changed. These controls are storage controls,
not evidence that the measured experiment passed.

Recovery retains **77 regular files / 32,262,710 bytes**: every regular file in
results-setup and results-0, including native dumps, raw native images, logs,
proofs and production metadata, plus the four predecessor command stdout/stderr
files and both task inventory-command stdout/stderr files. Each file has two
independent remote downloads into exclusive original/NEW-recovered paths,
identical SHA256/length, a local reread and unchanged remote size/mtime. Setup
and phase0 production JSON match their production pins; every one of their
**61 declared files** matches its manifest hash and size. A separate final audit
rereads all 154 local copies. No source tree or game-media copy is made.

Six zero-size ack/control entries under control/candidate/null are non-file
endpoints: each signed-download response is literal HTTP400 `not_a_file`.
Their metadata and failure bodies are retained; no empty file is substituted.
The v2 recovery's failure on the first such entry remains intact. Exact six-path,
zero-size controls precede v3 handling. No API read was made against guest control
endpoints, and no sample was resumed or resubmitted.

Task failures also remain explicit: the CLI had no authenticated session; GET
`/commands` was forbidden, while the documented `/command-history` worked.
Two read-only remote hash-inventory commands, **11552 / cmd_d8nl5h89a4ya** and
**12355 / cmd_voxd4glxnzdr**, did not complete successfully.
11552 was stopped through the supported command API and exited SIGTERM/143.
12355's shell timeout ended it with exit124/signal null before the stop request;
its terminal status and stop response are retained. Both inventory scripts try
to stream every non-directory entry without checking for regular files. The
pinned controller creates ack/control with `mkfifo`; the API confirms these are
not files. Blocking while opening those FIFOs explains the observed inventory
failure; the local quoting control did not address that defect. No further
inventory command was submitted. Recovery instead uses
independent bounded file streams plus the original producer manifests. The first
local recovery was also started before its inventory dependency existed and
closed1/ENOENT; that failure and all subsequent attempt directories are retained.

Three independent finite task custodians were armed in successive scopes:
PID1896196/start134814435, PID1898808/start134827111 and
PID1899665/start134831683, each deadline **18:20Z**, within the original TTL.
Their failed-caller versions are retained; the final version names the successful
v3 recovery. All three independently observed the completed archive, exited0,
and have actual awaited close/BOTH_EOF receipts. Cleanup is established by the
platform stop receipt, not by those exit codes. The recovery child likewise
closed0/BOTH_EOF/awaited close. No foreign box was inspected or modified.

All complete60, source/native/exactness, gain/null/spread, no-regression and
adoption gates remain **OPEN**. No instruction or CPU gain is calculated from
the recovered triplet. Only this dated note is published; run-local helpers,
literal receipts, own patches, inventory and result.json LAST preserve recovery.
