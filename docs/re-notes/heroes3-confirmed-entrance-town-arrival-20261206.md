# Heroes III: verified Whistledale arrival and separate army transfer

Evidence: `scratch/runs/heroes3-confirmed-entrance-town-arrival-20261206T054811/`.
Original-game compatibility, input and rendering engineering inside Wine Assembly.
No workers, emulator changes, guest patches, WARP, media/module copies or boxes.

One original strictly restored S7469 using the grounded task's checkpoint recipe
verbatim: SHA `2bab5f4a478f2eb322b6bef7d5cd5acee84c6b2ec3c81a70b9485acb61965bec`,
full 512 MiB memory, all 44 instances with 4,410 saved globals, and 19 host parts.
Historical module `a3fcf80caa8229a279b3db2090a9f7782c87840c82d77c6928a5509b69b3ccba`
and matching facts `2d65854fc4879daf46993c4522859099fa3e0b78da7718dbe6703c94dd2665b6`
were rehashed. The historical late-pin provenance gap remains unresolved.
Fresh 396 source pins cover runtime/input/MIDI/compiler/generated facts; actual
runtime loads were pinned and postflight hashes had no drift. Every task Node
invocation used absolute Node24.18.1 with executable SHA/native-zstd guards.

The harmless fixture passed before original launch: numeric 27/68/13/32 held
and released after consumption, balanced left/right mouse, mousemove, read-only
`action:snapshot`, exact observation query, PNG, two saves selected by exact path
through DONE, and Quit. Its close and native receipt were awaited. Both scopes
acquired two global weighted flock slots under separate bounded300s admission;
ACK timeout remained55s and every request had at most five total advances.

Observed route, independently reviewed captures:

- Early normal save DONE **S7470**, before any gameplay choice. It preserves
  the recruited town garrison14 and Caitlin outside; no recruitment repeated.
- Escape returns to adventure **S7553**. Select Caitlin at **(639,224)**,
  then fresh hover **(273,240)** at **S7596** shows **Whistledale, Castle**,
  a horse interaction cursor, and Caitlin's selected army14 Pikemen/5 Archers.
  This grounds the historical screen target for entrance **(18,17,0)**;
  the artwork anchor **(20,17,0)** was not clicked.
- First click **(273,240)** produces the destination marker **S7629**.
  After settling, a second click on that marked destination starts visible
  movement **S7762**; no failed alternative approach was attempted.
- **S8002** town screen has Caitlin's portrait and her army in the lower
  visiting-hero row, with the separate town garrison14 in the upper row.
  This proves actual arrival. Normal arrival save DONE **S8003**.
- Ordinary transfer controls: select upper garrison stack **(335,420)**,
  then click matching lower visiting-hero stack **(335,514)**. **S8054**
  shows empty upper garrison and lower Pikemen **28**, Archers **5**.
  This verifies transfer separately from arrival. Gold stays21,160, Day1.
- Transfer save DONE **S8055**. Escape returns to adventure **S8138**,
  whose selected Caitlin panel independently shows **28 Pikemen/5 Archers**.

All three saves passed offline chunk/trailer hash, fingerprint, 19-part and
4,410-globals-per-instance checks; arrival/transfer saves have45 instances.
No second live restore was attempted. Recovery: `progress-resume-recipe.json`
changes only the snapshot-load argument and checkpoint metadata from the retained
original recipe. It loads S8055 inside Whistledale with the strengthened army.
The original `checkpoint-resume-recipe.json` stays verbatim for historical S7469.

| Normal save | Batch | Bytes | SHA-256 |
|---|---:|---:|---|
| `game/entrance-progress.wasnap` | 7470 | 32538158 | `9639c5b09df7146b9cbcb503c3e580d9f2cda3771fa3f36fae5f4bb82baa6217` |
| `game/town-arrival.wasnap` | 8003 | 34249646 | `901e8296efb0f77de2b04cb8479246199cdab83d2518762a59f9a6b5abe4ffcb` |
| `game/army-transfer.wasnap` | 8055 | 34256245 | `e2dd5e2ddce0704c5e559af9d0f36cb95f71a802e0a52063b9ac21d81292032f` |

**Lifecycle limitation:** at05:51:56.191Z the native disk guard observed
1,439,961,088 bytes free, below the1.5GB floor, and closed the original.
The floor was violated despite1.58GB admission reserve; it was not maintained
throughout. The transfer save and S8138 capture had completed. Subsequent Quit
was rejected by the local closed-scope guard before transport; no stale contact,
resend or second original. This was an observed disk trigger, not UNKNOWN sender
or a demonstrated emulator defect. Both EOFs, exit0, no leaked processes.

669 original advances,174 matched requests,8 gameplay choices plus3 saves,
zero UNKNOWN requests. No maintained code change/build was needed. No boxes:
ID/state/expiry/stop receipt are null. Three selected progress saves and their
exact recipes are retained; game progress is achieved despite ordinary Quit
being interrupted by storage supervision.
