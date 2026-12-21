# Win16 KERNEL.115 OutputDebugString

2026-12-20, task 10412, uncommitted on base
`aec78a900e4a098c8d1aff74d17742e124d7c2e9`.
Compatibility implementation for guest diagnostic output only. Supplied original
Alien Force metadata identifies two KERNEL.115 relocation sites; their runtime
reachability is UNKNOWN. No original game was run and no game fix is claimed.
KERNEL.1 FatalExit remains unimplemented pending real-Windows request 6858.

[Microsoft Windows 3.0 SDK Reference volume 1](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/),
the OutputDebugString entry and Windows Calling Convention discussion, establishes
a void function with one long pointer to a NUL-terminated string, callee cleanup,
and preservation of every register. The historical entry spells its parameter
LPSTR; the implementation treats it as input only (LPCSTR semantics). The SDK
describes debugger/AUX routing and debug-Windows availability. This implementation
uses the emulator's established Win32 diagnostic sink; no native Windows routing
or invalid-pointer behavior was measured or invented.

`win16_OutputDebugString` captures the one packed selector:offset argument before
switching stacks. Existing `win16_reg_string`/`win16_reg_span` validates a live
readable selector, allocation/descriptor bounds and a terminator within that
limit. Its result is a guest-linear address, passed directly to the existing
`handle_OutputDebugStringA` through call32 begin/end. The backend retains its
NULL/inaccessible/noncontiguous no-output policy. Invalid far strings become
NULL; unterminated strings never borrow a terminator from outside their selector.
No input is copied, allocated, freed or retained. The far return removes exactly
four argument bytes. No register is assigned a fabricated void return value.
No host capture, new Win32 API index or silent stub was added.

`test/test-win16-output-debug-string.js` is a synthetic self-contained NE loaded
through public `load_pe`. Two ordinary guest far CALL sites are independently
relocated to KERNEL.115. Both shipped modules are RED at the first call with
`CA16A9F1`, key `00010073`. Normal canonical module SHA-256:
`9e3e34454ff9cf405d79c2689737980b502113f671125a99b3172c1ec83ffb11`;
compat: `bf5cd15fde2df157604c45c54c708733feec5a73c7d5c107d856cc3b93aedf69`.

Node 24.18.1 source-compiled normal and compat candidates each pass 17 public
far calls with exactly seven host logs. Assertions cover high ANSI bytes, CR/LF,
NUL exclusion and ignored trailing bytes, both import sites, nonzero offsets,
offset zero in a valid selector, distinct CS/DS strings, empty/NULL input,
invalid/noncanonical selectors, last-byte terminators, missing terminators at
64-KiB and smaller selector boundaries, offsets at/beyond a smaller limit,
borrowed input integrity and subsequent calls. All general registers including
varying full EAX, CS/DS/ES/SS, guest-observed FS/GS, exact Pascal cleanup,
return to CS:IP, synchronous completion and surrounding stack guards are checked.
Fixture SHA-256: `0b57bfd59a9da87db7d638b8506c00ad32473b063728ae3c7b766156101e354a`.
Candidate module hashes:
`c4f0ea15303cfbeac671210200bf6bc2ee9d4ee789533caa477871a4ca14e04b`
and `751ef43bed3eda4f298e4c80e721f010be486a41f6454b18c93698c0f3e2bfb6`.
Five RAM-only semantic mutants fail: silent sink, ignored selector, ignored
selector bounds, incorrect Pascal pop and fabricated AX. No mutant was saved.

Explicitly adopted the released Palette10388 three-file WIP before editing
the shared source. Its assertions are preserved; 37 public calls pass again
in each source mode. Palette backend neighbor passes 1133 checks; rectangle
neighbors pass four ordinals with pixels/clip/stack checks. Existing 32-bit
OutputDebugString and DebugBreak/FatalAppExit tests pass. FatalAppExit is a
separate API and supplies no FatalExit oracle. Unit discovery, fragment balance,
source parens, logical AND, handler ESP, silent-stub inventory, no-Python,
scratch-dependency and review-chain checks pass. Initial mistyped gate names,
default missing combined-WAT input and basename-only discovery assertion were
corrected; those invocation errors were not emulator failures.
Current callback census (497 boundaries) and its mutation regression also pass,
as do NE image/source tests. The released Rome review is present; its files
were not adopted or edited. Telegram sendMessage API accepted message 6861;
owner read status is UNKNOWN.

The single disk observation was 1,487,917,056 available bytes, below the
1,500,000,000-byte floor. No full build, game, persistent module/source copy,
cleanup, capacity poll, commit, pull or push was attempted. Required full
Node 24 build remains UNRUN:
`WINE_SKIP_COMBINED_WAT=1 flock /tmp/wine-build.lock bash tools/build.sh`.
After material safe headroom, that build and focused canonical/source tests
must pass before explicit own-path commit and strict SSH pull/push. Canonical
modules still demonstrate RED; source-mode success is not build/publication.

The requested `scratch/runs/win16-output-debug-string-10412-20261220/` and its
`result.json` were not allocated below the floor. Session tool output retains
exact owned Git/new-file patches, baseline diagnostics and candidate hashes;
persistent binary diffs are absent. Foreign Rome5/native2/offline-HLP3/native
Help3 WIP, originals, holds, donors, recovery and UT proofs are preserved.
No workers, boxes, Wine or deployment. Box ID/state/expiry/stop receipt: null.
