import { useState, type ReactNode, type RefObject } from "react";
import { STAGE_STEPS } from "../../stage/stageSteps";
import { useStageTransitions } from "../../stage/useStageTransitions";
import { WatercolorWash } from "./WatercolorWash";
import "./Stage.css";

type StageProps = {
  stageRef: RefObject<HTMLDivElement | null>;
  active: boolean;
  initialStep?: number;
  settled?: boolean;
  reducedMotion: boolean;
  showControls?: boolean;
  onSceneChange?: (sceneId: string) => void;
  onStepChange?: (stepIndex: number) => void;
  children: ReactNode;
};

/**
 * Fixed 100dvh full-bleed stage with smooth one-stroke transitions.
 * Features subtle, elegant gilded pagination dots on the right edge.
 */
export function Stage({
  stageRef,
  active,
  initialStep = 0,
  settled = true,
  reducedMotion,
  showControls = true,
  onSceneChange,
  onStepChange,
  children,
}: StageProps) {
  const [activeStep, setActiveStep] = useState(initialStep);
  const controlsVisible = showControls || activeStep > 0;

  const { goToStep, nextStep } = useStageTransitions({
    stage: stageRef,
    enabled: active,
    initialStep,
    canNavigate: controlsVisible,
    settled,
    reducedMotion,
    onSceneChange,
    onStepChange: (stepIdx) => {
      setActiveStep(stepIdx);
      onStepChange?.(stepIdx);
    },
  });

  return (
    <div ref={stageRef} className={`stage ${activeStep === 2 ? "stage--countdown" : ""}`.trim()}>
      <div className="stage__viewport">
        {children}

        <WatercolorWash />

        {/* Elegant gold pagination dots */}
        <nav
          className={`stage__nav ${controlsVisible ? "is-visible" : "is-hidden"}`}
          aria-label="Invitation chapters"
          aria-hidden={!controlsVisible}
        >
          {STAGE_STEPS.map((step, idx) => (
            <button
              key={step.id}
              type="button"
              className={`stage__nav-dot ${activeStep === idx ? "is-active" : ""}`}
              onClick={() => goToStep(idx)}
              aria-label={`Go to ${step.label}`}
              aria-current={activeStep === idx ? "step" : undefined}
              tabIndex={controlsVisible ? 0 : -1}
            />
          ))}
        </nav>

        {/* Persistent gilded scroll cue on every page */}
        <button
          type="button"
          className={`scroll-cue ${controlsVisible ? "is-visible" : "is-hidden"}${activeStep === 1 ? " scroll-cue--emphasis" : ""}${reducedMotion ? " scroll-cue--reduced" : ""}`}
          onClick={() => {
            if (activeStep < STAGE_STEPS.length - 1) {
              nextStep();
            } else {
              goToStep(0);
            }
          }}
          aria-label={activeStep < STAGE_STEPS.length - 1 ? "Scroll to next page" : "Scroll to top"}
          aria-hidden={!controlsVisible}
          tabIndex={controlsVisible ? 0 : -1}
        >
          <span className="scroll-cue__mark">
            <span className="scroll-cue__rule" aria-hidden="true" />
            <span className="scroll-cue__word">scroll</span>
            <span className="scroll-cue__rule" aria-hidden="true" />
          </span>
          <svg className="scroll-cue__chevron" viewBox="0 0 24 16" aria-hidden="true">
            <path d="M3 2.2 12 9.2 21 2.2" />
            <path d="M3 7.2 12 14.2 21 7.2" />
          </svg>
        </button>
      </div>
    </div>
  );
}
