# Anatomy-driven Geometry Construction

Construct objects from meaningful physical parts and interfaces so they read as complete objects and can be checked as assemblies. Use the external Anatomy skill when it is installed and adds value. Read its actual instructions when invoked. Straightforward material or surface changes can proceed without it.

## Construction sequence

1. Identify the parts that establish the object's identity, dimensions and profile.
2. Locate mating surfaces and establish assembly order, intended contact and support. Distinguish designed overlap from penetration.
3. Assign material roles and build native geometry in the existing registered subject.
4. Verify the assembled result in context before optimizing representation.

| Object | Parts and interfaces worth checking |
| --- | --- |
| Book | Covers, spine, page block, binding and cover overhang. Check upright support, leaning contact and stacks. |
| Ceramic | Foot, outer profile, wall thickness, rim, cavity and base contact. |
| Furniture | Load-bearing members, boards, rails, joinery and feet. Check the wall and floor interfaces. |
| Architecture | Wall thickness, window reveal, mullions, structural junctions and floor/ceiling interfaces. |

## Verify the generated result

Use actual bounds or transformed vertices for extent and support, normals and winding for rendered surfaces, and rays from the relevant Observer and physical-camera states for visibility. Use geometry or a suitably scoped collider to check contact and unintended intersections. An enclosing box can include an opening, and a placement label does not prove physical support. Preserve semantic handles through batching or retain enough pre-merge geometry to validate contacts and clearances. [Mounted construction examples and bounds limitations](../../../../docs/architecture/environment-readiness/04-procedural-consolidation.md)

Consider merged geometry, vertex colors, shared textures and atlases, instancing, or shared-within-owner materials after the shape and interfaces are established. Keep asset ownership and disposal intact for both consumers. Measure the result at matched settings and preserve meaningful visual structure. Mesh complexity and draw calls describe different costs, so use the project's capacity evidence rather than a universal polygon limit. [Scene enrichment evidence](../../../../docs/VISUAL_PIPELINE_READINESS.md#baseline-evidence-for-scene-enrichment)

Shelf Swing provides examples of pre-merge checks for book stacks, easels and bookends alongside a shared publication atlas and batched shelf and table geometry. Table Tilt’s extruded window reveal and separately fitted frame give another example of testing an actual opening through wall thickness. [Shelf Swing construction evidence](../../../../docs/render-quality/evidence/shelf-swing-bookstore/README.md)
