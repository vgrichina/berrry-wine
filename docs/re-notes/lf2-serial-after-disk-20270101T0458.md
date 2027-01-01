# LF2 serialized browser caller preparation, 2027-01-01

Run: `scratch/runs/P1-lf2-serial-after-disk-20270101T0458/`.
This is Windows 98 emulator compatibility engineering. Ordinary LF2 guest
input exercises the emulated Windows APIs.

The first failure in the historical 0345 browser route was a capture submitted
while a yielded three-key operation still ran. The active-command guard refused
the capture locally with EEXIST before HTTP. A later OPS resource refusal and
the disk guard's author cancellation were separate failures. ROOT's retained
`P1-lf2-browser-host-20270101T0345/cleanup-complete.json` records the old box
`bx_wfysyfwn` stopped, receipt `stop_3fc753f5c02b75ba`, with partial evidence
retained and no normal gameplay acceptance. That scope remains closed.

Fresh preparation integrates ROOT's tested offline `serial-operations.cjs` with
the existing retained `operate.cjs`. Each immutable plan runs operations in
order, retaining each actual child and waiting for terminal close, stdout EOF,
stderr EOF and fsynced logs before starting another operation. Failure retains
the exclusive plan lock and stops the sequence. A yielded tool session or
observation timeout never establishes completion; observe the same handle,
never replay an operation. The existing active-command guard and retained
transport entries remain in force.

Integration found that the offline driver's working directory needed adjustment:
retained callers resolve repository tools and physical source pins relative to
`process.cwd()`. The fresh driver now executes those callers from the repository
root while keeping plan custody and closed-scope checks in the run directory.
No failed-runtime files or old grants were edited or adopted.

On the pinned Node 24.18.1, the inherited 18 actual-child controls pass.
Fifteen additional controls pass
for observation timeout, trailing output after the direct child's exit, both
pipe EOFs, exclusive concurrent-plan refusal, execution directory, and live
deadline termination that prevents the next operation. Sixteen supplemental
checks run the actual `operate.cjs` body with real children and a real TTY,
using inert retained-entry fixtures. Three key operations finish before capture;
all eight local receipts are normal. The yielded local test session was observed
through the same handle to terminal exit, with no replay.

All 60 frozen caller scripts pass syntax checks. The authenticated closure
includes the serial driver, operate entry, and three local phase-transition
helpers. The ready check authenticates the cache-proof path actually supplied
by ROOT rather than assuming a local alias. Nine checks exercise that actual
ready-body segment, helper pins and fresh clocks. There are 80 passing controls
in total: 49 actual-child checks, 12 source-window checks, 10 dependency checks
and nine phase-preparation checks. There are 2251 manifest agreements. Current P0 source
pins cover 168 compiler inputs, 196 canonical files, 895 extended source paths
and 524 LF2/support media paths. Twelve additional inert checks exercise the
actual source-window verifier's rejection of serial/operate/command mutations,
the unchanged active-command guard, and absence of old runtime grants. A
conservative parsed dependency graph covers 79 files and 293 edges. Four small
existing control helpers missing from the inherited staging manifest are now
pinned there; ten omission/hash/duplicate checks pass. Retained modules remain tail
`59235635fd9a2e911a4010e036f29dfdd3dfeaf22c8cd23d307f4e902b130b85`
and compatibility
`36bae26e6772dedde8de6440739cfd99c7d1c662f5a191f641088be8d8b111d2`.
These are local preparation results, not browser or remote validation.

The preparation authority admits no API, allocation, emulator, browser, native
or original run. ROOT must supply an actual host binding/cache proof and then
distinct phase and exact-entry grants. `ROOT-preparation-request.json` and
`exact-command-vectors.json` contain the pins and concrete argument vectors.
Five stable startup samples at 4.2 GB RAM and 6 GB disk plus a final sample are
still required before allocation. The task stop is 05:45 UTC; preparation
authority expires at 05:05 UTC. The existing guard processes were checked
against their real start tokens and script hashes, with coverage through the
task stop. No clock or resource guard was weakened.

The intended route remains the actual stock RGB565 LF2 app, ordinary public
picker/Launch and genuine earned Stage1-5 onward state. Combat, audio/input,
ordinary Escape by runtime minute 17, full 16-host/7-alias/input retirement
census, actual finish and normal whole joins are **UNRUN** pending distinct
ROOT authority. This task has created no box: box ID, state, expiry and stop
receipt are all null at this preparation checkpoint.

At the 05:05 UTC preparation-authority expiry, ROOT had supplied no LF2 host
binding or phase grant. The worker closed preparation without any API call,
allocation, emulator, browser or guest run. The caller fix is prepared and
tested locally; the requested runtime work remains unrun. A separate fresh
ROOT authority and admission are required to continue. No old authority was
extended and no endpoint was contacted. The final result records this shortfall
and null box ID/state/expiry/stop receipt.
