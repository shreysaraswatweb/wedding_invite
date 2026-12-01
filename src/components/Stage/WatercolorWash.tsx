import { useEffect, useRef } from "react";
import {
  createInkWashController,
  registerInkWashController,
  unregisterInkWashController,
} from "./inkWashEngine";
import "./WatercolorWash.css";

/**
 * Expanding organic ink-blot watercolor wash transition overlay driven by `useStageTransitions`.
 * Layer order:
 * 1. `.stage-wash__canvas`: Textured grey-blue watercolor ink blots (`#8e9bab` / `#6f7f93` /
 *    `#b9c3cf`) expanding across white cotton paper while carving the incoming scene cleanly
 *    behind the expanding ink halo via `destination-out`.
 * 2. `.stage-wash__white`: Warm white dip veil sitting above the canvas (`z-index: 2`) so the
 *    outgoing scene (or any interrupted transition) always fades cleanly to white before reveal.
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
      <div className="stage-wash__white" />
    </div>
  );
}
