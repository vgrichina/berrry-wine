# Watchdog census: complete the current boundary under process churn

The source prerequisite now records an explicit `COMPLETE_CURRENT` active
census instead of requiring a scan with no process exits. Every current PID
must have a complete bracketed row from the same scan. The registered watchdog
is authenticated again before the final enumeration. The existing narrow
all-six-ENOENT race, and fully read unrelated process exits, require fresh
affirmative directory/list absence. Original raw rows and errors remain
unchanged and durable before decisions.

Evidence: `scratch/runs/P2-watchdog-active-boundary-20261227/`.
This task allocates no guest, browser, emulator slot or Boat box, changes no
watchdog registration, sends no watchdog signals and makes no gameplay or
performance claim. Box ID/state/expiry/stop receipt are all null.

## Observed failure and smallest repair

The ten exact `watchdog-raw-2541914-2167251617290054-{0..9}.json` envelopes in
`P1-simcity-after-census-budget-20261227` were decompressed and verified against
their original byte lengths and SHA-256 values. The first has217 rows and18
ENOENT errors; the following nine have215 rows and six errors each. Each hole
has all six identity reads missing. Five of the ten second enumerations contain
no newly listed PID; the other five each contain one. Full per-sample errors,
absence probes, added/removed PID sets and envelope/raw hashes are retained in
`historical-ten-inspection.json`. The missing identities remain
**UNESTABLISHED**. These old samples have no fresh boundary authentication and
are never promoted to success.

The historical failure remains ten incomplete observations exhausting count10
over a458ms raw timestamp span, not a proved750ms deadline exceed. Its141-PID
closure and seven released leases, the earlier Cave failure and every older
failed scope remain unchanged. No old runtime or endpoint was retried.

`tools/watchdog-census.cjs` now adds `raw.boundary` to every collected sample:
fresh complete watchdog reads, fresh probes of unread or subsequently absent
PID directories, and a closing numeric PID enumeration. A second enumeration
after the original row reads identifies disappeared fully read processes.
After the entire raw observation has been
durably recorded and guards checked, the gate validates the original rows,
the narrow race predicates, the fresh expected identity and complete coverage
of the closing list. A newly present PID without a complete row forces another
full scan within the original limits. No process row is carried across scans.

A complete boundary returns `activeCensus.status === 'COMPLETE_CURRENT'`, its
enumeration time, exact PID list, resolved absent PID list and authenticated
watchdog identity. A raw hole alone never authorizes success or fork/exec
credit. Legacy complete rows without boundary evidence also refuse. Legacy
narrow incomplete race observations may only permit bounded resampling.

Known watchdog candidates in an incomplete sample still refuse, including
inherited candidates. Expected or tracked loss, partial reads, malformed data,
permission/I/O errors, reappearing missing PIDs, PID reuse and genuine duplicates
retain strict refusals. A fully read process can be resolved as absent only if
it is neither expected, tracked nor a watchdog candidate, its directory probe
affirmatively returns ENOENT, and both later enumerations exclude it. Its full
identity remains in the raw evidence; no exec credit follows. A process lost
only at the last enumeration still refuses for lack of prior absence evidence.
Unresolved new
PIDs still exhaust the original count/time bound. The750ms caller observation,
1000ms parent, maxObservations10, interval10ms,250ms sampler, exact UID/root/
argv/start checks and resource floors/caps are unchanged.

