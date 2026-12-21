import { guidedLessonMessages as englishGuidedLessonMessages } from "../en/guidedLesson";
import type { MessageShape } from "../types";

export const guidedLessonMessages = {
  common: {
    title: "引導課程",
    progressAria: "引導課程進度",
    stepOf: "第 {{current}} / {{total}} 步",
    previous: "上一步",
    continue: "繼續",
    lessonComplete: "課程完成",
    finalChallengePending: "完成最終挑戰以完成課程。",
    lastStagePending: "完成此階段以完成課程。",
    backToScenes: "返回場景",
    restartLesson: "重新開始課程",
  },
  stages: {
    rearTilt: "後組傾斜",
    rearSwing: "後組擺動",
    frontTilt: "前組傾斜",
    frontSwing: "前組擺動",
    observe: "觀察",
    focus: "對焦",
    tilt: "前組俯仰",
    swing: "前組擺動",
    refine: "微調對焦",
    aperture: "光圈",
    compose: "構圖",
    alignFocus: "對齊焦平面",
    depthOfField: "景深",
    finalChallenge: "最終挑戰",
  },
  lessons: {
    compound: {
      lessonName: "微距紙牌盒",
      observeTitle: "觀察問題",
      observeBody: "相機暫時鎖定在 f/5.6。對照格線比較深藍盒的兩對外金邊。三個盒前後錯開，日出、星形和高塔哪處最清晰？",
      completionBody: "你用後組校正形狀，用前組和對焦距離讓三處細節清晰，再收小光圈增加景深。",
    },
    obliqueArchitecture: {
      lessonName: "斜向建築攝影引導課程",
      observeTitle: "觀察問題",
      observeBody:
        "在調整相機之前，先觀察對焦屏。屋頂被裁掉，而單靠對焦，無法令延伸的立面由近至遠同時保持清晰。",
      completionBody: "你已完成建築構圖，保持垂直線平行，並將清晰焦平面對齊延伸的立面。",
    },
    architectureForeground: {
      lessonName: "建築物與前景引導課程",
      observeTitle: "觀察問題",
      observeBody:
        "調整相機之前，先觀察對焦屏。相機保持水平、建築垂直線平行，但屋頂被裁掉，而近處前景仍然偏柔。",
      completionBody:
        "你以 Rise 修正構圖，以 Tilt 和 Focus 對齊及放置焦平面，最後用 Aperture 擴闊由前景到建築物的可用景深。",
    },
    interiorCorner: {
      lessonName: "室內轉角——Rise + Swing 引導課程",
      observeTitle: "觀察問題",
      observeBody:
        "調整相機之前，先觀察對焦屏。上方建築細節在畫面中過於貼近邊緣，而其中一面延伸側牆上的細節跨越不同對焦距離。另一面牆只是空間背景，不是另一個清晰目標。",
      completionBody:
        "你以 Rise 修正構圖，以 Swing 和 Focus 將焦平面對齊延伸側牆，最後使用 Aperture 增加可用景深。",
    },
    obliqueTabletop: {
      lessonName: "傾斜主體圖板攝影引導課程",
      observeTitle: "觀察問題",
      observeBody:
        "調整相機之前，先比較對焦屏內看得見的主體圖板細節。對焦可以移動清晰位置，但傾斜圖板在不同方向都有深度差異。",
      completionBody:
        "你利用前組俯仰與擺動定位同一個三維清晰焦平面，再用對焦把它放到傾斜圖板上，最後以光圈在已對齊的焦平面周圍增加景深。",
    },
  },
} satisfies MessageShape<typeof englishGuidedLessonMessages>;
