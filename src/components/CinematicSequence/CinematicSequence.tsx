import { useCallback, useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { invitation } from "../../config/invitation";
import { markExternalReturnStep } from "../../stage/stepPersistence";
import { haptic } from "../../utils/haptic";
import { useSceneScroll } from "../../animations/useSceneScroll";
import { Countdown } from "../Countdown/Countdown";
import { OrnamentDivider } from "../OrnamentDivider/OrnamentDivider";
import { ScratchCard } from "../ScratchCard/ScratchCard";
import { SeamlessVideoBackground } from "./SeamlessVideoBackground";
import countdownVideo from "../../assests/videos/gemini_generated_video_15ad4f22.mp4";
import video1 from "../../assests/wedding_invite_assests/1.mp4";
import image2 from "../../assests/wedding_invite_assests/2.jpg";
import video3 from "../../assests/wedding_invite_assests/3.mp4";
import video4 from "../../assests/wedding_invite_assests/4.mp4";
import video5 from "../../assests/wedding_invite_assests/5.mp4";
import "./CinematicSequence.css";

function CopyableDates({ label, dateTime }: { label: string; dateTime: string }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(label);
      setCopied(true);
      haptic(10);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      /* Clipboard can be denied; the dates remain visible. */
    }
  };

  return (
    <button
      type="button"
      className="scene-two__dates-btn"
      onClick={copy}
      aria-label={copied ? "Dates copied" : `Copy the wedding dates, ${label}`}
    >
      <time className="scene-two__dates" dateTime={dateTime}>
        {copied ? "Copied" : label}
      </time>
    </button>
  );
}

function DirectionsCapsule({
  className,
  iconClassName,
  href,
  ariaLabel,
  stepIndex,
}: {
  className: string;
  iconClassName: string;
  href: string;
  ariaLabel: string;
  stepIndex: number;
}) {
  return (
    <a
      className={`scene-directions ${className}`}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={ariaLabel}
      onClick={() => markExternalReturnStep(stepIndex)}
    >
      <svg
        className={`scene-directions__icon ${iconClassName}`}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        focusable="false"
      >
        <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
      </svg>
      <span>GET DIRECTIONS</span>
    </a>
  );
}

type CinematicSequenceProps = {
  active: boolean;
  activeStep?: number;
  initialStep?: number;
  /** The stage is active and ready in front of the guest. */
  settled: boolean;
  reducedMotion: boolean;
  /** The fixed stage this scene is a layer of. */
  stage: RefObject<HTMLElement | null>;
  onHeroReveal?: () => void;
};