The [Linux procfs documentation](https://docs.kernel.org/6.12/filesystems/proc.html#process-specific-subdirectories)
defines per-process directories and explains that a process can exit and its
PID can be reused; open proc descriptors do not prevent reuse. This receipt is
a covered, bracketed procfs scan closed by a fresh enumeration, not an atomic
kernel snapshot or a guarantee about future process creation. ENOENT alone
establishes neither identity nor exec.

The actual failed caller was also inspected: `preload.cjs` installs
`tools/h3-scoped-git-source.cjs`; its pinned source reader uses `execFileSync`
for Git blob reads, while `admitted-owner.cjs` launches separate Node preparation
children. Those call sites can create short-lived processes alongside census
collection. They are a possible contributor, not identification of any missing
historical PID. No name/parent blacklist or source-reader change was introduced.

## Qualification and integration

The existing unit-tier regression is discovered and passes151 focused checks.
Authored procfs read sequences cover completion despite all-six-ENOENT churn,
new current PID reconciliation, a newly observed genuine duplicate amid churn,
known candidates, expected/tracked loss, reuse, partial/malformed data,
permission/I/O faults, unchanged exhaustion/deadlines, and exact raw retention
before guards/refusals. Collector controls exercise the new fresh read/list
failure paths as well as the decision logic. Tests never read retained runs.

Earlier actual read-only checks authenticated the registered
94040/start184463216/UID1000 watchdog at the exact repository root and argv.
The first returned `COMPLETE_CURRENT` for214 PIDs in one observation; its1000ms parent
joined normally in67ms, child exit0/signal null, transitions empty and signals0.
`live-raw-0.json`, `live-parent-join.json` and `live-readonly-proof.json` retain
the complete fsynced observation, exact readback and normal join. This is a
current idle census proof, not proof of progress under churn. An intermediate
source revision also passed a212-PID/96ms idle check; both remain retained.

The final source passes a bounded real procfs churn qualification in
`controlled-churn/`. A separate finite Node controller owns four non-watchdog
fixture children, permitting normal reaping while the synchronous collector
reads procfs. The fixture uses actual fs reads, directory probes and lists;
its narrow I/O wrapper schedules its own children but fabricates no process
data. Observation1 retains six ENOENT reads after a child normally exits before
its row, a fully bracketed unrelated child that normally exits before the later
enumerations, and a NEW current child created after initial discovery. The
new PID prevents acceptance. Observation2 again retains six ENOENT reads for
another normally exited child, fully reads the new PID and returns
`COMPLETE_CURRENT` for210 current PIDs. Both raw observations are durable and
exact-readback verified before guards or decisions. Missing-row resolution
earns no transition credit.

The collector's unchanged1000ms parent joins exit0 in223ms, with the helper's
750ms/count10/interval10 settings unchanged. The controller and all four
fixtures also join exit0/signal null; all six fixture/controller/collector PIDs
are absent after qualification. `qualification-proof.json` records exact source
SHA-256, current census, joins and absence assertions; `collector-proof.json`
retains actions and known fixture identities. These deliberately created
fixture identities do not identify any historical missing PID. The authored
regression exercises this same two-scan workload plus failure controls.

Initial test-adaptation failures and earlier passing source revisions/FULL logs
remain retained. An expected observation-count assertion changed when the
collector gained a complete boundary; a recorder-mutation control also needed
its guard fixture corrected. Neither was a guest run. The final focused and
locked FULL receipts bind the final source; earlier passes are not substituted
for them.

Integration recipe:

1. Repin the published helper and requalify the affected actual caller paths.
   Preserve the existing750/1000/10/10/250 settings and all resource guards.
2. Keep the durable raw recorder lossless, exclusive and awaited. It must retain
   the entire new `boundary` object and original errors before returning.
3. Require the returned `activeCensus.status` to be `COMPLETE_CURRENT` in the
   caller qualification receipt. Synthetic collectors must supply explicit
   boundary evidence; do not decorate historical raw samples.
4. Recheck new-PID/duplicate, incomplete/partial/error, count/time and parent-join
   controls, then freeze the new helper/caller hashes. A separate ROOT native
   AND browser handoff is still required for any fresh P1 runtime allocation.

Normal Node24 locked FULL passed, exit0; its complete output, including any
wall-time warning, is retained without changing any budget. The focused and FULL logs and
publication receipts are retained in this run; the final result records their
exact status and source/log hashes. The18
foreign tracked changes are preserved byte-for-byte, including their binary
diff. No foreign WIP is adopted by this source commit.
