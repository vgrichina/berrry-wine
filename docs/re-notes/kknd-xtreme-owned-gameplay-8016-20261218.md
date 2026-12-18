# KKnD Xtreme owned-unit control, worker 8016

Evidence is `scratch/runs/kknd-xtreme-owned-gameplay-20261218T8016/`.
The original restored Windows demo and all companion assets remain unchanged.
This task inspects game input only for Windows 98 emulator compatibility and
performance. It does not change game code or force game state.

Main was pulled first and was current at
`fad7c0f265aa6ee71cf3eac07ba19846a11056c3`. The retained experimental
`09a6cc6d…` module was not adopted. `compile-main.cjs` reads every WAT/WATX
source directly from this Git commit into the maintained compiler's in-memory
VFS, verifies the compiler inputs against Git, applies the normal protected
closure and canonical layout stamp, and validates the emitted module. The
result is 2,871,885 bytes, SHA-256
`7b44bfee1a637556d41bf16ff22024499370607ba3c8d6c47a805e35a062d8a6`.
No shared source or canonical build output is replaced. This excludes all
foreign uncommitted WAT, including the concurrent Spel optimization. The
prelaunch binary diff separately preserves shared host JavaScript changes;
compilation alone is not reported as a full locked build.

The earned menu route in [the recovery note](kknd-xtreme-recovery-20261218.md)
works on this canonical-source module. The original README specifies left
selection and left destination commands; right clicks deselect and right drags
scroll. No right-button action is used here.

## Matched owned-unit command

Both runs use identical original media, module, branch clock, 100000-block
batches, route and 4500-batch endpoint. At 3000 the pointer moves to the visible
infantry at (382,282); left goes down at 3100 and up at 3102. At 3300 the pointer
moves to clear ground (450,285). `matched-no-command` sends no further button
input. `command20` adds left down at 3400 and release at 3420.

Personally reviewed `pulse2/end.png`, `command20/end.png` and
`matched-no-command/end.png`: the selected infantry remains by (382,282) in
the matched control and reaches (450,285) in the command run. The claw hall,
cliffs, trees, vehicle and other infantry establish the fixed camera. The unit's
health bar and corner markers accompany the moved infantry. The destination
was empty in the earlier image. This proves an ordinary player command affected
the selected unit; passive movement alone does not explain the matched pair.
Both original scopes exit 0 with both output EOFs, no tracked leaks and no
resource veto. No emulator repair is indicated.

The initial `pulse2` trace records no DirectDraw kind 5/6 presentation between
3100 down and 3102 up. It does record normal mouse message delivery. Its
`--trace-host=get_async_key_state` observes no polling rows because the CLI
subsequently installs its renderer-backed function; that absence is not evidence
of absent game polling. The maintained `--trace-mouse-state` in `command20`
records physical held API answers `0x8001`, then `0x8000`, and zero after release,
plus several genuine DirectDraw presentations while held. These observations
do not establish that a longer hold was necessary for selection: the subsequent
successful command used the same two-batch selection pulse.

A further ordinary `return20` run commands the same selected infantry back to
(382,282), with the camera and landmarks fixed. Its personally reviewed endpoint
corroborates a second distinct response. This run also traces the original
two-batch selection: `0x8001` then `0x8000` are returned before release, and no
kind 5/6 presentation occurs during the hold. The pulse spans actual input
polling and successfully selects this infantry despite not spanning a present.

The first earned-seed preflight refused before spawning a guest because actual
available RAM was below its 3.9 GB threshold. No failed process was resumed and
no snapshot result is inferred from that refusal. The fresh `earned-seed2` scope saved batch 5500 before closing. Its 4,733,882-byte
original snapshot is SHA-256
`e8154b8b0e0639e800308e07c5f84b2dbc56e44caf18337e479fb7e1a0c55065`.
The save contains two instances and 21 Host parts. The wrapper nevertheless
exited 1: the source observer incorrectly rejected the installed, untracked
`pngjs` dependency at exit, before writing its source report. This failure
remains frozen, with both EOFs, no tracked leaks, minimum observed available
RAM 3,637,182,464 bytes and the original save/PNG/logs. It is not relabeled
successful.

A separate read-only authentication passes all 25 chunk hashes, original
module identity, batch and full 512 MiB memory extent. The first read-only
checker incorrectly assumed 64 KiB WASM pages in MEMM; the actual snapshot
codec uses 4 KiB pages. Its assertion failure is retained, and the corrected
ordinary checker passes. No guest state or snapshot bytes changed. The
source observer's installed-dependency classification was separately repaired
and tested with actual pngjs and the modified shared guest-thread host: all
29 compiled source pins and the exact Git replacement patch reconstruct
byte for byte. This helper repair changes no emulator code.

The fresh ordinary A/C/R verifier now passes from this exact earned seed,
with the original input argument retained. At 5530 both continuations match
all 512 MiB of memory, all 5150 globals in each of two instances, every Host
part, all 5116 import crossings and their digest, and the endpoint PNG. The
full endpoint comprises 25 chunks. The immediate load/save round trip also
passes every non-META chunk. Exact page-delta storage authenticates every
original encoded snapshot byte; it changes storage only. The personally
reviewed A endpoint remains the selected infantry on the original battlefield.
A, C and R exit 0 in 4492, 3339 and 1883 ms respectively; the outer supervised
scope exits 0 with both EOFs, no leaks or veto, and minimum available RAM
3,444,895,744 bytes. These local durations are operational observations,
not quiet-box performance numbers.

Every source actually compiled by the three fresh guest processes is pinned
and cold-recovered: 157 pins per guest plus six in the verifier, no dirty
tracked-source patches and no loaded-source changes during these scopes.
The original failed seed wrapper remains failed. The successful fresh
verification does not rewrite its history or substitute another save.

All current guest scopes are closed. Actual free disk is about 13 MB above
the 1.5 GB floor while Sam's already running CPU batch still needs output
space. Original WARP, suite acceptance and quiet numbers remain pending disk
and RAM coordination. No Boat box has been created. Telegram messages 5735,
5736 and 5737 report the control proof, honest save/observer failure and fresh
verified snapshot. No performance number or deployment claim is made.
