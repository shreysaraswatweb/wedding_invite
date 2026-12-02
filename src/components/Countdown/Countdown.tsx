import { useState } from "react";
import { useCountdown } from "../../hooks/useCountdown";
import "./Countdown.css";

type CountdownProps = {
  /** ISO 8601 instant with offset, e.g. "2027-01-01T00:00:00+05:30". */
  target: string;
  /** Shown in place of the numbers once the target has passed. */
  completeMessage: string;
  reducedMotion: boolean;
  className?: string;
};

const UNITS = [
  { key: "days", label: "Days", singular: "day" },
  { key: "hours", label: "Hours", singular: "hour" },
  { key: "minutes", label: "Minutes", singular: "minute" },
  { key: "seconds", label: "Seconds", singular: "second" },
] as const;

/**
 * One character of a number. When it changes, the old glyph dissolves away as
 * the new one settles in; unchanged characters stay still.
 */
function Digit({ char, animate }: { char: string; animate: boolean }) {
  const [state, setState] = useState<{
    current: string;
    leaving: string | null;
    swapId: number;
  }>({ current: char, leaving: null, swapId: 0 });

  if (state.current !== char) {
    setState({
      current: char,
      leaving: animate ? state.current : null,
      swapId: state.swapId + 1,
    });
  }

  return (
    <span className="countdown__digit">
      {state.leaving ? (
        <span
          key={`out-${state.swapId}`}
          className="countdown__glyph countdown__glyph--out"
          onAnimationEnd={() =>
            setState((prev) => (prev.leaving ? { ...prev, leaving: null } : prev))
          }
        >
          {state.leaving}
        </span>
      ) : null}
      <span
        key={`in-${state.current}-${state.swapId}`}
        className={`countdown__glyph ${state.leaving ? "countdown__glyph--in" : ""}`.trim()}
      >
        {state.current}
      </span>
    </span>
  );
}

export function Countdown({ target, completeMessage, reducedMotion, className = "" }: CountdownProps) {
  const remaining = useCountdown(target);

  if (remaining.done) {
    return (
      <div className={`countdown countdown--done ${className}`.trim()}>
        <p className="countdown__message">{completeMessage}</p>
      </div>
    );
  }

  // Screen readers get a calm summary (no per-second chatter); role="timer" is not announced live.
  const summary = UNITS.slice(0, 3)
    .map(({ key, singular }) => {
      const n = remaining[key];
      return `${n} ${singular}${n === 1 ? "" : "s"}`;
    })
    .join(", ");

  return (
    <div className={`countdown ${className}`.trim()} role="timer" aria-live="off" aria-label={`${summary} to go`}>
      {UNITS.map(({ key, label }, index) => {
        const value = String(remaining[key]).padStart(2, "0");
        return (
          <div key={key} className="countdown__unit" aria-hidden="true">
            {index > 0 ? <span className="countdown__rule" /> : null}
            <span className="countdown__value">
              {value.split("").map((char, i) => (
                // Keyed from the right so a days count dropping from 100 to 99 doesn't shift keys.
                <Digit key={value.length - i} char={char} animate={!reducedMotion} />
              ))}
            </span>
            <span className="countdown__label">{label}</span>
          </div>
        );
      })}
    </div>
  );
}
