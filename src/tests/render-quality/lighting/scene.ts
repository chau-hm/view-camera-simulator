import * as THREE from "three";
import type { Region } from "./measurement";
import { resolveFixture } from "./fixtures";

export const rasterSize = [480, 360] as const;

export function constructFixture(fixture: ReturnType<typeof resolveFixture>) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#20242b");
  for (const shape of fixture.shapes) {
    const geometry = shape.sphere
      ? new THREE.SphereGeometry(shape.size[0], 40, 24)
      : new THREE.BoxGeometry(...shape.size);
    const color = shape.color ?? "#999999";
    const material = shape.diffuse
      ? new THREE.MeshLambertMaterial({ color })
      : new THREE.MeshStandardMaterial({ color, roughness: shape.roughness ?? 1, metalness: shape.metalness ?? 0 });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...shape.position);
    mesh.rotation.y = shape.rotationY ?? 0;
    mesh.castShadow = mesh.receiveShadow = fixture.light.shadows;
    scene.add(mesh);
  }
  const source = fixture.light;
  const light = source.type === "point"
    ? new THREE.PointLight(0xffffff, source.intensity, 0, 2)
    : new THREE.DirectionalLight(0xffffff, source.intensity);
  light.position.set(...source.position);
  light.castShadow = source.shadows;
  light.shadow.mapSize.set(1024, 1024);
  light.shadow.camera.near = 0.05;
  light.shadow.camera.far = 20;
  light.shadow.camera.updateProjectionMatrix();
  light.shadow.normalBias = 0.005;
  scene.add(light);

  const halfHeight = fixture.span / 2;
  const halfWidth = halfHeight * rasterSize[0] / rasterSize[1];
  const camera = new THREE.OrthographicCamera(-halfWidth, halfWidth, halfHeight, -halfHeight, 0.01, 30);
  camera.position.set(...fixture.camera);
  camera.lookAt(...fixture.target);
  camera.updateMatrixWorld();
  const regions: Region[] = fixture.patches.map(({ id, point, purpose }) => {
    const ndc = new THREE.Vector3(...point).project(camera);
    const x = (ndc.x + 1) / 2;
    const y = (1 - ndc.y) / 2;
    const radius = 0.004;
    return {
      id, subjectId: fixture.id, surface: "fixture-webgl", orientation: "camera-upright",
      coordinates: "normalized-top-left", bounds: [x - radius, y - radius, x + radius, y + radius],
      purpose, exclusions: "Requires fixed fixture orthographic camera, 4:3 aspect and opaque finite pixels.",
    };
  });
  return {
    scene, camera, light, regions,
    dispose() {
      for (const object of scene.children) {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose();
          object.material.dispose();
        }
      }
      light.dispose();
      scene.clear();
    },
  };
}
