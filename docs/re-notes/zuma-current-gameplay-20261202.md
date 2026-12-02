# Zuma Deluxe: fresh ordinary Adventure, 2026-12-02

Fresh ordinary CLI gameplay passed visual review. The original executable reached
Adventure Level 1-1, Spiral of Doom, through its title screen and normal profile
creation. A mouse aim rotated the frog, one click fired a green ball, a green
group exploded, and the resulting cascade raised the visible score from 0 to
762. Perf capture is **excluded preparation**, with a precise disk-capacity
blocker. There is no accepted replay, CPU measurement, or benchmark box.

This continues [the Zuma investigation](zuma-deluxe.md), tasks T-a3c04bfb and
T-797f7d86. All evidence is ignored under
`scratch/runs/20261202-zuma-current-gameplay/`. The new nested suite entry is
`scratch/perf-suite/zuma_deluxe/current-20261202/zuma_deluxe/recipe.json`.
Emulated input controls only the guest game. No game state, profile, or config
was injected, and no emulator repair was made.

## Original media and current execution

The full existing 378-file inventory was hashed before launch and verified
unchanged afterward (`manifest-audit.json`, `media-after.json`). No game download
was needed. `Zuma.exe` is 1,290,240 bytes, SHA-256
`60bf0df7695914e4f8238b5c99f665b8484d3c0dea9378389f95244c9712446c`;
`bass.dll` is 102,196 bytes, SHA-256
`f2f2a653fd360751c71c9f89f74d4d9bb5356eb5471bf9e572794dd565dfb693`.
Two missing shared native fixtures, MSVCRT and OLEAUT32, were restored from the
documented VC6 redistributable source. `shared-restoration.json` records archive,
member hashes and provenance. The maintained initializer diagnostic test first
failed for the missing fixture, then passed after restoration.

Compiler input pins were taken before compilation, on actual reads, and after
compilation for 152 source inputs. Compilation used the current shared checkout,
base commit `b4502dadcab3bac2cbd23830ce7ab16612d1f520`, with exact dirty patches
retained in the run. The fresh named module SHA-256 is
`74e78fc66fa099c6f75fb4d4fe70ee597d5dbd17accd7b4f6353aa82adab7da8`.
The maintained snapshot instrumentation produced the actually instantiated twin
`5c5e300cfb045f5842e17748eeec199d31fdfa02c0a386402a4a7c2d9cacb89d`.
Runtime read/compile audits found zero pin violations in all three scopes; the
final scope recorded 545 distinct actual-read paths. No historical module or
snapshot was executed. Producer source readers were released explicitly before
the owner's publication; this task imposed no continuing reader hold.

The bounded maintained initializer observer recorded actual mapped filenames,
entries, callers and final outcomes before caller restoration. OLEAUT32 at
base `0x689000`, entry `0x695f98`; MSVCRT at `0x91b000`, entry `0x91e428`;
and BASS at `0x95f000`, entry `0x9b4043` completed with return 1, halt 2,
yield 0 and no fault. Raw final-scope observations are in
`ordinary3-initializer.jsonl`. The historical `0x989000` module-base report is
not a failing instruction pointer and does not describe this successful launch.

## Personally reviewed ordinary route

The maintained CLI used 1024×768, 512 MiB, cooperative threads, batch size
200,000, fixed tick increment 16.6666666667 ms and entropy seed 1234. Exact
arguments are in `ordinary3/ordinary-args.json`; ordinary control requests and
acknowledgments are retained alongside them. Batch numbers below are control
boundaries, not presentation counts.

