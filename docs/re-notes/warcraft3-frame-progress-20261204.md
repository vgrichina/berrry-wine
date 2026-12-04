# Warcraft III: hit-test and button delivery, 4 December 2026

Evidence: `scratch/runs/20261204-warcraft3-frame-progress-2315/`.
Guest disassembly and input here serve only to implement the Windows 98
emulator contracts needed by the unmodified original demo.

The December 2 render-static plan selected the unobserved hit-test-to-button
boundary, rather than a demonstrated missing rendering operation. This task
falsifies that candidate on its fresh admitted module. It does **not** establish
a causal emulator defect, and makes no speculative production repair.

The predecessor's sparse `strncmp`, CRT floating format, `_clearfp`,
`_control87` and `_ismbcspace` repairs are already present. The original-free
controller controls pass 13 tests, the sparse-page public comparison regression
passes 67 calls, and floating formatting on the admitted module passes 63
public IAT/argument/ABI/guard/dialect checks. Two existing tests fail during
fixture setup: `test-getmessage-hardware-input-filter.cjs` lacks a
`vsock_pump` signature seam, and `test-input-consumption-state.js` lacks an
`onFailure` binding. Neither failure exercises the proposed contract. Their
original assertions and source were preserved.

The required fresh `flock /tmp/wine-build.lock bash tools/build.sh` passes.
All 152 compiler-input hashes match both launch admissions. The actual module
is SHA-256 `1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`,
2,636,446 bytes. It was retained from this successful current-source build;
no historical module, snapshot or WARP was executed. The 12 registered original
payload paths exist, totaling 110,032,890 bytes. No download or media change
was needed. Exact Git, binary dirty patches, compiler facts and launch vectors
are retained; no source-tree or media archive was made.

The diagnostic keeps the predecessor's ordinary 7500/7520 moves,
7560/7600 button edges and 7900/7920 S pair. It observes public message APIs,
input delivery and stack information in 7480..8050. Software GL/GPS,
cooperative threads, seed 12189 and 20,000-block batches are unchanged.
The pre-input image was personally viewed: the original 640×480 main menu,
with Single Player at the expected point. It is not gameplay.

At batch 7560, the host dequeues `WM_NCHITTEST` for HWND `0x10001` with
screen lParam `0x00710222`. `PeekMessageA` and `GetMessageA` return it.
`DispatchMessageA` call 787828 has ESP `0x074ffd54`, return `0x0041c3a9`.
The actual guest path calls `DefWindowProcA` (787830), returning `HTCLIENT=1`.
The next original outer-pump `PeekMessageA` (787831) has ESP `0x074ffd44`
and return `0x0041c3c4`. Original executable disassembly connects that call
directly to the loop after DispatchMessage returns. This is stronger than
dequeue or handler-exit alone: the outer guest pump resumed with its stack
restored. The requested instruction range covered obsolete initial WndProc
`0x0040d010`; it produced no direct active-WndProc return trace. That limit
must not be hidden.

Both button edges subsequently reach public DispatchMessage at batch 7607:
down call 794361, up call 794538. Their following outer-pump calls 794535 and
795399 again use ESP `0x074ffd44`, return `0x0041c349`. The S key edges also
reach DispatchMessage at 7900/7921. `analysis.json` checks these relationships
against the retained log and identifies its inference and trace limits.
There is no established hung hit-test, missing button delivery or need for a
synchronous-send repair. Root frame-construction completion was not observed.

The down and up were dispatched in the same batch, after the release had been
scheduled at 7600. This does not demonstrate a held press across game updates,
nor prove that timing caused the missing activation. The single subsequent
ordinary attempt therefore changes only that timing: down 7560, up 7800,
captures before/held/after, no S pair. It remains ordinary renderer input,
without instruction/API tracing, guest writes, forced calls, invented frames
or readiness substitutions. A synchronous-file-read audit checks its actual
source/media/module reads against launch pins; that audit does not cover every
possible I/O mechanism.

The diagnostic was externally SIGTERM-terminated at 23:24:39 UTC, before its
8400 transition capture and 9000 batch limit. The sender is unknown. Its
supervisor reports exit 143 and `leaked:false`; this is not a game success,
guest crash diagnosis or completed transition result. That scope was closed
and no endpoint was contacted afterward. The ordinary scope is a separate,
explicitly authorized attempt, not resumption of the failed scope.

Each emulator scope uses the common weighted slot wrapper (one slot for this
512 MiB app), finite native supervision and an actual `/home` 6 GB disk guard.
No audio source was edited, worker spawned, Windows/Wine reference run,
performance claim, benchmark box or public deployment made. Box ID, state,
expiry and stop receipt are null. `result.json` is written last.

## Ordinary result and remaining boundary

The one ordinary attempt completes all 9000 batches with native exit 0,
`leaked:false`, and no guest-null diagnostic. The held image at 7700 and
post-release image at 8000 were personally viewed: both retain the main menu
with Single Player highlighted. Their hashes are identical. The end image
was also personally viewed: the right-hand main-menu buttons have disappeared
and an empty panel occupies the left side, with an empty lower-right panel.
No profile text/edit/buttons, mission HUD, world or unit response are visible.
This is an incomplete Single Player transition at the finite bound, not a
completed profile screen, game crash, proved hang or first mission.

The final main PC is `0x0165eb36`, not zero. The logged Mp3dec.asi DllMain
`0x016617f5` and its original entry RVA `0xa7f5` map this sample to original
`0x26f07b36` in the decoder. `pc-map.json` preserves that arithmetic. A single
PC does not establish an audio defect, wait cycle or failed construction
contract; no audio implementation was changed. There was no instruction trace
of root construction in the ordinary run, so the former CancelPanel/CancelButton
null must not be assigned to this outcome.

Current boundary: **W3-SINGLEPLAYER-TRANSITION-BOUND-20261204**. The preserved
ordinary command reaches a non-null incomplete transition by batch 9000.
The next unresolved dependency is completion of that transition and live
profile controls, after a demonstrated returning hit-test and button delivery.
The first unsupported emulator contract remains unidentified. No production
compatibility fix or new tracked regression is claimed: the evidence does not
justify either. Timing alone is not proved causal, because the diagnostic
was externally terminated and has no terminal comparison image. A future
investigation must observe construction/activation progress in this current
lineage; it must not repeat the rejected hit-test hypothesis or infer a
decoder repair from the sampled PC.

The ordinary read audit records 227 reads / 185 unique paths, including the
exact module, and verifies all 193 reads covered by the launch pins. All loaded
project JS sources still match their observed hashes at closure; the one
untracked loaded helper has an explicit new-file patch. All 12 registered
original files are unchanged. Only an unexecuted `tools/wasm-replay-profile.cjs`
changed in the broad postflight inventory. The first audit helper exceeded
Node's default `git ls-files` output buffer; limiting the inventory to relevant
source paths corrected this offline bookkeeping error without another game run.

All four supervised VM scopes (two controls and the two original attempts)
are closed with no leaks. The ordinary disk guard sampled a minimum of
6,806,851,584 free bytes. No gameplay snapshot, A/C/R, WARP or timing queue was
earned. The perf-suite recipe and blocker now record this bounded transition
and the superseded input hypothesis, remaining preparation-only. No further
original attempt was made.
