import { useLayoutEffect, useMemo, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import type * as THREE from "three";
import {
  ARCHITECTURE_RISE_ASSET_KEY,
  ARCHITECTURE_FOREGROUND_ASSET_KEY,
  INTERIOR_CORNER_ASSET_KEY,
  STILL_LIFE_STUDIO_ASSET_KEY,
  OBLIQUE_TABLETOP_ASSET_KEY,
  OBLIQUE_ARCHITECTURE_ASSET_KEY,
  SHELF_SWING_ASSET_KEY,
  TABLE_TILT_ASSET_KEY,
  FOCUS_FUNDAMENTALS_ASSET_KEY,
  VIEW_CAMERA_ANATOMY_ASSET_KEY,
  MIRROR_SHIFT_ASSET_KEY,
  MACRO_BELLOWS_EXTENSION_ASSET_KEY,
  MACRO_DEPTH_OF_FIELD_ASSET_KEY,
  MACRO_OBLIQUE_PLANE_ASSET_KEY,
  MACRO_COMPOUND_MOVEMENTS_ASSET_KEY,
  FRINGE_CLUB_RUNTIME_ASSET_KEY,
  createRegisteredSceneAsset,
  disposeRegisteredSceneAsset,
} from "./assets/sceneAssetRegistry";
import type {
  SceneAssetKey,
  SceneAssetRequestMap,
} from "./assets/sceneAssetRegistry";
import { useRefreshTeachingShadowParticipation } from "./TeachingLighting";
import { ARCHITECTURE_RISE_PRESENTATION } from "../scenes/presentation/architectureRise";
import { OBLIQUE_ARCHITECTURE_PRESENTATION } from "../scenes/presentation/obliqueArchitecture";
import { TABLE_TILT_PRESENTATION } from "../scenes/presentation/tableTilt";
import { SHELF_SWING_PRESENTATION } from "../scenes/presentation/shelfSwing";
import { ARCHITECTURE_FOREGROUND_PRESENTATION } from "../scenes/presentation/architectureForeground";
import { INTERIOR_CORNER_PRESENTATION } from "../scenes/presentation/interiorCorner";
import { STILL_LIFE_STUDIO_PRESENTATION } from "../scenes/presentation/stillLifeStudio";
import type { SceneVariationDescriptor } from "../types/sceneVariation";
import { OBLIQUE_TABLETOP_PRESENTATION } from "../scenes/presentation/obliqueTabletop";
import { FOCUS_FUNDAMENTALS_PRESENTATION } from "../scenes/presentation/focusFundamentals";
import { VIEW_CAMERA_ANATOMY_PRESENTATION } from "../scenes/presentation/viewCameraAnatomy";
import { MIRROR_SHIFT_PRESENTATION } from "../scenes/presentation/mirrorShift";
import { MACRO_BELLOWS_EXTENSION_PRESENTATION } from "../scenes/presentation/macroBellowsExtension";
import { MACRO_DEPTH_OF_FIELD_PRESENTATION } from "../scenes/presentation/macroDepthOfField";
import { MACRO_OBLIQUE_PLANE_PRESENTATION } from "../scenes/presentation/macroObliquePlane";
import { MACRO_COMPOUND_MOVEMENTS_PRESENTATION } from "../scenes/presentation/macroCompoundMovements";
import { useAppStore } from "../state/appStore";
import {
  getMacroWatchCageAngle,
  shouldFreezeMacroWatchCageForCapture,
} from "./macroWatchCageClock";
import {
  readMacroSpecimenCageAngle,
  updateMacroSpecimenCageAngle,
} from "./MacroSpecimenSubjectFactory";

type RegisteredAssetProps<K extends SceneAssetKey> = {
  assetKey: K;
  request: SceneAssetRequestMap[K];
};

const RegisteredSceneAsset = <K extends SceneAssetKey,>({
  assetKey,
  request,
}: RegisteredAssetProps<K>) => {
  const [group, setGroup] = useState<THREE.Group | null>(null);
  const refreshShadowParticipation = useRefreshTeachingShadowParticipation();

  useLayoutEffect(() => {
    const nextGroup = createRegisteredSceneAsset(assetKey, request);
    setGroup(nextGroup);
    return () => disposeRegisteredSceneAsset(assetKey, nextGroup);
  }, [assetKey, request]);

  useLayoutEffect(() => {
    if (group) refreshShadowParticipation();
  }, [group, refreshShadowParticipation]);

  return group ? (
    <>
      <primitive object={group} dispose={null} />
      {import.meta.env.DEV && assetKey === VIEW_CAMERA_ANATOMY_ASSET_KEY
        ? <AnatomyVisibilityVerificationHook group={group} />
        : null}
      {import.meta.env.DEV && assetKey === ARCHITECTURE_RISE_ASSET_KEY
        ? <ArchitectureRiseVisibilityVerificationHook group={group} />
        : null}
    </>
  ) : null;
};

/** Test-only control for the actual registered Architecture Rise asset root. */
const ArchitectureRiseVisibilityVerificationHook = ({ group }: { group: THREE.Group }) => {
  useLayoutEffect(() => {
    if (group.name !== "architecture-rise-subject") return;
    if (typeof document === "undefined") return;
    const container = document.querySelector<HTMLElement>(
      '[data-testid="scene-canvas"][data-observer-verification-scene="architecture-rise"]',
    );
    if (!container) return;

    const originalVisibility = group.visible;
    const setVisibility = (event: Event) => {
      const visible = (event as CustomEvent<unknown>).detail;
      if (typeof visible !== "boolean") return;
      group.visible = visible;
      container.setAttribute(
        "data-observer-test-architecture-rise-subject-visible",
        String(visible),
      );
    };

    container.addEventListener(
      "vcs:observer-verification:architecture-rise-subject",
      setVisibility,
    );
    container.setAttribute("data-observer-test-architecture-rise-visibility-hook", "ready");
    container.setAttribute(
      "data-observer-test-architecture-rise-subject-visible",
      String(originalVisibility),
    );

    return () => {
      group.visible = originalVisibility;
      container.removeEventListener(
        "vcs:observer-verification:architecture-rise-subject",
        setVisibility,
      );
      container.removeAttribute("data-observer-test-architecture-rise-visibility-hook");
      container.removeAttribute("data-observer-test-architecture-rise-subject-visible");
    };
  }, [group]);

  return null;
};

/** Development-only subject visibility seam used by the PR #248 framebuffer negative control. */
const AnatomyVisibilityVerificationHook = ({ group }: { group: THREE.Group }) => {
  const { gl } = useThree();

  useLayoutEffect(() => {
    if (group.name !== "view-camera-anatomy-subject") return;

    const container = gl.domElement.closest<HTMLElement>(
      '[data-testid="scene-canvas"]',
    );
    const originalVisibility = group.visible;
    const setVisibility = (event: Event) => {
      const visible = (event as CustomEvent<unknown>).detail;
      if (typeof visible === "boolean") {
        group.visible = visible;
        container?.setAttribute(
          "data-observer-test-anatomy-subject-visible",
          String(group.visible),
        );
      }
    };

    container?.addEventListener(
      "vcs:observer-verification:anatomy-visibility",
      setVisibility,
    );
    container?.setAttribute("data-observer-test-anatomy-visibility-hook", "ready");
    container?.setAttribute(
      "data-observer-test-anatomy-subject-visible",
      String(originalVisibility),
    );

    return () => {
      group.visible = originalVisibility;
      container?.removeEventListener(
        "vcs:observer-verification:anatomy-visibility",
        setVisibility,
      );
      container?.removeAttribute("data-observer-test-anatomy-visibility-hook");
      container?.removeAttribute("data-observer-test-anatomy-subject-visible");
    };
  }, [gl.domElement, group]);

  return null;
};

const architectureRiseRequest = Object.freeze({
  presentation: ARCHITECTURE_RISE_PRESENTATION,
});
const obliqueArchitectureRequest = Object.freeze({
  presentation: OBLIQUE_ARCHITECTURE_PRESENTATION,
});
const tableTiltRequest = Object.freeze({ presentation: TABLE_TILT_PRESENTATION });
const shelfSwingRequest = Object.freeze({ presentation: SHELF_SWING_PRESENTATION });
const architectureForegroundRequest = Object.freeze({
  presentation: ARCHITECTURE_FOREGROUND_PRESENTATION,
});
const interiorCornerRequest = Object.freeze({
  presentation: INTERIOR_CORNER_PRESENTATION,
});
const stillLifeStudioRequest = Object.freeze({
  presentation: STILL_LIFE_STUDIO_PRESENTATION,
});
const obliqueTabletopRequest = Object.freeze({
  presentation: OBLIQUE_TABLETOP_PRESENTATION,
});
const focusFundamentalsRequest = Object.freeze({
  presentation: FOCUS_FUNDAMENTALS_PRESENTATION,
});
const viewCameraAnatomyRequest = Object.freeze({
  presentation: VIEW_CAMERA_ANATOMY_PRESENTATION,
});
const macroBellowsExtensionRequest: SceneAssetRequestMap[
  typeof MACRO_BELLOWS_EXTENSION_ASSET_KEY
] = Object.freeze({ presentation: MACRO_BELLOWS_EXTENSION_PRESENTATION });
const macroDepthOfFieldRequest: SceneAssetRequestMap[
  typeof MACRO_DEPTH_OF_FIELD_ASSET_KEY
] = Object.freeze({ presentation: MACRO_DEPTH_OF_FIELD_PRESENTATION });
const macroObliquePlaneRequest: SceneAssetRequestMap[
  typeof MACRO_OBLIQUE_PLANE_ASSET_KEY
] = Object.freeze({ presentation: MACRO_OBLIQUE_PLANE_PRESENTATION });
const macroCompoundMovementsRequest: SceneAssetRequestMap[
  typeof MACRO_COMPOUND_MOVEMENTS_ASSET_KEY
] = Object.freeze({ presentation: MACRO_COMPOUND_MOVEMENTS_PRESENTATION });
const mirrorShiftViewportRequest: SceneAssetRequestMap[
  typeof MIRROR_SHIFT_ASSET_KEY
] = Object.freeze({
  presentation: MIRROR_SHIFT_PRESENTATION,
});

/** Interactive scene consumers share the exact registered factories used by RTT. */
export const ArchitectureRiseSubject = ({
  variationDescriptor,
}: {
  variationDescriptor?: SceneVariationDescriptor;
}) => {
  const request = useMemo(
    () => ({ ...architectureRiseRequest, variationDescriptor }),
    [variationDescriptor],
  );
  return (
    <RegisteredSceneAsset
      assetKey={ARCHITECTURE_RISE_ASSET_KEY}
      request={request}
    />
  );
};

export const ObliqueArchitectureSubject = () => (
  <RegisteredSceneAsset
    assetKey={OBLIQUE_ARCHITECTURE_ASSET_KEY}
    request={obliqueArchitectureRequest}
  />
);

export const TableTiltSubject = ({
  variationDescriptor,
}: {
  variationDescriptor?: SceneVariationDescriptor;
}) => {
  const request = useMemo(
    () => ({ ...tableTiltRequest, variationDescriptor }),
    [variationDescriptor],
  );
  return <RegisteredSceneAsset assetKey={TABLE_TILT_ASSET_KEY} request={request} />;
};

export const ShelfSwingSubject = ({
  variationDescriptor,
}: {
  variationDescriptor?: SceneVariationDescriptor;
}) => {
  const request = useMemo(
    () => ({ ...shelfSwingRequest, variationDescriptor }),
    [variationDescriptor],
  );
  return (
    <RegisteredSceneAsset assetKey={SHELF_SWING_ASSET_KEY} request={request} />
  );
};

export const ArchitectureForegroundSubject = ({
  variationDescriptor,
}: {
  variationDescriptor?: SceneVariationDescriptor;
}) => {
  const request = useMemo(
    () => ({ ...architectureForegroundRequest, variationDescriptor }),
    [variationDescriptor],
  );
  return (
    <RegisteredSceneAsset
      assetKey={ARCHITECTURE_FOREGROUND_ASSET_KEY}
      request={request}
    />
  );
};

export const InteriorCornerSubject = ({
  variationDescriptor,
}: {
  variationDescriptor?: SceneVariationDescriptor;
}) => {
  const request = useMemo(
    () => ({ ...interiorCornerRequest, variationDescriptor }),
    [variationDescriptor],
  );
  return (
    <RegisteredSceneAsset
      assetKey={INTERIOR_CORNER_ASSET_KEY}
      request={request}
    />
  );
};

export const ObliqueTabletopSubject = ({
  variationDescriptor,
}: {
  variationDescriptor?: SceneVariationDescriptor;
}) => {
  const request = useMemo(
    () => ({ ...obliqueTabletopRequest, variationDescriptor }),
    [variationDescriptor],
  );
  return (
    <RegisteredSceneAsset
      assetKey={OBLIQUE_TABLETOP_ASSET_KEY}
      request={request}
    />
  );
};

export const StillLifeStudioSubject = ({
  variationDescriptor,
}: {
  variationDescriptor?: SceneVariationDescriptor;
}) => {
  const request = useMemo(
    () => ({ ...stillLifeStudioRequest, variationDescriptor }),
    [variationDescriptor],
  );
  return (
    <RegisteredSceneAsset assetKey={STILL_LIFE_STUDIO_ASSET_KEY} request={request} />
  );
};

export const FocusFundamentalsSubject = () => (
  <RegisteredSceneAsset
    assetKey={FOCUS_FUNDAMENTALS_ASSET_KEY}
    request={focusFundamentalsRequest}
  />
);

export const ViewCameraAnatomySubject = () => (
  <RegisteredSceneAsset
    assetKey={VIEW_CAMERA_ANATOMY_ASSET_KEY}
    request={viewCameraAnatomyRequest}
  />
);

const MacroWatchCageAnimator = () => {
  const scene = useThree((state) => state.scene);
  const canvas = useThree((state) => state.gl.domElement);
  const sceneResetGeneration = useAppStore((state) => state.sceneResetGeneration);

  useFrame(() => {
    const root = scene.getObjectByName("macro-bellows-extension-watch-head");
    if (!root) return;
    const freezeAtCanonicalPhase = shouldFreezeMacroWatchCageForCapture(
      typeof window === "undefined" ? "" : window.location.search,
      import.meta.env.DEV,
    );
    updateMacroSpecimenCageAngle(
      root,
      getMacroWatchCageAngle(sceneResetGeneration, undefined, freezeAtCanonicalPhase),
    );
    if (import.meta.env.DEV) {
      const actualAngle = readMacroSpecimenCageAngle(root);
      const crystalVisible = root.getObjectByName("front-sapphire")?.visible;
      if (actualAngle !== null) {
        canvas.setAttribute("data-macro-watch-cage-angle", String(actualAngle));
      }
      if (crystalVisible !== undefined) {
        canvas.setAttribute("data-macro-watch-crystal-visible", String(crystalVisible));
      }
    }
  });

  useLayoutEffect(() => () => {
    canvas.removeAttribute("data-macro-watch-cage-angle");
    canvas.removeAttribute("data-macro-watch-crystal-visible");
  }, [canvas]);

  return null;
};

export const MacroSpecimenSubject = () => (
  <>
    <RegisteredSceneAsset
      assetKey={MACRO_BELLOWS_EXTENSION_ASSET_KEY}
      request={macroBellowsExtensionRequest}
    />
    <MacroWatchCageAnimator />
  </>
);

export const MacroDepthOfFieldSubject = () => (
  <RegisteredSceneAsset
    assetKey={MACRO_DEPTH_OF_FIELD_ASSET_KEY}
    request={macroDepthOfFieldRequest}
  />
);

export const MacroObliquePlaneSubject = () => (
  <RegisteredSceneAsset
    assetKey={MACRO_OBLIQUE_PLANE_ASSET_KEY}
    request={macroObliquePlaneRequest}
  />
);

export const MacroCompoundMovementsSubject = () => (
  <RegisteredSceneAsset
    assetKey={MACRO_COMPOUND_MOVEMENTS_ASSET_KEY}
    request={macroCompoundMovementsRequest}
  />
);

export const MirrorShiftSubject = () => (
  <RegisteredSceneAsset
    assetKey={MIRROR_SHIFT_ASSET_KEY}
    request={mirrorShiftViewportRequest}
  />
);

/** Development fixture consumer; deliberately absent from sceneSubjectRegistry. */
export const FringeClubRuntimeSubject = ({
  request,
}: {
  request: SceneAssetRequestMap[typeof FRINGE_CLUB_RUNTIME_ASSET_KEY];
}) => (
  <RegisteredSceneAsset
    assetKey={FRINGE_CLUB_RUNTIME_ASSET_KEY}
    request={request}
  />
);
