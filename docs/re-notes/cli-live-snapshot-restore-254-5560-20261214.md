# Authored CLI snapshot probe: guest 254, 5560

The additional 5544 probe made an invalid experimental assumption: its
`hold: true` branch would keep the guest alive until batch 5 Stop, with a live
thread at the batch 2 save. It did neither. This is authored emulated Windows
event/thread compatibility work; no real-system interception, original game,
Wine reference or Windows oracle was used.

Before edits, the retained EXE, WASNAP, module and execution fingerprint
reproduced fresh-load guest DWORD 254. The same fixture also returned 254 when
the original continued after saving, and in an ordinary run without any snapshot
flags. Native exit 0 and EOF are closure evidence, not guest semantic success.
All three guest failures remain retained and labelled as failures.

The exact identities are EXE SHA-256
`2791bf0436c10ebaaf52754f5d5b5667e2db566fde9fd92b6d66f124c3f77598`,
WASNAP `103d932131c48a7df92548e2af5c09113a59324f674f5676414f5c1438e4d4da`,
and module `9332f5b32d370f875b1ded3b3d9e984e8a9a9d6eda844f135275b7578e86cb9a`.
The CLI accepted the existing region mirror and unchanged saved fingerprint.
Fresh baseline JS hashes are recorded separately; this is not a claim that the
shared checkout was clean or identical to every historical JS input.

The old snapshot contains one exited T1 (guest DWORD 259), no live Worker SNAP,
and an unnamed manual event `0xe0001`, type 1, unsignaled, with one reference.
Main is inside its infinite WaitForSingleObject. The existing
`ThreadManager.checkMainYield()` dead-end event-wait fallback assigns result 0
when no thread remains active. The original trace explicitly records that wait
resuming at `0x401256`; the fixture's next instruction unconditionally jumps
to its failure block, which calls ExitProcess(254). This is not a failed
GetExitCodeThread assertion or a Stop join. The fallback clause is byte-for-byte
identical in the parent of retirement commit `b26161810` and current code.
The missing exited Worker instance also explains the restored final diagnostic
dump error; it does not demonstrate a missing live guest thread.

An unsignaled infinite wait with no producer is a valid Windows program, but it
cannot qualify a live-thread snapshot round trip or this emulator's Stop timing
under that existing fallback. This task does not fix or claim Windows parity
for the broader dead-end wait behavior. It establishes no restore-specific
state loss, new non-hermetic boundary, or retirement regression. No production
code, refusal, fingerprint, assertion or old fixture was changed.

The separate maintained fixture `test/helpers/cli-live-snapshot-5560.cjs` uses
public CreateThread, Sleep, a bounded named auto-reset event wait, a message queue,
GetExitCodeThread and CloseHandle. A real producer sleeps across batch 2, posts
one message, signals the event and completes with DWORD `0xfedcba98`. Main checks
the message and auto-reset consumption, joins the thread, then uses ordinary
bounded Sleep barriers so batch 20 saves after thread completion with the handle
and event reference retained. Main ultimately returns guest DWORD 37.

`test/test-cli-live-snapshot-5560.cjs` runs original and fresh live/exited
restores. It checks actual saved manager TID 1/slot 1, public Windows TIDs 1 and
2, one authority reference, live wait state, exited DWORD, saved EIP, ESP, EBX
and main wait/return context through the exact module's public exports. Guest
assertions and all 64 observable memory bytes agree, with one prefix, suffix,
message and final completion. The exited checkpoint has no fabricated Worker.
The saved Worker context is decoded for inspection only; it is never run by the
inspector. Actual CLI execution uses normal boot/loadPE and snapshot adoption.

Checksum-valid state-loss and context controls erase the saved prefix or rewind
the actual EIP global to the producer entry. Both are detected by guest failure
254. Early Stop and real cancellation of a fresh restored runtime cannot pass
the semantic oracle or fabricate guest completion. Every constructed Worker
has a constructor label, actual exit and terminate-promise join before parent
EOF. Stale namespace/lease fences remain covered by existing retirement tests.
Exact production reversion is inapplicable because there is no production fix;
the unsaved old fixture is the causal counterfactual for the reported failure.

Serial and parallel CLI cases pass on the current shared module. The retained
5544 module also passed the bounded serial scenario before the added EBX/main
context checks. Focused retirement ordering, authority/API, codec, format,
refusal allowlist, session preflight, settle, native primary and live primary
snapshot tests pass, as do the main-EXE TLS 5516 and callback continuation 5504
snapshot regressions. Node 24 PATH locked full build and LoadPE caller gate pass.
No DLL-TLS or namespace feature was added.

Evidence is `scratch/runs/cli-live-snapshot-restore-254-20261214T5560/`:
`diagnosis.json`, old failure scopes, bounded scenarios, negative controls,
source/module/mirror pins, receipts, failed harness-development scopes and final
`result.json`. All native scopes are finite; tests reserve two nonblocking
emulator slots, check disk/RAM admission, and retain actual waits and output EOF.
No remote box was created (box ID/state/expiry/stop receipt are null).

Publication uses an explicit three-path local commit and the required immediate
strict-SSH normal pull/push sequence. The existing foreign `lib/host-imports.js`
worktree change can block normal pull; no stash, reset, alternate publication or
foreign repair is authorized. The final evidence records the actual outcome.
