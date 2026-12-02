import { useEffect, useRef, useState } from "react";
import "./SeamlessVideoBackground.css";
import { onArrival } from "../../stage/arrival";
import { STAGE_STEPS } from "../../stage/stageSteps";

type SeamlessVideoBackgroundProps = {
  src: string;
  active?: boolean;
  crossfadeDuration?: number; // Duration of crossfade blend in seconds (default: 0 = single native loop)
  className?: string;
  onVideoRendered?: () => void;
  /** Start timestamp in seconds for boomerang loop (e.g. 16.9.0) */
  boomerangStart?: number;
  /** End timestamp in seconds for boomerang loop (e.g. 19.0) */
  boomerangEnd?: number;
  /** Timestamp in seconds during forward playback to trigger onReveal (e.g. 15.0) */
  revealTime?: number;
  /** Callback fired when forward playback reaches revealTime */
  onReveal?: () => void;
  /** Callback fired the first time the full video completes its full duration */
  onInitialComplete?: () => void;
  /** When true, renders a zoomed, heavily blurred ambient motion background to fill any letterbox/pillarbox space */
  ambient?: boolean;
  /** When set, delays starting video playback until this stage step is arrived at */
  startOnArrival?: string;
  /** When true, explicitly holds video playback paused at 0s */
  paused?: boolean;
  /** Optional poster image to display while video is loading or paused */
  poster?: string;
  /** Video preload strategy: "auto" for immediate hero playback, "metadata" for deferred scenes */
  preload?: "auto" | "metadata";
};

/**
 * High-definition video background.
 * - Supports Boomerang Loop: plays 0s -> end, then boomerangs last seconds continuously.
 * - Supports Dual-player A/B crossfading for clips requiring seamless loop crossfades.
 * - Supports Single hardware-accelerated stream with native loop.
 * - Supports Ambient Mode: blurred, zoomed dynamic backdrop filling all screen ratios without letterboxing.
 */
