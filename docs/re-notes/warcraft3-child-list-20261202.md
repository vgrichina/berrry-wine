# Warcraft III: early definition child-list investigation

T-121de89c / T-797f7d86, 2026-12-02. Original game disassembly and input in
this task establish what the Windows emulator must implement. They are
compatibility engineering, not security research.

Evidence: `scratch/runs/20261202-warcraft3-child-list/`.

This investigation follows the released
[first-frame author result](warcraft3-first-frame-failure-20261202.md).
Original Game.dll `0x6f010880` is `mov eax,1; ret 8`. It is a successful
callback, not destruction. A missing child after the subsequent parent walk
is not by itself a demonstrated emulator API defect.

## Original input and list contract

The locally registered original media was present; nothing was downloaded.
Game.dll SHA-256 is
`286823c37a1083e91f07d040e46a9df7af4c4952e01fcbba460589bd4e297654`;
war3.mpq is
`9e19d7ffb65054e4bdd3add7e26d70e16f063cdc20fa5b57639f3b9b7a196f9c`.
The original `UI\\FrameDef\\Glue\\SinglePlayerMenu.fdf` is 9482 bytes,
SHA-256 `be0b47d014bc30aa51f16d26d25794ad590f82a77d1601512b03e28ac1b6dc86`.
Its explicit root children are ProfilePanel, CancelPanel and MainPanel;
ProfilePanel has nine explicit children. The retained extraction/structure
recipe reads the archive in memory; no media copy is retained. Structural
reading is input evidence, not execution of the guest parser.

Original definition constructor `0x6f099ed0` initializes `def+0x40` to
`def+0x40` and `def+0x44` to its bitwise complement. Original child append
`0x6f09a310` allocates a 16-byte node and links it at `0x6f09a376..39f`:
previous tail from `def+0x40`, next from previous tail `+4`, previous tail's
`+4` to the new node, `def+0x40` to the new node, and node `+0xc` to the child
definition. The complemented sentinel is an intentional negative end marker.

Original parser `0x6f0924e0` registers a newly named child through this append
at `0x6f0925dd`, before parsing its body. The body dispatches each token at
`0x6f092949`, tests the handler result at `0x6f09294e`, and stops on zero.
Original nested Frame handler `0x6f09b7e0` calls that parser at `0x6f09b7f0`
and returns its pointer/result. This identifies a precise upstream boundary
for the next trace; it does not establish a violated emulator contract.

The definition name is a string object at `def+0x1c`. Original Game.dll
`0x6f428138` imports War3Demo ordinal 264, original executable `0x00431a30`:
it loads `[ecx+8]`, then that object's `+0x1c` string pointer. Therefore the
first append probe's `*ebx+36:s` is not a valid name read. Its raw records are
retained without interpreting those bytes as names.

## Fresh build and scope limits

The full build passed under `/tmp/wine-build.lock`, through the retained
`compile.cjs`. All 152 actual compiler inputs matched the before/read/after
pins. Canonical fresh module SHA-256:
`4443ed29a09ef87be2b8f2302cb5d0a283a5a7cce469039d5e4c88c2b003aa27`;
fresh named module:
`a836a51b9c677234c96377747ed8b841423ca6d90a5c570018e485485609f3fd`.
The DirectX source remained
`cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7`.
No historical module, snapshot or WARP was executed. No retired DirectX
patch, guest patch, forced return, invented child, synthetic registration,
gate relaxation or Wine reference was used.

Every original-game launch has a finite native supervisor, a disk guard and one globally
locked emulator slot; the registered app uses 512 MB. Exact commands,
source/media admissions, observed synchronous file-read hashes and native
receipts are retained. The read audit covers `readFileSync`, not every I/O
mechanism. The board watcher is separately owned and closed at finalization.

- `writer1`: failed in the host preload/desktop worker before guest startup; the pinned module
  was read. The preload wrongly assumed main-process arguments were present
  in workers. This was an observer setup error, not a game result.
- `writer2`: a data watch of a future, uncommitted heap address faulted while
  the guest was still at original executable `0x004013fe`. The watch's own
  `$watch_load` uses guest loads. This observation is contaminated and is not
  evidence of a Warcraft parser/API failure. That closed scope was not resumed.
