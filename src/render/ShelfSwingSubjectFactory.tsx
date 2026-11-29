import * as THREE from "three";
import type { ShelfSwingSubjectDefinition } from "../scenes/shelfSwingGeometry";
import type { ShelfSwingPresentation } from "../scenes/presentation/shelfSwing";
import {
  resolveShelfSwingPropVariationPlan,
  type ShelfSwingStationVariation,
} from "../scenes/shelfSwingPropVariation";
import type { SceneVariationDescriptor } from "../types/sceneVariation";
import { toWorld } from "./rttUtils";
import { createFocusFriendlyMaterial, disposeTeachingSubjectResources } from "./TeachingMaterials";
import { createBookstoreLibrary } from "./shelf-swing/BookstoreLibrary";
import { createBookstoreEditorialMaterial } from "./shelf-swing/BookstoreBooks";
import { createBookstoreRoom } from "./shelf-swing/BookstoreRoom";
import { easedBoard, makeDefaultShowroomProp, makeSeededShowroomProp } from "./shelfSwingShowroom";

const degreesToRadians = (degrees: number): number => (degrees * Math.PI) / 180;

const basicMaterial = (color: string) =>
  new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });

const addChartTiles = (chartGroup: THREE.Group, subject: ShelfSwingSubjectDefinition): void => {
  const chart = subject.focusChart;
  const dark = subject.materialHints.detail;
  const light = subject.materialHints.secondary;

  if (chart.pattern === "vertical-stripes") {
    const stripeWidth = chart.width / chart.columns;
    for (let column = 0; column < chart.columns; column += 1) {
      const stripe = new THREE.Mesh(
        new THREE.PlaneGeometry(toWorld(stripeWidth), toWorld(chart.height)),
        basicMaterial(column % 2 === 0 ? dark : light),
      );
      stripe.name = `${chart.semanticName}-stripe-${column + 1}`;
      stripe.position.x = toWorld(-chart.width / 2 + stripeWidth / 2 + column * stripeWidth);
      chartGroup.add(stripe);
    }
    return;
  }

  if (chart.pattern === "horizontal-lines") {
    const rowHeight = chart.height / chart.rows;
    for (let row = 0; row < chart.rows; row += 1) {
      const line = new THREE.Mesh(
        new THREE.PlaneGeometry(toWorld(chart.width), toWorld(rowHeight)),
        basicMaterial(row % 2 === 0 ? dark : light),
      );
      line.name = `${chart.semanticName}-line-${row + 1}`;
      line.position.y = toWorld(-chart.height / 2 + rowHeight / 2 + row * rowHeight);
      chartGroup.add(line);
    }
    return;
  }

  const cellWidth = chart.width / chart.columns;
  const cellHeight = chart.height / chart.rows;
  for (let column = 0; column < chart.columns; column += 1) {
    for (let row = 0; row < chart.rows; row += 1) {
      const cell = new THREE.Mesh(
        new THREE.PlaneGeometry(toWorld(cellWidth), toWorld(cellHeight)),
        basicMaterial((column + row) % 2 === 0 ? dark : light),
      );
      cell.name = `${chart.semanticName}-cell-${column + 1}-${row + 1}`;
      cell.position.set(
        toWorld(-chart.width / 2 + cellWidth / 2 + column * cellWidth),
        toWorld(-chart.height / 2 + cellHeight / 2 + row * cellHeight),
        0,
      );
      chartGroup.add(cell);
    }
  }
};

const addComparisonMotif = (
  chartGroup: THREE.Group,
  subject: ShelfSwingSubjectDefinition,
): void => {
  const motif = subject.focusChart.comparisonMotif;
  const motifGroup = new THREE.Group();
  motifGroup.name = `${subject.focusChart.semanticName}-comparison-motif`;
  motifGroup.position.set(
    toWorld(motif.chartLocalCenter.x),
    toWorld(motif.chartLocalCenter.y),
    toWorld(motif.chartLocalCenter.z),
  );
  motifGroup.userData = {
    focusTargetId: subject.id,
    comparisonMotif: {
      widthMm: motif.width,
      heightMm: motif.height,
      rows: motif.rows,
    },
  };

  const backing = new THREE.Mesh(
    new THREE.BoxGeometry(toWorld(motif.width), toWorld(motif.height), toWorld(motif.backingDepth)),
    basicMaterial(subject.materialHints.secondary),
  );
  backing.name = `${motifGroup.name}-backing`;
  backing.position.z = toWorld(motif.surfaceGap + motif.backingDepth / 2);
  motifGroup.add(backing);

  const barMaterial = basicMaterial(subject.materialHints.detail);
  motif.rows.forEach((row) => {
    const totalWidth = row.count * row.barWidth + (row.count - 1) * row.gap;
    for (let index = 0; index < row.count; index += 1) {
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(
          toWorld(row.barWidth),
          toWorld(row.barHeight),
          toWorld(motif.barDepth),
        ),
        barMaterial,
      );
      bar.name = `${motifGroup.name}-${row.id}-${index + 1}`;
      bar.position.set(
        toWorld(-totalWidth / 2 + row.barWidth / 2 + index * (row.barWidth + row.gap)),
        toWorld(row.yOffset),
        toWorld(motif.surfaceGap + motif.backingDepth + motif.barDepth / 2),
      );
      motifGroup.add(bar);
    }
  });

  chartGroup.add(motifGroup);
};

