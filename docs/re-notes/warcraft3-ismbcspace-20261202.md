# Warcraft III `_ismbcspace`, 2 December 2026

Task T-121de89c; evidence `scratch/runs/20261202-warcraft3-ismbcspace/`.
The predecessor released the CRT, API registry, both generated files and perf
preparation directory at 11:15:27 UTC. This task implements one missing API.

## Contract and existing machinery

[Microsoft's function documentation](https://learn.microsoft.com/en-us/cpp/c-runtime-library/reference/ismbcgraph-functions)
specifies an unsigned character argument and a zero/nonzero result.
[The routine family](https://learn.microsoft.com/en-us/cpp/c-runtime-library/ismbc-routines)
distinguishes the multibyte page from LC_CTYPE; [_setmbcp](https://learn.microsoft.com/en-us/cpp/c-runtime-library/reference/setmbcp)
documents the initial system ANSI page. The documentation's short CP932 table
lists ASCII whitespace; static inspection supplies the packed-character path.

The retained original Microsoft `MSVCRT.DLL` in the Pharaoh DirectX media has
file/product version **5.00.7022**. Its `_ismbcspace` export at `0x780207ba`
compares the full argument unsigned against 255. Single bytes use the current
ctype table and `_SPACE=8`. Larger arguments form a two-byte buffer, lead
byte first, from bits 8..15 and 0..7, discarding bits 16..31. The packed path
requires a successful NLS classification, a zero second character's type and
C1_SPACE on the first; it returns 1 or 0. No CRT DLL or Wine was executed.
The disassembly, binary identity and version are retained as evidence.

The native emulator CRT implements C LC_CTYPE. `setlocale`/`_wsetlocale`
already fail fast without an authentic export; their shared sticky guard
marks possibly changed locale state. Real CRT exports bind directly unless
explicitly overridden. This new API is **not** added to an override list, so
a loaded CRT keeps its own locale and `_setmbcp` state. A native-only thunk
with the sticky locale guard set defers if possible, otherwise fails fast.
No locale, `_setmbcp` or unrelated API is added by this task.

Native multibyte walkers already use the process ANSI page (`ansi_code_page`,
default 1252). The supported pages are 1252, 437, 932, 936, 949, 950 and 1361.
Only CP950 has general conversion tables: using the other pages' identity
decoder would incorrectly classify packed input. Instead, the classifier uses
the exact whitespace subset from
[Microsoft's WindowsBestFit mapping data](https://www.unicode.org/Public/MAPPINGS/VENDORS/MICSFT/WindowsBestFit/).
All five mapping files were checked, retaining source URL, byte length, SHA-256
and relevant decode rows without retaining duplicate full tables.

| Multibyte page | Packed U+3000 ideographic space |
|---|---|
| 932 | `0x8140` |
| 936 / 949 | `0xa1a1` |
| 950 | `0xa140` |
| 1361 | `0xd931` |

These are the only double-byte whitespace mappings in those pages. C-locale
single-byte whitespace is TAB, LF, VT, FF, CR and SPACE; NBSP is not C-locale
whitespace. Nonmatching packed values, invalid boundaries and lone lead bytes
return zero. A packed value ending in ASCII space/tab never aliases its low
byte. The cdecl handler pops only the return address and changes only EAX;
it allocates nothing and introduces no shared mutable state. Existing instance
codepage configuration and shared CRT locale guard remain authoritative.

## Validation and original execution

The change and focused public test were published as `81326d44f`, followed
immediately by successful strict pull and push. Both API generators ran.
The focused fixture executes 458,852 public PE/IAT/x86 calls: every 16-bit
value in all seven supported ACPs, high unsigned arguments, packed whitespace
and invalid boundaries, the nonspace `t`, every ASCII whitespace character,
C locale and the unsupported-locale guard, cdecl stack cleanup, stack canary,
GPR/flags preservation and sibling-instance isolation. The existing controller's
13 tests passed. The first fixture attempt omitted sibling thunk metadata;
that harness failure is retained, and the corrected fixture passed.

Two initial locked full builds passed. A late provenance discovery then
invalidated their runtime module: its DirectX compiler input was the excluded
GetCaps WIP (`e5fa6a0d…`), identified on the board after those runs. All
original game observations from module `34d4c7e8…` are DISQUALIFIED, including
the visible menu. The 23,000-batch route and 2,000-batch diagnostic exited 0;
the no-input scope hit its 300-second bound at batch 7,763, exited 3, and
never reached its requested snapshot point. Each native receipt says
`leaked:false`; none created an endpoint. These are retained observations,
not accepted gameplay evidence or proof of a next emulator defect.

At 11:47 UTC the coordinator archived and removed the excluded GetCaps WIP,
verified source identical to committed `cce23b52…`, and explicitly authorized
normal builds. A fresh locked full build and the complete 458,852-call CRT
fixture passed against that source. Before subsequent game execution, all
152 compiler input hashes matched current files, the excluded DirectX hash
was absent, and all 12 original registered media paths matched their pins.
The clean base module is `cc0f27bdfabb54c4ef6a5f0a7612720045ca74d75e4e73436e5c306eb90fde04`.
No rejected GetCaps code was rebuilt or executed after discovery.

The fresh clean original cooperative software-GL/GPS run uses registered
`-opengl -window`, 20,000 blocks per batch, fixed entropy and unchanged
original media. It saved **startup S at batch 7,500** (12 instances, 19 parts),
and I personally inspected the complete main menu at 7,600. This establishes
startup progress after the CRT repair, not first-mission playability.

The first ordinary Single Player gesture did not change the menu within
240 batches. I then incorrectly requested a 200 ms step from the default
service-clock session. The CLI rejected the cadence mismatch: zero batch
cadence is intentional for the service clock, which advances with retired
emulated work; it does not mean frozen guest time. The maintained pipe client
continued its remaining lines before reporting exit 1. This mistake and all
client replies are retained. The process was identity-checked and closed with
SIGTERM; endpoint **18536 is permanently CLOSED**, with no later contact.
The native receipt exits 0 with no leaks; that does not erase the client failure.

A fresh diagnostic admission exhausted its slot wait (exit 200, no emulator
launched). A separately supervised longer admission then restored clean S7,500
and ran to 9,500, exiting 0 with no leaks. The trace shows WM_MOUSEMOVE,
WM_NCHITTEST, WM_LBUTTONDOWN/UP and S key down/up reaching the Warcraft window
`0x10001`; continuing guest code and archive reads rule out inferring a hang
from the first short capture. I personally inspected the end capture: the
background advanced and menu buttons were greyed during the transition.
Guest mouse/keyboard handling implements the game's Windows APIs; it does
not capture the real user's input. No missing API was observed in this run.

A separate fresh finite continuation restored the same clean S, replayed the
ordinary input and requested 4,000 batches. It exposed a real guest failure:
**W3-SINGLEPLAYER-NULL-20261202**, at batch **8,638**. The emulator reports
`[eip-zero] guest called through NULL`, previous block `0x005740a1`,
return `0x005740b0`. Original Game.dll base is `0x6f000000`, runtime base
`0x00561000`. Static disassembly identifies original **`0x6f0130ad`**
(runtime `0x005740ad`): `call dword ptr [edx+0x0c]`, returning to
`0x6f0130b0`. Final ECX, EDX and ESI are zero; EAX is 5, ESP
`0x074ff260`, EBP `0x074ff270`, EDI `0x0e4700b8`. The pushed values
are `0x40090064, 5, 0x0e4700b8`. The caller at original `0x6f2e9508`
passes the result retained in ESI from helper `0x6f00d840` as ECX.
Why that receiver is null is **unresolved**. This is not an identified missing
CRT API; no second repair or arbitrary-success stub was introduced.
The earlier trace reached 9,500 without this diagnostic, so deterministic
reproduction and causality are not claimed.

The harness keeps other threads scheduling after main EIP reaches zero. The
requested step therefore returned at 11,500, and a scheduled S9,500 was saved
**after the failure**. That later snapshot is INVALID for execution,
gameplay and performance qualification. Immediately upon discovering the
failure in the returned log, I identity-checked and SIGTERM-closed the scope;
endpoint **18538 is permanently CLOSED**, with no subsequent contact.
Its native receipt exits 0 with no leaks; **guest outcome is failed**.
The predecessor's endpoint 18524 was never contacted.

All original media pins were checked before any acquisition decision and
again after execution; no download or media write was needed. No guest,
INI, registry or memory patch was used. The existing foreign controller,
its test, historical game notes and canonical perf recipe remain byte-identical.
Current `perf-blocker.json` is preparation only. No first mission, unit
movement/action review, qualified S+A/C/R, complete-END strict WARP,
all-instance presentation denominator or quiet benchmark queue was earned.
No CPU/FPS performance number, bench box, worker, Wine reference, Python,
public deployment or /dev/shm scratch was used. Box ID/state/expiry/create/
delete/stop receipt are all null. Evidence includes exact Git/source patches,
compiler/runtime pins, immutable modules and inputs, named captures, failures,
process receipts and recovery instructions. `result.json` is sealed last.
