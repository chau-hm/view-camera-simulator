# Phase D: curated studio and seeded variation

> **Review correction:** The historical capture index records High quality for the Phase D captures, not Standard as stated below. Phase C used Standard (655 × 524 at RTT DPR 1.5); Phase D used High (1028 × 822 at RTT DPR 2). The historical cadence comparison is therefore unmatched and cannot establish a scene-complexity regression. The initial capture script left the application at its High default. The initial perceptual verdict was also superseded by human review, which found the default profiles too similar. See the review-fix evidence for matched results. The original record is retained below for provenance.

The retained **Architectural Drafting Studio in Detail** reference is `TARGET_STYLE_ONLY`, SHA-256 `476bca64b64bf15511becbc49176847a49ab46f3c35b87451b319d04f04988b9`. The matched Phase C baseline is `95743abeb325cb09ae24fbc77f6619ec4b837245`. The authored-environment checkpoint `b3dfaa22` adds the east-side workstation, library and stool; the final runtime captured here is `9d0d5c1acfa412fe8fcd56c2a6b508e78e76c115`. Earlier evidence remains in the parent folder. The added workbench groups and project displays make the composition visible at the existing Observer pose; an initial authored-only capture was pixel-identical to the baseline because its new furniture lay outside that pose.

The design remains incremental. Guided Mode uses the authored east workstation, library and stool plus fixed window and display groups, with no random identity. Free Mode selects a schema-v1 profile, then a regional plan, supported groups and local choices. The same descriptor reaches independently owned Observer and Ground Glass subjects. Existing canonical drawing, markers, optics, room bounds, west-directed light and Observer framing remain fixed.

| Profile | Seeds (schema v1) | Regional emphasis |
| --- | --- | --- |
| Architecture school | 0, 4 | Shared desks, student study models and paired critique displays; portfolio, model and publication bench groups. |
| Model-making workshop | 1, 3 | Two fabrication benches, materials and work-in-progress models; tools, samples and model at the window. |
| Contemporary studio | 2, 5 | Curated archive, finished studies, material library and project presentation; publications and samples. |
| Traditional drafting | 9, 15 | Plan archive, drawing rack, drafting desk and reference books; rolled plans and portfolios. |

The [profile captures](./) use explicit seed and schema, fixed desktop viewport 1440×1000, DPR 1, standard quality and the same default Observer position `(3.273, 2.316, -0.134)` m. Each native-size default image is accompanied by an alternate view. Profile Ground Glass comparisons use neutral, +3.6° Tilt / 3530 mm and compound +7.1° Tilt / +2.1° Swing / 2500 mm at f/11. Guided f/22 retains the existing optical throughput. Captures are actual simulator runtime, not target imagery.

The planner uses separate layout, props and materials streams and stable semantic IDs. It validates finite sizes, represented room and local slot bounds, floor/window bench/wall support, protected areas, pairwise bounds and explicit bounded fallback. A 512-seed sweep including boundary seeds found no fallback. This is not exhaustive uint32 coverage. Actual mounted geometry for eight representative seeds was checked against assembly envelopes, all eleven recorded Observer sightlines, 17 photographic targets/markers at neutral, tilt, compound and f/22, and added-object intersections along key-light rays. These checks are geometric witnesses, not a full lighting or collision simulation.

The initial guarded renderer pass encountered unrelated planner/test edits from concurrent work; they were inspected and committed separately and the unchanged guard passed on rerun. A later guard similarly detected an uncommitted separately authorized test before being rerun successfully against a clean checkpoint. No allowlist was broadened.

Independent native-size critique of the final runtime found the four profiles distinguishable at default size, the Guided studio fuller, and the board dominant; workshop and contemporary are the closest pair, and alternate wall areas remain somewhat sparse. It saw no new photographic obstruction. Ground Glass grid overlay competes with fine linework; the comparison captures also include grid-disabled views. Human aesthetic acceptance remains pending. Pixel identity across future renderer versions, mathematically unbounded Observer navigation, physical daylight transport, native WebGPU and independent depth/CoC readback are not claimed.

## Runtime captures

The images below remain at the native 514×411 Observer capture size. Each row links its normal and orbit view; the Ground Glass sheets retain each 514×412 state at full size (top to bottom: neutral, Tilt-only, compound).