- `parser3`: an overly early instruction trace reached its finite log-size
  guard before the target registration. Its closed log is losslessly gzipped,
  with streamed decoded size/SHA verification and a recovery recipe.
- `append4`: 1278 post-allocation, pre-link observations through batch 2014.
  At batch 684, parent `0x0ca813d0` receives child `0x0ca814e0` using new node
  `0x0ca43698`; caller runtime `0x005f35e2` is original `0x6f0925e2`.
  Both lists are empty before this append. These match predecessor pointers,
  but this probe alone does not independently establish the live names.
  The diagnostic was deliberately closed after locating the boundary;
  it did not attempt the full late-menu route.

## First measured causal loss and repair

`parser6` preserves the append observer used by `append4` and traces the
parser around batches 675–695. It closes normally at its finite batch 715
limit with no leaked processes. The selected chain in `causal-analysis.json`
passes 15 checks against the losslessly retained instruction log.

Both child insertions succeed: root definition `0x0ca813d0` receives Profile
definition `0x0ca814e0` through node `0x0ca43698`; Profile receives text
definition `0x0cb73990` through node `0x0ca436b0`. Subsequent list heads
retain these nodes. This is contrary evidence to a failure of these list
writes or callback destruction.

The first text child calls inheritance lookup at original `0x6f092c90`,
before parsing its body. Query hash `0xd09c4e2b` finds candidate definition
`0x0cb72338` with that hash. The comparison returns `-101` at
`0x6f092cf9`, so lookup rejects the candidate and exhausts the bucket. At
`0x6f092d8a` its local candidate is zero. Inheritance returns zero at
`0x6f0928c5`; the text parser returns zero without consuming its body.

Profile's nested-frame handler consequently returns zero at
`0x6f09294e`, stopping Profile's body. Nevertheless the outer parser returns
the already allocated Profile pointer at `0x6f092c3a`. The root sees the
unconsumed text opening brace (`0x7b`) at `0x6f092962`, dispatches it as an
unknown token at `0x6f092bd9`, and stops at `0x6f09294e`. Later root siblings
have never been parsed or registered. This explains the incomplete list
before the later successful loader callbacks without treating callback
success as evidence that the whole definition was parsed.

The comparison reaches Storm ordinal 508, original `0x15032ba0`, through
Game.dll `0x6f40834e`. Storm forwards its three arguments to its imported
MSVCRT `strncmp` and returns with `ret 12`. A hash match alone does not
prove string equality. Exact comparison operands and their valid guest
bytes are the next dependency before attributing this failure to the CRT
emulation. That dependency is now resolved by `operands8`.

`parser5` traced a different scheduling window and captured template
parsing rather than this definition. `compare7` started too late after
removing the boot append observer; its equal-string positive controls do
not establish the target comparison. Both scopes closed normally; these
limits are retained rather than promoting either as target evidence.

## Equal strings falsely compared unequal

`operands8` closes normally with no leaks. At the target comparison return,
the candidate record's `+0x18` points to `0x0c996fe8`; the lexer query is
`0x0c7800c9`. Page-aware guest-byte dumps contain exactly the same 26 bytes
at both addresses: `StandardTitleTextTemplate` followed by NUL. The candidate
starts at page offset 4072; its final `e` is at the next page's first byte.
The comparison nevertheless returns `-101` (`0 - 'e'`).

The narrow EIP observer emits basic-block entries: it records the return at
`0x6f092cf9`, not the mid-block call at `0x6f092cf4`. Operand identity follows
from the original instructions loading the saved query and candidate
`+0x18`, the earlier live query register, and the current candidate dump.
The retained checker states this limitation explicitly. It does not claim a
pre-call instruction observation that the trace lacks.