export function SeamlessVideoBackground({
  src,
  active = true,
  crossfadeDuration = 0,
  className = "",
  onVideoRendered,
  boomerangStart,
  boomerangEnd,
  revealTime,
  onReveal,
  onInitialComplete,
  ambient = false,
  startOnArrival,
  paused = false,
  poster,
  preload = "metadata",
}: SeamlessVideoBackgroundProps) {
  const videoARef = useRef<HTMLVideoElement>(null);
  const videoBRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ambientRef = useRef<HTMLVideoElement>(null);
  const [hasRendered, setHasRendered] = useState(false);

  const onRenderedRef = useRef(onVideoRendered);
  const onInitialCompleteRef = useRef(onInitialComplete);
  const onRevealRef = useRef(onReveal);
  const activeRef = useRef(active);
  const pausedRef = useRef(paused);
  const boomerangActionsRef = useRef<{ resumeOrStart: () => void; pause: () => void } | null>(null);
  useEffect(() => {
    onRenderedRef.current = onVideoRendered;
    onInitialCompleteRef.current = onInitialComplete;
    onRevealRef.current = onReveal;
    activeRef.current = active;
    pausedRef.current = paused;
  });

  const isBoomerang = boomerangStart !== undefined && boomerangEnd !== undefined;
  const isDual = !isBoomerang && crossfadeDuration > 0;

  // -------------------------------------------------------------
  // BOOMERANG MODE: 0s -> 19s, then 19s <-> 16.9s infinite boomerang
  // -------------------------------------------------------------
  useEffect(() => {
    if (!isBoomerang) return;
    const vid = videoARef.current;
    const canvas = canvasRef.current;
    if (!vid || !canvas) return;

    let animId = 0;
    let boomerangTimer: number | null = null;
    let resetTimer: number | null = null;
    let fallbackCleanup: (() => void) | null = null;
    let hasCompletedFirstRun = false;
    let hasTriggeredReveal = false;
    let hasStartedForward = false;
    let isBoomerangRunning = false;
    const frames: ImageBitmap[] = [];
    let frameSeq = 0;
    let renderedNotified = false;

    const clearPendingTimers = () => {
      if (boomerangTimer !== null) {
        window.clearTimeout(boomerangTimer);
        boomerangTimer = null;
      }
      if (resetTimer !== null) {
        window.clearTimeout(resetTimer);
        resetTimer = null;
      }
    };

    const bStart = boomerangStart ?? 16.92;
    const bEnd = boomerangEnd ?? 19;

    const checkRevealTrigger = (currentTime: number) => {
      if (revealTime != null && !hasTriggeredReveal && currentTime >= revealTime) {
        hasTriggeredReveal = true;
        onRevealRef.current?.();
      }
    };

    vid.muted = true;
    vid.defaultMuted = true;
    vid.volume = 0;

    // Video always stays at full opacity (never flashes black)
    vid.style.opacity = "1";
    canvas.style.display = "none";

    let isPrimeCancelled = false;
    const notifyRendered = () => {
      if (!renderedNotified) {
        renderedNotified = true;
        setHasRendered(true);
        onRenderedRef.current?.();
      }
    };

    const onPrimeData = () => {
      notifyRendered();
      if (!isPrimeCancelled && !hasStartedForward && pausedRef.current && !vid.paused) {
        vid.pause();
        if (vid.currentTime > 0.08) {
          vid.currentTime = 0;
        }
      }
    };

    if (vid.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
      notifyRendered();
    } else {
      vid.addEventListener("loadeddata", onPrimeData, { once: true });
      vid.addEventListener("canplay", onPrimeData, { once: true });
    }

    const startBoomerangLoop = () => {
      if (isBoomerangRunning) return;
      isBoomerangRunning = true;

      const activeFrames = frames.filter(Boolean);
      const ctx = canvas.getContext("2d");
      if (!ctx || activeFrames.length < 5) {
        // Fallback: continuous video loop between bStart and bEnd without blanking screen
        const onFallbackTimeUpdate = () => {
          if (!activeRef.current) return;
          if (vid.currentTime >= bEnd) {
            vid.currentTime = bStart;
            vid.play().catch(() => {});
          }
        };
        vid.currentTime = bStart;
        vid.play().catch(() => {});
        vid.addEventListener("timeupdate", onFallbackTimeUpdate);
        fallbackCleanup = () => vid.removeEventListener("timeupdate", onFallbackTimeUpdate);
        return;
      }

      // Draw last frame immediately so canvas has image before being displayed
      canvas.width = vid.videoWidth || 720;
      canvas.height = vid.videoHeight || 1280;
      const lastBmp = activeFrames[activeFrames.length - 1];
      if (lastBmp) {
        ctx.drawImage(lastBmp, 0, 0, canvas.width, canvas.height);
      }

      // Display canvas layered smoothly over the video
      canvas.style.display = "block";

      let frameIdx = activeFrames.length - 1;
      let dir = -1; // Reverse first: end -> start
      let lastTime = performance.now();
      const targetInterval = 1000 / 30; // 30 fps

      const boomerangTick = (now: number) => {
        if (!activeRef.current) {
          animId = requestAnimationFrame(boomerangTick);
          return;
        }

        if (now - lastTime >= targetInterval) {
          lastTime = now;
          const bmp = activeFrames[frameIdx];
          if (bmp) {
            ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
          }

          frameIdx += dir;
          if (frameIdx <= 0) {
            frameIdx = 0;
            dir = 1; // forward
          } else if (frameIdx >= activeFrames.length - 1) {
            frameIdx = activeFrames.length - 1;
            dir = -1; // reverse
          }
        }

        animId = requestAnimationFrame(boomerangTick);
      };

      animId = requestAnimationFrame(boomerangTick);
    };

    const handleFirstRunComplete = () => {
      if (hasCompletedFirstRun) return;
      hasCompletedFirstRun = true;

      // Ensure reveal is triggered if not yet fired
      if (revealTime != null && !hasTriggeredReveal) {
        hasTriggeredReveal = true;
        onRevealRef.current?.();
      }

      // Pause the forward video
      vid.pause();

      // Trigger the choreographed reveal if registered
      onInitialCompleteRef.current?.();

      // Give 100ms for in-flight frame promises to resolve into the array, then launch boomerang
      if (boomerangTimer !== null) {
        window.clearTimeout(boomerangTimer);
      }
      boomerangTimer = window.setTimeout(() => {
        boomerangTimer = null;
        startBoomerangLoop();
      }, 100);
    };

    // Frame capture during forward playback between bStart and bEnd
    let lastCaptureTime = 0;
    const captureLoop = () => {
      if (hasCompletedFirstRun) return;

      const t = vid.currentTime;
      checkRevealTrigger(t);

      if (t >= bStart && t <= bEnd) {
        const now = performance.now();
        if (now - lastCaptureTime >= 30) {
          lastCaptureTime = now;
          if ("createImageBitmap" in window) {
            const currentSeq = frameSeq++;
            createImageBitmap(vid)
              .then((bmp) => {
                // Collect frames for the reverse boomerang
                frames[currentSeq] = bmp;
              })
              .catch(() => {});
          }
        }
      }

      if (t >= bEnd || vid.ended) {
        handleFirstRunComplete();
        return;
      }

      if ("requestVideoFrameCallback" in vid) {
        (vid as any).requestVideoFrameCallback(captureLoop);
      } else {
        animId = requestAnimationFrame(captureLoop);
      }
    };

    const startForwardPlayback = () => {
      clearPendingTimers();
      fallbackCleanup?.();
      fallbackCleanup = null;
      cancelAnimationFrame(animId);
      hasCompletedFirstRun = false;
      hasTriggeredReveal = false;
      hasStartedForward = true;
      isBoomerangRunning = false;
      frames.filter(Boolean).forEach((bmp) => {
        try {
          bmp.close();
        } catch {
          // Ignore close error on unmount or reset
        }
      });
      frames.length = 0;
      frameSeq = 0;
      canvas.style.display = "none";
      vid.style.opacity = "1";

      if (vid.currentTime > 0.08) {
        vid.currentTime = 0;
      }
      vid.play().then(() => notifyRendered()).catch(() => {});
      if (ambientRef.current) {
        if (ambientRef.current.currentTime !== 0) {
          ambientRef.current.currentTime = 0;
        }
        ambientRef.current.play().catch(() => {});
      }

      lastCaptureTime = 0;
      if ("requestVideoFrameCallback" in vid) {
        (vid as any).requestVideoFrameCallback(captureLoop);
      } else {
        animId = requestAnimationFrame(captureLoop);
      }
    };

    const pausePlayback = () => {
      clearPendingTimers();
      fallbackCleanup?.();
      fallbackCleanup = null;
      cancelAnimationFrame(animId);
      // Pause decoding immediately; defer seeking to 0 until after scene dissolve settles so transitions stay silky smooth
      vid.pause();
      ambientRef.current?.pause();
      hasStartedForward = false;
      isBoomerangRunning = false;
      canvas.style.display = "none";
      vid.style.opacity = "1";

      resetTimer = window.setTimeout(() => {
        resetTimer = null;
        if (vid.paused && vid.currentTime !== 0) {
          vid.currentTime = 0;
        }
        if (ambientRef.current?.paused && ambientRef.current.currentTime !== 0) {
          ambientRef.current.currentTime = 0;
        }
      }, 1650);
    };

    boomerangActionsRef.current = {
      resumeOrStart: () => {
        if (!hasStartedForward || isBoomerangRunning || hasCompletedFirstRun) {
          startForwardPlayback();
        } else {
          vid.play().catch(() => {});
        }
      },
      pause: () => {
        if (!hasStartedForward) {
          vid.pause();
        } else {
          pausePlayback();
        }
      },
    };

    let unsubArrival: (() => void) | undefined;
    let unsubOthers: (() => void)[] = [];

    if (startOnArrival) {
      // Hold video paused at 0 until arrival at the target step
      vid.pause();
      vid.currentTime = 0;
      if (ambientRef.current) {
        ambientRef.current.pause();
        ambientRef.current.currentTime = 0;
      }

      unsubArrival = onArrival(startOnArrival, () => {
        startForwardPlayback();
      });

      unsubOthers = STAGE_STEPS.filter((s) => s.id !== startOnArrival).map((s) =>
        onArrival(s.id, () => {
          pausePlayback();
        })
      );
    } else {
      if (activeRef.current && !pausedRef.current) {
        startForwardPlayback();
      } else {
        vid.pause();
        // Silently decode Frame 0 on mobile browsers that defer paused <video> buffering until play()
        if (activeRef.current && pausedRef.current && vid.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
          vid
            .play()
            .then(() => {
              if (!isPrimeCancelled && !hasStartedForward && pausedRef.current) {
                vid.pause();
                if (vid.currentTime > 0.08) {
                  vid.currentTime = 0;
                }
              }
              notifyRendered();
            })
            .catch(() => {});
        }
      }
    }

    const onTimeUpdate = () => {
      if (hasCompletedFirstRun) return;
      checkRevealTrigger(vid.currentTime);
      if (vid.currentTime >= bEnd) {
        handleFirstRunComplete();
      }
    };
    vid.addEventListener("timeupdate", onTimeUpdate);
    vid.addEventListener("ended", handleFirstRunComplete);

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (!hasCompletedFirstRun) vid.pause();
      } else if (activeRef.current && !pausedRef.current) {
        if (!hasCompletedFirstRun) vid.play().catch(() => {});
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      isPrimeCancelled = true;
      boomerangActionsRef.current = null;
      clearPendingTimers();
      fallbackCleanup?.();
      fallbackCleanup = null;
      cancelAnimationFrame(animId);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      vid.removeEventListener("loadeddata", onPrimeData);
      vid.removeEventListener("canplay", onPrimeData);
      vid.removeEventListener("timeupdate", onTimeUpdate);
      vid.removeEventListener("ended", handleFirstRunComplete);
      vid.pause();
      frames.filter(Boolean).forEach((bmp) => {
        try {
          bmp.close();
        } catch {
          // Ignore close error on unmount or reset
        }
      });
      unsubArrival?.();
      unsubOthers.forEach((u) => u());
    };
  }, [isBoomerang, boomerangStart, boomerangEnd, startOnArrival, revealTime]);

  // Toggle paused / active smoothly without tearing down the video setup or frame cache
  useEffect(() => {
    if (!isBoomerang || startOnArrival) return;
    if (active && !paused) {
      boomerangActionsRef.current?.resumeOrStart();
    } else {
      boomerangActionsRef.current?.pause();
    }
  }, [active, isBoomerang, paused, startOnArrival]);

  // -------------------------------------------------------------
  // STANDARD PLAYBACK MODE (Single Player or Dual A/B Crossfade)
  // -------------------------------------------------------------
  useEffect(() => {
    if (isBoomerang) return;
    const vidA = videoARef.current;
    if (!vidA) return;

    let renderedNotified = false;
    vidA.muted = true;
    vidA.defaultMuted = true;
    vidA.volume = 0;

    const notifyRendered = () => {
      if (!renderedNotified) {
        renderedNotified = true;
        setHasRendered(true);
        onRenderedRef.current?.();
      }
    };

    if (vidA.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
      notifyRendered();
    } else {
      vidA.addEventListener("loadeddata", notifyRendered, { once: true });
      vidA.addEventListener("canplay", notifyRendered, { once: true });
    }

    if (!isDual) {
      vidA.style.opacity = "1";
      if (active) {
        vidA.play().then(() => notifyRendered()).catch(() => {});
      } else {
        vidA.pause();
      }

      const onVisibilityChange = () => {
        if (document.hidden) {
          vidA.pause();
        } else if (active) {
          vidA.play().catch(() => {});
        }
      };
      document.addEventListener("visibilitychange", onVisibilityChange);

      return () => {
        document.removeEventListener("visibilitychange", onVisibilityChange);
        vidA.pause();
      };
    }

    const vidB = videoBRef.current;
    if (!vidB) return;

    vidB.muted = true;
    vidB.defaultMuted = true;
    vidB.volume = 0;

    vidA.style.opacity = "1";
    vidB.style.opacity = "0";

    let primaryIndex = 0;
    let isCrossfading = false;
    let secondaryPrimed = false;
    let animId = 0;

    const playPrimary = () => {
      const primary = primaryIndex === 0 ? vidA : vidB;
      primary.play().then(() => notifyRendered()).catch(() => {});
    };

    if (!active) {
      vidA.pause();
      vidB.pause();
      return () => {
        cancelAnimationFrame(animId);
      };
    }

    playPrimary();

    const tick = () => {
      const primary = primaryIndex === 0 ? vidA : vidB;
      const secondary = primaryIndex === 0 ? vidB : vidA;

      if (!isNaN(primary.duration) && primary.duration > 0) {
        const timeRemaining = primary.duration - primary.currentTime;

        if (!secondaryPrimed && timeRemaining <= crossfadeDuration + 0.6) {
          secondaryPrimed = true;
          if (Math.abs(secondary.currentTime) > 0.05) {
            secondary.currentTime = 0;
          }
        }

        if (timeRemaining <= crossfadeDuration && timeRemaining > 0) {
          if (!isCrossfading) {
            isCrossfading = true;
            if (secondary.paused) {
              secondary.play().catch(() => {});
            }
          }

          if (secondary.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
            const elapsed = crossfadeDuration - timeRemaining;
            const linear = Math.min(1, Math.max(0, elapsed / crossfadeDuration));
            const blend = (1 - Math.cos(linear * Math.PI)) / 2;

            primary.style.opacity = String(1 - blend);
            secondary.style.opacity = String(blend);
          }
        } else if (timeRemaining <= 0.08 || primary.ended) {
          if (!isCrossfading) {
            isCrossfading = true;
            if (Math.abs(secondary.currentTime) > 0.05) {
              secondary.currentTime = 0;
            }
            secondary.play().catch(() => {});
          }

          if (secondary.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
            primary.pause();
            primary.style.opacity = "0";
            secondary.style.opacity = "1";

            primaryIndex = primaryIndex === 0 ? 1 : 0;
            isCrossfading = false;
            secondaryPrimed = false;
          }
        }
      }

      animId = requestAnimationFrame(tick);
    };

    animId = requestAnimationFrame(tick);

    const onVisibilityChange = () => {
      if (document.hidden) {
        vidA.pause();
        vidB.pause();
      } else if (active) {
        const primary = primaryIndex === 0 ? vidA : vidB;
        primary.play().catch(() => {});
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      cancelAnimationFrame(animId);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      vidA.pause();
      vidB.pause();
    };
  }, [active, crossfadeDuration, isBoomerang, isDual, src]);

  // -------------------------------------------------------------
  // AMBIENT BLUR BACKGROUND SYNCHRONIZATION
  // -------------------------------------------------------------
  useEffect(() => {
    if (!ambient) return;
    const ambVid = ambientRef.current;
    if (!ambVid) return;

    ambVid.muted = true;
    ambVid.defaultMuted = true;
    ambVid.volume = 0;

    if (active && !startOnArrival && !paused) {
      ambVid.play().catch(() => {});
    } else {
      ambVid.pause();
    }

    const onVisibilityChange = () => {
      if (document.hidden) {
        ambVid.pause();
      } else if (active && !startOnArrival && !paused) {
        ambVid.play().catch(() => {});
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    const vidA = videoARef.current;
    const onVidPlay = () => {
      ambVid.play().catch(() => {});
    };
    const onVidPause = () => {
      ambVid.pause();
    };
    const onVidSeeked = () => {
      if (vidA && Math.abs(ambVid.currentTime - vidA.currentTime) > 0.4) {
        ambVid.currentTime = vidA.currentTime;
      }
    };

    if (vidA) {
      vidA.addEventListener("play", onVidPlay);
      vidA.addEventListener("pause", onVidPause);
      vidA.addEventListener("seeked", onVidSeeked);
    }

    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      if (vidA) {
        vidA.removeEventListener("play", onVidPlay);
        vidA.removeEventListener("pause", onVidPause);
        vidA.removeEventListener("seeked", onVidSeeked);
      }
      ambVid.pause();
    };
  }, [active, ambient, src, startOnArrival, paused]);

  return (
    <div
      className={`seamless-video ${ambient ? "seamless-video--has-ambient seamless-video--ambient-white" : ""} ${hasRendered ? "is-rendered" : ""} ${className}`.trim()}
      aria-hidden="true"
    >
      {poster && (
        <img
          src={poster}
          alt=""
          aria-hidden="true"
          className={`seamless-video__poster ${hasRendered ? "is-hidden" : ""}`}
          loading="eager"
          decoding="sync"
        />
      )}
      {ambient && (
        <>
          <video
            ref={ambientRef}
            src={src}
            muted
            loop
            playsInline
            autoPlay={!startOnArrival && !paused}
            preload="metadata"
            disablePictureInPicture
            disableRemotePlayback
            aria-hidden="true"
            className="seamless-video__ambient"
          />
          <div className="seamless-video__ambient-overlay" aria-hidden="true" />
        </>
      )}
      <video
        ref={videoARef}
        src={src}
        poster={poster}
        muted
        loop={!isDual && !isBoomerang}
        playsInline
        autoPlay={!startOnArrival && !paused}
        preload={preload}
        disablePictureInPicture
        disableRemotePlayback
        className="seamless-video__media"
      />
      {isDual && (
        <video
          ref={videoBRef}
          src={src}
          muted
          playsInline
          preload={hasRendered ? preload : "metadata"}
          disablePictureInPicture
          disableRemotePlayback
          className="seamless-video__media"
        />
      )}
      {isBoomerang && (
        <canvas
          ref={canvasRef}
          className="seamless-video__canvas"
        />
      )}
    </div>
  );
}
