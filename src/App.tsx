import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import gsap from "gsap";
import { CinematicSequence } from "./components/CinematicSequence/CinematicSequence";
import { Stage } from "./components/Stage/Stage";
import { WarmRegards } from "./components/WarmRegards/WarmRegards";
import { invitation } from "./config/invitation";
import { consumePendingExternalReturn, resolveRestoredStep } from "./stage/stepPersistence";
import { usePrefersReducedMotion } from "./hooks/usePrefersReducedMotion";

export default function App() {
  const reducedMotion = usePrefersReducedMotion();
  const stageRef = useRef<HTMLDivElement>(null);
  const songRef = useRef<HTMLAudioElement>(null);
  const [initialStep] = useState(() => resolveRestoredStep());
  const [muted, setMuted] = useState(false);
  const [activeStep, setActiveStep] = useState(initialStep);
  const [heroTextRevealed, setHeroTextRevealed] = useState(initialStep > 0);
  const userMutedRef = useRef(false);
  const seekListenerAttachedRef = useRef(false);
  const handleHeroReveal = useCallback(() => setHeroTextRevealed(true), []);

  useEffect(() => {
    // Eliminate GSAP lag smoothing jumps on high-refresh displays
    gsap.ticker.lagSmoothing(0);
  }, []);

  const seekToStart = useCallback(() => {
    const audio = songRef.current;
    if (!audio) return;
    const startAt = invitation.song.startSeconds;
    if (audio.currentTime >= 1) return;

    if (audio.readyState >= HTMLMediaElement.HAVE_METADATA) {
      audio.currentTime = startAt;
      seekListenerAttachedRef.current = false;
    } else if (!seekListenerAttachedRef.current) {
      seekListenerAttachedRef.current = true;
      const onMetadata = () => {
        seekListenerAttachedRef.current = false;
        if (audio.currentTime < 1) {
          audio.currentTime = startAt;
        }
      };
      audio.addEventListener("loadedmetadata", onMetadata, { once: true });
    }
  }, []);

  const playWithSound = useCallback(
    (onUnlocked?: () => void) => {
      const audio = songRef.current;
      if (!audio || userMutedRef.current) return;

      const attempt = (allowRetry: boolean) => {
        if (userMutedRef.current) return;
        audio.muted = false;
        seekToStart();

        audio
          .play()
          .then(() => {
            setMuted(false);
            onUnlocked?.();
          })
          .catch((err: unknown) => {
            if (userMutedRef.current || !audio.paused) return;
            const name = err instanceof Error ? err.name : "";
            if (name === "NotAllowedError") {
              // Browser policy blocked unmuted autoplay until a user gesture; stay ready to unlock immediately on first interaction
              setMuted(true);
              return;
            }
            if (allowRetry) {
              audio.addEventListener(
                "canplay",
                () => {
                  if (!userMutedRef.current && audio.paused) {
                    attempt(false);
                  }
                },
                { once: true },
              );
            }
          });
      };

      attempt(true);
    },
    [seekToStart],
  );

  const toggleMute = () => {
    const audio = songRef.current;
    if (!audio) return;

    if (!muted) {
      // User is explicitly muting
      userMutedRef.current = true;
      audio.muted = true;
      audio.pause();
      setMuted(true);
    } else {
      // User is explicitly unmuting
      userMutedRef.current = false;
      audio.muted = false;
      seekToStart();
      audio
        .play()
        .then(() => {
          setMuted(false);
        })
        .catch(() => {
          setMuted(true);
        });
    }
  };

  // Sync state with native audio element events
  useEffect(() => {
    const audio = songRef.current;
    if (!audio) return;

    const onPlay = () => setMuted(audio.muted);
    const onPause = () => {
      if (userMutedRef.current || audio.paused) {
        setMuted(true);
      }
    };
    const onVolumeChange = () => {
      if (audio.muted) {
        setMuted(true);
      } else if (!audio.paused) {
        setMuted(false);
      }
    };

    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("volumechange", onVolumeChange);

    return () => {
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("volumechange", onVolumeChange);
    };
  }, []);

  const handleSongEnded = () => {
    const audio = songRef.current;
    if (!audio) return;
    const startAt = invitation.song.startSeconds;
    audio.currentTime = startAt;
    if (!userMutedRef.current) {
      audio.play().catch(() => {
        audio.currentTime = 0;
        void audio.play();
      });
    }
  };

  // Unmuted autoplay on load + unlock on first valid user interaction if browser policy blocks initial autoplay
  useEffect(() => {
    const audio = songRef.current;
    if (!audio) return;

    const gestureEvents = ["pointerdown", "pointerup", "touchstart", "touchend", "click", "keydown"];
    const cleanup = () => {
      gestureEvents.forEach((ev) => {
        window.removeEventListener(ev, unlockOnGesture, true);
      });
    };

    const unlockOnGesture = (e: Event) => {
      if (userMutedRef.current || (!audio.paused && !audio.muted)) {
        cleanup();
        return;
      }

      // Let toggleMute handle clicks directly on the speaker control
      const target = e.target as HTMLElement | null;
      if (target?.closest(".sound-toggle")) {
        return;
      }

      playWithSound(cleanup);
    };

    // Try autoplaying with sound immediately on load
    playWithSound(cleanup);

    gestureEvents.forEach((ev) => {
      window.addEventListener(ev, unlockOnGesture, { capture: true, passive: true });
    });

    return () => {
      cleanup();
    };
  }, [playWithSound]);

  useLayoutEffect(() => {
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", "#181c20");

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
      <audio
        ref={songRef}
        src={invitation.song.src}
        preload="auto"
        onEnded={handleSongEnded}
      />
      <button
        type="button"
        className={`sound-toggle ${muted ? "is-muted" : "is-playing"}`}
        aria-pressed={!muted}
        aria-label={muted ? "Play music" : "Mute music"}
        onClick={toggleMute}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 10h3.2L12 6.2v11.6L7.2 14H4z" fill="currentColor" />
          {muted ? (
            <path d="M16 9.5l5 5M21 9.5l-5 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          ) : (
            <>
              <path d="M15.2 9.2a3.6 3.6 0 0 1 0 5.6" strokeWidth="1.8" />
              <path d="M17.6 7a6.6 6.6 0 0 1 0 10" strokeWidth="1.8" />
            </>
          )}
        </svg>
      </button>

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
    </main>
  );
}
