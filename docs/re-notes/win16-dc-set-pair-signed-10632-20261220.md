# Win16 non-scale DC pair signed arguments

Task10632, 2026-12-20. Guest Windows GDI compatibility only. Explicit
ADOPT ALL42 released DCPOINT10624 FINAL11:24:05 preceded editing09e.
Read CLAUDE, concepts/messages/memory/build/workflow guidance, local timeout
memory, adopted DC mapping/position/DC-point notes and the actual nested
LineDDA callback ownership review. Its eleven-field44-byte continuation is
unchanged. All41 inherited non-source files are byte-identical. Apps35 and
all other foreign WIP are unadopted.

## Contract and scope

Microsoft's [Windows3 SDK data types](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr2/)
defines int as signed16. The following six SDK3 contracts use int X/Y and
return the previous pair with X in the low word and Y in the high word:

| Caller | Meaning |
| --- | --- |
| [SetWindowOrg](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#setwindoworg) | Replace logical origin. |
| [SetViewportOrg](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#setviewportorg) | Replace device origin within its coordinate range. |
| [SetWindowExt](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#setwindowext) | Replace logical extents. |
| [SetViewportExt](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#setviewportext) | Replace device extents. |
| [OffsetWindowOrg](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#offsetwindoworg) | Add logical deltas to the current origin. |
| [OffsetViewportOrg](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#offsetviewportorg) | Add device deltas to the current origin. |

The SDK specifies ignored extent requests in MM_TEXT and the other fixed
modes, with adjustable scaling/orientation in MM_ANISOTROPIC. The existing
backend independently rejects either zero extent in adjustable modes; this
task verifies unchanged queried state. The Win16 adapter still returns the
previous pair on those rejected requests; that existing return behavior is
not claimed as SDK error-return parity. No Windows VM or Wine oracle is used.

## Before-edit public failures

New discovered unit test `test/test-win16-dc-set-pair-signed.js` authors an
NE with actual GDI ordinal relocations and FAR Pascal calls. Public
CreateCompatibleDC provides the real DC; GetWindowOrg/Ext and
GetViewportOrg/Ext query its actual state. No private state oracle, imported
argument-capture proxy, extra module export or game binary is involved.

BEFORE own production edit, each of the six callers independently fails
X=-32768 and Y=-32768 in BOTH full-source compiler modes, after226 ordinary
public calls/184queries covering all six callers. Actual getter results are
[0,7] versus[-32768,7], or[7,0] versus[7,-32768]. Extents use MM_ANISOTROPIC;
offsets start from zero and never overflow. The global creation converter
maps word0x8000 to LONG0x80000000, whose packed getter word is zero.

Baseline module SHA256 normal
`bf549642e03f100c39263da9c659d038f9f8f6cf6ccc650387da9c0e43ebacf8`;
compat `530743610fa8395352887a42411f3f980d454450c4d29ed50789c767b0e3dc41`.

## Narrow change and actual validation

ONLY TWO call targets in the non-scale branch of `$win16_dc_set_pair`
change from win16_coord to win16_short. Reversing precisely those reconstructs
adopted09e SHA256
`08c0b54b9abde8f906c7f00cbc4ce65fa620882f4532acd836999bb090bb5b5a`.
Candidate09e SHA256
`3077da8a97152647e204e7ed61f69a02a6c3bff475de0898ab3c9c97b089a4f9`.
Scale's four conversions, global helper, backend and mapping policies are
unchanged. Census497 passes without an additional producer review.

Both final current-source RAM modules pass1335public calls,1045state queries,
181changes and32public LPtoDP/DPtoLP conversions each. Positive, negative,
zero, MIN and MAX state, previous packed DX:AX (including minimum words),
all four state getters after each change, MM_TEXT ignored extent requests,
anisotropic signed/nonzero extents, either-zero/both-zero rejection,
nonoverflowing offsets, nested SaveDC/RestoreDC and saved extreme values pass.
All full nonresult registers, zero upper EAX/packed DX, six selectors with
nonzero FS/GS, exact Pascal ESP/arguments, far return and stack canaries pass.
Public POINTs have perimeter guards at odd offset, offset0 and the last
complete offset65532 in the real64KiB data descriptor.

Mapping uses literal expected POINTs with representable input/output and
arithmetic, exact integer ratios, translated MIN/MAX origins and matching
MIN/MAX extents. No inverted rectangle, overflow/wrap or unsupported drawing
oracle is asserted. An initial mapping probe exposed the adjacent unchanged
LPtoDP/DPtoLP input-POINT use of win16_coord. Those minimum-valued inputs are
excluded here: near-minimum inputs and minimum outputs still test the fixed
DC state. That separate conversion work remains unimplemented.

Ordinary positive/negative four-argument scale calls change queried extents
as expected but return packed0 in both exact baseline and candidate. This
existing previous-SIZE plumbing limitation is characterized separately, with
no scale-source edit or SDK return-parity claim. An initial assertion expecting
the SDK previous pair failed and was corrected to this demonstrated existing
behavior. A fixed-mode transition initially refreshed only one expected extent;
the fixture now queries both actual defaults before checking either setter.
Each failed process scope closed; subsequent runs used fresh instances and
revised fixtures. No automatic review rejection occurred.

Final modules normal
`26f316b2d8f2746476371cda3b66b607e9fac294e2cfc986bd88961e168d512e`;
compat `9d4f47f14c709b84b6c68fc17dabd272581ad4a4105747d22a67c8bbc9cb129e`.
Authored fixture SHA256
`05769be973b7b24cf3550740a0381c40b2903a6f29b44386becfa8da71a25a49`.
Final-version combined reverts reproduce exact baseline module hashes and
all24intended failures across both modes. Individual X/Y RAM-only reverts
independently fail all six consumers in BOTH modes (24semantic failures),
after265ordinary calls/214queries including unchanged scale controls.

ALL20 inherited NE suites plus mixed Win32/Win16 message-time checks pass
BOTH exact final modules through explicitly awaited run functions. Existing
Win16 current-position/viewport, public PE DC-origin pixels (168pixels),
GDI line20checks and callback lifecycle PE/NE/process/thread retirement/reuse
pass BOTH. Public PE signed case0 passes BOTH for each of the two origin
setters, offsets, extent setters, scales and LPtoDP/DPtoLP: respectively
462/459/462/459/348checks per API. These are individual case0 checks, not whole
shared/thread/fault matrices. Each older neighbor received exactly one
hash-checked RAM module through its read/compile seam; actual main execution
was awaited with original semantic assertions intact. No require-only credit.

Manifest162/fragments/logicalAND/handlerESP/silent-stub/noPython/scratchdeps,
callback census497/reconciliation14rejection-controls, syntax, scoped whitespace
and actual unit discovery pass (3865files at that check). The pending
InflateMIN inversion, Subtract timeout, icon lifetime and VM oracles remain
parked without retry.

## Publication limit and recovery

Known below1.5GB floor: RAM focused/tiny text only. No capacity poll, full
build, game/installer/media write, run allocation, cleanup, source view,
persistent module, reservation change, Python, Wine, worker, box, CPU lever,
deployment or DESKTOP_APPS. Node24.18.1 ran the focused work. Required Node24
locked WINE_SKIP_COMBINED_WAT=1 tools/build.sh and publication remain UNRUN;
no commit/pull/push. ALL44 paths remain uncommitted WIP. Safe headroom and
that full build plus focused checks must precede an explicit-path commit
and strict-SSH pull --no-rebase --no-edit origin main then push.

Conditional scratch/runs/win16-dc-set-pair-signed-10632-20261220/result.json
is not allocated or fabricated. Git base is
`aec78a900e4a098c8d1aff74d17742e124d7c2e9`. Session recovery retains the
HEAD-relative09e binary diff, both new-file patches and all44file hashes;
inherited recovery remains in10624 and its predecessor chain. No module was
written, so there is no binary artifact diff. Preserve originals, holds,
donors, recovery evidence and UT proofs. Box ID/state/expiry/stop receipt:null.
Telegram delivery and final release are recorded on the append-only board.
