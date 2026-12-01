/**
 * Procedural Watercolor Ink-Blot Transition Engine.
 *
 * Produces a soft, muted, semi-translucent grey-blue watercolor ink reveal
 * (#6e7d90 / #566578 / #8494a7 over soft stone paper #dce2e8) and varies its
 * spatial growth pattern + blob harmonics on every single scroll transition.
 */

export type InkWashController = {
  prepare: (seed: number, patternIndex?: number) => void;
  render: (m: number) => void;
  clear: () => void;
  dispose: () => void;
};

const controllerRegistry = new WeakMap<HTMLCanvasElement, InkWashController>();

export function registerInkWashController(
  canvas: HTMLCanvasElement,
  controller: InkWashController,
) {
  controllerRegistry.set(canvas, controller);
}

export function getInkWashController(canvas: HTMLCanvasElement | null) {
  return canvas ? controllerRegistry.get(canvas) ?? null : null;
}

export function unregisterInkWashController(canvas: HTMLCanvasElement) {
  controllerRegistry.delete(canvas);
}

type BlotSeed = {
  x: number;
  y: number;
  r: number;
  delay: number;
  phases: [number, number, number, number];
  amps: [number, number, number, number];
  freqs: [number, number, number, number];
  stretchX: number;
  stretchY: number;
  rot: number;
  driftDir: number;
};

type DropSeed = {
  blot: BlotSeed;
  angle: number;
  distFactor: number;
  rx: number;
  ry: number;
  delay: number;
  fadeEnd: number;
};

const clamp = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v));
const easeOutQuad = (t: number) => 1 - (1 - t) * (1 - t);
const smoothstep = (t: number) => t * t * (3 - 2 * t);

