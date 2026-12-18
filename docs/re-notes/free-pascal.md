# Free Pascal 3.2.4 Win32

This task runs the original open-source Win32 compiler inside Wine Assembly.
The host only supplies files and exports the resulting guest files; it never
compiles or links Pascal. Compiler, PPU and RTL object bytes are unmodified.

## Original inputs and recovery

Official installer:
https://downloads.freepascal.org/fpc/dist/3.2.4/i386-win32/fpc-3.2.4.i386-win32.exe

The authenticated download on 2026-12-18 was 56,899,910 bytes, SHA-256
`476d558f271bf13525b8f4e7394ff07c350afcd1cc6c05d2e616e0c7b4175586`.
Retain COPYING and copying.fpc with the compiler and RTL. The selected files
are 204 original files, 18,850,482 bytes. Compiler identities:

| File | SHA-256 |
|---|---|
| ppc386.exe | `88e87ae800dfbdf86b5f15faf48ed2f75425094d7afd3027e6bb78a87a3fcfa1` |
| fpc.exe | `d92418a173b58f4e0975051bb5f1f6dafa5bacfc7e5fc96bd1d728b78c416fcd` |

The ignored preparation run
`scratch/runs/coordinator-owner-1031-fpc-20261218T1147Z` retains download.json,
recover-installer.cjs, installer-recovery.json, toolchain-files.json (all selected
file hashes), the selected toolchain/app tree, and both Pascal inputs.
The installer cache was retired only after a fresh HTTPS stream matched every
byte. Recovery, when needed and disk space permits:

```sh
node scratch/runs/coordinator-owner-1031-fpc-20261218T1147Z/recover-installer.cjs NEW_INSTALLER.exe
innoextract --silent \
  --include app/bin/i386-win32/ppc386.exe \
  --include app/bin/i386-win32/fpc.exe \
  --include app/units/i386-win32/rtl \
  --include app/doc/fpc/COPYING \
  --include app/doc/fpc/copying.fpc \
  --output-dir NEW_TOOLCHAIN_DIRECTORY NEW_INSTALLER.exe
```

If the ignored recovery script is unavailable, download the official URL to a
new file using HTTPS, verify the exact size and SHA-256 above, and use the same
extraction command. Refuse a different installer; do not relabel its contents.

## CLI reproduction

Build with `flock /tmp/wine-build.lock bash tools/build.sh`. With TOOLCHAIN
set to the extracted `app` directory, INPUTS to the directory containing the
Pascal sources, and OUTPUT to a fresh writable output directory, run these
bounded commands from the repository root. Guest
paths below use single backslashes, protected by shell single quotes.

```sh
node test/run.js --no-build --exe="$TOOLCHAIN/bin/i386-win32/ppc386.exe" \
  --args='-iV' --no-threads --quiet-api --quiet-blocks --max-seconds=20
node test/run.js --no-build --exe="$TOOLCHAIN/bin/i386-win32/ppc386.exe" \
  --args='-n -Fuc:\units\i386-win32\rtl -FEc:\work c:\work\hello.pas' \
  --vfs-tree="$TOOLCHAIN" --vfs-mount="$INPUTS/hello.pas=c:\work\hello.pas" \
  --cwd='c:\work' --save-vfs="$OUTPUT/hello" --save-vfs-prefix='c:\work' \
  --no-threads --branch-clock --quiet-api --quiet-blocks \
  --batch-size=10000 --max-batches=20000 --max-seconds=20
node test/run.js --no-build --exe="$OUTPUT/hello/work/hello.exe" \
  --vfs-tree="$OUTPUT/hello" --cwd='c:\work' --png="$OUTPUT/hello-run.png" \
  --no-threads --branch-clock --quiet-api --quiet-blocks --max-seconds=20
```

Repeat compilation with roundtrip.pas and a separate output directory. Then:

```sh
node test/run.js --no-build --exe="$OUTPUT/roundtrip/work/roundtrip.exe" \
  --vfs-tree="$OUTPUT/roundtrip" --cwd='c:\work' \
  --save-vfs="$OUTPUT/roundtrip-run" --save-vfs-prefix='c:\work' \
  --png="$OUTPUT/roundtrip-run.png" --no-threads --branch-clock \
  --quiet-api --quiet-blocks --max-seconds=20
```

Mount the exported tree before requesting its working directory. A bare EXE
mount does not create `c:\work`. Actual
exported filenames are reported by `[save-vfs]`; do not assume an EXE exists
from the compiler's process exit alone. Each execution must use an available
emulator slot and the project lifecycle/resource guards.

hello.pas:

```pascal
program hello;
begin
  WriteLn('Hello from Free Pascal inside Wine Assembly');
  Halt(0);
end.
```

roundtrip.pas:

```pascal
program roundtrip;
var f: Text; line: string; i, total: LongInt;
begin
  total := 0;
  for i := 1 to 100 do total := total + i;
  if total <> 5050 then Halt(2);
  Assign(f, 'roundtrip.txt');
  Rewrite(f);
  WriteLn(f, 'Free Pascal file roundtrip');
  Close(f);
  Reset(f);
  ReadLn(f, line);
  Close(f);
  if line <> 'Free Pascal file roundtrip' then Halt(3);
  WriteLn('ROUNDTRIP OK 5050');
  Halt(0);
end.
```

## Compatibility change

The first genuine compile trapped on missing FindFirstFileExW. A shared A/W
handler uses the existing mapped-pattern/guest-output bridge, supports Standard
and Basic information, ordinary/advisory directory searches, and the explicit
LARGE_FETCH buffering hint. Other flags, levels, filters and search operations
fail loudly. See Microsoft's
[FindFirstFileExW contract](https://learn.microsoft.com/en-us/windows/win32/api/fileapi/nf-fileapi-findfirstfileexw).
The API ID and KERNEL32 export ordinal are appended. Focused regression:
`node test/test-find-first-file-ex.js`, discovered in the unit tier.

Investigation evidence: `scratch/runs/fpc-compile-run-8048-20261218`.

## Reviewed results, 2026-12-18

The tested module is canonical Git `e236a09d2` plus only this task's API/export
changes, excluding foreign WIP through a pinned Git source reader. The run
retains compiler-api.wasm.gz, watx-facts.json.gz, the exact owned source patch, input
recipes, native supervision receipts, logs, screenshots and file hashes.
The two gzip artifacts were read back and compared against every original byte
before their raw files were retired; compressed-artifacts.json records both
encoded and decoded identities. recovery.json gives the JavaScript restoration
command; restore them before repeating the retained run scripts.
Locked full build passed all gates and its budget; the focused public x86 test
passed 32 mapped A/W searches plus enumeration, errors, dynamic exports and
unsupported-option traps. No quiet benchmark box was created.

| Step | Result |
|---|---|
| Original ppc386.exe `-iV` | `3.2.4`, guest exit 0 |
| Hello compile/link | Guest exit 0 after 2105 batches; exported PE32 EXE, 50,640 bytes |
| Exported Hello EXE, fresh emulator | Guest exit 0; reviewed console: `Hello from Free Pascal inside Wine Assembly` |
| Roundtrip compile/link | Guest exit 0 after 2180 batches; exported PE32 EXE, 52,091 bytes |
| Exported Roundtrip EXE, fresh emulator | Guest exit 0; reviewed console: `ROUNDTRIP OK 5050` |
| Exported roundtrip.txt | Exactly 28 bytes: `Free Pascal file roundtrip\r\n`; checked byte for byte |

Both compiles use the compiler's own internal linker and the original Win32
RTL objects. No host cross-compiler, linker, byte patch or replacement PPU is
involved. Every completed scope has stdout/stderr EOF and no supervised leaks.

Earlier incomplete scopes remain honestly recorded: the first Hello compile
hit its 2000-batch bound before exit (though it had emitted an EXE); a first
execution recipe requested an unmounted working directory and failed before
guest execution. Fresh scopes fixed the CLI bounds/mounts, with no guest edits.
The first isolated full build hit its 240-second supervisor deadline in source
checks because the reader invoked Git for each file. A new reader verifies
unchanged disk files against their canonical Git blob IDs and fetches changed
files from Git; the separate full build passed, with all gates unchanged.

## Wrapper and IDE limitations

`fpc.exe -iV` launches actual Win32 ppc386.exe and both child and parent exit 0
with `--spawn-processes --child-transport=memory --stuck-after=0`. Set
`--exe-guest-path='c:\bin\i386-win32\fpc.exe'` with the toolchain tree mounted.
Reserve two emulator slots and budget two guest memories. The CLI's default
stuck heuristic otherwise stops the parent while it waits for child startup;
the failed first wrapper scope is retained. The successful version scope uses
finite wall/batch/native-supervisor guards with that heuristic disabled.

Wrapper compilation is **not qualified**. `wrapper-hello` starts the real
compiler child, but that child's real oleaut32 path traps during an allocator
vtable call at offset 12. The recorded WASM stack resolves to the unimplemented
C++ type_info destructor handler, rather than IMalloc_Alloc; the parent reports
an error exit code (guest 1) and no EXE is merged. This differs from the direct
compiler route and needs separate child/DLL/COM-thunk investigation. The run
contains the exact child stack/disassembly and parent error screenshot. No
unsupported call was stubbed or suppressed to produce success.

The fp.exe IDE was not selected or exercised. These results establish two
console Win32 programs and their file I/O, not IDE, GUI or desktop integration.
