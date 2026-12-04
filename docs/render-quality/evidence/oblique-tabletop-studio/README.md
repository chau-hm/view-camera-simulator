# Oblique Tabletop · Architectural Drafting Studio

See the [Phase B.1/B.2 review-fix comparisons](review-fix/README.md) for the refined room envelope and focus prints. The original Phase A/B evidence follows.

The inclined drafting board and level worktable remain the photographic subject of the compound-movement lesson. The studio adds timber lipping, a parallel straightedge and paper clamps, paired skids with pivoting rear struts, and a braced worktable underframe. A courtyard pavilion connects the plan set to the physical card study model. The cutting mat, architect’s scale, open set square, pencils and archive support the same model-making workflow.

## Reference and captures

The user supplied the 1448 × 1086 ImageGen concept titled *Architectural Drafting Studio in Detail*. Its SHA-256 is `476bca64b64bf15511becbc49176847a49ab46f3c35b87451b319d04f04988b9`. The baseline and selected runtime evidence use the original board and camera. The image establishes construction and studio character as `TARGET_STYLE_ONLY`. The supplied file and raw captures are retained in the ignored Dream Loop workspace.

- [Matched clean and teaching Observer](matched-observer.jpg). Baseline on the left and candidate on the right. Clean view on top, teaching view below.
- [Opposite, elevated, rear and close hardware Observer views](construction.jpg). Baseline on the left and candidate on the right. The production preview uses the public mouse orbit controls for each pose.
- [Ground Glass presentation modes](ground-glass-modes.jpg). Baseline on the left and candidate on the right. Processed film orientation, Raw RTT bypass and processed Upright Assist, top to bottom.
- [Ground Glass optical states](ground-glass-states.jpg). Baseline on the left and candidate on the right. Neutral, Tilt-only and compound in Upright Assist, followed by the guided f/22 presentation.
- [Capture and capacity index](capture-index.json). Source revisions, settings, mounted-subject counts, renderer timing samples and navigation ownership evidence.

The visual base was `62a78082379485b57e8edbe4969f9265d0688680`, the pilot-only commit on `088d0294f0ed1db03643a856e61fc44bcb32c0fa`. The selected visual source is `b7d9012f299362137e9fa6c7271810c8b8063cc6`. The official Dream Loop pair uses Chromium at 1440 × 1000, DPR 1, Standard render quality and Three r187 WebGL2. Supplementary captures use matched production-preview builds, the same public route and the same viewport and quality.

## Selection

1. The blockout established the room, window, table, board skids and work zones. Ray probes identified inherited obstructions at the near-left prop and the raised edge markings. Removing them cleared the corresponding mounted photographic rays.
2. The artwork and object pass added a coordinated ground plan, elevation, section, site plan and construction details, a pavilion model, drafting instruments and a working archive. A blind reviewer preferred this Observer image for its coherent parts and recognizable drafting workflow. The reviewer found the blue-gray tab less distinct than the other two and identified the adjustment hardware and exposed backdrop edge as priorities.
3. The selected pass strengthens the blue-gray ink, connects the clamp handles and adds layered hinge hardware and a finished rear wall return. The independent reviewer preferred the final view, citing the readable room corner and visible improvement over the original grid and blocks. The lock is still hard to see in table shadow, the blue-gray tab is quieter than the teal and violet tabs, and the open right edge reads as a cutaway.

## Teaching and physical correspondence

The board remains 2600 × 3000 mm at −25° about X and +40° about Y, on a 4000 × 4200 mm worktable. The public Tilt-only state remains +3.6° and 3530 mm. The compound state remains +7.1° Tilt, +2.1° Swing, 2500 mm and f/11. The guided aperture stage completes at f/22.

The mounted geometry test checks physical-lens rays to all seven analytical regions, all seven raised focus details and the three separate visual markers. It resolves actual triangle intersections and checks depth and first-hit identity. The baseline fails at the inherited near-left obstruction, and an inserted opaque blocker fails the same test. Contact checks cover the board edge, skids, rear struts, mounting plates and table feet. Registry coverage creates and disposes separate Observer and RTT assets using the same production factory.

## Capacity

| Mounted subject metric | Baseline | Studio |
| --- | ---: | ---: |
| Observer / RTT objects | 134 / 133 | 179 / 178 |
| Renderable meshes | 87 | 121 |
| Unique geometries | 86 | 115 |
| Unique materials | 39 | 54 |
| Unique textures | 2 | 7 |
| Effective triangles | 1,086 | 5,994 |
| RTT renderer geometries / textures | 87 / 11 | 116 / 16 |
| Ground Glass CPU submit p50 / p95 | 0.4 / 0.5 ms | 0.5 / 0.9 ms |
| Frame cadence p50 / p95 | 160.6 / 184.5 ms | 175.9 / 223.3 ms |

Furniture, hardware and instrument geometry account for the triangle growth. The drawing and reference printing add five distinct textures beyond the baseline. The matched Standard preview snapshots contain 45 and 46 CPU-fallback samples at 655 × 524 internal RTT resolution. The snapshots provide neither draw-call counts nor GPU timing. Frame cadence is a local headless-browser observation.

The board’s reduced line contrast at the most oblique Ground Glass angles and the unglazed window are visible limits of this phase. Fine annotation titles are easiest to inspect through the existing focus loupe or orbit controls. Phase C can develop timber and paper response, metal finish and daylight character through controlled comparisons.

Human visual acceptance remains `AWAITING_HUMAN_REVIEW`.
