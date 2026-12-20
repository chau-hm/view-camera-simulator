import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { ScenesPage, SimulatorRoutePage } from "../../app/pages";
import { getAvailablePublicSceneEntries } from "../../app/publicScenes";

vi.mock("../../components/layout/SimulatorWorkspace", () => ({
  SimulatorWorkspace: ({
    mode,
    sceneId,
    taskId,
    guidedLessonEnabled,
    anatomyLessonEnabled,
    calibrationEnabled,
    }: {
      mode: string;
      sceneId: string;
      taskId: string | null;
      guidedLessonEnabled?: boolean;
      anatomyLessonEnabled?: boolean;
      calibrationEnabled?: boolean;
    }) => (
      <div data-testid="simulator-workspace">
      {mode}:{sceneId}:{taskId ?? "none"}:lesson={String(Boolean(guidedLessonEnabled))}:calibration={String(Boolean(calibrationEnabled))}:anatomy={String(Boolean(anatomyLessonEnabled))}
      </div>
  ),
}));

afterEach(cleanup);

const LocationProbe = () => {
  const location = useLocation();
  return <div data-testid="route-location">{location.pathname}{location.search}</div>;
};

const renderRoute = (initialEntry: string) =>
  render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <LocationProbe />
      <Routes>
        <Route path="/scenes" element={<ScenesPage />} />
        <Route path="/simulator/:mode/:sceneId" element={<SimulatorRoutePage />} />
        <Route path="/simulator/:mode/:sceneId/:taskId" element={<SimulatorRoutePage />} />
      </Routes>
    </MemoryRouter>,
  );

