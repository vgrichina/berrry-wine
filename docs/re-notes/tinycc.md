# TinyCC: original Win32 compiler

## 2026-12-18: 0.9.24 compiles, links and runs programs

Owner request 1031 asked for Free Pascal and other open-source projects.
The original **TinyCC 0.9.24 Win32 compiler** now has a demonstrated CLI
compile/link/run route. Both compilation and execution happened inside Wine
Assembly; no host compiler or binary patches were used.

Evidence: `scratch/runs/coordinator-tinycc-compile-20261218T1215Z/`.
The four successful native scopes are under `release-0.9.24/`:

| Scope | Result |
| --- | --- |
| `compile` | Original `tcc.exe` compiled C with headers and linked a 1,536-byte PE EXE; guest/native exit 0. |
| `execute-mounted` | Generated EXE printed `Hello from TinyCC inside Wine Assembly: 5050`; guest/native exit 0. |
| `roundtrip-compile` | Compiled and linked a second 2,048-byte PE EXE; guest/native exit 0. |
| `roundtrip-execute` | Arithmetic, malloc/memset/free, fopen/fprintf/fclose/fgets/strcmp passed; exported `roundtrip.txt` is exactly `TINYCC ROUNDTRIP 5050\n` (22 bytes); guest/native exit 0. |

Each has original command inputs, stdout/stderr, loaded-source pins and a
maintained native-supervisor closure receipt: both output streams reached
EOF, no leaked process remained, and the supervised child was absent.
The two output screenshots were personally inspected. These are compatibility
results, not CPU benchmarks, full compiler conformance or browser deployment.

The runtime source view used Git `e236a09d2`, excluding other agents' WIP.
The module was the retained canonical named module from KKnD2 corpus 8032
(`abad298db70337d2a5f8d6fd7e4289831cedcb6c2f78bd6d62fe4c23afb9ce30`);
its non-name content is canonical module
`7b44bfee1a637556d41bf16ff22024499370607ba3c8d6c47a805e35a062d8a6`.
No emulator source change was needed for these successful programs.

### Recover and reproduce

The [official project page](https://bellard.org/tcc/) links its
[release archive](https://download.savannah.gnu.org/releases/tinycc/).
Download `tcc-0.9.24-win32-bin.zip` from that archive and retain the whole
extracted `tcc` directory (compiler, headers, libraries, documentation and
license). The archive is 280,872 bytes, SHA-256
`21335f198217672641f33b4cb351b356199b923f2ffaaaf3db8ca5cbd5113205`.

With a normal current build, put this C source at `scratch/runs/tcc-demo/hello.c`:

```c
#include <stdio.h>
int main(void) {
    int i, sum = 0;
    for (i = 1; i <= 100; ++i) sum += i;
    printf("Hello from TinyCC inside Wine Assembly: %d\n", sum);
    return sum == 5050 ? 0 : 1;
}
```

Use the extracted toolchain directory in place of `TOOLCHAIN/tcc` below.
Single quotes preserve single Windows backslash separators. As usual, take
an emulator slot and use the maintained native supervisor for actual jobs.

```sh
node test/run.js --no-build --exe=TOOLCHAIN/tcc/tcc.exe \
  --vfs-tree=TOOLCHAIN/tcc \
  '--vfs-mount=scratch/runs/tcc-demo/hello.c=c:\work\hello.c' \
  '--args=-Bc:\ -o c:\work\hello.exe c:\work\hello.c' \
  '--cwd=c:\work' --save-vfs=scratch/runs/tcc-demo/compiled \
  '--save-vfs-prefix=c:\work' --no-threads --branch-clock \
  --quiet-api --quiet-blocks --max-seconds=20 --max-batches=2000

node test/run.js --no-build \
  --exe=scratch/runs/tcc-demo/compiled/work/hello.exe \
  --vfs-tree=scratch/runs/tcc-demo/compiled '--cwd=c:\work' \
  --no-threads --branch-clock --quiet-api --quiet-blocks \
  --max-seconds=20 --max-batches=2000 \
  --png=scratch/runs/tcc-demo/hello.png
```

Mounting the exported tree in the second command matters: a bare host EXE
does not create the requested guest working directory. The first attempted
execution omitted that mount and failed setup; its scope remains a failure.
The first compile-wrapper invocation also had an incorrect relative Node
require path, fixed before any supervised child or guest started. These are
harness errors, not successful runs or emulator fixes.

### Newer releases: startup TLS remains unsupported

Original **0.9.27** did not reach compiler startup. A bare EXE initially left
`libtcc.dll` unselected and failed at `tcc_new`. Explicitly seeding the original
DLL through `--dll-seed` resolved its real PE imports, then the loader refused:
`Startup DLL TLS callbacks require one DLL and no main EXE TLS`.
`lib/dll-loader.js` deliberately does not establish cross-module TLS callback
ordering for this combination. Supporting it requires a real loader lifecycle
implementation and tests; removing the check or stubbing `tcc_new` is not a fix.

The downloaded 0.9.27 archive is 483,247 bytes, SHA-256
`02e2bfe8c272a549b15e4bfa4507bd7e05304692af1761db6c1e8e88af675651`.
Both failed scopes and all original bytes are retained. The official 0.9.26
package was inspected, has the same EXE-TLS/companion-DLL arrangement, and
was not run. Its 394,987-byte archive SHA-256 is
`1e454336df8bae9925cccaf9304072d912270e116fa68aa2d6c50fc6addb8de3`.
The successful claim is specifically 0.9.24, not these newer releases.
