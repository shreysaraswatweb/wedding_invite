import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import gsap from "gsap";
import { getInkWashController } from "../components/Stage/inkWashEngine";
import { arriveAt, beforeArrive } from "./arrival";
import { STAGE_STEPS } from "./stageSteps";
import { haptic } from "../utils/haptic";

type Args = {
  stage: RefObject<HTMLElement | null>;
  enabled: boolean;
  canNavigate?: boolean;
  settled?: boolean;
  reducedMotion: boolean;
  onSceneChange?: (sceneId: string) => void;
  onStepChange?: (stepIndex: number) => void;
};

/**
 * Master One-Stroke Chapter Controller.
 *
 * 7-Chapter Flow:
 * 0: Hero (Vaibhav & Sanskruti entrance)
 * 1: Formal Invitation (Vaibhav & Sanskruti & parents)
 * 2: Countdown to Forever (Scratch card & live timer)
 * 3: Haldi Ceremony
 * 4: Wedding Ceremony
 * 5: Reception
 * 6: Warm Regards (The Nachankar Family)
 */
export function useStageTransitions({
  stage,
  enabled,
  canNavigate = true,
  settled: _settled = true,
  reducedMotion,
  onSceneChange,
  onStepChange,
}: Args) {
  const [currentStep, setCurrentStep] = useState(0);
  const currentStepRef = useRef(0);
  const isTransitioningRef = useRef(false);
  const transitionUnlockTimerRef = useRef<number | null>(null);
  const activeTimelineRef = useRef<gsap.core.Timeline | null>(null);
  const transitionSeqRef = useRef(0);
  const autoTimerRef = useRef<number | null>(null);
  const hasAutoAdvancedRef = useRef(false);

  const clearAutoTimer = useCallback(() => {
    if (autoTimerRef.current !== null) {
      window.clearTimeout(autoTimerRef.current);
      autoTimerRef.current = null;
    }
  }, []);

  // Store latest props in a ref for safe, zero-dependency callbacks
  const propsRef = useRef({ stage, enabled, canNavigate, reducedMotion, onSceneChange, onStepChange });
  useEffect(() => {
    propsRef.current = { stage, enabled, canNavigate, reducedMotion, onSceneChange, onStepChange };
  });

  // Direct programmatic jump to any step
  const goToStep = useCallback((targetStep: number, force = false) => {
    clearAutoTimer();
    hasAutoAdvancedRef.current = true;

    const { stage: stageRef, enabled: isEnabled, canNavigate: navigationAllowed, reducedMotion: isReduced, onSceneChange: notifyScene, onStepChange: notifyStep } = propsRef.current;
    const stageEl = stageRef.current;
    if (!isEnabled || !stageEl) return;
    if (!navigationAllowed && !force) return;
    if (targetStep < 0 || targetStep >= STAGE_STEPS.length) return;
    if (targetStep === currentStepRef.current && !force) return;
    if (isTransitioningRef.current && !force) return;

    isTransitioningRef.current = true;
    if (transitionUnlockTimerRef.current !== null) {
      window.clearTimeout(transitionUnlockTimerRef.current);
    }
    // Unlock after the white hold swaps the layer so deliberate subsequent navigation works smoothly
    transitionUnlockTimerRef.current = window.setTimeout(() => {
      isTransitioningRef.current = false;
      transitionUnlockTimerRef.current = null;
    }, isReduced ? 250 : 620);

    const from = currentStepRef.current;
    const to = targetStep;
    currentStepRef.current = to;
    setCurrentStep(to);
    notifyStep?.(to);

    // Reset the arriving step's inner reveal animations BEFORE transitioning it into view
    // so previous content never flashes for a split second before replaying.
    beforeArrive(STAGE_STEPS[to].id);

    const wasTransitionActive = Boolean(activeTimelineRef.current?.isActive());
    activeTimelineRef.current?.kill();

    // DOM layer references
    const cinemaEl = stageEl.querySelector<HTMLElement>('[data-stage-scene="cinema"]');
    const warmRegardsEl = stageEl.querySelector<HTMLElement>('[data-stage-scene="warm-regards"]');
    const washEl = stageEl.querySelector<HTMLElement>(".stage-wash");
    const washWhiteEl = washEl?.querySelector<HTMLElement>(".stage-wash__white") ?? null;
    const washCanvasEl = washEl?.querySelector<HTMLCanvasElement>(".stage-wash__canvas") ?? null;
    const inkController = getInkWashController(washCanvasEl);

    const heroEl = cinemaEl?.querySelector<HTMLElement>(".scene-hero") ?? null;
    const bgOne = cinemaEl?.querySelector<HTMLElement>(".scene-bg--one") ?? null;
    const bgCard = cinemaEl?.querySelector<HTMLElement>(".scene-bg--card") ?? null;
    const bgTwo = cinemaEl?.querySelector<HTMLElement>(".scene-bg--two") ?? null;
    const bgThree = cinemaEl?.querySelector<HTMLElement>(".scene-bg--three") ?? null;
    const bgFour = cinemaEl?.querySelector<HTMLElement>(".scene-bg--four") ?? null;
    const bgFive = cinemaEl?.querySelector<HTMLElement>(".scene-bg--five") ?? null;
    const copyTwo = cinemaEl?.querySelector<HTMLElement>(".scene-copy--two") ?? null;
    const copyThree = cinemaEl?.querySelector<HTMLElement>(".scene-copy--three") ?? null;
    const copyFour = cinemaEl?.querySelector<HTMLElement>(".scene-copy--four") ?? null;
    const copyFive = cinemaEl?.querySelector<HTMLElement>(".scene-copy--five") ?? null;
    const formalCardEl = cinemaEl?.querySelector<HTMLElement>(".scene-formal-card") ?? null;

    const layerMap: Record<number, HTMLElement | null> = {
      0: cinemaEl,
      1: cinemaEl,
      2: cinemaEl,
      3: cinemaEl,
      4: cinemaEl,
      5: cinemaEl,
      6: warmRegardsEl,
    };

    const stepBgMap: Record<number, HTMLElement | null> = {
      0: bgOne,
      1: bgCard,
      2: bgTwo,
      3: bgThree,
      4: bgFour,
      5: bgFive,
      6: warmRegardsEl,
    };

    const fromLayer = layerMap[from];
    const toLayer = layerMap[to];
    const fromBg = stepBgMap[from];
    const toBg = stepBgMap[to];
    const isForward = to > from;

    const applyStepDom = (stepIdx: number) => {
      const targetLayer = layerMap[stepIdx];
      [cinemaEl, warmRegardsEl].forEach((layer) => {
        if (!layer) return;
        const isCurrent = layer === targetLayer;
        layer.classList.toggle("is-current", isCurrent);
        if (!isCurrent) {
          gsap.set(layer, { autoAlpha: 0, opacity: 0, pointerEvents: "none", scale: 1 });
        } else {
          gsap.set(layer, { autoAlpha: 1, opacity: 1, pointerEvents: "auto", scale: 1 });
        }
      });

      if (targetLayer === cinemaEl) {
        const allBgs = [bgOne, bgCard, bgTwo, bgThree, bgFour, bgFive];
        const allCopies = [copyTwo, copyThree, copyFour, copyFive];
        allBgs.forEach((bg) => {
          if (bg) gsap.set(bg, { opacity: 0 });
        });
        allCopies.forEach((copy) => {
          if (copy) gsap.set(copy, { opacity: 0, autoAlpha: 0, pointerEvents: "none", y: 0 });
        });
        if (heroEl) gsap.set(heroEl, { opacity: 0, pointerEvents: "none", y: 0 });
        if (formalCardEl) gsap.set(formalCardEl, { opacity: 0, autoAlpha: 0, pointerEvents: "none", y: 0 });
        if (copyTwo) copyTwo.classList.remove("is-interactive");

        if (stepIdx === 0) {
          if (bgOne) gsap.set(bgOne, { opacity: 1 });
          if (heroEl) gsap.set(heroEl, { opacity: 1, pointerEvents: "auto", y: 0 });
        } else if (stepIdx === 1) {
          if (bgCard) gsap.set(bgCard, { opacity: 1 });
          if (formalCardEl) gsap.set(formalCardEl, { opacity: 1, autoAlpha: 1, pointerEvents: "auto", y: 0 });
        } else if (stepIdx === 2) {
          if (bgTwo) gsap.set(bgTwo, { opacity: 1 });
          if (copyTwo) {
            gsap.set(copyTwo, { opacity: 1, autoAlpha: 1, pointerEvents: "auto", y: 0 });
            copyTwo.classList.add("is-interactive");
          }
        } else if (stepIdx === 3) {
          if (bgThree) gsap.set(bgThree, { opacity: 1 });
          if (copyThree) gsap.set(copyThree, { opacity: 1, autoAlpha: 1, pointerEvents: "auto", y: 0 });
        } else if (stepIdx === 4) {
          if (bgFour) gsap.set(bgFour, { opacity: 1 });
          if (copyFour) gsap.set(copyFour, { opacity: 1, autoAlpha: 1, pointerEvents: "auto", y: 0 });
        } else if (stepIdx === 5) {
          if (bgFive) gsap.set(bgFive, { opacity: 1 });
          if (copyFive) gsap.set(copyFive, { opacity: 1, autoAlpha: 1, pointerEvents: "auto", y: 0 });
        }
      } else if (targetLayer === warmRegardsEl) {
        const inner = warmRegardsEl?.querySelector<HTMLElement>(".warm-regards__inner");
        if (inner) gsap.set(inner, { opacity: 1, y: 0 });
      }
    };

    const resetWash = () => {
      inkController?.clear();
      if (!washEl) return;
      gsap.set(washEl, { autoAlpha: 0, opacity: 0 });
      if (washWhiteEl) gsap.set(washWhiteEl, { opacity: 0 });
    };

    let arrivalFired = false;
    const fireArrival = () => {
      if (arrivalFired) return;
      arrivalFired = true;
      if (from !== to) {
        beforeArrive(STAGE_STEPS[from].id);
      }
      const targetStepObj = STAGE_STEPS[to];
      notifyScene?.(targetStepObj.sceneId);
      void arriveAt(targetStepObj.id);
    };

    if (isReduced || !washEl || !washWhiteEl || !inkController) {
      resetWash();
      const tl = gsap.timeline({
        onComplete: () => {
          isTransitioningRef.current = false;
          applyStepDom(to);
          fireArrival();
        },
      });
      activeTimelineRef.current = tl;
      if (fromLayer !== toLayer && fromLayer && toLayer) {
        tl.to(fromLayer, { opacity: 0, duration: 0.2, ease: "power2.inOut" }, 0);
        gsap.set(toLayer, { autoAlpha: 1, pointerEvents: "auto" });
        applyStepDom(to);
        tl.fromTo(toLayer, { opacity: 0 }, { opacity: 1, duration: 0.25, ease: "power2.out" }, 0.05);
      } else {
        applyStepDom(to);
      }
      haptic(8);
      return;
    }

    // Organic expanding watercolor ink-blot reveal transition:
    // Every scroll advances the pattern sequence & randomizes seed/harmonics so each scroll
    // renders a fresh, non-repetitive muted grey-blue watercolor pattern (~78% translucent).
    transitionSeqRef.current += 1;
    const seq = transitionSeqRef.current;
    const patternMode = (seq - 1) % 7;
    const transitionSeed = ((Date.now() & 0xfffff) + seq * 7919 + to * 997 + from * 131 + 42) | 1;
    const washProxy = { m: 0 };

    const warmRegardsInner = warmRegardsEl?.querySelector<HTMLElement>(".warm-regards__inner") ?? null;
    gsap.killTweensOf(
      [
        washEl,
        washWhiteEl,
        bgOne,
        bgCard,
        bgTwo,
        bgThree,
        bgFour,
        bgFive,
        warmRegardsEl,
        heroEl,
        formalCardEl,
        copyTwo,
        copyThree,
        copyFour,
        copyFive,
        warmRegardsInner,
      ].filter(Boolean),
    );
    if (!wasTransitionActive) {
      inkController.clear();
      gsap.set(washWhiteEl, { opacity: 0 });
    }
    gsap.set(washEl, { autoAlpha: 1, opacity: 1 });

    const tl = gsap.timeline({
      onComplete: () => {
        isTransitioningRef.current = false;
        applyStepDom(to);
        resetWash();
        fireArrival();
      },
    });
    activeTimelineRef.current = tl;

    // 1. Outgoing scene softens & fades under a muted misty paper veil (0.72 opacity, zero harsh glare)
    const departingCopyMap: Record<number, HTMLElement | null> = {
      0: heroEl,
      1: formalCardEl,
      2: copyTwo,
      3: copyThree,
      4: copyFour,
      5: copyFive,
      6: warmRegardsEl?.querySelector<HTMLElement>(".warm-regards__inner") ?? null,
    };
    const departingEl = departingCopyMap[from];
    if (departingEl) {
      tl.to(departingEl, { opacity: 0, y: isForward ? -10 : 10, duration: 0.48, ease: "power2.in" }, 0);
    }
    if (fromBg) {
      tl.to(fromBg, { opacity: 0, duration: 0.48, ease: "power2.in" }, 0);
    }
    tl.to(washWhiteEl, { opacity: 0.72, duration: 0.5, ease: "power2.in" }, 0);

    // 2. Behind the dimmed misty veil, swap layers cleanly and prime canvas paper base
    tl.call(() => {
      if (from !== to) {
        beforeArrive(STAGE_STEPS[from].id);
      }
      applyStepDom(to);
      if (departingEl) {
        gsap.set(departingEl, { y: 0 });
      }
      if (toBg) {
        gsap.set(toBg, { opacity: 0 });
      }
      inkController.prepare(transitionSeed, patternMode);
      inkController.render(0);
    }, undefined, 0.52);

    if (toBg) {
      tl.to(toBg, { opacity: 1, duration: 0.46, ease: "power2.out" }, 0.52);
    }

    // 3. Hand over seamlessly at identical 0.72 opacity to canvas paper + expanding ink blots
    tl.set(washWhiteEl, { opacity: 0 }, 0.6);
    tl.to(
      washProxy,
      {
        m: 1,
        duration: 1.7,
        ease: "power1.out",
        onUpdate: () => inkController.render(washProxy.m),
      },
      0.6,
    );

    // 4. Text starts softly focusing in (`blur(14px) -> 0`) once ink has bloomed past center
    tl.call(fireArrival, undefined, 1.55);

    haptic(8);
  }, [clearAutoTimer]);

  const nextStep = useCallback(() => {
    if (currentStepRef.current < STAGE_STEPS.length - 1) {
      goToStep(currentStepRef.current + 1);
    }
  }, [goToStep]);

  const prevStep = useCallback(() => {
    if (currentStepRef.current > 0) {
      goToStep(currentStepRef.current - 1);
    }
  }, [goToStep]);

  // Set initial state and attach listeners
  useEffect(() => {
    const stageEl = stage.current;
    if (!enabled || !stageEl) return;

    // Initialize layers: Step 0 (Hero: Vaibhav & Sanskruti) is active, all others hidden
    const cinemaEl = stageEl.querySelector<HTMLElement>('[data-stage-scene="cinema"]');
    const warmRegardsEl = stageEl.querySelector<HTMLElement>('[data-stage-scene="warm-regards"]');

    const nonCinema = [warmRegardsEl];
    nonCinema.forEach((layer) => {
      if (layer) gsap.set(layer, { autoAlpha: 0, opacity: 0, pointerEvents: "none" });
    });

    if (cinemaEl) {
      gsap.set(cinemaEl, { autoAlpha: 1, opacity: 1, pointerEvents: "auto" });
      cinemaEl.classList.add("is-current");

      const heroEl = cinemaEl.querySelector<HTMLElement>(".scene-hero");
      const bgCard = cinemaEl.querySelector<HTMLElement>(".scene-bg--card");
      const bgTwo = cinemaEl.querySelector<HTMLElement>(".scene-bg--two");
      const bgThree = cinemaEl.querySelector<HTMLElement>(".scene-bg--three");
      const copyTwo = cinemaEl.querySelector<HTMLElement>(".scene-copy--two");
      const copyThree = cinemaEl.querySelector<HTMLElement>(".scene-copy--three");
      const formalCardEl = cinemaEl.querySelector<HTMLElement>(".scene-formal-card");

      if (heroEl) gsap.set(heroEl, { opacity: 1, pointerEvents: "auto" });
      if (bgCard) gsap.set(bgCard, { opacity: 0 });
      if (formalCardEl) gsap.set(formalCardEl, { opacity: 0, autoAlpha: 0, pointerEvents: "none" });
      if (bgTwo) gsap.set(bgTwo, { opacity: 0 });
      if (copyTwo) gsap.set(copyTwo, { opacity: 0, pointerEvents: "none" });
      if (bgThree) gsap.set(bgThree, { opacity: 0 });
      if (copyThree) gsap.set(copyThree, { opacity: 0, autoAlpha: 0, pointerEvents: "none" });
    }

    void arriveAt("hero");

    // Gesture detection: One-Stroke touch with instant touchmove trigger
    let touchStartY = 0;
    let touchStartX = 0;
    let strokeTriggered = false;
    let isTrackingTouch = false;

    const onTouchStart = (e: TouchEvent) => {
      if (!propsRef.current.canNavigate) {
        isTrackingTouch = false;
        return;
      }
      clearAutoTimer();
      hasAutoAdvancedRef.current = true;
      if (e.touches.length !== 1) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest(".scratch, canvas, [data-lenis-prevent], .scene-two__scratch")) {
        return;
      }
      isTrackingTouch = true;
      strokeTriggered = false;
      touchStartY = e.touches[0].clientY;
      touchStartX = e.touches[0].clientX;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!propsRef.current.canNavigate) {
        if (e.cancelable) {
          e.preventDefault();
        }
        return;
      }
      if (!isTrackingTouch) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest(".scratch, canvas, [data-lenis-prevent], .scene-two__scratch")) {
        return;
      }
      if (e.cancelable) {
        e.preventDefault();
      }

      if (strokeTriggered) return;

      const touch = e.touches[0];
      if (!touch) return;
      const deltaY = touch.clientY - touchStartY;
      const deltaX = touch.clientX - touchStartX;

      // Trigger IMMEDIATELY as soon as finger moves 20px vertically
      if (Math.abs(deltaY) > 20 && Math.abs(deltaY) > Math.abs(deltaX) * 0.55) {
        strokeTriggered = true;
        if (deltaY < 0) {
          nextStep();
        } else {
          prevStep();
        }
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (!propsRef.current.canNavigate) {
        isTrackingTouch = false;
        return;
      }
      if (!isTrackingTouch) return;
      isTrackingTouch = false;
      if (strokeTriggered) return;

      const touch = e.changedTouches[0];
      if (!touch) return;
      const deltaY = touch.clientY - touchStartY;
      const deltaX = touch.clientX - touchStartX;

      // Sensitive fallback for fast tap-flicks
      if (Math.abs(deltaY) > 14 && Math.abs(deltaY) > Math.abs(deltaX) * 0.55) {
        strokeTriggered = true;
        if (deltaY < 0) {
          nextStep();
        } else {
          prevStep();
        }
      }
    };

    // Wheel event (desktop) with 280ms throttle
    let lastWheelTime = 0;
    const onWheel = (e: WheelEvent) => {
      if (!propsRef.current.canNavigate) {
        e.preventDefault();
        return;
      }
      clearAutoTimer();
      hasAutoAdvancedRef.current = true;
      const target = e.target as HTMLElement | null;
      if (target?.closest(".scratch, canvas, [data-lenis-prevent], .scene-two__scratch")) {
        return;
      }
      e.preventDefault();
      const now = Date.now();
      if (now - lastWheelTime < 280) return;
      if (Math.abs(e.deltaY) < 12) return;

      lastWheelTime = now;
      if (e.deltaY > 0) {
        nextStep();
      } else {
        prevStep();
      }
    };

    // Keyboard navigation
    const onKeyDown = (e: KeyboardEvent) => {
      if (!propsRef.current.canNavigate) {
        if (["ArrowDown", "PageDown", " ", "ArrowUp", "PageUp"].includes(e.key)) {
          e.preventDefault();
        }
        return;
      }
      clearAutoTimer();
      hasAutoAdvancedRef.current = true;
      if (["ArrowDown", "PageDown", " "].includes(e.key)) {
        e.preventDefault();
        nextStep();
      } else if (["ArrowUp", "PageUp"].includes(e.key)) {
        e.preventDefault();
        prevStep();
      }
    };

    // Scroll-cue click / tap handler
    const cue = stageEl.querySelector<HTMLElement>(".scroll-cue");
    const onCueClick = () => {
      if (!propsRef.current.canNavigate) return;
      clearAutoTimer();
      hasAutoAdvancedRef.current = true;
      nextStep();
    };
    if (cue) {
      cue.style.cursor = "pointer";
      cue.style.pointerEvents = "auto";
      cue.addEventListener("click", onCueClick);
    }

    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: false });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("keydown", onKeyDown);

    return () => {
      clearAutoTimer();
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKeyDown);
      if (cue) cue.removeEventListener("click", onCueClick);
    };
  }, [clearAutoTimer, enabled, nextStep, prevStep, stage]);

  return {
    currentStep,
    goToStep,
    nextStep,
    prevStep,
  };
}
