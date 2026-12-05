# TA authenticated source-byte bridge, December 5

Run `scratch/runs/ta-authenticated-source-startup-20261205T182951/` fixes the
filesystem side of the recovered source loader. This is Windows 98 WebAssembly
emulator compatibility engineering; inspection and ordinary input concern only
the emulated Total Annihilation game. No Wine reference was used.

`sourceFilesystem` authenticates and privately copies every supplied record,
then serves exact original source bytes for `readFileSync` and exact source
existence checks. It supports the encoding forms used by the original runner.
It neither transforms source text nor consults the live source tree. Unknown
reads require a separately restricted caller filesystem; without one they
refuse. The existing pinned-data wrapper remains responsible for module,
snapshot, media, system data and explicit runtime files. It has no new live
filesystem exception. Returned buffers and audit records cannot mutate the
private sources; closing the bridge retires subsequent reads.

The audit treats the observer's runner and bridge hashes together with all
14 COM runtime source-pin members. These are the same authenticated original
identities consumed by the private module loader, not invented historical
pins or hashes of today's source. All 118 original source paths, four original
module/save/argv/recipe pins, Node v24.18.1 and original media identities remain
unchanged. Supplemental maintained helpers have explicit fresh identities.
The original execution arguments retain their order, with no `--spawned-child`;
the historical preload prefix is parsed as data and never executed.

Thirty-five focused check groups pass, covering binary exact bytes, BOM/CRLF
and missing final newline, encoding forms, mutable caller records and returned
buffers, missing/mismatched sources, duplicate/noncanonical identities, default
refusal, explicit data delegation and an authored complete startup allocation
fence. The locked full build passes. No tracked test reads a retained run.
A separate run-local integration check executes the unmodified original CLI:
121 private modules load, all 27 original system/font mounts succeed, and all
16 startup hash reads match the original recovered records. A deliberate
constructor fence stops the first `WebAssembly.Memory` allocation; the original
CLI catch receives that exact error. No guest memory is allocated by this
probe. Its two desktop Workers and temporary directory close.

The typed persistent pipe returns a matching random nonce before allocation,
both in an inert proof and in the actual game scope. Exactly one fresh native
supervised attempt acquires slots 1 and 2, restores S25896 without a fingerprint
override, and returns sequential exact ping and PNG ACKs at batch 25896.
I personally viewed `restored-battlefield.png`: the eastern cliff, explored
clearing, red Core units and wreckage. This is a restored baseline, not a new
Hammer action or consequence.

The precise terminal blocker is external execution closure before gameplay
input. The outer command returns 143. The supervisor records incoming SIGTERM
at `2026-12-05T18:33:47.897Z`, about 42 seconds after native start. Its deadline
was still hundreds of seconds away; its disk guard did not trigger (sampled
minimum 5,300,228,096 bytes, floor 1,560,000,000). Node exposes no sender siginfo,
so the sender/cause beyond incoming SIGTERM remains unknown. The guest logs
orderly SIGTERM shutdown and exits 0; the native receipt reports no tracked
leaks. Exactly two controls were ACKed; no gameplay input or step was sent.
A later local recovery request file was never consumed and conveyed no command
to the closed scope; that local waiting helper was terminated. No game retry
or subsequent endpoint contact occurred. Exact launch, arguments, source/data
pins, journal, compressed terminal output and receipt retain the reproduction.
Useful Hammer reinforcement/maneuver and visible consequence remain OPEN.

Admission is bounded at 180 seconds, guest execution at 600 seconds with
15 seconds cleanup, and the outer watchdog at 780 seconds. All recorded owned
processes are checked absent, owned watchers/Workers/streams closed, temporary
desktop paths removed and slots released. The supplemental T-797f7d86 entry
records zero measurements and CPU null; the original recipe is byte-identical.
Historical 1730 UNKNOWN, environment UNKNOWN, transfer UNQUALIFIED and every
automatic-review-rejected action remain unchanged. No benchmark box, new
snapshot, WARP export, media/source-tree copy, worker or deployment occurred.
Box ID/state/expiry/stop receipt are null. Publication and final closure are
recorded before `result.json`, written last.