| Profile | Seed | Native default | Native alternate | Ground Glass |
| --- | ---: | --- | --- | --- |
| Architecture school | 0 | [default](architecture-school-0-default.jpg) | [alternate](architecture-school-0-alternate.jpg) | [states](architecture-school-0-ground-glass.jpg) |
| Architecture school | 4 | [default](architecture-school-4-default.jpg) | [alternate](architecture-school-4-alternate.jpg) | — |
| Model-making workshop | 1 | [default](model-making-workshop-1-default.jpg) | [alternate](model-making-workshop-1-alternate.jpg) | [states](model-making-workshop-1-ground-glass.jpg) |
| Model-making workshop | 3 | [default](model-making-workshop-3-default.jpg) | [alternate](model-making-workshop-3-alternate.jpg) | — |
| Contemporary studio | 2 | [default](contemporary-studio-2-default.jpg) | [alternate](contemporary-studio-2-alternate.jpg) | [states](contemporary-studio-2-ground-glass.jpg) |
| Contemporary studio | 5 | [default](contemporary-studio-5-default.jpg) | [alternate](contemporary-studio-5-alternate.jpg) | — |
| Traditional drafting | 9 | [default](traditional-drafting-9-default.jpg) | [alternate](traditional-drafting-9-alternate.jpg) | [states](traditional-drafting-9-ground-glass.jpg) |
| Traditional drafting | 15 | [default](traditional-drafting-15-default.jpg) | [alternate](traditional-drafting-15-alternate.jpg) | — |

[Capture index](capture-index.json) records the actual poses and capacity snapshots. In matched compound f/11 screenshots, the Phase C.4 paper rectangle `(280,173)–(299,182)` had weighted display-encoded RGB median 127.9/255 in the accepted reference and 128.0 for seeds 0, 1, 2 and 9. This is a fixed screen-region comparison, not linear radiance or a substitute for inspecting focus patterns.

| Local headless capacity | Phase C | Guided | School 0 | Workshop 1 | Contemporary 2 | Traditional 9 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Objects / meshes | 190 / 132 | 241 / 172 | 256 / 183 | 256 / 184 | 258 / 186 | 250 / 178 |
| Unique geometries / materials / textures | 126 / 58 / 22 | 166 / 80 / 22 | 177 / 79 / 22 | 178 / 81 / 22 | 180 / 83 / 22 | 172 / 81 / 22 |
| Effective triangles | 8,140 | 10,344 | 10,092 | 9,956 | 9,784 | 10,320 |
| Frame cadence p50 (ms) | 183.7 | 414.9 | 426.6 | 429.9 | 441.0 | 527.9 |
| Ground Glass CPU submit p50 (ms) | 0.6 | 0.7 | 0.6 | 0.6 | 0.7 | 0.7 |

The additional mesh and geometry counts come from individually inspectable assembled furniture and wall/workbench groups; parts are consolidated by material within each assembly. Subject texture count is unchanged. These measurements use headless WebGL2 CPU fallback, with baseline and candidate captured in separate sessions; frame cadence is substantially slower in the candidate captures but does not establish native-GPU performance or isolate a cause. Draw calls and GPU timings were unavailable; native hardware performance remains a review limitation.

Guided runtime: [Phase C baseline](phase-c-baseline-default.jpg), [clean](guided-clean.jpg), [teaching](guided-teaching.jpg), [expanded](guided-expanded.jpg), and [f/11](guided-f11.jpg) / [f/22](guided-f22.jpg). The capture closes the pinned task drawer to reach overlay controls, then reopens it after completing the aperture step. The initial capture attempt was interrupted by the drawer and a second attempt used an outdated accessible name; the final run passed using the actual public controls.

[Seed 2 Ground Glass modes and loupe](contemporary-seed-2-modes.jpg) shows Raw RTT Debug, processed Raw, Upright and 4× loupe in that order. Debug bypass is a separate source-render diagnostic, not Raw display orientation. The public Chromium variation suite passed three scenarios on runtime `9d0d5c1a`: three regenerations and history replay preserved controls, renderer and both canvases while subject generation changed and profiled resource counts recovered; a separate reload replay restored both images and counts; route normalization, unsupported schema and Guided/Observe canonical behavior also passed. Client-side departure/reentry, rather than reload, establishes the SPA cleanup evidence. Earlier attempts exposed a stale diagnostic snapshot because the test omitted the existing `dofProfiling=1` flag; measured snapshots established the cause before a stable, profiled rerun passed.
