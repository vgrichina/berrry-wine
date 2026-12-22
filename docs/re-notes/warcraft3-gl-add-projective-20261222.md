# Warcraft III projective spans and GL_ADD, 22 December 2026

Status: **native GL correctness and normal full build GREEN; original menu
visible, affected original GPS-path improvement unproved**.
Run: `scratch/runs/P0-P3-warcraft3-gl-add-20261222/`.

The actual `texenv-104` failure was in `$glg_mode`, which represented four
texture environments and mapped GL_ADD to MODULATE. The fixture correctly
uses `glTexEnvi(GL_TEXTURE_ENV, GL_TEXTURE_ENV_MODE, GL_ADD)`; its white
expectation was not weakened. The old shared-tree `30420f4e…` failure log is
baseline-only evidence, never candidate acceptance.

Semantics were checked before editing against Khronos
[ARB_texture_env_add, table 3.19](https://registry.khronos.org/OpenGL/extensions/ARB/ARB_texture_env_add.txt)
and [OpenGL 1.3, section 3.8.12, tables 3.21 and 3.23](https://registry.khronos.org/OpenGL/specs/gl/glspec13.pdf#page=158).
ADD saturates the sum of incoming and sampled RGB, except ALPHA textures
preserve RGB. ALPHA, LUMINANCE_ALPHA and RGBA multiply alpha; LUMINANCE and
RGB preserve incoming alpha; INTENSITY adds and saturates alpha. Each stage
produces the value consumed by the following texture unit. No Wine oracle,
guest patch, performance qualification or cryptographic work was used.

The candidate adds a fifth GPS mode and uses saturated ADD instructions for
RGB and INTENSITY alpha. Existing base-format branches retain their alpha
and ALPHA-only color behavior. Both three-bit modes now occupy separate key
fields at bits20..22 and23..25; they cannot overlap base-format, enabled-unit,
projective-coordinate, fog or coordinate-clamp bits. Unsupported-state guards
remain in place. The adopted projective-span exporter evaluates the Q/W plane
at each endpoint and divides by reciprocal position W; points keep their
already-divided S/Q,T/Q. The adopted f64 intercept rounds the translated
line-plane intercept once, fixing the retained scissor-boundary failure.

The candidate was compiled with the current published `a429be42892e8663ea11899478e3eee679dd16eb`
compiler/source view plus the two declared owned WAT files. All actual WAT
input hashes are checked against compiler facts; held WAT was excluded.
The retained `candidate.wasm` is2,947,300bytes; its complete SHA-256 and the
source-read audit are in `actual-source-manifest.json`. The shared dirty
`build/wine-assembly.wasm` was never instantiated for acceptance.

`test/test-gl-gps-projective-spans.js` is discovered in the unit tier and
passes the original full24-case matrix: independent horizontal quotient
oracle, reversed endpoints, independent position W, constant/fractional Q,
both axes, wide oblique/Y-major lines, side/near/far/scissor clipping, all four
additional environments including ADD, both linear-filter wrap cases,
projective/scissored/clipped points and Q=1 restoration. Exact pixels remain
exact; the original linear-filter tolerance of1 is unchanged. The production
GPS packets and absence of fallback are checked. The original polygon-stipple
decline guard also passes.

Added coverage passes72 independent base-format/alpha-test cases across both
units, all25 environment-mode pairs forward and reverse on a live shader
cache, and a two-unit saturation oracle: `(204+204)` must clamp to255 before
the second unit multiplies by85/255, giving85 rather than136.
Eight published maintained suites pass on the same candidate: texture-env mode,
texture alpha env, env blend color, line width, point size, scissor coordinates,
point raster contract, and `test-gl-texture-env-add-6180.cjs`. The last exercises
the real Worker and reports its joined termination, stream EOF and public
resource cleanup. Generated decline mirrors pass their maintained freshness
check. Existing GPS helpers that compile through physical fd-based render
artifact reads were not run as isolated-source acceptance.

Earlier failures are retained. The first added saturation assertion swapped
buffers a second time and inspected the clear back buffer; retaining the first
captured frame fixed the test without changing its pixel expectation. The
first suite list included an unpublished DECAL-alpha test; the pinned reader
refused it before module loading. It was not adopted or executed through an
alternate route; the remaining published suites ran separately. An initial
configuration preparation accidentally requested both stdin and path hashes;
this metadata error was corrected before the first compile.

The source-view full build failed at the reader's unsupported
`readdirSync({withFileTypes:true})` call in the build runner; it is not a full
build PASS. The subsequent **normal full locked build did not start**:
at06:33:30.296Z actual free storage was **7,995,301,888bytes**, below the
unchanged owner **8,000,000,000-byte** live floor and the declared128MiB
build allowance. Available RAM was4,987,265,024bytes and passed admission.
That first resource failure closes native work: no retry, lower allowance,
guard waiver, manual recovery or later original-game run. Original Warcraft
software-menu evidence is therefore **UNRUN**, not inferred from component
pixels. There is no full-build, current-game, P1 release or performance claim.

The14 held files are byte-preserved. No staging, commit or push occurred;
publication requires the normal full build and affected-original validation.
All admitted native scopes terminated with `leaked:false`; final PID/lock
checks, explicit owned patches and recovery instructions are retained.
No box was created: box ID/state/expiry/stop receipt are all null.

## Fresh normal-build assignment, 06:41 UTC

Run `scratch/runs/P0-warcraft3-normal-build-20261222/` adopted only the seven
released paths. Node24.18.1 verified the five candidate code/test hashes against
the predecessor and all14 held dirty files against its retained pins.
The normal full command remained `flock /tmp/wine-build.lock bash tools/build.sh`,
with no source-reader preload or shortened gates. After acquiring the heavy
runtime lock and all three emulator slots, actual immediate admission at
06:41:28.415Z found **8,093,802,496bytes free**: above the8GB floor but below
the required **8,134,217,728bytes** including the unchanged128MiB allowance,
a **40,415,232-byte deficit**. Available RAM **4,972,494,848bytes** passed.
The earlier coordinator observation was not substituted for this measurement.

Admission refused before native supervisor/build creation, so the build lock
was not acquired and **zero normal-build or original-game processes started**.
The planned finite supervisor and8GB live guard were never reached. This first
failure closes the fresh assignment: no repeated attempt, disk cleanup,
allowance reduction, focused-test rerun or original launch. Earlier failures
and focused PASS evidence remain unchanged; neither full-build acceptance nor
affected-original validation is established. Candidate code stays uncommitted,
all held work is preserved, and all acquired locks are released. No box was
created; box ID/state/expiry/stop receipt remain null.

A resumed root attempt at06:50:06 passed immediate normal-build admission
with8,167,337,984bytes free and the same128MiB allowance. The actual normal
full locked build ran without the source-view preload. Its live8GB guard
terminated it at06:50:32.496Z with7,998,803,968bytes free (SIGTERM,
leaked:false), after the data-layout checks and before full completion.
Evidence: scratch/runs/P0-warcraft3-root-normal-build-20261222/. This is an
actual incomplete build, not a build PASS. No original game, commit or push
followed. Held-file and candidate-code hashes remain unchanged.

After external headroom recovered to8.86GB, the normal full locked build
passed at07:30:44Z (exit0, signal:null, leaked:false). The unchanged8GB
live guard sampled a minimum8,690,786,304bytes. The build used all normal
gates and no source-view preload. Evidence:
scratch/runs/P0-warcraft3-headroom-build-20261222/. Held-file and candidate
code hashes remain unchanged. This shared-tree build is integration-gate
coverage; it includes held WAT and is not the isolated original-game module.
Affected original-game validation and publication remain pending.

## Fresh original-menu assignment, 07:34 UTC

Run `scratch/runs/P0-warcraft3-original-finish-20261222/` adopted only the seven
released paths. Node24.18.1 verified all five candidate code/test hashes,
all14 held-file hashes, the retained module and compat module, the published
source entries against current HEADa429, and all66 predecessor artifact hashes.
The full24 matrix,72 base/alpha cases,50 mode-pair draws, stage clamp, guard
and eight maintained suites therefore remain applicable. The new test is
discovered in the unit tier; the tier inventory has no errors. No code bytes
changed, so the owner's07:30 normal FULL build gate remains applicable.

All12 original media files were present and hashed in place; none was copied
or downloaded. A fresh ordinary CLI process used the supported `--wasm` pin
on candidate27d39c6d and the unchanged maintained published-source reader with
only the declared WIP. It ran `warcraft3_demo`, software GPS, no threads,
batch-size20000, max-batches9000, max-seconds300, GL census and one final PNG.
No input, snapshot, WARP, guest-state write, source transformation or
fingerprint change was used. This is original Win98 graphics compatibility.

Immediate admission under the heavy/all-three-emulator locks passed with
8,795,750,400bytes free against8GB plus64MiB, and5,120,462,848bytes available
RAM against2500MiB. The finite native supervisor exited0, signal:null,
leaked:false. The8GB live disk guard sampled minimum8,682,872,832bytes;
the memory guard sampled maximum834,510,848bytes tree RSS and minimum
3,946,938,368bytes available RAM. No guard fired. The process completed its
9000-batch bound; this is harness closure, not the game's normal Quit.

The whole retained `original-menu.png` was personally reviewed: Warcraft III
Demo logo, rainy camp background, and the complete Single Player/Battle.net/
Local Area Network/Options/Credits/Quit panel are visible at640×480. But its
actual production counters are **GPS draws0, tris0, span-quads0, clears50,
presents23, gpu-frames2, sw-frames21, rt-uploads22, tex-uploads0, declines0,
declined-frames0, active1**. The printed reason16:22 is depth/RT synchronization,
not22 counted declines. CPU census reports131704 triangles and23 presents.
Thus a visible menu and zero declines do **not** prove that the projective
span/GL_ADD GPS change rendered the original. The cause of the CPU-only
primitive route is not established by this task.

This missing affected-path execution is the exact acceptance blocker. The
runtime is closed; no stale endpoint, second original, alternate source route,
new diagnostic code or invented game acceptance follows. No commit/push is
authorized by these results. The seven owned paths remain WIP and all14
files listed in [P0 closeout](p0-waiting-closeout-20261220.md) remain byte-exact.
Heavy/emulator locks were released promptly for P1 Diablo. No performance,
playability, sound, input, normal Quit or release claim is made. No box was
created: box ID/state/expiry/stop receipt are all null.

## P0 correctness review

The coordinator reviewed the complete candidate code and native test oracles
after the original worker released ownership. The native tests execute the
changed production exporter and shader instructions, require actual DRAW_UP
packets with no fallback, and check independent projective-coordinate,
base-format/alpha, shader-cache and stage-saturation expectations. Those
checks, the eight maintained GL suites and the unchanged normal full locked
build establish the scoped GL correctness change for P0 publication.

The original menu run remains a successful compatibility smoke check with
zero GPS draws. Its failed affected-path verdict is retained unchanged in
its run evidence. Original-game exporter coverage, acceleration, hardware
rendering and release readiness remain open. No original-game improvement
or performance result follows from this correctness publication.
