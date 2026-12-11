# NFS III demo fresh first driving response, 2026-12-11

The original registered `nfs3_glide_demo` already works for this bounded
check. One balanced Up-arrow press increased the Corvette from **0 to 12 MPH**
and visibly advanced the player down the road. The run stopped immediately
after release and observation. No emulator repair or new regression test was
needed.

Evidence: `scratch/runs/nfs3-current-first-driving-runtime-fix-20261211T3696/`.
See also [the fixture notes](need-for-speed.md),
[original controls](nfs3-original-driving-controls-20261113.md), and
[the Glide route](need-for-speed-glide.md). Historical controllers, modules,
snapshots, captures and closed endpoints were not reused.

## Fresh route and response

The shipped demo automatically enters its selected race: original title and
Corvette loading screens, rainy Rocky Pass Hot Pursuit grid introduction,
cockpit countdown, then the live `Player 1` race. There was no intervening
settings/menu selection or attract-demo input. The reviewed cockpit was
stationary at race **0:01.37**, after `GO!` cleared.

The successful `autonomous/` scope sent exactly one continuous `keydown:38`
at batch 400000, held through three bounded 40000-batch steps, and sent
`keyup:38` at 520000. After 1000 release-processing batches the reviewed
capture shows **0:02.75, 12 MPH, 1.4 × 1000 RPM**, with nearer road markings,
changed road/building perspective and changed rear-view position. This is
about 1.38 seconds of displayed race progress, not a claimed wall-clock hold
or performance measurement. The host physical and async Up states remained
down at each intermediate boundary; the terminal observation reports
`physicalUp:true`. Ordinary input tracing records delivery to the NFS3 window
`0x18001`. No steering, additional accelerator press, lap or race completion
followed.

The driver then issued the normal controller Quit. Game, driver, native
supervisor and launcher all exited 0, both game output streams reached EOF,
and the native receipt reports `leaked:false`. All recorded process IDs were
absent at postflight and the owned slot was released.

## Earlier attempts and limits

The baseline press at `GO!` covered only displayed race 0:00.37–0:00.62 and
remained at 0 MPH. A separate fresh investigation covered 0:01.37–0:01.75:
RPM rose from 0.9 to 1.0, but speed remained 0 MPH. Both closed normally.
These are unsuccessful response checks, not demonstrated emulator defects;
the successful longer press does not isolate a precise minimum hold/start
threshold.

A third fresh scope's interactive pulse tool exited 143 before its final
step/release/capture receipt. That scope is **UNKNOWN**, not a driving success
or normal closure. No further endpoint commands were sent. Its verified owned
supervisor group received TERM; the native receipt records SIGTERM, a null
exit code and no tracked leaks. Game/driver/launcher terminal receipts are missing. The final
fresh scope moved the complete press/release/capture/Quit sequence inside the
supervised driver, removing the interactive pulse parent's role in completing
the sequence. An earlier slot-2 admission also failed before any guest launch.

## Identity and validation

Node **24.18.1** ran the locked canonical full build and eight focused suites:
Glide 2 ABI, Glide 3 ABI, batch clock, cooperative deadline clock, CLI input
timing source controls, control-input commands, Homeworld controller, and host
terminal shutdown. All passed. The LoadPE caller gate passed before publication.
There is no artificial RED/GREEN repair claim.

The freshly built module is SHA-256
`080a9482eade4953e08277d88cb5ae1a2cbb82bfbaeb2a09d80358bc341e755b`.
Its 157 compiler inputs and all 129 distinct tracked loaded CommonJS paths
match published main `1781d38b7eaaa093e46a371ca135245b7ea1b54b`.
The later main update before the final launches changed only the NFS notes.
Concurrent uncommitted SetParent work is preserved and is not in this tested
module; its relevant diff is retained separately.

All 135 fixture/manifest pins and 133 mount mappings were checked locally,
including the original EXE SHA-256
`0defab3eeb22ee4b6e0007a4d5b26a99d868008ba77e2b9bd3ef770e924548ad`,
the original renderer anchors, and the exact `install.win` preparation recipe.
The media were unchanged at postflight. The source URL/archive SHA-1 remain
recorded in the candidate manifest; no archive was downloaded or independently
rehash-verified here. Native installer acceptance remains separate and
unvalidated.

The registered `voodoo` selection, original media/settings/audio, cooperative
threads and default service clock at 5000 blocks/s were preserved. The CLI
reported unavailable WebGL and used its ordinary Glide software executor.
This is not browser/WebGL, audio-quality, installer, performance or broader
gameplay acceptance. Observation used ordinary UI and emulator API/source
state only; no original disassembly or guest patches were made. No box was
created: box ID/state/expiry/create/delete/stop receipt are all null.
