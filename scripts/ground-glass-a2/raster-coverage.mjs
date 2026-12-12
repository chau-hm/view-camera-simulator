import { Matrix4, Ray, Vector3, Vector4 } from "three";

const GRID_W = 80;
const GRID_H = 64;
const SUBPIXEL_BITS = 4;
const SUBPIXEL_SCALE = 1 << SUBPIXEL_BITS;
const CLIP_EPSILON = 1e-12;

const clipDistance = (v, plane) => {
  const { x, y, z, w } = v.clip;
  switch (plane) {
    case 0: return x + w;
    case 1: return w - x;
    case 2: return y + w;
    case 3: return w - y;
    case 4: return z + w;
    case 5: return w - z;
    case 6: return w - CLIP_EPSILON;
    case 7: return z - w;
    default: throw new Error("a2-raster-coverage-invalid-plane");
  }
};

function clipPolygon(input, planes) {
  let polygon = input;
  for (const plane of planes) {
    if (!polygon.length) break;
    const output = [];
    let a = polygon[polygon.length - 1], da = clipDistance(a, plane);
    for (const b of polygon) {
      const db = clipDistance(b, plane);
      if ((da >= 0) !== (db >= 0)) {
        const t = da / (da - db);
        output.push({ world: a.world.clone().lerp(b.world, t), clip: a.clip.clone().lerp(b.clip, t) });
      }
      if (db >= 0) output.push(b);
      a = b;
      da = db;
    }
    polygon = output;
  }
  return polygon;
}

function toScreen(v, width, height) {
  const iw = 1 / v.clip.w;
  return {
    x: (v.clip.x * iw + 1) * width / 2,
    y: (v.clip.y * iw + 1) * height / 2,
    depth01: (v.clip.z * iw + 1) / 2,
    world: v.world,
    w: v.clip.w,
  };
}

const edge = (a, b, x, y) => (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x);

function barycentric(a, b, c, x, y) {
  const area = edge(a, b, c.x, c.y);
  if (!Number.isFinite(area) || Math.abs(area) < 1e-15) return null;
  const wa = edge(b, c, x, y) / area;
  const wb = edge(c, a, x, y) / area;
  return [wa, wb, 1 - wa - wb];
}

const lowerBound = (values, x) => {
  let lo = 0, hi = values.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (values[mid] < x) lo = mid + 1;
    else hi = mid;
  }
  return lo;
};
const upperBound = (values, x) => {
  let lo = 0, hi = values.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (values[mid] <= x) lo = mid + 1;
    else hi = mid;
  }
  return lo;
};
function sampleBounds(xs, ys, minX, maxX, minY, maxY) {
  const x0 = lowerBound(xs, minX), x1 = upperBound(xs, maxX) - 1;
  const y0 = lowerBound(ys, minY), y1 = upperBound(ys, maxY) - 1;
  return x0 <= x1 && y0 <= y1 ? { x0, x1, y0, y1 } : null;
}

function rayHit(ray, vertices, side, target) {
  if (side === 0) return ray.intersectTriangle(vertices[0], vertices[1], vertices[2], true, target);
  if (side === 1) return ray.intersectTriangle(vertices[2], vertices[1], vertices[0], true, target);
  return ray.intersectTriangle(vertices[0], vertices[1], vertices[2], false, target);
}

// Only the two bounded tilted states are supported. Both use conventional
// perspective (clip.w = forward metres). Interpolate z/w linearly in window
// space, and 1/w for the corresponding physical forward distance.
function rasterHit(screen, fixed, sample, id, meshIndex, faceIndex) {
  const weights = barycentric(...fixed, sample.xFixed, sample.yFixed);
  if (!weights) throw Error("degenerate-covered-triangle");
  const vertexDepthsM = screen.map(v => v.w);
  const depth01 = weights.reduce((sum, weight, i) => sum + weight * screen[i].depth01, 0);
  const depthM = 1 / weights.reduce((sum, weight, i) => sum + weight / vertexDepthsM[i], 0);
  if (!Number.isFinite(depth01) || !(depthM > 0)) throw Error("invalid-raster-depth");
  return { id, meshIndex, faceIndex, depth01, depthM, vertexDepthsM, weights,
    withinClip: depth01 >= 0 && depth01 < 1 };
}

/**
 * Return geometric ray hits and independently predicted raster candidates for
 * each top-down cell of the fixed A2 80x64 visibility survey.
 */