function createRng(initialSeed: number) {
  let state = Math.max(1, Math.abs(Math.floor(initialSeed)) % 2147483646);
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

export function createInkWashController(canvas: HTMLCanvasElement): InkWashController {
  const ctx = canvas.getContext("2d");

  const paperCanvas = document.createElement("canvas");
  const paperCtx = paperCanvas.getContext("2d");

  const inkTexCanvas = document.createElement("canvas");
  const inkTexCtx = inkTexCanvas.getContext("2d");

  const inkMaskCanvas = document.createElement("canvas");
  const inkMaskCtx = inkMaskCanvas.getContext("2d");

  const revealMaskCanvas = document.createElement("canvas");
  const revealMaskCtx = revealMaskCanvas.getContext("2d");

  let bufW = 0;
  let bufH = 0;
  let currentSeed = 42;
  let currentPattern = 0;
  let blots: BlotSeed[] = [];
  let drops: DropSeed[] = [];

  const computeBufferSize = () => {
    const rect = canvas.getBoundingClientRect();
    const vw = rect.width || window.innerWidth || 390;
    const vh = rect.height || window.innerHeight || 844;
    const aspect = vh / Math.max(1, vw);

    let w = Math.round(vw * Math.min(window.devicePixelRatio || 1, 1.2));
    w = clamp(w, 300, 480);
    let h = Math.round(w * aspect);
    if (h > 880) {
      h = 880;
      w = Math.max(240, Math.round(h / Math.max(0.25, aspect)));
    }
    return { w, h };
  };

  const buildPaperAndInkTextures = (w: number, h: number, seed: number) => {
    const rand = createRng(seed * 31 + 17);

    // 1. Soft muted mist-paper base (#d2d9e1 -> #b6c0cb, gentle & glare-free)
    if (paperCtx) {
      paperCanvas.width = w;
      paperCanvas.height = h;
      const veilGrad = paperCtx.createRadialGradient(
        w * (0.35 + rand() * 0.3),
        h * (0.35 + rand() * 0.3),
        w * 0.08,
        w * 0.5,
        h * 0.5,
        Math.hypot(w, h) * 0.68,
      );
      veilGrad.addColorStop(0, "#d2d9e1");
      veilGrad.addColorStop(0.66, "#c4ccd6");
      veilGrad.addColorStop(1, "#b6c0cb");
      paperCtx.fillStyle = veilGrad;
      paperCtx.fillRect(0, 0, w, h);

      // Gentle cold-press paper grain
      const grainCount = Math.round((w * h) / 48);
      for (let i = 0; i < grainCount; i++) {
        const gx = rand() * w;
        const gy = rand() * h;
        const size = 0.8 + rand() * 1.4;
        paperCtx.fillStyle =
          rand() > 0.5 ? "rgba(110, 125, 145, 0.075)" : "rgba(255, 255, 255, 0.14)";
        paperCtx.fillRect(gx, gy, size, size);
      }
    }

    // 2. Deeper muted blue-grey watercolor wash (#6e7d90, #566578, #8494a7)
    //    with randomized wash direction & mottling per transition
    if (inkTexCtx) {
      inkTexCanvas.width = w;
      inkTexCanvas.height = h;

      inkTexCtx.fillStyle = "#6e7d90";
      inkTexCtx.fillRect(0, 0, w, h);

      const theta = rand() * 6.2832;
      const deepX = 0.5 + Math.cos(theta) * 0.38;
      const deepY = 0.5 + Math.sin(theta) * 0.42;
      const deepWash = inkTexCtx.createRadialGradient(
        w * deepX,
        h * deepY,
        0,
        w * deepX,
        h * deepY,
        Math.hypot(w, h) * 0.72,
      );
      deepWash.addColorStop(0, "rgba(72, 86, 104, 0.92)");
      deepWash.addColorStop(0.55, "rgba(86, 101, 120, 0.35)");
      deepWash.addColorStop(1, "rgba(110, 125, 144, 0)");
      inkTexCtx.fillStyle = deepWash;
      inkTexCtx.fillRect(0, 0, w, h);

      const mistX = 1 - deepX;
      const mistY = 1 - deepY;
      const mistWash = inkTexCtx.createRadialGradient(
        w * mistX,
        h * mistY,
        0,
        w * mistX,
        h * mistY,
        Math.hypot(w, h) * 0.66,
      );
      mistWash.addColorStop(0, "rgba(148, 162, 178, 0.78)");
      mistWash.addColorStop(0.6, "rgba(132, 148, 167, 0.25)");
      mistWash.addColorStop(1, "rgba(110, 125, 144, 0)");
      inkTexCtx.fillStyle = mistWash;
      inkTexCtx.fillRect(0, 0, w, h);

      // Unique watercolor pigment blooms per seed
      for (let i = 0; i < 10; i++) {
        const bx = rand() * w;
        const by = rand() * h;
        const br = Math.min(w, h) * (0.26 + rand() * 0.42);
        const bloom = inkTexCtx.createRadialGradient(bx, by, br * 0.1, bx, by, br);
        const isDark = i % 2 === 0;
        bloom.addColorStop(
          0,
          isDark ? "rgba(62, 76, 94, 0.26)" : "rgba(154, 168, 184, 0.22)",
        );
        bloom.addColorStop(
          0.65,
          isDark ? "rgba(76, 91, 110, 0.12)" : "rgba(138, 152, 168, 0.10)",
        );
        bloom.addColorStop(1, "rgba(110, 125, 144, 0)");
        inkTexCtx.fillStyle = bloom;
        inkTexCtx.fillRect(0, 0, w, h);
      }

      const stipples = Math.round((w * h) / 28);
      for (let i = 0; i < stipples; i++) {
        const sx = rand() * w;
        const sy = rand() * h;
        const sr = 0.7 + rand() * 1.5;
        inkTexCtx.fillStyle =
          rand() > 0.48
            ? "rgba(48, 59, 74, 0.12)"
            : "rgba(210, 220, 232, 0.08)";
        inkTexCtx.fillRect(sx, sy, sr, sr);
      }
    }
  };

  const buildSeeds = (w: number, h: number, seed: number, patternIndex: number) => {
    const rand = createRng(seed);
    const diag = Math.hypot(w, h);
    const shortEdge = Math.min(w, h);
    const mode = Math.abs(patternIndex) % 7;

    // Anchor hubs for scattered/twin modes
    const hubA = { x: 0.22 + rand() * 0.3, y: 0.2 + rand() * 0.3 };
    const hubB = { x: 0.48 + rand() * 0.32, y: 0.5 + rand() * 0.3 };
    const hubs = [
      { x: 0.18 + rand() * 0.64, y: 0.16 + rand() * 0.68 },
      { x: 0.18 + rand() * 0.64, y: 0.16 + rand() * 0.68 },
      { x: 0.18 + rand() * 0.64, y: 0.16 + rand() * 0.68 },
    ];

    const delayForPoint = (nx: number, ny: number): number => {
      switch (mode) {
        case 0: {
          // Twin organic starburst nuclei
          const d = Math.min(
            Math.hypot(nx - hubA.x, ny - hubA.y),
            Math.hypot(nx - hubB.x, ny - hubB.y),
          );
          return clamp(d * 0.52 + rand() * 0.14, 0, 0.48);
        }
        case 1:
          // Rising watercolor wave (bottom -> top)
          return clamp((1 - ny) * 0.42 + rand() * 0.14, 0, 0.48);
        case 2:
          // Falling watercolor cascade (top -> bottom)
          return clamp(ny * 0.42 + rand() * 0.14, 0, 0.48);
        case 3:
          // Diagonal splash sweep (top-left -> bottom-right)
          return clamp(((nx + ny) * 0.5) * 0.44 + rand() * 0.14, 0, 0.48);
        case 4:
          // Counter-diagonal splash (bottom-left -> top-right)
          return clamp(((nx + (1 - ny)) * 0.5) * 0.44 + rand() * 0.14, 0, 0.48);
        case 5:
          // Edge-inward dual brush wash (left & right edges -> middle)
          return clamp((1 - Math.abs(nx - 0.5) * 2) * 0.38 + rand() * 0.14, 0, 0.48);
        default: {
          // 3 random scattered ink archipelagos
          const dMin = Math.min(
            Math.hypot(nx - hubs[0].x, ny - hubs[0].y),
            Math.hypot(nx - hubs[1].x, ny - hubs[1].y),
            Math.hypot(nx - hubs[2].x, ny - hubs[2].y),
          );
          return clamp(dMin * 0.58 + rand() * 0.15, 0, 0.48);
        }
      }
    };

    const makeHarmonics = (): [number, number, number, number] => [
      2 + Math.floor(rand() * 3), // 2..4 lobes
      4 + Math.floor(rand() * 4), // 4..7 ripples
      7 + Math.floor(rand() * 4), // 7..10 fine edges
      11 + Math.floor(rand() * 4), // 11..14 organic tooth
    ];

    const cols = 4;
    const rows = 5;
    const nextBlots: BlotSeed[] = [];

    for (let gy = 0; gy < rows; gy++) {
      for (let gx = 0; gx < cols; gx++) {
        const nx = (gx + 0.14 + rand() * 0.72) / cols;
        const ny = (gy + 0.13 + rand() * 0.74) / rows;
        const aspectRatio = 0.8 + rand() * 0.42;
        nextBlots.push({
          x: nx * w,
          y: ny * h,
          r: shortEdge * (0.22 + rand() * 0.11) + diag * 0.025,
          delay: delayForPoint(nx, ny),
          phases: [
            rand() * 6.2832,
            rand() * 6.2832,
            rand() * 6.2832,
            rand() * 6.2832,
          ],
          amps: [
            0.12 + rand() * 0.09,
            0.08 + rand() * 0.07,
            0.05 + rand() * 0.045,
            0.02 + rand() * 0.025,
          ],
          freqs: makeHarmonics(),
          stretchX: aspectRatio,
          stretchY: 1 / Math.sqrt(aspectRatio),
          rot: rand() * 3.1416,
          driftDir: rand() > 0.5 ? 1 : -1,
        });
      }
    }

    // 4 origin accent blots placed right at this pattern mode's focal entry points
    for (let i = 0; i < 4; i++) {
      let nx = 0.25 + rand() * 0.5;
      let ny = 0.25 + rand() * 0.5;
      if (mode === 1) ny = 0.76 + rand() * 0.18;
      else if (mode === 2) ny = 0.08 + rand() * 0.18;
      else if (mode === 3) {
        nx = 0.12 + rand() * 0.22;
        ny = 0.12 + rand() * 0.24;
      } else if (mode === 4) {
        nx = 0.12 + rand() * 0.22;
        ny = 0.74 + rand() * 0.18;
      } else if (mode === 5) {
        nx = i % 2 === 0 ? 0.08 + rand() * 0.12 : 0.8 + rand() * 0.12;
        ny = 0.2 + rand() * 0.6;
      } else if (mode === 6) {
        const hPt = hubs[i % hubs.length];
        nx = clamp(hPt.x + (rand() - 0.5) * 0.14, 0.1, 0.9);
        ny = clamp(hPt.y + (rand() - 0.5) * 0.14, 0.1, 0.9);
      }

      const aspectRatio = 0.78 + rand() * 0.45;
      nextBlots.push({
        x: nx * w,
        y: ny * h,
        r: shortEdge * (0.24 + rand() * 0.12),
        delay: rand() * 0.07,
        phases: [
          rand() * 6.2832,
          rand() * 6.2832,
          rand() * 6.2832,
          rand() * 6.2832,
        ],
        amps: [
          0.14 + rand() * 0.09,
          0.09 + rand() * 0.07,
          0.05 + rand() * 0.045,
          0.02 + rand() * 0.025,
        ],
        freqs: makeHarmonics(),
        stretchX: aspectRatio,
        stretchY: 1 / Math.sqrt(aspectRatio),
        rot: rand() * 3.1416,
        driftDir: rand() > 0.5 ? 1 : -1,
      });
    }

    blots = nextBlots;

    // 48 unique directional watercolor splatter droplets ahead of the blot contours
    const nextDrops: DropSeed[] = [];
    for (let i = 0; i < 48; i++) {
      const blot = nextBlots[Math.floor(rand() * nextBlots.length)];
      const baseSize = 1.8 + rand() * 4.8;
      nextDrops.push({
        blot,
        angle: rand() * 6.2832,
        distFactor: 1.2 + rand() * 0.48,
        rx: baseSize * (1.05 + rand() * 0.45),
        ry: baseSize * (0.78 + rand() * 0.25),
        delay: clamp(blot.delay * 0.58 + rand() * 0.12, 0, 0.5),
        fadeEnd: 0.8 + rand() * 0.16,
      });
    }
    drops = nextDrops;
  };

  const traceBlotPath = (
    targetCtx: CanvasRenderingContext2D,
    blot: BlotSeed,
    progress: number,
    phaseOffset = 0,
    isInkLayer = false,
  ) => {
    const t = clamp((progress - blot.delay) / (1 - blot.delay));
    const g = isInkLayer ? easeOutQuad(t) : smoothstep(t);
    if (g <= 0.002) return;

    const R = blot.r * g;
    const swirl = g * 0.34 * blot.driftDir + phaseOffset;
    const cosR = Math.cos(blot.rot);
    const sinR = Math.sin(blot.rot);
    const segments = 72;

    targetCtx.beginPath();
    for (let k = 0; k <= segments; k++) {
      const theta = (k / segments) * 6.283185;
      const harmonic =
        blot.amps[0] * Math.sin(blot.freqs[0] * theta + blot.phases[0] + swirl) +
        blot.amps[1] * Math.sin(blot.freqs[1] * theta + blot.phases[1] - swirl * 0.7) +
        blot.amps[2] * Math.sin(blot.freqs[2] * theta + blot.phases[2]) +
        blot.amps[3] * Math.sin(blot.freqs[3] * theta + blot.phases[3]);
      const radius = R * (1 + harmonic);
      const lx = Math.cos(theta) * radius * blot.stretchX;
      const ly = Math.sin(theta) * radius * blot.stretchY;
      const px = blot.x + lx * cosR - ly * sinR;
      const py = blot.y + lx * sinR + ly * cosR;
      if (k === 0) targetCtx.moveTo(px, py);
      else targetCtx.lineTo(px, py);
    }
    targetCtx.closePath();
    targetCtx.fill();
  };

  const syncDimensions = (force = false) => {
    const { w, h } = computeBufferSize();
    if (!force && w === bufW && h === bufH) return;
    bufW = w;
    bufH = h;
    canvas.width = w;
    canvas.height = h;
    inkMaskCanvas.width = w;
    inkMaskCanvas.height = h;
    revealMaskCanvas.width = w;
    revealMaskCanvas.height = h;
    buildPaperAndInkTextures(w, h, currentSeed);
    buildSeeds(w, h, currentSeed, currentPattern);
  };

  const prepare = (seed: number, patternIndex = 0) => {
    currentSeed = seed;
    currentPattern = patternIndex;
    const { w, h } = computeBufferSize();
    bufW = w;
    bufH = h;
    canvas.width = w;
    canvas.height = h;
    inkMaskCanvas.width = w;
    inkMaskCanvas.height = h;
    revealMaskCanvas.width = w;
    revealMaskCanvas.height = h;
    buildPaperAndInkTextures(w, h, currentSeed);
    buildSeeds(w, h, currentSeed, currentPattern);
  };

  const clear = () => {
    if (!ctx) return;
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  };

  const render = (mRaw: number) => {
    if (!ctx || !inkMaskCtx || !revealMaskCtx) return;
    syncDimensions();

    const m = clamp(mRaw);
    if (m >= 1) {
      clear();
      return;
    }

    // 1. Muted soft paper backdrop
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, bufW, bufH);
    ctx.drawImage(paperCanvas, 0, 0);

    // 2. Leading blue-grey watercolor ink blots
    const mInk = clamp(m * 1.18);
    if (mInk > 0.002) {
      inkMaskCtx.globalCompositeOperation = "source-over";
      inkMaskCtx.globalAlpha = 1;
      inkMaskCtx.clearRect(0, 0, bufW, bufH);

      inkMaskCtx.save();
      inkMaskCtx.fillStyle = "#000000";
      inkMaskCtx.shadowColor = "#000000";
      inkMaskCtx.shadowBlur = 10;
      inkMaskCtx.globalAlpha = 0.44;
      for (let i = 0; i < blots.length; i++) {
        traceBlotPath(inkMaskCtx, blots[i], mInk, 0, true);
      }

      inkMaskCtx.shadowBlur = 3;
      inkMaskCtx.globalAlpha = 0.92;
      for (let i = 0; i < blots.length; i++) {
        traceBlotPath(inkMaskCtx, blots[i], mInk, 0, true);
      }

      inkMaskCtx.shadowBlur = 1.5;
      for (let i = 0; i < drops.length; i++) {
        const d = drops[i];
        const dg = easeOutQuad(clamp((mInk - d.delay) / (1 - d.delay)));
        if (dg <= 0.01) continue;
        const fadeOut = 1 - smoothstep(clamp((dg - d.fadeEnd) / (1 - d.fadeEnd)));
        if (fadeOut <= 0.01) continue;
        const blotG = easeOutQuad(clamp((mInk - d.blot.delay) / (1 - d.blot.delay)));
        const R = d.blot.r * blotG * d.distFactor;
        const dx = d.blot.x + Math.cos(d.angle) * R;
        const dy = d.blot.y + Math.sin(d.angle) * R;

        inkMaskCtx.globalAlpha = 0.78 * Math.min(1, dg * 2.5) * fadeOut;
        inkMaskCtx.beginPath();
        inkMaskCtx.ellipse(dx, dy, d.rx * dg, d.ry * dg, d.angle, 0, 6.283185);
        inkMaskCtx.fill();
      }
      inkMaskCtx.restore();

      if (mInk > 0.85) {
        inkMaskCtx.globalCompositeOperation = "source-over";
        inkMaskCtx.fillStyle = "#000000";
        inkMaskCtx.globalAlpha = smoothstep((mInk - 0.85) / 0.15);
        inkMaskCtx.fillRect(0, 0, bufW, bufH);
      }

      inkMaskCtx.globalCompositeOperation = "source-in";
      inkMaskCtx.globalAlpha = 1;
      inkMaskCtx.drawImage(inkTexCanvas, 0, 0);

      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
      ctx.drawImage(inkMaskCanvas, 0, 0);
    }

    // 3. Trailing reveal carving open the incoming scene inside the ink halo
    const mPage = clamp((m - 0.14) / 0.86);
    if (mPage > 0.002) {
      revealMaskCtx.globalCompositeOperation = "source-over";
      revealMaskCtx.globalAlpha = 1;
      revealMaskCtx.clearRect(0, 0, bufW, bufH);

      revealMaskCtx.save();
      revealMaskCtx.fillStyle = "#000000";
      revealMaskCtx.shadowColor = "#000000";
      revealMaskCtx.shadowBlur = 8;
      revealMaskCtx.globalAlpha = 1;

      for (let i = 0; i < blots.length; i++) {
        traceBlotPath(revealMaskCtx, blots[i], mPage, 0, false);
      }
      revealMaskCtx.restore();

      if (mPage > 0.85) {
        revealMaskCtx.globalCompositeOperation = "source-over";
        revealMaskCtx.fillStyle = "#000000";
        revealMaskCtx.globalAlpha = smoothstep((mPage - 0.85) / 0.15);
        revealMaskCtx.fillRect(0, 0, bufW, bufH);
      }

      ctx.globalCompositeOperation = "destination-out";
      ctx.globalAlpha = 1;
      ctx.drawImage(revealMaskCanvas, 0, 0);
      ctx.globalCompositeOperation = "source-over";
    }
  };

  return {
    prepare,
    render,
    clear,
    dispose: () => {
      clear();
      blots = [];
      drops = [];
    },
  };
}
