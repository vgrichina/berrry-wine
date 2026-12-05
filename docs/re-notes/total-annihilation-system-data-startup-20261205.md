# Total Annihilation system-data startup, December 5

Run `scratch/runs/ta-system-data-startup-gameplay-20261205T181909/` fixes the
concrete missing authentication of `test/binaries/tlbs/stdole2.tlb` in the
original recovery entry. The maintained `prepareSystemData` API uses recovered
original `process-boot` and `font-substitutions` exports to prepare the entire
CLI system-data/font mounting set before guest launch. All 27 selected inputs
passed together. Fonts came from the original Git revision; stdole2 came from
the existing legitimate local system-data fixture (15,088 bytes), with a fresh
launch-context SHA-256 recorded in `system-preflight.json`. No historical hash
was invented. Original stdole32 is localOnly and absent; its absence is explicit
and preserved in the launch wrapper, matching the original CLI's optional rule.
No filesystem read allowance was broadened.

The sole fresh original attempt passed that mounting path, then exited 1 before
its first control ACK with:

```
UNPINNED_RUNTIME_READ /home/user/wine-assembly/test/run.js
at new ChildObservation (lib/cli-child-observation.js:36)
```

This is another recovery-entry authentication gap, not an emulator defect.
The original observer hashes the runner through its fs wrapper; the runner
already exists as authenticated recovered source but is not in the wrapper's
raw-data map. No restore, battlefield image, reinforcement order or observed
consequence was obtained. No second launch or stale endpoint reuse occurred.
The actionable next fix is to serve observer hash reads from the authenticated
source map, including the runner and observer's `__filename`, and audit
`comRuntimeSourcePin` and the remaining original startup source-pin reads
before the next separately authorized attempt. Do not serve live checkout
source or weaken the read refusal.

The unchanged 118-source recovery, pinned Node v24.18.1, original module,
S25896 snapshot, original argv and frozen recipe all matched before and after.
The argv has no `--spawned-child`; its fingerprint matched authenticated raw
META at batch 25896. All four original pins and the original media identities
remain unchanged. The retained original recipe still has CPU null and zero
new measurements; the supplemental perf entry records this exact endpoint.
Historical1730 EOF UNKNOWN, environment UNKNOWN and transfer UNQUALIFIED are
unchanged. No rejected action was reopened.

The persistent bidirectional pipe proved a random nonce before allocation,
both in a harmless proof and in the actual scope. Only matching typed replies
complete requests; launcher closure did not complete the pending ping. The
attempt acquired slots 1 and 2 through the previously proven bounded waiter,
with partial descriptors released between pair scans. Admission was bounded
at 180 seconds, outer execution at 780 seconds, native execution at 580 and
cleanup at 595 seconds after admission. The disk supervisor sampled a minimum
6,031,671,296 free bytes on /home, above its 1,560,000,000 floor.

Nineteen focused loader/preflight checks and the locked full build passed.
The new checks cover complete mount selection, explicit optional absence,
fresh pins, multiple required failures collected together and missing private
source refusal. The actual failed run additionally shows all mount reads
succeeded before the observer failure. Two original desktop Workers started;
their enclosing native process and every recorded descendant are absent after
closure, with both launcher streams at EOF and no native leaks. Controller,
watchdog, temporary desktop endpoint/alias and slot descriptors closed.
No box was created: ID, state, expiry and stop receipt are null.

Evidence includes pre/post identities, exact launch argv, access/Worker logs,
compressed terminal output, native receipt, focused test/build logs, relevant
source diffs and closure checks. `result.json` is written last. Existing peer
changes to `total-annihilation-demo.md` are preserved byte-for-byte; this
supplement records the current result without committing that unrelated WIP.