const addVariationProps = (
  station: THREE.Group,
  subject: ShelfSwingSubjectDefinition,
  variation: ShelfSwingStationVariation,
): void => {
  variation.props.forEach((prop) => {
    const displayObject = makeSeededShowroomProp(prop);
    displayObject.name = `${subject.semanticName}-variation-object-${prop.id}`;
    displayObject.position.set(
      toWorld(prop.positionMm.x),
      toWorld(prop.positionMm.y),
      toWorld(prop.positionMm.z),
    );
    displayObject.rotation.y = degreesToRadians(prop.rotationYDeg);
    displayObject.userData = {
      variationPropId: prop.id,
      family: prop.family,
      dimensionsMm: { ...prop.dimensionsMm },
    };
    station.add(displayObject);
  });
};

const createStation = (
  subject: ShelfSwingSubjectDefinition,
  presentation: ShelfSwingPresentation,
  variation: ShelfSwingStationVariation | undefined,
  chartMount: THREE.Material,
): THREE.Group => {
  const station = new THREE.Group();
  station.name = subject.semanticName;
  station.position.set(
    toWorld(subject.worldPosition.x),
    toWorld(subject.worldPosition.y),
    toWorld(subject.worldPosition.z),
  );
  station.rotation.y = degreesToRadians(subject.yawDeg);
  station.userData = {
    focusTargetId: subject.id,
    focusProbeWorldMm: { ...subject.focusDetailProbeWorld },
  };

  const { backingThickness, chartBackingGap, shelfThickness } =
    presentation.geometry.detailGeometry;
  const chart = subject.focusChart;
  const backing = new THREE.Mesh(
    easedBoard(chart.width, chart.height + 24, backingThickness, 1.5),
    chartMount,
  );
  backing.name = `${subject.semanticName}-chart-backing`;
  // The chart and semantic samples stay on the canonical subject plane. Only
  // the physical backing moves behind it to avoid coplanar WebGL rendering.
  backing.position.set(
    toWorld(chart.centerLocal.x),
    toWorld(chart.centerLocal.y),
    toWorld(chart.centerLocal.z + chartBackingGap + backingThickness / 2),
  );
  station.add(backing);

  if (variation) {
    addVariationProps(station, subject, variation);
  } else {
    subject.displayObjects.forEach((definition) => {
      const displayObject = makeDefaultShowroomProp(definition, shelfThickness);
      displayObject.name = `${subject.semanticName}-object-${definition.id}`;
      displayObject.position.set(
        toWorld(definition.localPosition.x),
        toWorld(definition.localPosition.y),
        toWorld(definition.localPosition.z),
      );
      station.add(displayObject);
    });
  }

  const chartGroup = new THREE.Group();
  chartGroup.name = chart.semanticName;
  chartGroup.position.set(
    toWorld(chart.centerLocal.x),
    toWorld(chart.centerLocal.y),
    toWorld(chart.centerLocal.z),
  );
  // PlaneGeometry faces +Z by default; turn the chart face toward the lens at
  // the world origin while retaining the canonical station orientation.
  chartGroup.rotation.y = Math.PI;
  chartGroup.userData = {
    focusTargetId: subject.id,
    focusChartPattern: chart.pattern,
    focusChartSurfaceWorldMm: { ...subject.focusDetailProbeWorld },
  };
  addChartTiles(chartGroup, subject);
  addComparisonMotif(chartGroup, subject);
  station.add(chartGroup);

  const focusProbe = new THREE.Object3D();
  focusProbe.name = subject.focusProbeSemanticName;
  focusProbe.position.set(
    toWorld(subject.focusProbeLocalPosition.x),
    toWorld(subject.focusProbeLocalPosition.y),
    toWorld(subject.focusProbeLocalPosition.z),
  );
  focusProbe.userData = {
    focusTargetId: subject.id,
    focusProbeWorldMm: { ...subject.focusDetailProbeWorld },
  };
  station.add(focusProbe);

  subject.focusSamples.forEach((sample) => {
    const sampleNode = new THREE.Object3D();
    sampleNode.name = `${subject.semanticName}-focus-sample-${sample.id}`;
    sampleNode.position.set(
      toWorld(sample.localPosition.x),
      toWorld(sample.localPosition.y),
      toWorld(sample.localPosition.z),
    );
    sampleNode.userData = {
      focusTargetId: subject.id,
      focusSampleId: sample.id,
      focusSampleWorldMm: { ...sample.worldPosition },
    };
    station.add(sampleNode);
  });

  return station;
};

export type ShelfSwingAssetRequest = Readonly<{
  presentation: ShelfSwingPresentation;
  variationDescriptor?: SceneVariationDescriptor;
}>;

/** Create a canonical subject or a descriptor-backed Free Practice prop variant. */
export function createShelfSwingGroup(
  request: ShelfSwingAssetRequest,
): THREE.Group {
  const { presentation } = request;
  const { geometry } = presentation;
  const variationPlan = resolveShelfSwingPropVariationPlan(request.variationDescriptor);
  const root = new THREE.Group();
  root.name = "shelf-swing-subject";

  const editorial = createBookstoreEditorialMaterial();
  root.add(
    createBookstoreRoom(presentation, editorial),
    createBookstoreLibrary(presentation, request.variationDescriptor, editorial),
  );
  const chartMount = createFocusFriendlyMaterial({
    pattern: "fine-grid",
    primaryColor: "#e6decf",
    secondaryColor: "#d6cbbb",
    repeat: [4, 4],
    roughness: 0.9,
  });
  geometry.subjects.forEach((subject) => {
    const variation = variationPlan?.stations.find((station) => station.stationId === subject.id);
    root.add(createStation(subject, presentation, variation, chartMount));
  });
  return root;
}

export function disposeShelfSwingGroup(group: THREE.Group): void {
  group.traverse((object) => {
    if (object instanceof THREE.InstancedMesh) object.dispose();
  });
  disposeTeachingSubjectResources(group);
}
