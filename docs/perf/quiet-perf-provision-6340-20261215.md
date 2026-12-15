# Quiet perf provisioning 6340: administrator counter works; replay packaging failed

The provisioning precondition is now demonstrated. On one new purpose-owned
quiet box, the existing configured `sudo -n` policy permitted the actual ELF
`perf` to open **`instructions:u` successfully**, with a raw nonzero count of
**172,669,463**, 100% counter running time, and exit 0. The workload receipt
confirms UID/EUID/GID **0** and `CapEff=000001ffffffffff`. The verbose event
receipt records `PERF_COUNT_HW_INSTRUCTIONS`, `inherit=1`, `exclude_kernel=1`,
`exclude_hv=1`, and successful `perf_event_open` returning fd **3**. Both
streams reached EOF and the owned native process exited. This establishes
hardware support and access under this configured administrator credential;
6304's unprivileged EACCES does not describe this result.

The policy was inspected with `sudo -n -l` before administrator execution. It
explicitly listed `(ALL) NOPASSWD: ALL`. The selected command was:

```text
sudo -n -- /usr/lib/linux-tools-6.8.0-117/perf stat -vv -x; -e instructions:u -- <absolute Node24> --predictable -e <bounded fixed-loop proof>
```

This is an argv representation: the semicolon belongs to the single `-x;`
argument. The full actual argv and credential receipt are retained. The
executable is the same verified ELF as 6304: perf **6.8.12**, 11,684,768 bytes,
SHA-256 `d00b2474d3ccbf15b06128e56251c97c66f615b8a7b0f89795f64ab77ad2eecc`.
No sysctl, paranoid setting, kernel, LSM, capability, credential, host policy,
foreign box or ops-box counter was changed. The VM's existing paranoid value
was 4. No guessed credential or alternate privilege path was used.

## Production batch failed before replay

The positive counter proof was copied back and SHA/length verified first.
The worker then attempted the prepared production FIFO/arena pipeline under
**the same sudo credential, exact Node binary, predictable flag, event and
inheritance settings**. Perf opened the event again (fd **5**) with counters
initially disabled. Before snapshot restore or guest work, Node failed:

```text
Error: Cannot find module './output-budget.cjs'
Require stack: gzip-transport.cjs -> gzip-reader.cjs -> production-arm.cjs
```

The inherited transfer manifest omitted that transitive dependency. This is
**the author's packaging error**, not a provisioning refusal or unsupported
counter. The attempt exited 1, with both EOFs and process absence recorded.
The counter remained disabled and reported `<not counted>`; this is not a
zero-instruction performance sample. No FIFO enable/disable acknowledgement,
arena mapping, complete END, guest run call or replay endpoint was earned.
The failed scope was closed without retry; no second box or archived-box
resume was attempted.

There are **zero accepted A/B/null samples**. The requested usable-counter
branch of the task is therefore incomplete: the environment proof succeeded,
but the production matrix did not. The 18-trial plan remains prepared, not
executed. Instruction/CPU distributions, null noise, uncertainty and win/loss
are null. No app gate, optimization code, measured-loss entry or Spelunky
acceptance follows. `COORD-UOPGATE-SWEEP-20261214` remains open.

After closure, a bounded local **loader-only** control reproduced the missing
module from the exact transferred dependency set. Adding
`tools/wasm-replay/output-budget.cjs` from sealed source `09cf3d1f…ee4b` made
that real require chain load successfully. A separate post-failure plan records
its SHA/length; the historical manifest was not retrospectively described as
complete. This control runs no guest, counter or benchmark. It does not
qualify the production FIFO, arena, full-state comparison or remaining
runtime dependencies. Native closure success/failure/timeout and invalid
counter parser controls also passed using exact Node 24.22.1.

## Scope and retained inputs

The prior 6304 contained manifest, sealed recipe/input pins and Git-backed
replay dependencies were authenticated before allocation. The retained
18-trial rotation is default / gate `{age:524288,arenaMb:12}` / default-null,
three repetitions per app. Every arm specifies the same snapshot,
`--snapshot-retranslate`, `--branch-clock` and `node --predictable`.

| Pinned input | Fixed work | This run |
|---|---|---|
| Elasto Mania READY `48a6361c…32a` | 1051..1291; 7,619 guest ms; 219 recorded presentations; 240 run calls | First arm failed before guest |
| Captain Claw READY `d478c69c…e2db` | 1500..1540; 8,609 guest ms; 58 recorded presentations; 320 run calls | Not started |

Capture source is `09cf3d1f5e4c91e88f5df41e8f1cba50e1b2ee4b`; Claw retains
its explicit `b271ac36…5a05` three-JS-file patch. The transferred module is
`5321ca17c1ec9b6616f8af7ab1a835db6837503d59211ad6816bf11455e81bc8`.
This is old pinned work, not latest-main or a current Spelunky run. Only the
module, snapshots, compressed WARP chain, replay dependencies and owned
runners were transferred; no game binaries or repository copy.

Prior producer full-memory/all-global, crossing, host-part, clock,
presentation and pixel proofs remain provenance, not a fresh 6340 replay.
Actual production FULL END, all instances/all globals/full memory, schema,
work counters, presentations, host parts and complete allocator/physical-UUID
bijection remain **unqualified** here. Raw hash differences must be retained
and explained; no masking, rewritten equality, partial-state equality or
physical UUID substitution is accepted. Prepared diagnostic code explicitly
keeps hash inequality and `equalWorkAccepted:false`; it never reached END.
Matching V8 TurboFan/SpiderMonkey Ion control/variant native captures were
not collected. They remain required for optimization acceptance; no gain is
claimed from the environment proof.

## Box and closure

The only box was **`bx_2szvunhc`**, named
`wine-bench-perf-provision-6340-202612150134`, AMD EPYC, four cores, x86-64.
The locked fleet check found zero active benchmark boxes before allocation.
Allocation reported creation at **01:34:55.035 UTC**; final GET reports
**01:34:54.598 UTC**. Fixed TTL was 10,200 seconds; allocation-based expiry was
**04:24:55.035 UTC**. An independent finite watchdog started before creation,
with its close promise registered before the create request and a fixed
three-hour outer deadline; no deadline was extended.

Node was **24.22.1**, embedded V8 **13.6.233.17-node.58**. jsvu installed V8
**16.1.168** and SpiderMonkey **163.0b4** (`JavaScript-C163.0`); their actual
version receipts and `lscpu` output are retained. Installation/version work
completed before counting. No local ops-box performance measurements ran.

Unique counter proof and the raw failed production receipt were copied back
and SHA/length verified **before** stop request **01:37:05.056 UTC**.
Operation **`stop_8d198dfc1e2524dc`** completed unforced at
**01:37:07.312 UTC**. GET verified **archived at 01:37:08.292 UTC**.
Archived counts as cleaned; no delete request or delete receipt is claimed.
The independent watchdog and driver each exited 0 with both EOFs and PID
absence verified; the board watcher also joined. No replay Worker objects
were created. No remaining owned box, endpoint, process or lock is held.

Evidence is `scratch/runs/quiet-perf-provision-20261215T6340/`: counter proof,
primary SHA/length backcopy, raw production failure and its verified backcopy,
lease/create/stop/archive and watchdog join receipts, prepared matrix, source
pins/diffs, loader controls, contained SHA/length manifest and final result.
Only this report is committed. Publication receipts preserve the actual
strict normal pull/push outcome; foreign WIP remains untouched.
