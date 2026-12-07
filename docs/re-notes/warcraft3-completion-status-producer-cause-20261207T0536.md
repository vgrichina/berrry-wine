# Warcraft III Prologue: executed request returns before status 12

Run: `warcraft3-completion-status-producer-cause-20261207T0536`. Original-game inspection and ordinary guest input here are Windows 98 emulator compatibility engineering only.

The sole original execution strictly restored the supplied selector checkpoint, executed the Prologue request helper, obtained indexed service 14, returned 1 through its conditional virtual-call path, then delivered completion status 12 to the known receiver. The instruction that stores 12 and a concrete missing emulator behavior remain unobserved. No source fix is justified. The generic request-error text does not establish a network cause; the mission was not reached.

## Executed boundary

The prior [0500 note](warcraft3-prologue-request-error-cause-20261207T0500.md) established the completion receiver and lookup, but not the request returns. This run began with narrow offline call-site/dataflow analysis, then armed 16 sites with 32 expressions each and one global 256-record cap. A task-local, read-only host observer covered the main and all cooperative WebAssembly instances without guest writes, forced calls, timer changes, or emulator source edits. Immutable per-instance call tokens captured entry return addresses and expected return ESP; both required call/return pairs matched.

Game.dll preferred addresses below relocate by subtracting 0x6f000000 and adding its actual base 0x561000. Ordered records in `probe-analysis.json` establish:

| Record | Executed site | Observation |
| --- | --- | --- |
| 142 | helper 0x6f2dc920 | Main-instance entry; receiver 0x0e6600b0, captured return 0x84c414. |
| 143, 148, 149 | builder 0x6f2daf40, return 0x6f2dc980, branch 0x6f2dc98b | Builder returns EAX=1 and execution continues. |
| 154 | wrapper 0x6f4c3470 | Captured return 0x83d9bc and expected ESP+4. |
| 157 | lookup return 0x6f4c349e | EAX=0x0e5b00b8, a nonzero service result from indexed-service lookup via EXE ordinal 497 at 0x439030. |
| 160 | post-virtual-call landing 0x6f4c34b2 | EAX=1. The nonzero lookup, intervening conditional call through vtable+0x58, and executed landing establish that path returned 1. |
| 161 | wrapper return 0x6f2dc9bc | EAX=1; instance, return address, and ESP match its entry token. |
| 162 | helper return 0x6f2eb414 | EAX=1; return token matches, including ESP+48 for ret 0x2c. |
| 211 | completion callback 0x6f2db150 | ECX event=0x074ffb4c; event+0x14 already contains 12. |
| 220 | consumer 0x6f2eb5bd | EBX is the same event, event+0x14=12, ESI is the same receiver. |

The helper's return 1 is request acceptance, not proof of mission or eventual completion success. Static event 0x40090073 registration and candidate emission sites are retained separately; static candidates do not identify the executed status producer.

The exact virtual target was missed: the 0x6f4c349e sample precedes mov ecx,eax, but its tuple asks for [[ecx]+0x58], rather than [[eax]+0x58]. Main TLS service-table slot 14 was null both before the request and after the diagnostic save. An offline read of the observed service address in the saved state also does not retain a valid target; it cannot substitute for an at-call observation or prove why the bytes differ. These gaps are explicit in `offline-saved-v3/dataflow.json`.

The cap retired all probes at 256 records: main 228, coop-3 28, other registered instances zero. Indexed-service entry/return sites account for 237 records, dispatch for eight, and the eleven request/builder/wrapper/completion observations for the remainder. The required consumer was observed before the cap, but the unrecorded tail is unknown. A future authorized investigation should concentrate the record budget on the actual service vtable target and status-writing dataflow; this run makes no absent-event claim.

## Sole original and snapshots

Direct 0500 selector batch 1595, 21,208,589 bytes, SHA-256 `1600571e8e875ae2922a5c9740a06a2863f2cb2e20faf891ea2eb8c9c8afe60b`, restored successfully: 19,800 pages, 12 instances, 19 parts. The exact full selector argv was used, including software GL/GPS, cooperative execution, seed 12189, --value-probe and --value-probe-records=256. There was no prefix boot or unused-ancestor gate.

