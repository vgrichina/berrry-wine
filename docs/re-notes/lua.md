# Standalone Lua interpreter

## 2026-12-18: original source build exposes command-line truncation

Owner request 1031 asked for Free Pascal and other open-source projects.
The next standalone target is **Lua 5.1.5**, built inside Wine Assembly by
the working original [TinyCC 0.9.24 compiler](tinycc.md). This is a guest
compiler build, not a host cross-compile or a patched game binary.
**No successful standalone Lua build or execution is claimed yet.**

Evidence: `scratch/runs/coordinator-lua-guest-build-20261218T1227Z/`.
The [official Lua release archive](https://www.lua.org/ftp/) supplies
`lua-5.1.5.tar.gz`: 221,213 bytes, published SHA-256
`2640fc56a795f29d28ef15e13c34a47e223960b0240e8cb0a82d9b0738695333`.
The downloaded archive matches. All source files, including its license,
remain unchanged.

### Confirmed emulator defect

`src/10-helpers.wat:set_extra_cmdline` silently clamps its input to 200 bytes;
its declared staging region is 256 bytes. An independently compiled Win32
probe receives one argument containing 599 `A` characters followed by `Z`.
Its C `main` expects argc 2 and length 600, and deliberately exits 9 on a
mismatch. The actual console reports **`ARGV argc=2 len=200`**, guest exit 9.
The native supervisor exits normally with both streams at EOF and no leaks.

The probe's original C source, generated 1,536-byte PE, exact invocation,
closure receipt and personally inspected screenshot are retained in
`programs/argv-probe.c`, `argv-compile/` and `argv-execute/`.
This establishes truncation independently of Lua or its linker.

The first Lua build listed all 30 original core/library/interpreter C files
with full guest paths. Its command line was truncated, leaving internal Lua
symbols undefined. The second used relative source names, but still exceeded
200 bytes and failed similarly. Both had guest exit 1 despite native exit 0;
neither produced `lua.exe`. Their inputs, console images and outputs remain
under `compile/` and `compile-relative/`.

An initial source-reading hypothesis concerned the fixed CRT metadata near
offset 500; that was **not** the observed cause. The actual 200-byte clamp
explains the probe. However, widening only that clamp would be unsafe:
the ANSI and wide command-line/argv builders also use fixed overlapping
storage layouts, so a repair must address capacity and their consumers.

### Original amalgamation is a separate compiler boundary

The archive also supplies `etc/all.c`, which includes all 30 original
interpreter units in a single translation unit. Its short command line fits
the current emulator limit, but TinyCC 0.9.24 diagnoses
`./ltm.h:46: unknown type size` in that build configuration. This diagnostic
was personally inspected. During diagnostic handling the guest then called
NULL from its real MSVCRT image and reached the 100,000-batch bound, without a
guest Exit call or a generated executable. `compile-all/` remains a failed
bounded scope; native exit 0 does not make it a compiler success.
No compiler/source patch or full compiler-conformance conclusion is inferred.

### Next implementation

Repair the extra-command-line and ANSI/wide CRT argument storage, preserving
all supplied bytes within the supported capacity and failing explicitly if
the runtime cannot represent a request. Do not silently drop bytes or simply
raise the clamp into the old fixed layouts. Cover the observed 201/600-byte
boundaries, multiple arguments, quotes, program paths and both CRT views with
behavioral tests and the independent actual-PE probe.

Then build the original Lua sources as the ordinary 30 separate translation
units using TinyCC, excluding only `luac.c` and `print.c` (the separate bytecode
compiler). Link the interpreter and execute a Lua script that checks parsing,
arithmetic, tables, strings, coroutines, math and a verified file roundtrip.
Retain the generated PE and reproducible commands. The same worker should
implement, test, build and publish the fix and the successful route.
