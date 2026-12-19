import { useTranslation } from "react-i18next";
import { readoutMessageKeys } from "../../i18n/readoutMessageKeys";
import { simulatorMessageKeys } from "../../i18n/simulatorMessageKeys";
import { MACRO_COMPOUND_MOVEMENTS_APERTURE } from "../../scenes/macroCompoundMovementsGeometry";
import type { MacroCompoundMovementsTeachingModel } from "../../scenes/macroCompoundMovementsTeaching";

type MacroCompoundMovementsTeachingContentProps = {
  model: MacroCompoundMovementsTeachingModel;
  variant: "task" | "feedback";
};

const messages = simulatorMessageKeys.freePractice.macroCompoundMovements;

export const MacroCompoundMovementsTeachingContent = ({
  model,
  variant,
}: MacroCompoundMovementsTeachingContentProps) => {
  const { t } = useTranslation();
  const { stage, projection, patches, sharpCount, wideOpenCount, aperture } = model;
  const instruction = messages.stages[stage];
  const feedback = variant === "feedback";

  return (
    <section
      className={
        feedback
          ? "macro-compound-teaching macro-compound-teaching--feedback"
          : "macro-compound-teaching"
      }
      data-testid={feedback ? "macro-compound-feedback" : "macro-compound-teaching"}
      role={feedback ? "status" : undefined}
      aria-live={feedback ? "polite" : undefined}
      aria-label={t(messages.title)}
      data-stage={stage}
      data-sharp-count={sharpCount}
      data-wide-open-count={wideOpenCount}
      data-strongest-region={model.strongestRegion}
      data-corrected={projection.corrected}
      data-framed={projection.framed}
    >
      <h3>{t(instruction.title)}</h3>
      {!feedback && <p>{t(messages.goal)}</p>}
      <p>{t(instruction.action)}</p>
      <div className="macro-compound-teaching__sections">
        {projection.valid && (
          <div>
            <strong>
              {t(projection.corrected ? messages.corrected : messages.converging)}
              {" · "}
              {t(projection.framed ? messages.framed : messages.checkFrame)}
            </strong>
            <p>
              {t(messages.convergence, {
                vertical: projection.verticalConvergenceDeg.toFixed(2),
                horizontal: projection.horizontalConvergenceDeg.toFixed(2),
              })}
            </p>
            {feedback && (
              <p>
                {t(messages.residuals, {
                  length: projection.lengthMismatchPercent.toFixed(2),
                  aspect: projection.aspectErrorPercent.toFixed(2),
                  shear: projection.shearDeg.toFixed(2),
                })}
              </p>
            )}
          </div>
        )}
        <div>
          <strong>{t(messages.focus, { aperture, sharpCount })}</strong>
          {patches.map((patch) => (
            <p key={patch.region}>
              {t(messages.regions[patch.region])} ·{" "}
              {t(readoutMessageKeys.focusTargets[patch.status])}
              {" · "}
              {patch.equivalentCoCDiameterMm.toFixed(3)} mm
            </p>
          ))}
          {aperture !== MACRO_COMPOUND_MOVEMENTS_APERTURE && (
            <p>{t(messages.wideOpen, { wideOpenCount })}</p>
          )}
        </div>
      </div>
      <p className="macro-compound-teaching__muted">{t(instruction.why)}</p>
    </section>
  );
};