export function CinematicSequence({
  active,
  activeStep = 0,
  initialStep = 0,
  settled,
  reducedMotion,
  stage,
  onHeroReveal,
}: CinematicSequenceProps) {
  const rootRef = useRef<HTMLElement>(null);
  const ganeshaImgRef = useRef<HTMLImageElement>(null);
  const [videoRendered, setVideoRendered] = useState(initialStep > 0);
  const [videoWaitTimedOut, setVideoWaitTimedOut] = useState(initialStep > 0);
  const [ganeshaAssetsReady, setGaneshaAssetsReady] = useState(initialStep > 0);
  const [videoCompleted, setVideoCompleted] = useState(initialStep > 0);
  const [video1Paused, setVideo1Paused] = useState(initialStep === 0);
  const [ganeshaReady, setGaneshaReady] = useState(initialStep > 0);
  const [ganeshaFading, setGaneshaFading] = useState(initialStep > 0);
  const [ganeshaGone, setGaneshaGone] = useState(initialStep > 0);
  const { wedding, coupleDetails, countdown } = invitation;
  const framed = Boolean(countdown.artAspect);
  // "Countdown to Forever" → main word, a small linking word ("to"), and the rest.
  const [headingMain, ...headingWords] = countdown.title.split(" ");
  const headingLink = headingWords.length > 1 && headingWords[0].length <= 3 ? headingWords[0] : "";
  const headingRest = (headingLink ? headingWords.slice(1) : headingWords).join(" ");
  const frameStyle = { "--art-aspect": countdown.artAspect } as CSSProperties;
  const countdownActive = active && activeStep === 2;
  const haldiActive = active && activeStep === 3;

  useEffect(() => {
    if (!active || initialStep > 0) return;

    let cancelled = false;
    let imgCleanup: (() => void) | undefined;
    const readyPromises: Promise<unknown>[] = [];

    const img = ganeshaImgRef.current;
    if (img) {
      if (img.complete && img.naturalWidth > 0) {
        if (typeof img.decode === "function") {
          readyPromises.push(img.decode().catch(() => {}));
        }
      } else {
        readyPromises.push(
          new Promise<void>((resolve) => {
            const onDone = () => {
              if (typeof img.decode === "function") {
                img.decode().catch(() => {}).finally(resolve);
              } else {
                resolve();
              }
            };
            const onError = () => resolve();
            img.addEventListener("load", onDone, { once: true });
            img.addEventListener("error", onError, { once: true });
            imgCleanup = () => {
              img.removeEventListener("load", onDone);
              img.removeEventListener("error", onError);
            };
          }),
        );
      }
    }

    if (document.fonts && typeof document.fonts.load === "function") {
      readyPromises.push(document.fonts.load('700 1em "Amita"').catch(() => {}));
    }

    const timeout = new Promise<void>((resolve) => {
      window.setTimeout(resolve, 900);
    });

    Promise.race([Promise.all(readyPromises), timeout]).then(() => {
      if (!cancelled) {
        setGaneshaAssetsReady(true);
      }
    });

    return () => {
      cancelled = true;
      imgCleanup?.();
    };
  }, [active, initialStep]);

  useEffect(() => {
    if (!active || initialStep > 0 || videoRendered) return;
    const capTimer = window.setTimeout(() => {
      setVideoWaitTimedOut(true);
    }, 1400);
    return () => {
      window.clearTimeout(capTimer);
    };
  }, [active, initialStep, videoRendered]);

  useEffect(() => {
    if (!active || initialStep > 0 || ganeshaReady) return;
    if (!ganeshaAssetsReady || (!videoRendered && !videoWaitTimedOut)) return;

    // Wait two painted frames at opacity:0 so both Ganeshji and video backdrop always fade in together smoothly
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        setGaneshaReady(true);
      });
    });

    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
    };
  }, [active, initialStep, ganeshaAssetsReady, videoRendered, videoWaitTimedOut, ganeshaReady]);

  useEffect(() => {
    if (!active || initialStep > 0 || !ganeshaReady) return;

    const fadeTimer = window.setTimeout(() => {
      setGaneshaFading(true);
    }, 2800);
    const playTimer = window.setTimeout(() => {
      setVideo1Paused(false);
    }, 3700);
    const removeTimer = window.setTimeout(() => {
      setGaneshaGone(true);
    }, 5200);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(playTimer);
      window.clearTimeout(removeTimer);
    };
  }, [active, initialStep, ganeshaReady]);

  const handleVideoRendered = useCallback(() => {
    setVideoRendered(true);
  }, []);

  const handleVideoCompleted = useCallback(() => {
    setVideoCompleted(true);
    onHeroReveal?.();
  }, [onHeroReveal]);

  useSceneScroll({
    root: rootRef,
    stage,
    enabled: active,
    settled,
    reducedMotion,
    videoRendered,
    videoCompleted,
  });

  return (
    <section
      ref={rootRef}
      className={`cinema stage__layer ${active ? "is-active" : ""}`}
      data-stage-scene="cinema"
      aria-label="Wedding title sequence"
      aria-hidden={!active}
      inert={!active}
    >
      <div className="cinema__viewport">
        {/* Page 1 (Vaibhav & Sanskruti - Video 1): Paused ~2.8s while Ganeshji displays -> 19s forward -> Reveal logo & text at 15s -> Boomerang loop at 16.92s-19.0s */}
        <div className="scene-bg scene-bg--one">
          <SeamlessVideoBackground
            src={video1}
            active={active}
            className={ganeshaReady ? "is-opening-ready" : ""}
            preload="auto"
            paused={initialStep === 0 ? video1Paused : activeStep !== 0}
            revealTime={15.0}
            onReveal={handleVideoCompleted}
            boomerangStart={16.92}
            boomerangEnd={19.0}
            onInitialComplete={handleVideoCompleted}
            onVideoRendered={handleVideoRendered}
          />
        </div>
        {/* Centered Ganeshji mantra & artwork shown during the initial pause + gentle blur dissolve */}
        {active && !ganeshaGone && (
          <div
            className={`scene-ganesha ${ganeshaReady ? "is-ready" : ""} ${ganeshaFading ? "is-fading" : ""}`}
            aria-hidden="true"
          >
            <div className="scene-ganesha__content">
              <div className="scene-ganesha__halo" />
              <p className="scene-ganesha__mantra">
                <span className="scene-ganesha__word scene-ganesha__word--vermillion">•॥</span>
                <span className="scene-ganesha__word scene-ganesha__word--saffron">श्री</span>
                <span className="scene-ganesha__word scene-ganesha__word--vermillion">गणेशाय</span>
                <span className="scene-ganesha__word scene-ganesha__word--saffron">नमः</span>
                <span className="scene-ganesha__word scene-ganesha__word--vermillion">॥•</span>
              </p>
              <div className="scene-ganesha__wrap">
                <img
                  ref={ganeshaImgRef}
                  src="/images/ganeshji.png"
                  alt=""
                  width={552}
                  height={807}
                  className="scene-ganesha__img"
                  loading="eager"
                  decoding="sync"
                />
              </div>
              <div className="scene-ganesha__shloka">
                <p className="scene-ganesha__shloka-line">
                  वक्रतुण्ड महाकाय सूर्यकोटि समप्रभः
                </p>
                <p className="scene-ganesha__shloka-line">
                  निर्विघ्नं कुरु मे देव सर्वकार्येषु सर्वदा
                </p>
              </div>
            </div>
          </div>
        )}
        {/* Page 2 (Wedding Invitation): 2.jpg background */}
        <div className="scene-bg scene-bg--card">
          <img
            src={image2}
            alt="Invitation background"
            className="scene-bg__image"
            loading="eager"
          />
        </div>
        {/* Page 3 (Countdown & Scratch): Seamless looping video background */}
        <div className="scene-bg scene-bg--two">
          <SeamlessVideoBackground
            src={countdownVideo}
            active={countdownActive}
            preload={(videoRendered && ganeshaGone) || activeStep >= 1 ? "auto" : "metadata"}
            crossfadeDuration={1.4}
          />
        </div>
        {/* Page 4 (Video 3): 3.mp4 background with ambient blurred fill */}
        <div className="scene-bg scene-bg--three">
          <SeamlessVideoBackground
            src={video3}
            active={haldiActive}
            preload={activeStep >= 2 ? "auto" : "metadata"}
            crossfadeDuration={1.4}
            ambient={true}
          />
        </div>
        {/* Page 5 (Video 4): 4.mp4 background with ambient blurred fill, start on arrival at 0s, boomerang last 1-2s */}
        <div className="scene-bg scene-bg--four">
          <SeamlessVideoBackground
            src={video4}
            active={active}
            startOnArrival="ceremony-four"
            boomerangStart={6.8}
            boomerangEnd={8.45}
            ambient={true}
          />
        </div>
        {/* Page 6 (Video 5): 5.mp4 background with ambient blurred fill, start on arrival at 0s, boomerang last 3s */}
        <div className="scene-bg scene-bg--five">
          <SeamlessVideoBackground
            src={video5}
            active={active}
            startOnArrival="ceremony-five"
            boomerangStart={7.33}
            boomerangEnd={10.33}
            ambient={true}
          />
        </div>

        {/* All of this scene's text: faded out by the stage as the next scene arrives. */}
        <div className="cinema__copy" data-stage-copy>
          {/* Top-Center Hero: Logo, Bride & Groom Names, "ARE GETTING MARRIED" */}
          <div className="scene-hero" aria-labelledby="scene-hero-title">
            <img
              className="scene-logo"
              src={invitation.logo}
              alt="VS monogram with peacocks"
            />
            <h1 id="scene-hero-title" className="scene-hero__names">
              <span className="scene-hero__name scene-hero__name--first">{invitation.coupleNames.first}</span>
              <span className="scene-hero__amp">&amp;</span>
              <span className="scene-hero__name scene-hero__name--second">{invitation.coupleNames.second}</span>
            </h1>
            <p className="scene-hero__married">
              {invitation.coupleNames.invitationLine}
            </p>
          </div>

          {/* Formal Wedding Invitation Card (Page 2) */}
          <div className="scene-formal-card" aria-label="Formal Wedding Invitation">
            <p className="scene-formal-card__blessing">
              Every Beautiful Beginning Has A Family Behind It And Today With Their Love And Blessings, We Begin A Beautiful New Chapter
            </p>

            <div className="scene-formal-card__couple">
              <div className="scene-formal-card__person">
                <h2 className="scene-formal-card__name">{coupleDetails.groom.name}</h2>
                <p className="scene-formal-card__parents">
                  <span>{coupleDetails.groom.relationPrefix} {coupleDetails.groom.parentOne} &amp;</span>
                  <span>{coupleDetails.groom.parentTwo}</span>
                </p>
              </div>

              <span className="scene-formal-card__amp">&amp;</span>

              <div className="scene-formal-card__person">
                <h2 className="scene-formal-card__name">{coupleDetails.bride.name}</h2>
                <p className="scene-formal-card__parents">
                  <span>{coupleDetails.bride.relationPrefix} {coupleDetails.bride.parentOne} &amp;</span>
                  <span>{coupleDetails.bride.parentTwo}</span>
                </p>
              </div>
            </div>
          </div>

          <div
            className={`scene-copy scene-copy--two ${framed ? "scene-copy--framed" : ""}`.trim()}
            style={framed ? frameStyle : undefined}
          >
            <div className="scene-two__inner">
              {/* Above the centre: invitation line and the scratch-to-reveal dates. */}
              <div className="scene-two__lead">
                {countdown.kicker ? <p className="scene-kicker">{countdown.kicker}</p> : null}
                {/* Typographic lockup: "COUNTDOWN" in spaced capitals over an italic "to Forever". */}
                <h2 className="scene-title scene-title--second scene-two__heading">
                  <span className="scene-two__heading-main">{headingMain}</span>{" "}
                  <span className="scene-two__heading-tail">
                    {headingLink ? <span className="scene-two__heading-link">{headingLink}</span> : null}
                    {headingLink ? " " : null}
                    {headingRest}
                  </span>
                </h2>
                {countdown.supportingText ? <p className="scene-support">{countdown.supportingText}</p> : null}
                <OrnamentDivider className="scene-two__divider" />
                <ScratchCard
                  className="scene-two__scratch"
                  prompt={wedding.scratchLabel}
                  revealLabel={`${wedding.scratchLabel}: reveal the wedding dates`}
                  announcement={`The wedding is on ${wedding.datesLabel}.`}
                  reducedMotion={reducedMotion}
                >
                  <CopyableDates label={wedding.datesLabel} dateTime={wedding.startsAt} />
                </ScratchCard>
              </div>
              {/* The centre of the screen: the countdown, highlighted. */}
              <div className="scene-two__countdown-panel">
                <Countdown
                  className="scene-two__countdown"
                  target={wedding.startsAt}
                  completeMessage={wedding.celebrationMessage}
                  reducedMotion={reducedMotion}
                />
              </div>
            </div>
          </div>

          {/* Page 4: Haldi Ceremony with 3.mp4 background */}
          <div
            className="scene-copy scene-copy--three"
            aria-label="Haldi Ceremony Invitation"
          >
            <div className="scene-haldi">
              <h2 className="scene-haldi__title">Haldi</h2>

              <p className="scene-haldi__date">31st December, 2026</p>

              <img
                className="scene-haldi__divider"
                src="/images/haldi-divider.png"
                alt=""
                aria-hidden="true"
              />

              <p className="scene-haldi__day">
                <span>THURSDAY</span>
                <span>AT</span>
              </p>

              <address className="scene-haldi__venue">
                <span>SHRI NILESH NACHANKAR, 88,</span>
                <span>SHIVKRUPA NIWAS, INDIRA DEVI TOWN,</span>
                <span>WATHODA LAYOUT, NAGPUR</span>
              </address>

              <p className="scene-haldi__time">7:30 PM ONWARDS</p>

              <DirectionsCapsule
                className="scene-haldi__directions"
                iconClassName="scene-haldi__directions-icon"
                href="https://maps.app.goo.gl/BYWBTCGawCotxKJ86"
                ariaLabel="Get directions to Haldi ceremony venue on Google Maps (opens in a new tab)"
                stepIndex={3}
              />
            </div>
          </div>

          {/* Page 5: Wedding Ceremony with 4.mp4 background */}
          <div
            className="scene-copy scene-copy--four"
            aria-label="Wedding Ceremony Invitation"
          >
            <div className="scene-wedding">
              <h2 className="scene-wedding__title">Wedding</h2>
              <p className="scene-wedding__date">1st January, 2027</p>
              <div className="scene-wedding__divider" aria-hidden="true" />
              <div className="scene-wedding__day">
                <span>FRIDAY</span>
                <span className="scene-wedding__at">AT</span>
              </div>
              <address className="scene-wedding__venue">
                <span>QUEENS LAND CELEBRATION LAWN &amp;</span>
                <span>BANQUET, NAGPUR</span>
              </address>
              <p className="scene-wedding__time">6:35 PM</p>
              <DirectionsCapsule
                className="scene-wedding__directions"
                iconClassName="scene-wedding__directions-icon"
                href="https://www.google.com/maps/search/?api=1&query=Queens+Land+Celebration+Lawn+%26+Banquet+Nagpur"
                ariaLabel="Get directions to Wedding ceremony venue on Google Maps (opens in a new tab)"
                stepIndex={4}
              />
            </div>
          </div>

          {/* Page 6: Reception with 5.mp4 background */}
          <div
            className="scene-copy scene-copy--five"
            aria-label="Wedding Reception Invitation"
          >
            <div className="scene-reception">
              <h2 className="scene-reception__title">Reception</h2>
              <p className="scene-reception__date">3rd January, 2027</p>
              <div className="scene-reception__divider" aria-hidden="true" />
              <div className="scene-reception__day">
                <span>SUNDAY</span>
                <span className="scene-reception__at">AT</span>
              </div>
              <address className="scene-reception__venue">
                <span>LAMBA CELEBRATION, KAMPTEE ROAD,</span>
                <span>NAGPUR</span>
              </address>
              <p className="scene-reception__time">7:30 PM ONWARDS</p>
              <DirectionsCapsule
                className="scene-reception__directions"
                iconClassName="scene-reception__directions-icon"
                href="https://www.google.com/maps/search/?api=1&query=Lamba+Celebration+Kamptee+Road+Nagpur"
                ariaLabel="Get directions to Reception venue on Google Maps (opens in a new tab)"
                stepIndex={5}
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
