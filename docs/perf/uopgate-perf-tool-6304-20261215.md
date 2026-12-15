# uopGate 6304: correct perf executable, actual permission refusal

The measurement prerequisite now has a concrete syscall result. On the one
authorized new quiet box, the actual packaged ELF
`/usr/lib/linux-tools-6.8.0-117/perf` reported `perf version 6.8.12` and
attempted `perf_event_open` for `PERF_COUNT_HW_INSTRUCTIONS`, excluding kernel
and hypervisor execution. It received **error -13 (EACCES)**; `perf stat`
exited **255**, with both output streams at EOF and the perf PID absent.
This replaces 6300's launcher-only failure with an actual permission verdict.
It does not establish whether the underlying PMU supports this event.

The executable's SHA-256 is
`d00b2474d3ccbf15b06128e56251c97c66f615b8a7b0f89795f64ab77ad2eecc`
(11,684,768 bytes). It was already installed on the box, so no package
installation was needed. Selection explicitly rejected shell launchers and
verified ELF bytes, real path, hash and successful `--version` before probing.
The probe ran as UID 1000 with no effective capabilities. The reported
`perf_event_paranoid=4` is supporting context; **the actual -13 error is the
permission evidence**. No kernel, module, capability, sysctl or host access
policy was changed, and the counter probe was not repeated.

The operator prerequisite is a benchmark environment whose existing access
policy permits this unprivileged user-space instruction counter. Provisioning
that environment is outside this worker's permitted host-policy scope. A
kernel-version match is not a demonstrated prerequisite, and unsupported
hardware is not the observed cause. CPU timing is not a substitute.

| Input | Authenticated fixed work | Performance disposition |
|---|---|---|
| Elasto Mania READY `48a6361c…32a` | 1051..1291; 7,619 guest ms; 219 presentations; 240 run calls | Inconclusive: no samples |
| Captain Claw READY `d478c69c…e2db` | 1500..1540; 8,609 guest ms; 58 presentations; 320 run calls | Inconclusive: no samples |

The complete 18-trial plan was prepared before allocation: default, gate
`{age:524288,arenaMb:12}`, and default-null, three rotated repetitions per
app. Every arm requires the same snapshot, `--snapshot-retranslate`,
`--branch-clock`, and actual `node --predictable`. **Zero A/B samples ran.**
Instruction and CPU distributions, null noise and uncertainty remain null;
no app gate or section-51 measured-loss entry is justified. The parent
`COORD-UOPGATE-SWEEP-20261214` remains **OPEN**.

The retained 6300 contained SHA-length manifest and both external input pin
sets were independently rehashed. The immutable recipes, complete compressed
WARP chain pins and prior independent complete-END replays were authenticated:
full 512 MiB memory and all 5,129 mutable globals per instance, one instance
for Elasto and two for Claw. This worker did not claim a new full replay or
copy prior artifacts into its own results. The authenticated producer
functional proofs retain equal guest crossings/digests, API work, all 21 host
part digests, clock, presentations, pixels and checked logical identity
bijection. Raw allocator and cross-process UUID differences remain unmasked.
Diablo's unknown incoming SIGTERM/no-END capture is not READY and is excluded.

Only own runner text was copied and revised. Named FIFO enable/disable
handshakes were exercised with two actual acknowledgements and a joined mock
peer; this is a protocol control, not a hardware measurement. Controls also
checked ELF selection, launcher rejection, successful/nonzero/timeout native
closure and missing/zero counter rejection. The arena mapping was corrected
to run only on the main instance, with age inherited and checked on every
instance. **The production perf FIFO and arena replay remain unqualified**:
counter access failed before they ran. The prepared consumer still has a
strict GHASH stop that can reject legitimate allocator changes; it must gain
an exercised logical-state comparison before future samples can be accepted.
No raw memory masking or whole-state equality across different policies is
claimed. These preparation limits do not weaken the actual syscall refusal.

Source pins are separate: capture `09cf3d1f5e4c91e88f5df41e8f1cba50e1b2ee4b`,
fetched origin `9c0edee3e2f164280c2ee71d05bd5a90692e4512`, and entry local
HEAD `e7ce5cdcff93a849642f60aa7c2f02a5d2006ec7`. The initial strict normal pull
failed on foreign `lib/host-imports.js` WIP, preserved unchanged. The relevant
capture-to-fetched source diff is retained separately; there is no current-main
runtime claim. The base module is `478c6deb…263c`; the exact transferred
snapshot twin is
`5321ca17c1ec9b6616f8af7ab1a835db6837503d59211ad6816bf11455e81bc8`.
Claw explicitly carries closed three-JS-file patch `b271ac36…5a05`.
No source tree, game binary or guest media was transferred.

The quiet box was **`bx_9rd3kp9z`**, named
`wine-bench-6304-202612150028`, AMD EPYC, four cores, x86-64. The preallocation
fleet check found zero active benchmark boxes. Allocation reported creation
at 00:28:09.947 UTC; final GET reports 00:28:09.551 UTC. Both are retained.
The fixed server TTL was 10,200 seconds, allocation-based expiry
**03:18:09.947 UTC**, with an independent finite watchdog started before
allocation. jsvu installed V8 **16.1.168** and SpiderMonkey **163.0b4**
(`JavaScript-C163.0`); Node was **24.22.1**, embedded V8
**13.6.233.17-node.58**. Matching V8 TurboFan/SM Ion native captures were not
collected because the required instruction measurement did not succeed.
ARM64 was unavailable; gate remains a runtime policy on the same module.

The initial remote-runner request received HTTP 400 before any
`command.started` receipt. The request used an oversized 8,000-second command
timeout; a corrected 600-second request on the same box succeeded. No second
box or counter attempt was used. The first failure and failed pre-result
download are retained, not overwritten. The driver initially left its
watchdog waiting after this setup failure; the same-box recovery copied the
unique evidence and verified its SHA-256 and length against the remote
runner's output **before** stopping the box.

Stop was requested at **00:28:59.621 UTC**; operation
`stop_3c9cfd2f6902b9ad` completed unforced at **00:29:06.619 UTC**.
GET verified **archived** at **00:29:07.031 UTC**. Archived counts as cleaned
up; no delete request was made. The watchdog wrote its finish receipt at
00:29:07.099 UTC, and its PID and parent subsequently disappeared. The parent
registered a child-close listener but, after the setup failure, did not persist
the watchdog's individual exit/EOF join receipt; that detail remains missing.
The enclosing driver command exited 1 and recovery command exited 0. Remote
version/setup/probe receipts retain individual process closure and both EOFs;
no replay Workers were created. No remaining owned box or process is claimed.

Evidence: `scratch/runs/uopgate-perf-tool-20261215T6304/`, particularly
`primary-evidence.json`, `primary-backcopy.json`, `runner-controls.json`,
`authenticated-prior.json`, `wasm-replay-6304-plan.json`, source diffs,
stop/watchdog receipts, final closure and contained manifest. `result.json`
is written last. Only this note is committed; author/publication status is
recorded in the run. Foreign WIP and frozen/parked/rejected source are untouched.
