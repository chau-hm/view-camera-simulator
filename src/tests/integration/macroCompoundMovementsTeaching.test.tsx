import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";
import { SimulatorWorkspace } from "../../components/layout/SimulatorWorkspace";
import { i18n } from "../../i18n";
import { useAppStore } from "../../state/appStore";

afterEach(async () => {
  cleanup();
  useAppStore.getState().resetCamera();
  useAppStore.getState().clearSimulatorRouteInitialization();
  await i18n.changeLanguage("en");
});

const renderScene = () =>
  render(
    <MemoryRouter>
      <SimulatorWorkspace
        mode="free"
        sceneId="macro-compound-movements"
        taskId={null}
        simulateAssetFailure={false}
      />
    </MemoryRouter>,
  );

const setSlider = (name: string, value: number) =>
  fireEvent.change(screen.getByRole("slider", { name }), { target: { value: String(value) } });

describe("Macro Scene 4 teaching", () => {
  it("shows live shape, focus and framing in the existing task and feedback views", async () => {
    renderScene();
    fireEvent.click(await screen.findByRole("button", { name: "Open Task and Feedback" }));
    const teaching = screen.getByTestId("macro-compound-teaching");
    expect(teaching).toHaveTextContent("Check shape");
    expect(teaching).toHaveTextContent("Full coverage");
    expect(teaching).toHaveTextContent("Star · Acceptable");
    expect(teaching).not.toHaveTextContent("490 mm");

    setSlider("Front Tilt", -1.5);
    setSlider("Front Swing", 8.4);
    setSlider("Focus distance", 470);
    expect(teaching).toHaveTextContent("Sharp at f/5.6 · 3/3");
    expect(teaching).toHaveTextContent("Check shape");
    fireEvent.click(screen.getByRole("button", { name: "Reset movements" }));

    setSlider("Rear Tilt", 6.9);
    setSlider("Rear Swing", -7.4);
    expect(teaching).toHaveTextContent("Shape corrected");
    expect(teaching).toHaveTextContent("Sharp at f/5.6 · 0/3");
    setSlider("Front Tilt", 3.4);
    setSlider("Front Swing", 3.2);
    setSlider("Focus distance", 490);
    expect(teaching).toHaveTextContent("Shape, focus and framing aligned");
    fireEvent.click(screen.getByRole("button", { name: "Feedback" }));
    const feedback = screen.getByTestId("macro-compound-feedback");
    expect(feedback).toHaveTextContent("right angles 0.00°");
    expect(feedback).toHaveTextContent("Sharp at f/5.6 · 3/3");

    fireEvent.click(screen.getByRole("radio", { name: "f/16" }));
    expect(feedback).toHaveTextContent("Explore depth of field");
    setSlider("Front Tilt", 3.6);
    expect(feedback).toHaveTextContent("Sharp at f/16 · 3/3");
    expect(feedback).toHaveTextContent("At f/5.6 the same settings give 0/3 Sharp.");
    expect(feedback).toHaveTextContent("Reopen to f/5.6");
    fireEvent.click(screen.getByRole("button", { name: "Reset movements" }));
    expect(feedback).toHaveTextContent("Check shape");
    expect(screen.getByRole("radio", { name: "f/5.6" })).toBeChecked();
    for (const name of ["Front Tilt", "Front Swing", "Rear Tilt", "Rear Swing"]) {
      expect(screen.getByRole("slider", { name })).toHaveValue("0");
    }
    expect(screen.getByRole("slider", { name: "Focus distance" })).toHaveValue("500");
  });

  it("teaches the same stages and controls in zh-HK", async () => {
    await i18n.changeLanguage("zh-HK");
    renderScene();
    fireEvent.click(await screen.findByRole("button", { name: "開啟任務及回饋" }));
    const teaching = screen.getByTestId("macro-compound-teaching");
    expect(teaching).toHaveTextContent("校正盒面形狀");
    expect(teaching).toHaveTextContent("完整入鏡");
    expect(screen.getByTestId("focus-distribution-panel")).toHaveTextContent("高塔");
    setSlider("後組傾斜", 6.9);
    setSlider("後組擺動", -7.4);
    expect(teaching).toHaveTextContent("形狀已校正");
    setSlider("前組傾斜", 3.4);
    setSlider("前組擺動", 3.2);
    setSlider("對焦距離", 490);
    expect(teaching).toHaveTextContent("形狀、對焦及構圖均達標");
    fireEvent.click(screen.getByRole("radio", { name: "f/16" }));
    expect(teaching).toHaveTextContent("收細光圈時對焦屏如何變暗");
  });
});