The emulator's `handle_strncmp` translated each starting pointer once, then
read consecutive host bytes. Adjacent guest pages need not have adjacent
host backing. The isolated regression separately commits two guest pages
per operand, interleaves unrelated zeroed physical pages, proves that host
adjacency differs, and calls the public thunk through x86 with its cdecl
stack. Equal strings with that final `e` across the boundary return the same
incorrect `-101` on the fresh old module. This establishes the defect
independently of game parsing. Equal strings must compare equal within the
count and terminating NUL. See Microsoft's
[strncmp contract](https://learn.microsoft.com/en-us/cpp/c-runtime-library/reference/strncmp-wcsncmp-mbsncmp-mbsncmp-l?view=msvc-170).

The single generic repair changes only `handle_strncmp` to load each byte
through the guest address translation helper. It preserves zero-count
behavior, unsigned-byte ordering and cdecl stack handling. The fresh repaired
module passes 67 public calls, including both crossing operands, count and
NUL limits, unsigned bytes, unchanged unrelated memory, registers and stack.
The full build passes under the build lock. Code and regression were
committed and immediately published as `c5b6562c7`.

The repaired fresh canonical module is
`091963331eb8f475446a94044ab5cde7241216f220c6b6b7cc73e498d3339bf9`;
named module is
`74e78fc66fa099c6f75fb4d4fe70ee597d5dbd17accd7b4f6353aa82adab7da8`.
All 152 actual compiler inputs again match before/read/after hashes. The
retained old and new artifacts were compiled from current source during
this task; neither is a historical module.

`repaired9` closes normally with no leaks. At the corresponding first text
inheritance in SinglePlayer parsing, comparison returns zero and inheritance
returns one. The parser advances through subsequent definitions and the root
eventually stops on its closing brace (`0x7d`), rather than the old unconsumed
opening brace (`0x7b`). Heap layout and batch numbers change because earlier
template parsing also advances; old absolute heap addresses are not reused
as new identity proof. This diagnostic establishes the repaired comparison
and parser progress, not complete child-list or mission qualification.

## Ordinary result and exact next dependency

`ordinary10` boots the repaired module freshly, with the same original
7500/7520 mouse moves, 7560/7600 mouse down/up and 7900/7920 S key down/up.
It has no guest memory watch, instruction breakpoint, snapshot, WARP or
recording. It completes all 9000 batches, exits zero and leaks no processes.
The named before, transition and end screenshots have identical bytes. The
end image was personally viewed: the original main menu renders, with its
Single Player button, but this input sequence produces no visible activation.
No guest EIP-zero failure occurs in this scope.

This is contrary evidence to claiming that the comparison repair alone
qualifies gameplay. The input log shows the mouse moves and then
`WM_NCHITTEST` (`0x84`) for the down sequence, with the expected top-level
HWND. It also logs the scheduled up and S key events. These observations
prove scheduling and host polling, not consumption by the game's menu
command handler. The precise next dependency is a fresh, bounded witness of
the first uncompleted delivery/return between that input request and the
Single Player activation callback, including normal hit-test return and
the resulting button/key message. The final sampled instruction happens to
be in Mss32; one final PC does not establish an audio or synchronization
defect. No second emulator repair is inferred or attempted.

The first causal pre-callback blocker is established: false `strncmp`
inequality aborts template inheritance and leaves the child body unconsumed.
Its small independent reproducer and generic repair are published. Expected
full child lists, responding first-mission input, new S/A/C/R, strict FULL,
the complete ten-guest-second WARP/all-instance globals proof and suite
admission remain unqualified. No recipe or quiet-queue entry is created.

## Evidence and closure

Useful retained entry points are `causal-analysis.cjs/json`,
`operand-analysis.cjs/json`, `unit-pair.json`, `repaired-analysis.cjs/json`,
`old-scopes-postflight.json`, `repaired-scopes-postflight.json`,
`code-publication.json`, and each scope's exact command/admission/read journal
and native receipt. The old/new test manifests differ only in the repaired
CRT source input. The public test is `test/test-strncmp-sparse.cjs`; the
normal Warcraft controller tests also passed (13/13).

Closed large traces are losslessly gzipped with decoded size/SHA round-trip
receipts; use the recorded `gzip -dc` recovery recipes. Git plus the retained
binary diffs and owned new-file patch archive the source; no source-tree or
media copy is retained. The earlier failed observer scopes remain closed
and honestly separated from original-game results. The old game scopes'
source audit passed before the intentional repair; the repaired scopes'
audit passes against their separate new admissions. Synchronous-read audit
coverage and the unit harness's narrower audit limit are explicitly retained.

All owned native scopes and the board watcher are closed at finalization.
No retired endpoint is contacted, no rejected action is retried, and no
automatic-review rejection occurred in this task. No CPU/FPS performance
claim, remote benchmark, public deployment or Boat box is made; box ID,
state, expiry, creation/deletion times and stop receipt are all null.
`result.json` is written last, after publication and process closure.
