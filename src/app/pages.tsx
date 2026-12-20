import { canEnterCompoundStage } from "../scenes/macroCompoundGuidedLesson";
import { MACRO_COMPOUND_MOVEMENTS_ID } from "../scenes/macroCompoundMovementsGeometry";
import { lazy, Suspense, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Link, Navigate, useParams, useSearchParams } from "react-router-dom";
import "../i18n";
import { AppShell } from "../components/layout/AppShell";
import { getTaskById } from "../core/tasks/taskRegistry";
import { getSceneById } from "../scenes/definitions";
import {
  INTERIOR_CORNER_GUIDED_TASK_IDS,
  isInteriorCornerGuidedStageEntryRecoverable,
} from "../scenes/interiorCornerGuidedLesson";
import { useAppStore } from "../state/appStore";
import { getGroupedPublicSceneEntries, getPublicSceneEntryById } from "./publicScenes";
import { SceneVariationRouteSync } from "./SceneVariationRouteSync";
import { isValidSimulatorRoute } from "./simulatorRouteValidation";
import type { SimulatorMode } from "../types/camera";
import {
  recordRendererLifecycleEvent,
  rendererLifecycleTraceEnabled,
} from "../render/testing/m7nRendererLifecycleTrace";

import { LandingHero } from "../components/marketing/LandingHero";
import { LandingFundamentalsSection } from "../components/marketing/LandingFundamentalsSection";
import { LandingVisualizationSection } from "../components/marketing/LandingVisualizationSection";
import { LandingWhyItMattersSection } from "../components/marketing/LandingWhyItMattersSection";
import { LandingFinalCtaSection } from "../components/marketing/LandingFinalCtaSection";
import { useLandingMotion } from "../components/marketing/useLandingMotion";
import { SceneCard } from "../components/marketing/SceneCard";
import { DesktopExperienceNotice } from "../components/marketing/DesktopExperienceNotice";
import { FaqSection } from "../components/marketing/FaqSection";

const SimulatorWorkspace = lazy(() => {
  const routeId = rendererLifecycleTraceEnabled && typeof window !== "undefined"
    ? window.location.pathname
    : null;
  const sceneId = routeId?.split("/")[3] ?? null;
  if (rendererLifecycleTraceEnabled) recordRendererLifecycleEvent({
    surface: "route",
    event: "workspace-module-load-started",
    routeId,
    sceneId,
  });
  return import("../components/layout/SimulatorWorkspace").then((module) => {
    if (rendererLifecycleTraceEnabled) recordRendererLifecycleEvent({
      surface: "route",
      event: "workspace-module-load-completed",
      routeId,
      sceneId,
    });
    return { default: module.SimulatorWorkspace };
  });
});

const WorkspaceSuspenseFallback = ({
  routeId,
  sceneId,
}: {
  routeId: string;
  sceneId: string;
}) => {
  useEffect(() => {
    recordRendererLifecycleEvent({
      surface: "simulator",
      event: "workspace-suspense-fallback-committed",
      routeId,
      sceneId,
      status: "visible",
    });
  }, [routeId, sceneId]);

  return <p>Loading simulator workspace…</p>;
};

export const HomePage = () => {
  useLandingMotion();

  return (
    <AppShell title="" siteShellClassName="site-shell--landing-home">
      <LandingHero />

      <div className="landing-concept-learning">
        <LandingFundamentalsSection />
        <LandingVisualizationSection />
      </div>

      <LandingWhyItMattersSection />
      <LandingFinalCtaSection />
    </AppShell>
  );
};

export const FaqPage = () => {
  const { t } = useTranslation();

  return (
    <AppShell title="" useSiteShell>
      <header className="faq-page-header">
        <h1>{t("home.faq.title")}</h1>
      </header>
      <FaqSection />
    </AppShell>
  );
};

export const ScenesPage = () => {
  const { t } = useTranslation();
  const groups = getGroupedPublicSceneEntries();

  return (
    <AppShell title={t("scenes.page.title")} useSiteShell siteShellClassName="site-shell--scenes">
      <p className="scenes-page-intro">{t("scenes.page.intro")}</p>

      <DesktopExperienceNotice />

      {groups.length === 0 ? (
        <div className="content-note">{t("scenes.page.noScenesAvailable")}</div>
      ) : (
        groups.map(({ group, entries }) => (
          <section
            key={group.id}
            className="scenes-group"
            aria-labelledby={`scenes-group-${group.id}`}
          >
            <header className="scenes-group-header">
              <h2 id={`scenes-group-${group.id}`} className="scenes-group-title">
                {t(group.titleKey)}
              </h2>
              <p className="scenes-group-description">{t(group.descriptionKey)}</p>
            </header>

            <div className="scenes-grid">
              {entries.map(({ meta }) => (
                <SceneCard
                  key={meta.id}
                  sceneId={meta.id}
                  title={t(meta.titleKey)}
                  description={t(meta.descriptionKey)}
                  topics={meta.topicKeys.map((topicKey) => t(topicKey))}
                  availability={meta.availability}
                  thumbnailAsset={meta.thumbnailAsset}
                  guidedTaskId={meta.guidedTaskId}
                  guidedLesson={Boolean(meta.guidedLesson)}
                  lesson={meta.lesson?.kind}
                  headingLevel={3}
                />
              ))}
            </div>
          </section>
        ))
      )}
    </AppShell>
  );
};



