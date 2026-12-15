# TLS fixture completion 5864

Windows 98 emulator guest TLS compatibility, using authored PEs. Evidence is
`scratch/runs/tls-fixture-completion-20261214T5864/`. No original game, browser,
Wine, Windows oracle, remote box, deployment, agent or worker session is used.

This author adopts the expressly released 5624 readiness producer/metadata and
first-round predicate, 5652 default-off read-only diagnostic and runner seams,
and 5852 returned-public-TID readiness repair with its deterministic test. The
emitter clears all fifteen secondary flags before round two, checks the actual
public TID is 2..16 and indexes that returned TID's row. First-round IDs remain
exactly 2..16; each secondary writes only its own flag and the primary alone
writes the summary. No scheduler, allocator or guest readiness state is forged.
Historical 5592's older shared-counter timeout remains UNKNOWN.

## Actual fixture retirement

The retained 5852 audit contains ten missing service-worker exit/join observations:
a client and authority in each of five cooperative/snapshot drivers. The runtime
already provides `ThreadManager.retireNamedEventInfrastructure()`: it shuts down
clients, awaits retained termination promises, drains the owned domain, then joins
the authority. The drivers omit that process-wide barrier; changing production
shutdown is unnecessary.

The new shared `tls-fixture-cleanup-5864.cjs` awaits that existing barrier in
finally and reports the first assertion error unchanged if retirement also fails.
It is wired into the maintained 5516, 5548 and 5576 suite terminal calls. It runs
after all original/fresh snapshot instances, so a single runtime cannot retire
the shared heap namespace while another still needs it. Only the terminal call
in 5576 is authored here; its foreign boundary edits are excluded from staging.

The new maintained test creates the actual runtime heap service Workers and
records fixture completion separately from process exit. Its before-fix assertion
failure has neither actual Worker exit nor termination join before completion.
Success, assertion failure, cleanup-only failure and simultaneous failure all
await both real exits and terminate-Promise settlements. Exact in-memory reversal
of the cleanup implementation hunk restores both missing joins. There is no
process-exit repair, observer-generated completion, or extra timer keeping a
missing join alive.

## Staged-source qualification

The explicit staged bundle includes its own readiness and diagnostic dependencies.
The evidence preload evaluates only the selected index JS sources, including the
index versions of the foreign loader and host imports, and redirects the same
source reads for diagnostic pins. It records SHA-256 per consumed selected source;
nested harnesses and Workers retain that preload. This is a targeted staged-source
check, not a copied checkout or clean-module claim. The retained b507 module is
used for the causal GREEN and exact-reversion RED. Physical source build results
are recorded separately. Checked PE loads remain checked.

The foreign entryless 5640 and validator 5592 drivers are untracked WIP and have
no existing generic suite-finally integration. They remain unedited and unadopted.
Their default invocations therefore still lack this new cleanup boundary. Passing
newly wired drivers does not retrospectively repair the ten historical rows or
qualify those two foreign drivers. A complete default-invocation repair of those
two would require publishing their foreign prerequisite files or a separately
owned entry-point change after their prerequisite publication. This is a remaining
integration blocker, not a reason to modify production or adopt their WIP.

Final gates, publication, manifest and resource/custody results are recorded below
when complete. No CI, performance, clean-module, Windows or browser parity claim
is made. Remote box ID, state, expiry, stop receipt and watchdog are all null.

## Final gates

Seventeen focused checks pass using selected staged sources: cleanup causal
controls, 5624 forced producer/predicate, four native 5548 variants, 5652
never-ready and enabled/disabled success, 5852 GREEN and exact-reversion RED,
5516/5548/5576 cooperative fresh snapshots, native 5576 serial/parallel,
authority retirement, caller retirement 5824, CLI retirement order, snapshot
codec/refusal gates and checked PE caller gates. The three integrated suites
record all six service Workers with actual exit and terminate-Promise joins.
The full Node 24 PATH locked build passes. No time limit was extended.

An initial staging-audit script exceeded Node's default subprocess output
buffer while reading the whole index listing; it staged nothing and launched
no runtime. The audit now hashes the index file. This setup failure is retained.
The expected assertion/deadline RED controls remain failures of fixture execution,
accepted only by their explicit causal proof harnesses.