describe("simulator route availability", () => {
  it("ignores seed activation for a scene without the variation capability", async () => {
    renderRoute("/simulator/free/oblique-architecture?keep=one&seed=123&other=two");
    expect(await screen.findByTestId("simulator-workspace")).toHaveTextContent(
      "free:oblique-architecture:none:lesson=false",
    );
    await waitFor(() => {
      expect(screen.getByTestId("route-location")).toHaveTextContent(
        "/simulator/free/oblique-architecture?keep=one&other=two",
      );
    });
    expect(screen.getByTestId("route-location")).not.toHaveTextContent("seed=");
  });

  it.each([
    "macro-compound-rear-tilt-01?lesson=1",
    "macro-compound-front-swing-01?lesson=1",
    "macro-compound-refine-01",
    "macro-compound-aperture-01?lesson=1",
  ])("recovers a fresh compound link at Observe for %s", async task => {
    renderRoute(`/simulator/guided/macro-compound-movements/${task}`);
    await waitFor(() => expect(screen.getByTestId("route-location")).toHaveTextContent(
      "/simulator/free/macro-compound-movements?lesson=1",
    ));
    expect(screen.getByTestId("simulator-workspace")).toHaveTextContent("free:macro-compound-movements:none:lesson=true");
  });

  it.each([
    ["macro-bellows-extension", "free:macro-bellows-extension:none:lesson=false"],
    ["macro-depth-of-field", "free:macro-depth-of-field:none:lesson=false"],
    ["macro-oblique-plane", "free:macro-oblique-plane:none:lesson=false"],
    ["macro-compound-movements", "free:macro-compound-movements:none:lesson=false"],
  ])("opens the Macro free route without lesson or task metadata: %s", async (sceneId, expectedWorkspace) => {
    renderRoute(`/simulator/free/${sceneId}`);
    expect(await screen.findByTestId("simulator-workspace")).toHaveTextContent(expectedWorkspace);
  });

  it.each([
    "/simulator/guided/macro-bellows-extension",
    "/simulator/guided/macro-bellows-extension/rise-01",
    "/simulator/free/macro-bellows-extension/rise-01",
    "/simulator/guided/macro-depth-of-field",
    "/simulator/guided/macro-depth-of-field/rise-01",
    "/simulator/free/macro-depth-of-field/rise-01",
    "/simulator/guided/macro-compound-movements",
    "/simulator/guided/macro-compound-movements/rise-01",
    "/simulator/free/macro-compound-movements/rise-01",
  ])("keeps unsupported Macro route %s closed", async (route) => {
    renderRoute(route);
    await waitFor(() => expect(screen.getByTestId("route-location")).toHaveTextContent("/scenes"));
    expect(screen.queryByTestId("simulator-workspace")).not.toBeInTheDocument();
  });
  it.each([
    ["/simulator/free/focus-fundamentals-two-targets", "free:focus-fundamentals-two-targets:none:lesson=false"],
    ["/simulator/free/architecture-rise", "free:architecture-rise:none:lesson=false"],
    ["/simulator/free/architecture-foreground", "free:architecture-foreground:none:lesson=false"],
    ["/simulator/free/interior-corner", "free:interior-corner:none:lesson=false"],
    ["/simulator/free/oblique-architecture", "free:oblique-architecture:none:lesson=false"],
    ["/simulator/free/macro-depth-of-field", "free:macro-depth-of-field:none:lesson=false"],
    ["/simulator/free/macro-oblique-plane", "free:macro-oblique-plane:none:lesson=false"],
    ["/simulator/free/shelf-swing", "free:shelf-swing:none:lesson=false"],
    ["/simulator/free/mirror-shift", "free:mirror-shift:none:lesson=false"],
    ["/simulator/guided/architecture-rise/rise-01", "guided:architecture-rise:rise-01:lesson=false"],
    [
      "/simulator/guided/architecture-foreground/architecture-foreground-rise-01",
      "guided:architecture-foreground:architecture-foreground-rise-01:lesson=false",
    ],
    [
      "/simulator/guided/architecture-foreground/architecture-foreground-tilt-focus-01",
      "guided:architecture-foreground:architecture-foreground-tilt-focus-01:lesson=false",
    ],
    [
      "/simulator/guided/architecture-foreground/architecture-foreground-dof-01",
      "guided:architecture-foreground:architecture-foreground-dof-01:lesson=false",
    ],
    [
      "/simulator/guided/architecture-foreground/architecture-foreground-compound-01",
      "guided:architecture-foreground:architecture-foreground-compound-01:lesson=false",
    ],
    [
      "/simulator/guided/architecture-foreground/architecture-foreground-rise-01?lesson=1",
      "guided:architecture-foreground:architecture-foreground-rise-01:lesson=true",
    ],
    [
      "/simulator/guided/architecture-foreground/architecture-foreground-tilt-focus-01?lesson=1",
      "guided:architecture-foreground:architecture-foreground-tilt-focus-01:lesson=true",
    ],
    [
      "/simulator/guided/architecture-foreground/architecture-foreground-dof-01?lesson=1",
      "guided:architecture-foreground:architecture-foreground-dof-01:lesson=true",
    ],
    [
      "/simulator/guided/architecture-foreground/architecture-foreground-compound-01?lesson=1",
      "guided:architecture-foreground:architecture-foreground-compound-01:lesson=true",
    ],
    ["/simulator/guided/shelf-swing/swing-01", "guided:shelf-swing:swing-01:lesson=false"],
    ["/simulator/free/table-tilt", "free:table-tilt:none:lesson=false"],
    [
      "/simulator/guided/interior-corner/interior-corner-compose-01",
      "guided:interior-corner:interior-corner-compose-01:lesson=false",
    ],
    [
      "/simulator/guided/interior-corner/interior-corner-swing-01",
      "guided:interior-corner:interior-corner-swing-01:lesson=false",
    ],
    [
      "/simulator/guided/interior-corner/interior-corner-refine-01",
      "guided:interior-corner:interior-corner-refine-01:lesson=false",
    ],
    [
      "/simulator/guided/interior-corner/interior-corner-aperture-01",
      "guided:interior-corner:interior-corner-aperture-01:lesson=false",
    ],
    [
      "/simulator/guided/interior-corner/interior-corner-compose-01?lesson=1",
      "guided:interior-corner:interior-corner-compose-01:lesson=true",
    ],
    ["/simulator/guided/table-tilt/tilt-01", "guided:table-tilt:tilt-01:lesson=false"],
  ])("keeps available simulator route %s open", async (route, expectedWorkspace) => {
    const sceneId = route.split("/")[3]?.split("?")[0];
    const isAvailableScene = getAvailablePublicSceneEntries().some(
      ({ meta }) => meta.id === sceneId,
    );

    if (!sceneId || !isAvailableScene) {
      renderRoute(route);
      await waitFor(() =>
        expect(screen.getByTestId("route-location")).toHaveTextContent("/scenes"),
      );
      expect(screen.queryByTestId("simulator-workspace")).not.toBeInTheDocument();
      return;
    }

    renderRoute(route);

    expect(await screen.findByTestId("simulator-workspace")).toHaveTextContent(expectedWorkspace);
    expect(screen.getByTestId("route-location")).toHaveTextContent(route);
  });

  it.each([
    "/simulator/guided/interior-corner/interior-corner-swing-01?lesson=1",
    "/simulator/guided/interior-corner/interior-corner-refine-01?lesson=1",
    "/simulator/guided/interior-corner/interior-corner-aperture-01?lesson=1",
  ])("restarts a fresh later Interior Corner lesson entry at Observe: %s", async (route) => {
    renderRoute(route);

    await waitFor(() =>
      expect(screen.getByTestId("route-location")).toHaveTextContent(
        "/simulator/free/interior-corner?lesson=1",
      ),
    );
    expect(await screen.findByTestId("simulator-workspace")).toHaveTextContent(
      "free:interior-corner:none:lesson=true",
    );
  });

  it.each([
    ["/simulator/free/view-camera-anatomy", "free:view-camera-anatomy:none:lesson=false:calibration=false:anatomy=true"],
    ["/simulator/free/view-camera-anatomy?lesson=1", "free:view-camera-anatomy:none:lesson=false:calibration=false:anatomy=true"],
    ["/simulator/free/oblique-architecture?lesson=1", "free:oblique-architecture:none:lesson=true"],
    ["/simulator/free/architecture-foreground?lesson=1", "free:architecture-foreground:none:lesson=true"],
    ["/simulator/free/interior-corner?lesson=1", "free:interior-corner:none:lesson=true"],
    ["/simulator/free/table-tilt?lesson=1", "free:table-tilt:none:lesson=false"],
  ])("only enables lesson UI for configured lessons: %s", async (route, expectedWorkspace) => {
    renderRoute(route);

    expect(await screen.findByTestId("simulator-workspace")).toHaveTextContent(expectedWorkspace);
  });

  it.each([
    ["/simulator/free/understanding-camera-movements?cameraCalibration=1", true],
    ["/simulator/free/understanding-camera-movements", false],
    ["/simulator/guided/architecture-rise/rise-01?cameraCalibration=1", false],
    ["/simulator/free/architecture-rise?cameraCalibration=1", false],
  ])("gates calibration workbench flag for %s", async (route, enabled) => {
    renderRoute(route);
    const workspace = await screen.findByTestId("simulator-workspace");
    expect(workspace).toHaveTextContent(`calibration=${String(enabled)}`);
  });

  it.each([
    "/simulator/guided/shelf-swing",
    "/simulator/guided/shelf-swing/tilt-01",
    "/simulator/guided/shelf-swing/rise-01",
    "/simulator/guided/shelf-swing/not-a-task",
    "/simulator/free/shelf-swing/swing-01",
    "/simulator/guided/table-tilt/swing-01",
    "/simulator/free/table-tilt/tilt-01",
    "/simulator/guided/focus-fundamentals-two-targets",
    "/simulator/guided/focus-fundamentals-two-targets/rise-01",
    "/simulator/guided/oblique-architecture",
    "/simulator/guided/oblique-architecture/rise-01",
    "/simulator/guided/architecture-foreground",
    "/simulator/guided/architecture-foreground/architecture-foreground-not-a-task?lesson=1",
    "/simulator/free/interior-corner/swing-01",
    "/simulator/guided/interior-corner/not-a-task",
  ])("redirects invalid simulator route %s to Scenes", async (route) => {
    renderRoute(route);

    await waitFor(() =>
      expect(screen.getByTestId("route-location")).toHaveTextContent("/scenes"),
    );
    expect(screen.queryByTestId("simulator-workspace")).not.toBeInTheDocument();
  });

  it("redirects unknown registered-state requests to Scenes", async () => {
    renderRoute("/simulator/free/not-a-scene");

    await waitFor(() => expect(screen.getByTestId("route-location")).toHaveTextContent("/scenes"));
    expect(screen.queryByTestId("simulator-workspace")).not.toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "Scenes", level: 1 })).toBeInTheDocument();
  });
});