export function predictCoverage(observation, meshes) {
  if (!observation || !String(observation.adapter ?? "").toLowerCase().includes("swiftshader") ||
      observation.subpixelBits !== SUBPIXEL_BITS) throw new Error("a2-raster-coverage-unqualified-backend");
  if (observation.width !== 655 || observation.height !== 524 ||
      !Array.isArray(observation.grid) || observation.grid.length !== GRID_W * GRID_H ||
      !Array.isArray(meshes) || !meshes.length) throw new Error("a2-raster-coverage-incomplete-profile");
  if (!Array.isArray(observation.projection) || observation.projection.length !== 16 ||
      !Array.isArray(observation.cameraWorld) || observation.cameraWorld.length !== 16 ||
      !observation.projection.every(Number.isFinite) || !observation.cameraWorld.every(Number.isFinite) ||
      !(observation.nearM > 0 && observation.farM > observation.nearM)) throw new Error("a2-raster-coverage-invalid-camera");

  const view = new Matrix4().fromArray(observation.cameraWorld).invert();
  const projectionView = new Matrix4().fromArray(observation.projection).multiply(view);
  const xs = Array.from({ length: GRID_W }, (_, col) => observation.grid[col]?.[3]?.pixelX + 0.5);
  const yRows = Array.from({ length: GRID_H }, (_, row) => observation.grid[row * GRID_W]?.[3]?.pixelY + 0.5);
  if (!xs.every((x) => Number.isFinite(x) && x >= 0.5 && x < observation.width) ||
      !yRows.every((y) => Number.isFinite(y) && y >= 0.5 && y < observation.height) ||
      xs.some((x, i) => i > 0 && x <= xs[i - 1]) ||
      yRows.some((y, i) => i > 0 && y >= yRows[i - 1])) throw new Error("a2-raster-coverage-invalid-grid");
  const ys = yRows.slice().reverse();
  const samples = new Array(GRID_W * GRID_H);
  const rays = new Array(GRID_W * GRID_H).fill(null);
  const inRange = new Array(GRID_W * GRID_H);
  const nearestOutside = new Array(GRID_W * GRID_H).fill(null);
  for (let row = 0; row < GRID_H; row += 1) for (let col = 0; col < GRID_W; col += 1) {
    const index = row * GRID_W + col, w = observation.grid[index]?.[3];
    if (!w || w.pixelX + 0.5 !== xs[col] || w.pixelY + 0.5 !== yRows[row] ||
        !Array.isArray(w.rayOriginWorldM) || !Array.isArray(w.rayDirectionWorld) ||
        w.rayOriginWorldM.length !== 3 || w.rayDirectionWorld.length !== 3 ||
        !w.rayOriginWorldM.every(Number.isFinite) || !w.rayDirectionWorld.every(Number.isFinite)) {
      throw new Error("a2-raster-coverage-grid-witness-mismatch");
    }
    samples[index] = {
      x: xs[col], y: yRows[row], xFixed: Math.round(xs[col] * SUBPIXEL_SCALE),
      yFixed: Math.round(yRows[row] * SUBPIXEL_SCALE),
      origin: new Vector3(...w.rayOriginWorldM), direction: new Vector3(...w.rayDirectionWorld),
    };
  }

  let idOffset = 0;
  const point = new Vector3(), hitPoint = new Vector3(), clip = new Vector4(), ray = new Ray();
  for (let meshIndex = 0; meshIndex < meshes.length; meshIndex += 1) {
    const mesh = meshes[meshIndex];
    if (typeof mesh.name !== "string" || typeof mesh.kind !== "string" ||
        ![0, 1, 2].includes(mesh.side) || !Array.isArray(mesh.world) ||
        !Array.isArray(mesh.positions) || !Array.isArray(mesh.indices) ||
        mesh.world.length !== 16 || mesh.positions.length % 3 || mesh.indices.length % 3 ||
        !mesh.world.every(Number.isFinite) || !mesh.positions.every(Number.isFinite) ||
        !mesh.indices.every((i) => Number.isInteger(i) && i >= 0 && i < mesh.positions.length / 3)) {
      throw new Error("a2-raster-coverage-unsupported-mesh");
    }
    const worldMatrix = new Matrix4().fromArray(mesh.world);
    const vertices = new Array(mesh.positions.length / 3);
    const clips = new Array(vertices.length);
    for (let i = 0; i < vertices.length; i += 1) {
      point.fromArray(mesh.positions, i * 3).applyMatrix4(worldMatrix);
      vertices[i] = point.clone();
      clips[i] = new Vector4(point.x, point.y, point.z, 1).applyMatrix4(projectionView);
    }

    for (let faceIndex = 0; faceIndex < mesh.indices.length / 3; faceIndex += 1) {
      const vi = [mesh.indices[faceIndex * 3], mesh.indices[faceIndex * 3 + 1], mesh.indices[faceIndex * 3 + 2]];
      const corners = vi.map(i => vertices[i]);
      const triangle = vi.map((i) => ({ world: vertices[i], clip: clips[i] }));
      const id = idOffset + faceIndex + 1;

      // Bound analytic tests by the projected triangle before far clipping.
      if (!triangle.every((v) => v.clip.w <= 0)) {
        const boundPolygon = triangle.every((v) => v.clip.w > CLIP_EPSILON)
          ? triangle : clipPolygon(triangle, [0, 1, 2, 3, 6]);
        const projected = boundPolygon.map((v) => toScreen(v, observation.width, observation.height));
        if (projected.length) {
          const bounds = sampleBounds(xs, ys,
            Math.max(0, Math.min(...projected.map((v) => v.x))),
            Math.min(observation.width, Math.max(...projected.map((v) => v.x))),
            Math.max(0, Math.min(...projected.map((v) => v.y))),
            Math.min(observation.height, Math.max(...projected.map((v) => v.y))));
          if (bounds) {
            const testRay = (row, col) => {
              const index = row * GRID_W + col, sample = samples[index];
              ray.origin.copy(sample.origin);
              ray.direction.copy(sample.direction);
              const found = rayHit(ray, corners, mesh.side, hitPoint);
              if (!found) return;
              const distance = hitPoint.clone().sub(ray.origin).dot(ray.direction) / ray.direction.lengthSq();
              if (!(distance > 1e-9)) return;
              const hit = hitPoint.clone();
              const cameraPoint = hit.clone().applyMatrix4(view);
              clip.set(hit.x, hit.y, hit.z, 1).applyMatrix4(projectionView);
              const candidate = {
                id, meshIndex, faceIndex, name: mesh.name, kind: mesh.kind,
                distanceM: distance, depthM: -cameraPoint.z, depth01: (clip.z / clip.w + 1) / 2,
                triangleWorldM: corners.map(v => v.toArray()), hitWorldM: hit.toArray(),
              };
              const prior = rays[index];
              if (!prior || candidate.distanceM < prior.distanceM) rays[index] = candidate;
            };
            for (let yi = bounds.y0; yi <= bounds.y1; yi += 1) {
              const row = GRID_H - 1 - yi;
              for (let col = bounds.x0; col <= bounds.x1; col += 1) testRay(row, col);
            }
          }
        }
      }

      // Clip crossing faces before snapping. Keep the excluded half solely
      // to distinguish empty rays from surfaces behind the far plane.
      const lateral = clipPolygon(triangle, [0, 1, 2, 3, 4]);
      if (!lateral.length) continue;
      const polygons = lateral.some(v => v.clip.z > v.clip.w) && lateral.some(v => v.clip.z < v.clip.w)
        ? [clipPolygon(lateral,[5]), clipPolygon(lateral,[7])] : [lateral];
      for (const polygon of polygons) for (let fan = 1; fan < polygon.length - 1; fan += 1) {
        let screen = [polygon[0], polygon[fan], polygon[fan + 1]].map((v) => toScreen(v, observation.width, observation.height));
        const signedArea = edge(screen[0], screen[1], screen[2].x, screen[2].y);
        if (!Number.isFinite(signedArea) || Math.abs(signedArea) < 1e-18 ||
            (mesh.side === 0 && signedArea < 0) || (mesh.side === 1 && signedArea > 0)) continue;
        let fixed = screen.map((v) => ({ x: Math.round(v.x * SUBPIXEL_SCALE), y: Math.round(v.y * SUBPIXEL_SCALE) }));
        let area = edge(fixed[0], fixed[1], fixed[2].x, fixed[2].y);
        if (!area) continue;
        if (area < 0) {
          screen = [screen[0], screen[2], screen[1]];
          fixed = [fixed[0], fixed[2], fixed[1]];
        }
        const bounds = sampleBounds(xs, ys,
          Math.min(...fixed.map((v) => v.x)) / SUBPIXEL_SCALE,
          Math.max(...fixed.map((v) => v.x)) / SUBPIXEL_SCALE,
          Math.min(...fixed.map((v) => v.y)) / SUBPIXEL_SCALE,
          Math.max(...fixed.map((v) => v.y)) / SUBPIXEL_SCALE);
        if (!bounds) continue;
        const edges = [[0, 1], [1, 2], [2, 0]];
        for (let yi = bounds.y0; yi <= bounds.y1; yi += 1) {
          const row = GRID_H - 1 - yi;
          for (let col = bounds.x0; col <= bounds.x1; col += 1) {
            const index = row * GRID_W + col, sample = samples[index];
            let covered = true;
            for (const [a, b] of edges) {
              const e = edge(fixed[a], fixed[b], sample.xFixed, sample.yFixed);
              const inclusive = fixed[b].y - fixed[a].y < 0 ||
                (fixed[b].y === fixed[a].y && fixed[b].x - fixed[a].x > 0);
              if (e < 0 || (e === 0 && !inclusive)) { covered = false; break; }
            }
            if (!covered) continue;
            const value = rasterHit(screen, fixed, sample, id, meshIndex, faceIndex);
            if (value.withinClip) {
              const candidates = inRange[index] ?? (inRange[index] = new Map());
              const previous = candidates.get(id);
              if (!previous || value.depth01 < previous.depth01) candidates.set(id, value);
            } else if (value.depth01 >= 1 &&
                (!nearestOutside[index] || value.depth01 < nearestOutside[index].depth01)) {
              nearestOutside[index] = value;
            }
          }
        }
      }
    }
    idOffset += mesh.indices.length / 3;
  }

  return samples.map((_, index) => {
    const candidates = inRange[index] ? [...inRange[index].values()] : [];
    candidates.sort((a, b) => a.depth01 - b.depth01);
    const raster = candidates[0] ?? nearestOutside[index];
    return {
      ray: rays[index],
      raster,
      contenders: raster?.withinClip ? candidates.filter((candidate) => candidate.id !== raster.id) : [],
    };
  });
}