The personally reviewed selector PNG shows the Prologue selection. One ordinary click at 433,155 held for 120 batches, released for two, then advanced 150 neutral batches. The second personally reviewed PNG shows the game's request-error dialog. No dismissal or repeated neutral-black capture followed. All probes were retired, then a quiet diagnostic save succeeded at the first next batch, 1868 (one of the allowed 40). Total: 273 advances, one balanced choice, two PNGs. No mission checkpoint was earned.

Diagnostic `native-v3/original/completion-cause-diagnostic.wasnap`: 16,369,079 bytes, SHA-256 `f6724ab738d4c70b7555dd8fc91f72a9e1d365ac9f7a4163b06ce37b9b5d0682`. Its 23 container chunks and trailer were checked offline. It contains the error modal, not a mission. Runtime restore of this new diagnostic is untested; a second original was not run. Exact selector and diagnostic recovery argv are in the run's two recovery-command JSON files.

## Qualification, historical failures, and closure

Before original input, the actual native STATIC-window fixture qualified all serialized queries, the complete 640x480 origin-zero coordinate family using edges/interior/known points, ordinary keyboard input, all 24 mouse edges with both Dequeue and Dispatch lParam matches, four PNG serializations below 4 MiB, probe arming/cap retirement, quiet save, and normal quit. Native records reached 256 across main/cooperative instances with 36 immutable pairs. A fresh native strict restore then armed probes after initialization and observed 160 cooperative records and 80 pairs, saved again, and quit normally. Nine offline bounds/serialization cases passed.

Historical authored failures remain unchanged. The first native observer subclass broke snapshot serialization with an unlisted class; that scope closed unsuccessfully with both EOFs. A new fixture retained the production prototype and saved/restored normally, but EDIT's synchronous mouse-up route did not meet the requested Dequeue/Dispatch family proof. The final new STATIC fixture supplied that proof. Initial offline Git reads hit ENOBUFS; a new offline version raised its read limit. An initial saved-memory reader used the wrong page width; it failed its native gate, and new readers use the actual 4 KiB pages.

One qualification ordering mistake is retained explicitly: an authored offline reviewer incorrectly required the restored native scope to reach 256 rather than accepting its actual 160 records. The same foreground command nevertheless wrote the gate file, allowing the original to restore while frozen before the review correction. A new offline reviewer passed before any original arming or input, using the already completed full-native 256-record qualification and actual restored-native observations. No original was repeated and no closed endpoint was contacted. The offline saved-pointer reader's later unreadable target was recorded as unknown, not repaired into a causal assertion.

The detached controller survived foreground returns. The final original and all later native scopes used normal quit with physical inputs up and queue zero. All six runtime scopes have both stdout/stderr EOF, gzip finish and fsync receipts; all 18 recorded runtime/controller/watch PIDs are absent. All controller children joined and the single weighted slot was released. The failed first native scope is not relabeled as normal quit. Minimum observed home free space was 10,446,733,312 bytes. Queue admission was finite (900 seconds) without preemption, with a 60-minute task deadline.

## Evidence and recovery

Evidence remains under `scratch/runs/warcraft3-completion-status-producer-cause-20261207T0536/`; selected original images are `native-v3/original/actual-selector.png` and `actual-prologue-response.png`. Primary evidence is `probe-analysis.json`, `native-v3/offline-review-v2/qualification-review.json`, `postflight.json`, and `recovery.json`. The task-local scripts and authored fixture inputs have retained patches/hashes. Runtime recovery reconstructs 126 observed repository inputs in memory from Git c48e7c80e6bcec288439bc61610c3bc7c25463c5 plus exact patches and verifies 22 npm files using the pinned pngjs recipe. The exact module SHA-256 is `ae53031bfa42c3c98c7ad392ad1204c80c9a5ca4054dbe08586816f90fcc6f0c`; its 153 compiler inputs and twelve media hashes were checked against 0500 recovery. No source-tree or media copies were made. The observed read audit covers synchronous fs.readFileSync calls, not every possible I/O mechanism.

Only this note is committed. No emulator source changed, so no source build was needed. CPU and FPS are null because no valid performance measurement was taken; the unique per-game perf entry records the unresolved compatibility result. No Boat box was created (ID, state, expiry, creation/deletion times and stop receipt are null). LF20320 frozen producers/rejected actions and parts, protected peer work, and foreign WIP were preserved read-only. No automatic-review rejection occurred in this task.
