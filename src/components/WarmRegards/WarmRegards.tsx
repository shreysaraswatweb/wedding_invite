import { useLayoutEffect, useRef, type RefObject } from "react";
import gsap from "gsap";
import { onArrival, onBeforeArrive } from "../../stage/arrival";
import cardBg from "../../assests/wedding_invite_assests/2.jpg";
import peacockLogo from "/images/vs-peacock-logo.png";
import namasteLotus from "/images/namaste-lotus.png";
import "./WarmRegards.css";

type WarmRegardsProps = {
  active: boolean;
  reducedMotion: boolean;
  stage: RefObject<HTMLElement | null>;
};

export function WarmRegards({ active, reducedMotion }: WarmRegardsProps) {
  const rootRef = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const el = rootRef.current;
    if (!el) return;

    const ctx = gsap.context(() => {
      const q = gsap.utils.selector(el);
      const crest = q(".warm-regards__crest");
      const messageLines = q(".warm-regards__message > span");
      const subhead = q(".warm-regards__subhead");
      const family = q(".warm-regards__family");
      const lotus = q(".warm-regards__lotus");
      const allItems = [crest, ...messageLines, subhead, family, lotus];

      const tl = gsap.timeline({ paused: true, defaults: { ease: "power2.out" } });

      if (!reducedMotion) {
        tl.fromTo(
          crest,
          { opacity: 0, y: 12, scale: 0.95, filter: "blur(10px)" },
          { opacity: 1, y: 0, scale: 1, filter: "blur(0px)", duration: 0.65 },
          0,
        )
          .fromTo(
            messageLines,
            { opacity: 0, y: 12, filter: "blur(10px)" },
            { opacity: 1, y: 0, filter: "blur(0px)", duration: 0.55, stagger: 0.09 },
            0.22,
          )
          .fromTo(
            subhead,
            { opacity: 0, y: 10, filter: "blur(10px)" },
            { opacity: 1, y: 0, filter: "blur(0px)", duration: 0.55 },
            0.62,
          )
          .fromTo(
            family,
            { opacity: 0, y: 12, scale: 0.97, filter: "blur(10px)" },
            { opacity: 1, y: 0, scale: 1, filter: "blur(0px)", duration: 0.65 },
            0.82,
          )
          .fromTo(
            lotus,
            { opacity: 0, y: 12, scale: 0.94, filter: "blur(10px)" },
            { opacity: 1, y: 0, scale: 1, filter: "blur(0px)", duration: 0.65 },
            1.05,
          )
          .set(allItems, { clearProps: "transform,filter" });
      } else {
        tl.fromTo(allItems, { opacity: 0 }, { opacity: 1, duration: 0.4, stagger: 0.05 });
      }

      const unsubBefore = onBeforeArrive("warm-regards", () => {
        tl.pause(0);
      });

      const unsub = onArrival("warm-regards", () => {
        tl.restart();
      });

      return () => {
        tl.kill();
        unsubBefore();
        unsub();
      };
    }, rootRef);

    return () => ctx.revert();
  }, [reducedMotion]);

  return (
    <section
      ref={rootRef}
      className="warm-regards stage__layer"
      data-stage-scene="warm-regards"
      aria-label="With Warm Regards - The Nachankar Family"
      aria-hidden={!active}
      inert={!active}
    >
      <img
        className="warm-regards__backdrop"
        src={cardBg}
        alt=""
        aria-hidden="true"
        loading="eager"
        decoding="sync"
      />
      <div className="warm-regards__veil" />

      <div className="warm-regards__inner" data-stage-copy>
        <header className="warm-regards__header">
          <img
            className="warm-regards__crest"
            src={peacockLogo}
            alt="Royal Peacock Crest"
            aria-hidden="true"
            loading="eager"
            decoding="sync"
          />
        </header>

        <div className="warm-regards__body">
          <h2 className="warm-regards__message">
            <span>YOUR PRESENCE MADE</span>
            <span>OUR CELEBRATION</span>
            <span>MORE SPECIAL</span>
          </h2>

          <p className="warm-regards__subhead">WITH WARM REGARDS</p>

          <p className="warm-regards__family">The Nachankar Family</p>
        </div>

        <footer className="warm-regards__footer">
          <img
            className="warm-regards__lotus"
            src={namasteLotus}
            alt="Pranam Namaste Lotus"
            aria-hidden="true"
            loading="eager"
            decoding="sync"
          />
        </footer>
      </div>
    </section>
  );
}
