# KKnD and KKnD2 corpus request, 2026-12-18

Owner Telegram1028 requested both games in [GOG's post](https://x.com/GOGcom/status/2133641935755616466). The post names **KKnD** and **KKnD2: Krossfire**. Its original text was retrieved from Twitter's syndication endpoint and retained in `scratch/runs/coordinator-kknd-corpus-1028-20261218/tweet.json`. The post advertises updated GOG releases; it does not establish that those executables match the original demos.

Two bounded corpus tasks are queued for fresh workers as slots free, while the owner-required Spelunky and Serious Sam CPU lanes remain staffed:

- **CORPUS-KKND-1028-20261218:** recover the existing `kknd_xtreme_demo` fixture from its documented public demo source, check its executable and complete asset manifest against the registry, then earn an ordinary gameplay snapshot and a fixed-work route with visible unit selection and movement. Preserve the distinction between the original DOS game and Windows Xtreme. Record full API/presents/blocks/PNG/state proof and exact snapshot restore before adding a qualified performance entry. Read the current KKnD notes and all retained controller boundaries first; use JavaScript tools, never the retired Python controllers or an unchanged failed browser procedure.
- **CORPUS-KKND2-1028-20261218:** identify a public original Windows KKnD2 demo and verify published hashes, executable format, required assets and source/recovery recipe. Inspect existing candidate manifests before registering a duplicate. Then install through the supported route, run ordinary gameplay, save/verify an earned snapshot, and record an active fixed-work corpus route. If no suitable demo is available, document the exact missing source or owner-supplied fixture rather than claiming a corpus entry.

Existing original-demo recovery recipes are in [the intake note](kknd-corpus-intake-20261106.md): the Windows Xtreme installer has SHA-256 `b0974e129ab1c02d4fdf7cd202494f39f426a1e08cbd37759db125a9a114248d`; the DOS demo has SHA-256 `7ff2ef0abe45322027750cee26caf871d970474d92d98272598ab15426cc0be4`. These historical pins must be verified against actual recovered bytes. `lib/apps.js` already registers Windows Xtreme as `kknd_xtreme_demo` with its local file manifest. No KKnD2 registry entry was found in the current file.

This intake adds the requested work to the corpus queue. It does not claim either new active route is qualified. No game, installer, browser, deployment or new binary download ran for this intake. Keep deployment lists unchanged. Each eventual author owns testing and publication in the same task; evidence belongs in its new run directory with result.json last.

## KKnD2 source narrowing, 03:44 UTC

[Beam's preserved original download page](https://kknd2.com/downloads.html) names the combined demo `kknd2_demoall.exe` (15.1 Meg), and distinguishes Survivors `demo3`, Evolved `demo2`, and Series 9 `demo1`. The [archived Beam general demos page](https://ourdigitalheritage.org/hostedArchives/beam/play_demos.html) instead labels the combined download `demo1`; retain that filename ambiguity and identify a recovered build from its contents.

Archive metadata supplies two public demo candidates, with different payloads. These are metadata pins, not local full-download verification:

| Item | Payload | Bytes | Published SHA-1 |
| --- | --- | ---: | --- |
| [KKND2](https://archive.org/details/KKND2) | KKND2.EXE | 10,145,219 | `bd83edc00d665d2ee0c28887c64bf122b9765680` |
| [KKND2_zip](https://archive.org/details/KKND2_zip) | KKND2.zip | 96,290,386 | `8de9042eff7c5db7f9ce92ca5099edac32fa311d` |

The first candidate is smaller and suitable for initial container/build identification once storage admits acquisition. Its size alone cannot identify its faction or prove it is the combined demo. The ZIP is not interchangeable. Evidence: `scratch/runs/coordinator-kknd2-source-20261218T0344Z/`, original metadata and primary download-page HTML. No full payload has been acquired, installed or executed in this lookup.
