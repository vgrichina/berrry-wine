# Win16 region point and offset signed coordinates

Task10476, 2026-12-20: Win98 emulator region/hit-testing correctness only.
Self-contained synthetic public NE callers; no game assets, Wine, security
research, original-game behavior claim, or Windows reference run.

Microsoft SDK3.0 [volume1](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/)
PtInRegion and OffsetRgn specify int x/y. PtInRegion returns BOOL membership;
OffsetRgn returns region complexity, including empty/error.
[Volume2](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr2/)
defines int as signed16. OffsetRgn requires resulting coordinates in
[-32768,32767]. All nonempty test shapes stay within those limits.

At07:50:01 explicitly adopted ALL11 released10424 dependent paths: shared
src/09e-win16-api.wat plus Palette/Debug/Rgn/MsgTime/SetRect tests and notes.
Their assertions remain unchanged. Other WIP stays unadopted. Base:
aec78a900e4a098c8d1aff74d17742e124d7c2e9, branch main.

Before own production edit, BOTH normal/compat full current-source RAM builds
pass real CreateRectRgn/GetRgnBox controls, then reproduce:

- GDI161 PtInRegion(-32768,2) on [-32768,2,-32760,12]: false instead of true.
- GDI101 OffsetRgn(-32768,0) on [0,0,8,10]: public bounds [0,0,8,10]
  instead of literal [-32768,0,-32760,10].

These are actual producer/consumer failures, separate from the known old
canonical module missing GDI134. Pre-edit09e SHA256:
aa10befc89fbc533a75d16452e12a947ed1b3b74b4f64a0630f9ca89cc9c1227.
Pre-edit module normal5dd3ed70f34a1844c362dd8e9d7f61bb17c38c346cec981e4d78c1c79d7b6d5f;
compat32f26e2a9007176146f443a225e58646be8d7944a3847995b14525a361d8f41f.
Initial fixture668c2bba26f6f01e3ab513cb283d233c181d164b3ce3f57873ef2ad4db24d034.

The sole own production delta is FOUR win16_coord -> win16_short conversions
in PtInRegion/OffsetRgn. Reversing precisely those four in RAM reconstructs
the exact adopted source hash above. Thus all other APIs and the global
window-placement helper are byte-identical to adoption. No backend, handle,
ABI, dispatch, or return-policy changes. Final09e SHA256:
a4d685b18cf5e1102ac78d50708f5b0257d29e14732efe27eae4a5cac33a043c.

New discovered unit test test/test-win16-region-point-offset-signed.js uses
real load_pe, NE import relocations and FAR CALLs. Both modes pass138 public
calls,31 literal bounded-output queries,53 membership checks,16 offsets.
Coverage: each minimum axis, maximum, ordinary negative/positive, exclusion
at right/bottom, holes, empty and invalid/deleted/wrong-type regions;
literal minimum-offset bounds, composed32767+1 roundtrips, negative/positive
offsets, complex-region shape/hole preservation, errors preserving live state.
BOOL and complexity assertions remain distinct. Every region call checks
Pascal6/far4 cleanup, return marker, full register canaries, selectors,
guest-observed nonzero FS/GS, immediate stack guards and output guards.

An independent public USER CreateWindow/GetWindowRect control confirms
CW_USEDEFAULT still produces [20,20,500,341]. Its callback-capable lifecycle
uses the existing cleared DX return and a lower guard below its callback
frame; region guards/register assertions have no such exception. Initial
window-only harness assumptions about DX/stack frames failed, were corrected
to the existing USER lifecycle, and final normal/compat controls pass.

Five fresh RAM fault controls fail at the intended semantic checks: reverting
each of the four conversions independently, plus disabling the global
CW_USEDEFAULT sentinel. Offset controls explicitly verify expected INT16
minimum versus actual zero on the affected axis. No setup failure counts.

Final full-source candidates, including preserved foreign WIP:
normal cb258b8396d56d204ee4c80007534c2fe37e236f4356c9d8821bc17fd810d519;
compat bdf286d375c850573de329e471198fbc64dab186fb5f2186452aecb92f6a0119.
On EACH exact candidate all adopted tests pass: SetRect68calls/32queries,
Rgn43/24, Palette37, Debug17/sevenlogs, MsgTime42 plus mixed Win32/NE consumer.
Public Win32 GetClipBox/GetRgnBox EACH passes116queries/919calls with ABI,
guards, shared/linear/NULL outputs, errors and resource closure. Additional
region19, rectangle bridge4ordinals, palette11groups+1133physicalchecks,
OutputDebugString and DebugBreak/FatalAppExit pass. The breakpoint diagnostic
is expected. Unit discovery3836 and manifest/fragments/logicalAND/ESP/stubs/
scratch-dependency/noPython/syntax/scoped whitespace checks pass.

One neighbor compilation detected changing shared inputs; fresh rerun passed.
Two later compile attempts saw transient invalid-WAT scan errors before test
execution; subsequent fresh fragment scan and full-source executions passed.
Neither is an automatic review rejection or a successful runtime claim.

Known disk floor is breached: RAM-focused tests/tiny text only. No capacity
poll, cleanup, game/fullbuild, reservations6531 change, proposal6848 execution,
run allocation, persistent module/source copies, or publication. Required
normal Node24 WINE_SKIP_COMBINED_WAT=1 locked tools/build.sh remains UNRUN.
No commit/pull/push; ALL13 paths are uncommitted WIP. Next publication needs
safe headroom, that build and focused canonical checks, explicit owned paths,
then strict-SSH pull --no-rebase --no-edit origin main and push. Adopted11
must accompany09e. Conditional run/result.json remains ABSENT, not fabricated.
Exact owned Git diff/new-file patches are retained in session with hashes.
Foreign source changes remain unadopted in the shared tree. No binary diff:
no module was written.
No workers/boxes/deployment; box ID/state/expiry/stop receipt all null.