| Batch | Reviewed screen or action |
| --- | --- |
| 800 | Title visibly says CLICK HERE TO PLAY before click (510,725). |
| 840 | Normal G, A, L keypresses entered profile GAL. |
| 870–1095 | Normal OK, Adventure (830,204), stage Play (918,727), instructions OK (894,727), Level 1-1. |
| 1275 | Active frog and moving chain; score 0, green ball in mouth. |
| 1276 | Mouse move to (220,550) visibly rotates the frog toward the green group. |
| 1281 | One click at (220,550), then five steps: green projectile visible beside mouth. |
| 1321 | Green group bursts; +40 and score 38 visible. |
| 1381 | Cascade displays +150 COMBO ×2, score 168. |
| 1501 | Further cascade displays +340 COMBO ×4, visible score 762. |

Selected proof images are `ordinary3/title800.png`, `active-chain.png`,
`aim-green.png`, `shot-green.png`, `match.png`, `score-durable.png`, and
`score-final.png`, all inside `ordinary3/`. No second shot was needed for the
observed cascade. The score 762 is the reviewed value at batch 1501, not a claim
that the score had settled or persisted across restart.

Two earlier scopes are retained honestly. Scope 1 ended after a task-controller
mistake submitted an empty request with a duplicate ID; it supplied only a black
early screen. Scope 2 reached the instructions through ordinary input, then its
supervisor received an unexplained SIGTERM (exit 143, no leaks). Its sender is
unknown; no emulator fault is inferred. Neither scope is gameplay or perf proof.
The final fresh scope above was launched under a detached finite supervisor,
with a tested launcher and request validator. No stale endpoint was contacted
after a scope was known closed.

## Saved S and causal perf exclusion

The final scope acknowledged snapshot S at batch 1502: 20,147 nonzero 4 KiB
pages, six actual instances and 19 host parts. Offline verification checked all
chunk hashes, reconstructed and hashed all 536,870,912 memory bytes, and compared
all 4,322 base mutable globals per instance against native values. Each actual
instrumented instance has 4,323 mutable globals; its extra run-depth global was
also checked as zero. `saved-state-proof.json` and the raw native global receipt
retain these results. This proves saved S integrity only, not S/A/C/R equality.

At the capacity observation, free space was 1,750,675,456 bytes. Above the
independent 1,700,000,000-byte guard this left 50,675,456 bytes, while the next
raw snapshot MEMM chunk alone required 82,538,504 bytes: a shortfall of
31,863,048 bytes before other chunks or logs. At 16:25:50.965 UTC the independent
guard observed 1,685,241,856 bytes and stopped the supervisor. The final scope
closed with exit 143 and no leaked processes. Later persistence and quit file
requests were unprocessed, so they supply no evidence.

No A/C/R, strict FULL tiny replay, or approximately ten guest-second full WARP
was launched. There are no complete END, guest-clock or actual-presentation
denominators to admit. No MARK count is presented as frames. The fresh current
suite loader rejects the nested preparation by default and accepts it only with
`allowPreparations`; `preparation-admission.json` pins that loader and refusal.
No quiet benchmark queue was entered and no ops-box timing was taken.

After closure the unique 90,272,788-byte saved S was losslessly compressed to
37,199,709 bytes, reclaiming 53,073,079 bytes. The decoded SHA-256 was checked
before removing the redundant raw file. Retained `ordinary3/gameplay.wasnap.gz`
decodes to SHA-256
`3d6925a586a19f466f56d8f4a16c36e3104c0ece16a326756c67e3d9e615e5ad`;
`snapshot-retention.json` contains the JavaScript recovery command. This is an
unqualified seed, not permission to execute a historical module later.

Resume preparation only with sufficient disk headroom, fresh current compiler
and actual-read pins, then all required memory/crossing/host/pixel/non-META and
actual-instance mutable-global comparisons at both endpoints. Tiny strict FULL
must precede a bounded complete full capture and loader admission.

The diagnostic tests, task-local launcher/request tests, fresh compilation,
media verification and offline saved-state proof passed. This publication changes
documentation only; no production-code build gate is claimed. Independent
cleanup verification found all 56 tracked process IDs absent or non-running,
all scopes closed, and no board watcher remaining. Box ID, state, expiry and
stop receipt are all null. Foreign work was preserved.
