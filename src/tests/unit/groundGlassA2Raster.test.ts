import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { Mesh, Object3D, PerspectiveCamera } from "three";
import { expect, it } from "vitest";
import { createArchitectureForegroundGroup, disposeArchitectureForegroundGroup } from "../../render/ArchitectureForegroundSubjectFactory";
import { architectureForegroundScene as scene } from "../../scenes/definitions/architecture-foreground";
import { ARCHITECTURE_FOREGROUND_PRESENTATION as presentation } from "../../scenes/presentation/architectureForeground";
import { createSceneVariantIdentity, resolveSceneVariationDescriptor } from "../../scenes/sceneVariation";
// @ts-expect-error Offline qualification module has no runtime application types.
import { GEOMETRY_SHA256 } from "../../../scripts/ground-glass-a2/raster-visibility.mjs";

// @ts-expect-error Offline survey prediction is a JavaScript test helper.
import { predictCoverage } from "../../../scripts/ground-glass-a2/raster-coverage.mjs";

it("predicts quantized edge coverage and occlusion without consulting a GPU depth or ID", () => {
  const camera = new PerspectiveCamera(90, 655 / 524, 0.01, 18);
  const grid = Array.from({length: 5120}, (_, i) => {
    const pixelX = Math.floor((i % 80 + 0.5) * 655 / 80);
    const pixelY = Math.floor((63.5 - Math.floor(i / 80)) * 524 / 64);
    const direction = [(pixelX - 327) / 262, (pixelY - 261.5) / 262, -1];
    return ["", null, null, { pixelX, pixelY, rayOriginWorldM: [0,0,0], rayDirectionWorld: direction.map(x => x / Math.hypot(...direction)) }];
  });
  const observation = {
    grid, width:655, height:524, adapter:"SwiftShader", subpixelBits:4, nearM:0.01, farM:18,
    cameraWorld:camera.matrixWorld.toArray(), projection:camera.projectionMatrix.toArray(),
  };
  const triangle = (z: number, dx: number) => ({
    name:"control", kind:"hero", side:0, world:camera.matrixWorld.toArray(), indices:[0,1,2],
    positions:[[dx,3],[dx,-3],[3,0]].flatMap(([x,y]) => [(4+x-327)*z/262, (519+y-261.5)*z/262, -z]),
  });
  const far = triangle(10,-1), edge = triangle(5,0.007);
  expect(predictCoverage(observation, [far,edge])[0]).toMatchObject({ray:{id:1}, raster:{id:2}});
  expect(predictCoverage(observation, [edge,far])[0]).toMatchObject({ray:{id:2}, raster:{id:1}});
  expect(predictCoverage(observation, [triangle(5,0.04)])[0]).toMatchObject({ray:null, raster:null});
  expect(predictCoverage(observation, [edge,triangle(3,-1)])[0]).toMatchObject({ray:{id:2}, raster:{id:2}});
  expect(predictCoverage(observation, [{...edge, indices:[0,2,1]}])[0].raster).toBeNull();
  expect(predictCoverage(observation, [triangle(19,-1)])[0].raster.depthM).toBeGreaterThan(18);
});

it("authenticates the ordered mounted raster inventory from the independent seeded V1 factory", () => {
  const variationDescriptor = resolveSceneVariationDescriptor(scene, createSceneVariantIdentity(scene.id, 284719, 1));
  if (!variationDescriptor) throw Error("Missing seeded V1 scene");
  const registered = createArchitectureForegroundGroup({ presentation, variationDescriptor });
  try {
    registered.updateMatrixWorld(true);
    // Use the existing public survey categories, independently enumerate the
    // actual local vertex arrays, indices, mesh order and world transforms.
    const tap = readFileSync("scripts/ground-glass-a1/rtt-tap.txt", "utf8");
    const classify = tap.split("const kind = ")[1]?.split(";\n          for (let row")[0];
    const kind = runInNewContext("(" + classify + ")", { registered }) as (hit: { object: Object3D }) => string;
    const meshes: unknown[] = [];
    registered.traverseVisible(object => {
      if (!(object instanceof Mesh)) return;
      const { geometry, matrixWorld, material, name } = object;
      const position = geometry.getAttribute("position");
      meshes.push({
        name, kind: kind({ object }), side: material.side, world: matrixWorld.toArray(),
        positions: Array.from(position.array),
        indices: geometry.index ? Array.from(geometry.index.array) : Array.from({ length: position.count }, (_, i) => i),
      });
    });
    expect(createHash("sha256").update(JSON.stringify(meshes)).digest("hex")).toBe(GEOMETRY_SHA256);
  } finally {
    disposeArchitectureForegroundGroup(registered);
  }
});
