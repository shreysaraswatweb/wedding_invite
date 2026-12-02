import { useEffect, useRef } from "react";
import {
  createInkWashController,
  registerInkWashController,
  unregisterInkWashController,
} from "./inkWashEngine";
import "./WatercolorWash.css";

/**
 * Destination-tinted watercolor ink-blot dissolve overlay driven across page cross-dissolves.
 * Matches the ink hue to the target chapter (`toStep`) on both forward and backward scrolls,
 * swelling softly without flashing an opaque white curtain.
 */
export function WatercolorWash() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const controller = createInkWashController(canvas);
    registerInkWashController(canvas, controller);

    return () => {
      unregisterInkWashController(canvas);
      controller.dispose();
    };
  }, []);

  return (
    <div className="stage-wash" aria-hidden="true">
      <canvas ref={canvasRef} className="stage-wash__canvas" />
    </div>
  );
}
