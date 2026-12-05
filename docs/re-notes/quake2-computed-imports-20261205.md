# Quake II computed import resolution

Evidence: `scratch/runs/quake2-computed-imports-20261205T1540/`.
This is Windows 98 emulator game compatibility engineering.

The eight computed import boundaries now have an explicit resolution manifest
and a retained-byte consumer in `tools/quake2-computed-imports.cjs`. This is an
implementation, with original selector exercises, rather than a source census.
The original-route closure is **incomplete**: the inherited `WINE_REGION_MAP`
environment was not recorded in the original0532 evidence inspected here.
Absence of an override assignment in the driver does not prove that the
inherited variable was unset. The original manifest marks this site UNKNOWN,
and importing the original region map refuses before choosing its default.

| Site | Original0532 selection |
| --- | --- |
| regionOverride | UNKNOWN inherited environment; refuses |
| mediaName | Inactive: registered Quake II entry, no imported media request |
| gpuBackend | Inactive: Quake II `vid_ref soft`, no GPU stream executor request |
| Win16JSON | Inactive: PE route without Win16 ordinal trace |
| watxRead | Inactive: `--no-build` and retained `--wasm` |
| watxCompile | Inactive: same prebuilt route |
| regionLayoutWatx | Inactive: no compiler layout evaluation on prebuilt route |
| browserURL | Inactive: cooperative Node; browser Drakan observer branch unused |

Inactivity is enforced: an unexpected invocation refuses. An active manifest
binds each exact request to one authenticated source identity. The caller must
supply pins authenticated by its Git/retained-patch recovery recipe and the
manifest's retained SHA-256; hashing arbitrary current sources is not original
authentication. Missing bytes, source/manifest drift, duplicate bindings and
ambiguous extension alternatives refuse. All retained pins are checked before
imports, cached returns and final consumption. Sticky failures survive original
`catch` blocks. Private module caches and guarded data reads cannot fall back
to the checkout, Node's source cache, node_modules or an endpoint.

Computed `require` calls are rebound at the authenticated original AST call
sites. The request expressions and branch bodies remain original. A changed
site count refuses. Browser observer imports use exact URL-to-retained-script
bindings, preserve their query strings and execute retained classic side-effect
modules without fetching URLs. This supports the original observer scripts;
it is not a general ESM loader. The browser URL site is the dynamic import in
`observeDrakanActor`, not the Worker constructor.

Fresh recovery reconstructed minimal original sources in memory from Git
`ab55c712f16488bd5c85878008ab862be8680e86`, applying relevant hunks from
`runtime-dirty.patch` and checking all four retained lib patches. Original
independent census pins were checked where available; compiler/tool paths
without such a receipt retain their explicit Git-plus-patch provenance.
No closed recovery helper was executed. Recovered code was never copied to a
source tree on disk. Package publication `6a8128f55` remains untouched.

Fourteen authored fixture tests cover active/inactive/unknown selection,
missing pins/bytes, cached and postqueue drift, forged/drifted manifests,
ambiguous identities, swallowed errors and forbidden live data reads.
Thirteen authentic-source exercises include the original full region-map
default and override branches, media `mod`, the GPU selection arrow,
`win16ApiName`, `readSourceText`, `compileClosure`, `layout`, and
`observeDrakanActor`'s refusal and browser URL branches. Fourteen recovered
CommonJS/JSON modules and two original browser scripts were consumed, plus
the retained compiler stages read by the original compiler loader.

Active alternatives use **authored route/environment fixtures**, not evidence
that the original route selected them. WAT exercises use a tiny authored
closure and empty declaration input, with explicit preparation/law-global
seams. Browser exercises use inert timer/release callbacks and stop immediately
after imports; no worker, guest observation or input action occurs. Authored
fixture module imports: zero in the authentic-source exercises. An initial
fresh verification-helper syntax error was corrected before source recovery.

The locked full build and focused checks pass. No full-game qualification,
native child/hold Map transfer, optional native package closure or gameplay
progress is established. To close the original environment ambiguity requires
an authenticated original environment/override identity; current environment
or a successful alternate fixture cannot supply it.

Perf-suite T-797f7d86 remains linked only to the original0532 Git plus runtime
dirty/four-lib-patch recovery recipe. No CPU timing or new perf entry is made.
Qualified0419, original0041, all OPEN inputs, historical UNKNOWNs, SQLite and
every rejected Quake054201 finalization action remain untouched. No game,
media/source-tree copies, slots, boxes or workers were created.
