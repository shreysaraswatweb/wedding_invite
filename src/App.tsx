import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import gsap from "gsap";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/react";
import { AmbientAudio } from "./components/AmbientAudio/AmbientAudio";
import { CinematicSequence } from "./components/CinematicSequence/CinematicSequence";
import { Stage } from "./components/Stage/Stage";
import { WarmRegards } from "./components/WarmRegards/WarmRegards";
import { consumePendingExternalReturn, resolveRestoredStep } from "./stage/stepPersistence";
import { usePrefersReducedMotion } from "./hooks/usePrefersReducedMotion";

export default function App() {
  const reducedMotion = usePrefersReducedMotion();
  const stageRef = useRef<HTMLDivElement>(null);
  const [initialStep] = useState(() => resolveRestoredStep());
  const [activeStep, setActiveStep] = useState(initialStep);
  const [heroTextRevealed, setHeroTextRevealed] = useState(initialStep > 0);
  const handleHeroReveal = useCallback(() => setHeroTextRevealed(true), []);

  useEffect(() => {
    // Eliminate GSAP lag smoothing jumps on high-refresh displays
    gsap.ticker.lagSmoothing(0);
  }, []);

  useLayoutEffect(() => {
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", activeStep === 2 ? "#090d16" : "#ebe5d2");
  }, [activeStep]);

  useEffect(() => {
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";

    if (initialStep > 0) {
      consumePendingExternalReturn();
    }

    let leftPage = false;
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        leftPage = true;
      } else if (leftPage && document.visibilityState === "visible") {
        leftPage = false;
        consumePendingExternalReturn();
      }
    };
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        consumePendingExternalReturn();
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("pageshow", handlePageShow);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("pageshow", handlePageShow);
    };
  }, [initialStep]);

  return (
    <main>
      <AmbientAudio />

      {/* Fixed full-bleed stage: each chapter dissolves smoothly into the next */}
      <Stage
        stageRef={stageRef}
        active={true}
        initialStep={initialStep}
        settled={true}
        reducedMotion={reducedMotion}
        showControls={heroTextRevealed}
        onStepChange={setActiveStep}
      >
        <CinematicSequence
          active={true}
          activeStep={activeStep}
          initialStep={initialStep}
          settled={true}
          reducedMotion={reducedMotion}
          stage={stageRef}
          onHeroReveal={handleHeroReveal}
        />
        <WarmRegards active={true} reducedMotion={reducedMotion} stage={stageRef} />
      </Stage>
      <Analytics />
      <SpeedInsights />
    </main>
  );
}
