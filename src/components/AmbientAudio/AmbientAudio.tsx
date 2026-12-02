import { useCallback, useEffect, useRef, useState } from "react";
import { invitation } from "../../config/invitation";

const UNLOCK_GESTURE_EVENTS = ["pointerup", "touchend", "click", "keydown"] as const;

/**
 * Self-contained background wedding song controller & floating sound toggle.
 * Starts silently muted until autoplay succeeds (or guest interacts), preventing
 * an initial "playing -> muted" icon blink or Stage re-renders on mobile load.
 */
export function AmbientAudio() {
  const songRef = useRef<HTMLAudioElement>(null);
  const [muted, setMuted] = useState(true);
  const [settled, setSettled] = useState(false);
  const userMutedRef = useRef(false);
  const inFlightPlayRef = useRef(false);
  const seekListenerAttachedRef = useRef(false);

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
      if (!audio || userMutedRef.current || inFlightPlayRef.current) return;

      const attempt = (allowRetry: boolean) => {
        if (userMutedRef.current || inFlightPlayRef.current) return;
        inFlightPlayRef.current = true;
        audio.muted = false;
        seekToStart();

        audio
          .play()
          .then(() => {
            inFlightPlayRef.current = false;
            setMuted(false);
            setSettled(true);
            onUnlocked?.();
          })
          .catch((err: unknown) => {
            inFlightPlayRef.current = false;
            setSettled(true);
            if (userMutedRef.current || !audio.paused) return;
            const name = err instanceof Error ? err.name : "";
            if (name === "NotAllowedError") {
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
    setSettled(true);

    if (!muted) {
      userMutedRef.current = true;
      audio.muted = true;
      audio.pause();
      setMuted(true);
    } else {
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

  useEffect(() => {
    const audio = songRef.current;
    if (!audio) return;

    const onPlay = () => {
      setMuted(audio.muted);
      setSettled(true);
    };
    const onPause = () => {
      if (userMutedRef.current || (audio.paused && !audio.ended)) {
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
    audio.currentTime = invitation.song.startSeconds;
    if (!userMutedRef.current) {
      audio.play().catch(() => {
        audio.currentTime = 0;
        void audio.play();
      });
    }
  };

  useEffect(() => {
    const audio = songRef.current;
    if (!audio) return;

    const settleTimer = window.setTimeout(() => {
      setSettled(true);
    }, 160);

    const cleanup = () => {
      UNLOCK_GESTURE_EVENTS.forEach((ev) => {
        window.removeEventListener(ev, unlockOnGesture, true);
      });
    };

    const unlockOnGesture = (e: Event) => {
      if (userMutedRef.current || (!audio.paused && !audio.muted)) {
        cleanup();
        return;
      }

      const target = e.target as HTMLElement | null;
      if (target?.closest(".sound-toggle")) {
        return;
      }

      playWithSound(cleanup);
    };

    playWithSound(cleanup);

    UNLOCK_GESTURE_EVENTS.forEach((ev) => {
      window.addEventListener(ev, unlockOnGesture, { capture: true, passive: true });
    });

    return () => {
      window.clearTimeout(settleTimer);
      cleanup();
    };
  }, [playWithSound]);

  return (
    <>
      <audio
        ref={songRef}
        src={invitation.song.src}
        preload="auto"
        onEnded={handleSongEnded}
      />
      <button
        type="button"
        className={`sound-toggle ${muted ? "is-muted" : "is-playing"} ${settled ? "" : "is-pending"}`.trim()}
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
    </>
  );
}
