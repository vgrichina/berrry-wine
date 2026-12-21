# Win16 GDI.374 GetSystemPaletteUse

Uncommitted implementation, 2026-12-20, base
`aec78a900e4a098c8d1aff74d17742e124d7c2e9`.
Windows 98 emulator API compatibility only. The supplied Original MicroMan
import inspection identifies GDI.374; startup reachability and actual game
calls remain UNKNOWN. No original executable was launched. KERNEL.1 FatalExit
is outside this change.

The bridge reads one Pascal WORD HDC before moving the stack, translates it
with `win16_h32`, uses the existing call32 begin/end lifetime, and invokes
`handle_GetSystemPaletteUse`. It returns a UINT in AX and removes two argument
bytes plus the four-byte far return. The existing physical-palette backend
owns all state; there is no new Win32 API index or constant implementation.

The Microsoft Windows 3.1 SDK WINDOWS.H reproduction declares
`UINT WINAPI GetSystemPaletteUse(HDC)` and defines WINAPI as FAR Pascal,
UINT as unsigned int and HDC as a narrow handle:
[SDK header](https://gist.github.com/delfigamer/9223fa02f3ddf413e18c3a7447d083df).
This is a third-party reproduction of the Microsoft header, not a verified
original SDK distribution. The Microsoft FTP knowledge-base archive independently
corrects the 3.0 prototype to `WORD FAR PASCAL GetSystemPaletteUse(HDC)` and
states that SDK 3.1 fixed it:
[Microsoft KB68228](https://legacyupdate.net/kb/article/68228/prwin9101002-getsystempaletteuse-function-parameters-warning).
[Microsoft's current backend contract](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-getsystempaletteuse)
describes physical device usage and SYSPAL_ERROR for invalid/nonpalette DCs.
Ordinal 374 follows the supplied original import evidence; no Windows export
binary was fetched or independently measured here.

`test/test-win16-system-palette-use.js` authors an NE in RAM and uses public
`load_pe`, actual import relocations and guest far calls. Both shipped modules
are RED at the first GDI.374 query: diagnostic `CA16A9F1`, key `00030176`.
The normal module SHA-256 is
`9e3e34454ff9cf405d79c2689737980b502113f671125a99b3172c1ec83ffb11`;
compat is `bf5cd15fde2df157604c45c54c708733feec5a73c7d5c107d856cc3b93aedf69`.

Node 24.18.1 source-compiled normal and compat candidates pass 37 public calls
each. Coverage includes actual wide HDC backing versus narrow tokens,
Win32/Win16 backend sharing, truecolor versus indexed mode, STATIC/NOSTATIC,
existing backend NOSTATIC256, invalid and released HDCs, invalid setters,
cross-DC state, SaveDC/RestoreDC, reacquisition, exact Pascal cleanup,
full general-register/selector guards and caller-stack canaries. Unknown
mapped-handle indices retain the translator's fail-fast contract; backend
invalid-HDC checks use NULL, low invalid handle and the FFFF sentinel.
The fixture SHA-256 is
`dae5c98e3d1b4c4c86edfdf1b73af5c89bb75d496082a5816f1c0e301eb1c80a`.
Candidate normal/compat hashes are
`bc5f3464dd631d4e99f5e391fa7098c78bea35236966f54c72c79d145e1830cb` and
`6ce9d4ac5eb51c233ac8eb6771bf14f9c9dd429611b48526e6037bc17fa4eeb1`.
Four RAM-only semantic mutants were caught: omitted handle conversion,
wrong Pascal pop, constant success and wrong ordinal dispatch.

Existing palette test passes 1133 checks; rectangle bridge test passes all four
ordinals with pixels/clip/stack checks. Unit discovery, syntax, parens,
logical-AND, scratch-dependency, protected-closure, union (221 sites) and
callback review-chain checks pass. The current callback census and its regression
fail on preserved foreign `lib/apps.js:host-file` Rome WIP. No peer files or
reviews were changed to suppress that failure.

The single admission observation was 1,474,764,800 available bytes, below the
owner's 1,500,000,000-byte floor. No capacity polling, cleanup or full build was
attempted. No commit, pull or push occurred. Normal canonical modules remain
the RED baseline. Required before publication: adequate headroom, resolve the
foreign census ownership with its owner, then normal Node 24
`WINE_SKIP_COMBINED_WAT=1 flock /tmp/wine-build.lock bash tools/build.sh`,
focused tests (default and `--compat`, plus both `--source` modes), explicit
own-path commit and strict SSH pull/push. Source-mode passes do not certify
the full build gates.

Requested run `win16-get-system-palette-use-10388-20261220` and `result.json`
were not allocated below the floor. Session tool output retains exact owned
Git/new-file patches, RED/GREEN diagnostics and hashes; no persistent module
copies or source views were made. Foreign Rome/native/offline HLP/native Help
WIP remains unadopted. No workers, boxes, Wine or deployment; box ID, state,
expiry and stop receipt are null.

2026-12-20 follow-up, DEBUG11510412: explicitly adopted this three-file WIP
while adding KERNEL.115 in the same source fragment. All palette assertions
are unchanged. Both current source modes again pass 37 public calls; palette
backend 1133 checks and four rectangle ordinals pass. Current callback census
(497 boundaries), census regression and review-chain checks now pass with the
released Rome review present; no Rome files were adopted or edited. Full build
and publication remain unrun below the disk floor. See
[OutputDebugString task note](win16-output-debug-string-10412-20261220.md).
