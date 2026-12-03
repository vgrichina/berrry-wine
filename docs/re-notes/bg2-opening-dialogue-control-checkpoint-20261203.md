# BG2 opening dialogue/control checkpoint attempt, 2026-12-03

**The single authorized CLI attempt failed before game startup.** My task-local
input inventory omitted the existing system-data dependency
`test/binaries/tlbs/stdole2.tlb`. The audit preload refused its read while
`test/run.js:3048` mounted `SYSTEM_DATA_FILES`, before the first ping ACK or
any guest step. This is a harness admission error, not a missing BG2 original,
named-wait failure, game stall or demonstrated emulator defect. No repair,
second launch, stale endpoint contact or refusal workaround was attempted.

Evidence: `scratch/runs/20261203-bg2-opening-dialogue-control-checkpoint/`.
Dashboard parent: T-c2cdfca7. The exact furthest visible state is **none**:
no menu, character, opening, Imoen dialogue, returned HUD, portrait selection
or movement was observed. No image was captured. Snapshot control was armed
in the launch arguments; no snapshot-save request, file, status-done receipt,
restore verification or performance capsule was produced. Saveability remains
UNKNOWN. This task serves original Windows 98 game compatibility/input
engineering inside the emulator; it does not capture real user input.

## Qualified prerequisites and finite scope

The installed absolute Node executable
`/home/user/.nvm/versions/node/v24.18.1/bin/node` passed the maintained
`callerClockDomain()` and real procfs guards before launch: Linux,
Node24.18.1, libuv1.52.1, null NODE_OPTIONS, valid boot ID and stable
`time:[4026531834]`. Executable SHA256:
`f3432a45b03b2da0d270095fdd8813dc34cbea73f5fc8b18c7a384b7cf9b333a`.
Launcher, locked owner, controller, CLI command and Node subprocess environment
use that executable; the CLI preload checked actual executable bytes/version/
uv/options. The additional planned CLI procfs confirmation after ping was
UNREACHED and is not claimed. No guard, version, clock domain or batch clock
was changed. The CLI retained batch clock, 10ms/batch and batch size100000.

Read the current instructions, Dashboard and required route/snapshot notes.
H3 explicitly stopped before launch and declined the runtime lease; the
bench-stop owner released its edits/build lease before this task acquired it.
An ordinary full locked build passed. The full build lock stayed held through
failed process closure, postflight and watcher join. The 512MiB app took one
free weighted slot (slot1); no priority or queue handoff was requested.

Before launch, command.json declared CLI600s, native deadline620s and total
cleanup630s, action-admission cutoff520s, independent quit570s, ACK45s,
30000 maximum batches, 2000 maximum step and 600 maximum commands. The
prospective single compact save allowed at most50 further batches. All of
those gameplay/save boundaries were unreached; the native game scope lasted
less than one second and never approached a deadline.

## Inputs, provenance and failed closure

All645 installed originals (850839386 bytes) matched the retained inventory
before build and after closure. BGMain SHA256 remains
`944db091d82c6144db8c9a21c085e4504bdc549fca8003c31e309646567bb98b`.
The ordinary build and strict provenance passed152 compiler inputs, with
compiler-before / actual compiler facts / compiler-after agreeing. Runtime
Git was `ca3e44c550024bbcc30a714646d5c46cd2b5952a`.
Canonical module SHA256:
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
The maintained snapshot transform was computed and hashed in memory only;
**no WebAssembly.compile call was observed** before refusal. No historical
module/snapshot was executed and no module, source tree or media was copied.

The run retains6095 source/dependency pins, full facts, Git binary diff and
relevant untracked-file patches, source/media/support postflight identities
and106 unique actually read source files. This is incomplete loader admission:
none of those successful checks retroactively covers the omitted TLB. The
first failed read remains in stderr.log; the unchanged failed preload and
controller are retained. The next prerequisite for any separately authorized
attempt is a complete system-data/font/loader dependency inventory before
launch; no such repair or new runtime is performed here.

One ping was sent, zero ACKs returned. CLI exit1, stdoutEOF and stderrEOF true;
explicit quit/matching ACK/stdin END/finish were **unreached**, not passed.
Both native wrappers preserve exit1, noLeaks and null polling errors. All
nine recorded owned PIDs are absent; the board watcher was joined. The outer
flock closed1 after postflight, with zero source/media/support drift. Both
owned slot and build lock probes succeeded after closure. This validates
cleanup, not gameplay. The separate publication watcher is also joined.

Minimum native-sampled free space was8291848192 bytes (>6GB); retained evidence
is below150MB. Result.json is written last after artifact SHA/size/physical
containment readbacks and note publication. No source/test/config/media change,
download, browser, WARP/replay, benchmark, worker, guest write, forced call,
control variant, imported save, Wine reference, deployment or automatic-review
rejection occurred. Box ID/state/expiry/create/delete/stop receipt are all null.