export const SimulatorRoutePage = () => {
  const { mode, sceneId, taskId } = useParams<{
    mode: string;
    sceneId: string;
    taskId?: string;
  }>();
  const [searchParams] = useSearchParams();
  const camera = useAppStore((state) => state.camera);
  const lastInitializedRouteKey = useAppStore(
    (state) => state.lastInitializedRouteKey,
  );
  const parsedMode: SimulatorMode | null =
    mode === "free" || mode === "guided" ? mode : null;
  const resolvedSceneId = sceneId ?? "architecture-rise";
  const scene = getSceneById(resolvedSceneId);
  const publicEntry = getPublicSceneEntryById(resolvedSceneId);
  const resolvedTask = taskId ? getTaskById(taskId) : undefined;
  const anatomyLessonEnabled = publicEntry?.lesson?.kind === "anatomy";
  const guidedLessonEnabled =
    searchParams.get("lesson") === "1" && Boolean(publicEntry?.guidedLesson);
  const routeIsValid = Boolean(
    scene &&
    publicEntry &&
    publicEntry.availability === "available" &&
    parsedMode &&
    isValidSimulatorRoute({
      mode: parsedMode,
      taskId,
      sceneId: resolvedSceneId,
      publicEntry,
      task: resolvedTask,
    }),
  );

  useEffect(() => {
    if (!rendererLifecycleTraceEnabled || !routeIsValid || !parsedMode) return;
    recordRendererLifecycleEvent({
      surface: "route",
      event: "simulator-route-component-committed",
      routeId: `/simulator/${parsedMode}/${resolvedSceneId}`,
      sceneId: resolvedSceneId,
      detail: { taskRequested: Boolean(taskId) },
    });
  }, [parsedMode, resolvedSceneId, routeIsValid, taskId]);

  if (
    !scene ||
    !publicEntry ||
    publicEntry.availability !== "available" ||
    !parsedMode ||
    !routeIsValid
  ) {
    return <Navigate to="/scenes" replace />;
  }

  if (resolvedSceneId === MACRO_COMPOUND_MOVEMENTS_ID && parsedMode === "guided" && taskId &&
      (!guidedLessonEnabled || !canEnterCompoundStage(camera, lastInitializedRouteKey, taskId))) {
    return <Navigate to={`/simulator/free/${resolvedSceneId}?lesson=1`} replace />;
  }

  if (
    guidedLessonEnabled &&
    parsedMode === "guided" &&
    resolvedSceneId === "interior-corner" &&
    taskId &&
    taskId !== INTERIOR_CORNER_GUIDED_TASK_IDS.compose &&
    !isInteriorCornerGuidedStageEntryRecoverable({
      taskId,
      camera,
      lastInitializedRouteKey,
    })
  ) {
    return <Navigate to="/simulator/free/interior-corner?lesson=1" replace />;
  }

  return (
    <AppShell title="" fullBleed>
      <SceneVariationRouteSync
        mode={parsedMode}
        scene={scene}
        guidedLessonEntry={guidedLessonEnabled}
      />
      <Suspense fallback={rendererLifecycleTraceEnabled
        ? <WorkspaceSuspenseFallback
            routeId={`/simulator/${parsedMode}/${resolvedSceneId}`}
            sceneId={resolvedSceneId}
          />
        : <p>Loading simulator workspace…</p>}>
        <SimulatorWorkspace
          mode={parsedMode}
          sceneId={resolvedSceneId}
          taskId={taskId ?? null}
          guidedLessonEnabled={guidedLessonEnabled}
          anatomyLessonEnabled={anatomyLessonEnabled}
          calibrationEnabled={parsedMode === "free" && resolvedSceneId === "understanding-camera-movements" && searchParams.get("cameraCalibration") === "1"}
          simulateAssetFailure={searchParams.get("assetError") === "1"}
        />
      </Suspense>
    </AppShell>
  );
};

export const ResultPage = () => (
  <AppShell title="Task result" useSiteShell>
    <p>This route is reserved for final task summaries and debrief text.</p>
    <Link to="/">Back to home</Link>
  </AppShell>
);

export const NotFoundPage = () => (
  <AppShell title="Not found" useSiteShell>
    <p>Route not found. Please return to the homepage.</p>
    <div className="page-actions">
      <Link to="/">Back to Home</Link>
      <Link to="/scenes">Browse Scenes</Link>
    </div>
  </AppShell>
);
