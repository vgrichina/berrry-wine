# Diablo II original demo: manual fixture recovery

T-12552c6e, runs `20261202-diablo2-fixture-recipe` and
`20261202-diablo2-fixture-recipe-finish`. This is fixture recovery
for the Windows 98 emulator, with no guest execution or gameplay qualification.
Only `tools/fetch-fixture.js`, its focused test and this note are changed.

Use `node tools/fetch-fixture.js diablo2_demo --plan` for the installed game,
or `diablo2_demo_installer --plan` for the original package. Both report the
same manual recovery recipe. Neither command downloads, extracts or executes
the original launcher. The existing ZIP recipes remain unchanged.

## Separate identities and evidence

The candidate manifest records the original `2000 Barbarian demo` from
`https://archive.org/details/DiabloIiDemo`, package URL
`https://archive.org/download/DiabloIiDemo/DiabloIIDemo.exe`, with SHA-1
`f7aa7f76b9f4c7584d4980cb32a7de97394a3f05`. `test/binaries/SOURCES.md`
delegates candidate acquisition records to that manifest. No remote request
was made in this task.

The [historical fixture record](diablo2-fixtures-20261019.json) identifies
source commit `a53f43dba7a884a7a53a4c86172d3226aa69f5c3`. It records the
138,309,685-byte installer, SHA-256
`89352716523e474514553e2092a1ae9349c5c7ff9e79c7861dd65fe19be88b61`,
and the 25 installer-produced files totaling 135,378,002 bytes. These are
historical local observations, not publisher authentication or newly inferred
source pins. The tool seals this record with SHA-256
`d477deb786be87aa1c051d78778ed37c6c8c2ed8c9fae6aa168fac5eb9bbbd4a`.
Today's surviving bytes are checked against those records; their presence is
not used to invent replacement pins.

All 26 current files matched those historical sizes and SHA-256 values in the
read-only assessment; the installer also matched the source-recorded SHA-1.
Original device/inode, size, mtime and ctime are retained for the final
read-only comparison. Absence on another machine is `missing-after-loss`,
because original acquisition and installation were recorded. It does not
mean `never-acquired`.

## Concrete manual recipe

1. Preserve existing laptop sync files. Prefer recovering the unchanged
   retained original installation. Sync its 25 files to
   `test/binaries/candidates/diablo-2-demo-installer/installed-extracted/`
   using the exact names printed in `recovery.installed.files`. This includes
   `diablo ii.exe`, all six MPQs, `d2.lng`, twelve preloaded native DLLs,
   three alternate renderer DLLs, `d2readme.htm` and `license.txt`.
   Verify every historical size and SHA-256 before use. A package checksum
   never substitutes for these installed-file checks.
2. If installation files are unavailable, recover the original
   `DiabloIIDemo.exe` from a retained copy or the recorded URL into
   `test/binaries/candidates/diablo-2-demo-installer/DiabloIIDemo.exe`.
   Check its recorded SHA-1 and historical size/SHA-256 separately. No package
   acquisition or installation was performed by this task.
3. Follow [the original installer notes](diablo2-demo.md#package-and-installer)
   and `test/test-diablo2-demo-installer.js`: open **Diablo II Shareware Setup**
   inside Wine Assembly, choose **Install**, follow the real InstallShield
   controls with the default path and allow the 127 MiB copy. Historically
   the outer window remained on **Adding shortcuts to the start menu..**
   while the complete payload was present in the VFS. Export that VFS and
   verify all installed identities. The documented host-export collision
   for `support/images/msproxy` is handled by the existing exporter; those
   support files are outside this game's registered 25-file launch set.
4. Sync the unchanged installed files to the destinations above. Recheck
   `node tools/fetch-fixture.js diablo2_demo --plan`. Optional
   `.candidate-source.json` or browser metadata is not registered and is
   not required. The installed app does not require the retained installer.
   For the separate installer app, recheck `diablo2_demo_installer --plan`.
   Do not substitute repacks, DLLs or modified guest bytes.

The original launcher/InstallShield chain is unsupported by this tool's direct
ZIP reader. Even a complete historical installed pinset therefore authorizes
only manual recovery here. All matching files yield `local-complete` for
fixture identity, with `gameplayReady: false`. Missing or tampered EXE, MPQ or
native DLL refuses completeness; changed dependency mappings or provenance
refuse the recipe. No installer-only or presence-only synthetic readiness is
reported. Partial sync is never overwritten.

## Validation and limits

Focused compile-free tests exercise the previous missing-recipe failure,
missing files individually across all 25 installed destinations, same-size
corrupt installer/native DLLs, full identity verification without installer
or optional metadata, omitted/extra dependencies, changed pin records and
exact path/symlink containment. Success branches use explicitly mocked hashes
of sparse synthetic text, never purported original game bytes; corruption
cases use real hashing. Existing Cave Story, Elasto Mania, Heroes III, Claw
and LF2 cases stay in the same suite.

All 44 focused checks passed in both runs. The previous planner also reproduced
a false `local-complete` with all twelve preloaded native DLLs absent. The
first run could not start its full build because shared disk was below the
1,500,000,000-byte floor, so it released these three files as uncommitted WIP.
The finishing run independently inspected that implementation, added the
missing Diablo II CLI help description, and reverified all 26 original file
sizes, hashes and filesystem identities against the released worker's record.
The five existing recipes remain unchanged. After the coordinator's explicit
storage recovery event, the required full `tools/build.sh` passed under
`/tmp/wine-build.lock` (exit 0). Admission measured 1,526,743,040 bytes free
against a 1,509,986,182-byte requirement; the minimum sampled during the build
was 1,526,071,296 bytes. The finishing run retains the build log, exact Git
identity and relevant diffs, read-only plans and before/after identity checks.

Original files remain read-only. No gameplay, performance, support-tier
promotion or restored-gameplay claim is made. No download, installer, browser,
game, Boat box, module/facts/media copy or worker was used. Boat ID, state,
expiry and stop receipt are all null.
