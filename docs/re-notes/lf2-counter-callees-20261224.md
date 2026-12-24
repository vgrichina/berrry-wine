# LF2 update-counter callees: bounded static findings (2026-12-24)

Two callees previously opaque in the [combat counter analysis](lf2-combat-slowdown-profile-20261223.md)
are now narrower: `419940` is a gated pair-overlap predicate, while `402340`
performs conditional pair-state work over the first 20 slots. Neither establishes
a general completed simulation step. `419af0` and the complete actor-update paths
remain unresolved. No game, emulator, browser or endpoint was launched or contacted;
no source, original binary or guest state was modified.

This is read-only Windows 98 emulator compatibility/timing analysis of the local
original `test/binaries/candidates/little-fighter-2-installer/installed/lf2.exe`:
3,829,760 bytes, SHA-256
`41ee2d29f41eb8e6975d14b42922fe40481d40c6b11eb7a2c6b239fbc578f251`.
It adds no runtime coverage, rate, cost, optimization or release qualification.

## The final callee is not a general 400-slot actor update

The earlier `41b910` parent scan calls `402340` before returning. The decoded
local span `402340..402bf2` has 514 instructions and 48 direct branch targets,
all checked against decoded instruction boundaries. Its two direct calls both
target the small conditional-negation helper `402330`.

The outer slot pointer starts at receiver `+194`, advances four bytes per
iteration, and stops when the index reaches `14` hexadecimal: **20 slots**.
Occupancy comes from receiver `+4+slot`. One path gates on nested field
`object[+368][+6f4]` being 7 or 8, then searches the same 20-slot range for a
complementary value `15-current`. Further occupancy, value, state and distance
conditions apply. A selected pair path averages integer fields `+10/+18`,
mirrors those values into floating fields `+58/+68`, rewrites the `+368` pointer
and clears the counterpart occupancy. Another path requires nested value `33`
hexadecimal and object `+328==1`, followed by additional conditions.

These are field operations and conditional interaction structure, not established
character names, object types or a complete description of gameplay physics.
The 400-slot parent scan must not be conflated with this 20-slot helper.

Evidence: `scratch/runs/P1-lf2-final-update-callee-20261224/`.
An initial tail decode began inside an instruction at `4025f9`; it is retained
as `callee-tail-misaligned.txt` and excluded. The findings use the corrected
decode from `402340` through its return at `402bf2`.

## Pair eligibility and rectangle overlap

`419940..419ae5` contains 128 decoded instructions, eight internal branch
targets, one direct call and two `ret 8` exits. It reads two indexed pointers
from receiver `+194` and frame-dependent data through each object's `+368`.
Missing frame-data fields cause an immediate zero return. A positive signed
dword at the first object's `+ec`, or a positive signed byte at
`second+firstSlot+f0`, also returns zero. Their exact game field names remain
unproved; describing them as cooldowns is an interpretation, not a finding.

Otherwise the routine constructs orientation-dependent integer rectangle
arguments and calls only `4198f0`. It writes stack temporaries, not actor state.
The 29-instruction helper `4198f0..419937` has four checked branch targets and
no calls. It returns one only when all four signed comparisons pass:

```text
xB - xA < wA       xA - xB < wB
yB - yA < hA       yA - yB < hB
```

The arithmetic has x86 wrapping 32-bit behavior. Interpreting it as ordinary
strict rectangle overlap assumes valid dimensions and no subtraction overflow;
dimension validation or those runtime assumptions were not established here.
The helper takes eight dword arguments and is caller-cleaned. The enclosing
predicate returns its result and pops its own two slot-index arguments.

Evidence: `scratch/runs/P1-lf2-pair-predicate-20261224/`.
All decoded direct branch targets land within the respective selected spans.
This is local control-flow evidence, not proof of dynamic reachability or
an exhaustive executable-wide control-flow analysis.

## Reproduction and remaining work

Use the pinned original with existing repository tools:

```sh
node tools/disasm_fn.js test/binaries/candidates/little-fighter-2-installer/installed/lf2.exe 402340 700 --linear
node tools/disasm_fn.js test/binaries/candidates/little-fighter-2-installer/installed/lf2.exe 402330 12 --linear
node tools/disasm_fn.js test/binaries/candidates/little-fighter-2-installer/installed/lf2.exe 419940 200 --linear
node tools/disasm_fn.js test/binaries/candidates/little-fighter-2-installer/installed/lf2.exe 4198f0 60 --linear
```

The requested listing lengths extend past these routines. For these findings,
stop the respective spans at `402bf2`, `40233a`, `419ae5` and `419937`; exclude
padding and subsequent routines. Retained JSON records the pin, commands and
branch checks. No implementation changed, so no new FULL-build or native
optimization validation is claimed.

Next semantic gaps are the `419af0` action callee, all actor integration paths,
and the parent's load-2 exclusion. The existing conditional match-clock advance
remains distinct from universal simulation steps. These static findings do not
establish Stage Mode clock meaning, actual busy density or the cause of slow bins.
