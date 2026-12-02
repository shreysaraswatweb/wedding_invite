/**
 * Procedural Destination-Tinted Watercolor Ink Dissolve Engine (Zero-Flash).
 *
 * Smooth, slow, fade-away watercolor ink transition without white/dark flashes:
 * - Tints the expanding watercolor ink blots & splatters to match the destination page
 *   regardless of scroll direction (forward or backward):
 *     0 (Hero)       -> Deep Peacock Slate-Teal
 *     1 (Invitation) -> Warm Botanical Sage-Grey
 *     2 (Countdown)  -> Twilight Indigo-Slate
 *     3 (Haldi)      -> Sunlit Turmeric-Marigold Amber
 *     4 (Wedding)    -> Dusty Berry-Rose Mauve
 *     5 (Reception)  -> Enchanted Sage-Forest Green
 *     6 (WarmRegards)-> Soft River-Teal Lotus Ink
 * - Generates a fresh organic 7-mode spatial flow + harmonic shape on every scroll.
 * - Swells softly from 0% (`0ms` flash) to ~0.68 painterly ink depth and fades cleanly to 0%.
 */

export type InkPalette = {
  base: string;
  deep: string;
  light: string;
};

export const STEP_INK_PALETTES: readonly InkPalette[] = [
  // 0: Hero (Vaibhav & Sanskruti - 1.mp4)
  { base: "#54686d", deep: "#38494e", light: "#7d9297" },
  // 1: Formal Invitation (2.jpg floral pistachio-slate)
  { base: "#737d6e", deep: "#525c4d", light: "#9ba394" },
  // 2: Countdown (twilight indigo night)
  { base: "#5f6680", deep: "#3f4660", light: "#868da6" },
  // 3: Haldi Ceremony (warm turmeric & marigold)
  { base: "#c9883b", deep: "#985e1e", light: "#e2ae6a" },
  // 4: Wedding Ceremony (dusty berry-rose & crimson mauve)
  { base: "#9c5a66", deep: "#713843", light: "#be838e" },
  // 5: Reception Ceremony (enchanted sage green)
  { base: "#657e61", deep: "#475f44", light: "#8da488" },
  // 6: Warm Regards (lotus lagoon teal & slate)
  { base: "#688991", deep: "#496971", light: "#8faeb6" },
];

export type InkWashController = {
  prepare: (seed: number, patternIndex?: number, stepIndex?: number) => void;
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
};

const clamp = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v));
const easeOutQuad = (t: number) => 1 - (1 - t) * (1 - t);
const smoothstep = (t: number) => t * t * (3 - 2 * t);

function hexToRgba(hex: string, alpha: number) {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function createRng(initialSeed: number) {
  let state = Math.max(1, Math.abs(Math.floor(initialSeed)) % 2147483646);
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

export function createInkWashController(canvas: HTMLCanvasElement): InkWashController {
  const ctx = canvas.getContext("2d");

  const inkTexCanvas = document.createElement("canvas");
  const inkTexCtx = inkTexCanvas.getContext("2d");

  const inkMaskCanvas = document.createElement("canvas");
  const inkMaskCtx = inkMaskCanvas.getContext("2d");

  let bufW = 0;
  let bufH = 0;
  let currentSeed = 42;
  let currentPattern = 0;
  let currentStep = 0;
  let blots: BlotSeed[] = [];
  let drops: DropSeed[] = [];

  const computeBufferSize = () => {
    const rect = canvas.getBoundingClientRect();
    const vw = rect.width || window.innerWidth || 390;
    const vh = rect.height || window.innerHeight || 844;
    const aspect = vh / Math.max(1, vw);

    let w = Math.round(vw * Math.min(window.devicePixelRatio || 1, 1.2));
    w = clamp(w, 290, 460);
    let h = Math.round(w * aspect);
    if (h > 860) {
      h = 860;
      w = Math.max(240, Math.round(h / Math.max(0.25, aspect)));
    }
    return { w, h };
  };

  const buildInkTexture = (w: number, h: number, seed: number, stepIndex: number) => {
    if (!inkTexCtx) return;
    const rand = createRng(seed * 31 + 17);
    const palette =
      STEP_INK_PALETTES[clamp(stepIndex, 0, STEP_INK_PALETTES.length - 1)] ??
      STEP_INK_PALETTES[0];

    inkTexCanvas.width = w;
    inkTexCanvas.height = h;

    inkTexCtx.fillStyle = palette.base;
    inkTexCtx.fillRect(0, 0, w, h);

    // Rich directional watercolor deep pigment bloom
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
    deepWash.addColorStop(0, hexToRgba(palette.deep, 0.92));
    deepWash.addColorStop(0.55, hexToRgba(palette.deep, 0.35));
    deepWash.addColorStop(1, hexToRgba(palette.base, 0));
    inkTexCtx.fillStyle = deepWash;
    inkTexCtx.fillRect(0, 0, w, h);

    // Opposite-corner soft luminous wash
    const lightX = 1 - deepX;
    const lightY = 1 - deepY;
    const lightWash = inkTexCtx.createRadialGradient(
      w * lightX,
      h * lightY,
      0,
      w * lightX,
      h * lightY,
      Math.hypot(w, h) * 0.66,
    );
    lightWash.addColorStop(0, hexToRgba(palette.light, 0.85));
    lightWash.addColorStop(0.6, hexToRgba(palette.light, 0.28));
    lightWash.addColorStop(1, hexToRgba(palette.base, 0));
    inkTexCtx.fillStyle = lightWash;
    inkTexCtx.fillRect(0, 0, w, h);

    // Subtle organic watercolor blotches inside the wash
    for (let i = 0; i < 10; i++) {
      const bx = rand() * w;
      const by = rand() * h;
      const br = Math.min(w, h) * (0.26 + rand() * 0.42);
      const bloom = inkTexCtx.createRadialGradient(bx, by, br * 0.1, bx, by, br);
      const col = i % 2 === 0 ? palette.deep : palette.light;
      bloom.addColorStop(0, hexToRgba(col, 0.28));
      bloom.addColorStop(0.65, hexToRgba(col, 0.12));
      bloom.addColorStop(1, hexToRgba(palette.base, 0));
      inkTexCtx.fillStyle = bloom;
      inkTexCtx.fillRect(0, 0, w, h);
    }

    // Fine cold-pressed paper tooth granulation
    const stipples = Math.round((w * h) / 28);
    for (let i = 0; i < stipples; i++) {
      const sx = rand() * w;
      const sy = rand() * h;
      const sr = 0.7 + rand() * 1.5;
      inkTexCtx.fillStyle =
        rand() > 0.48
          ? "rgba(24, 28, 34, 0.11)"
          : "rgba(255, 255, 255, 0.09)";
      inkTexCtx.fillRect(sx, sy, sr, sr);
    }
  };

  const buildSeeds = (w: number, h: number, seed: number, patternIndex: number) => {
    const rand = createRng(seed);
    const diag = Math.hypot(w, h);
    const shortEdge = Math.min(w, h);
    const mode = Math.abs(patternIndex) % 7;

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
          const d = Math.min(
            Math.hypot(nx - hubA.x, ny - hubA.y),
            Math.hypot(nx - hubB.x, ny - hubB.y),
          );
          return clamp(d * 0.52 + rand() * 0.14, 0, 0.44);
        }
        case 1:
          return clamp((1 - ny) * 0.42 + rand() * 0.14, 0, 0.44);
        case 2:
          return clamp(ny * 0.42 + rand() * 0.14, 0, 0.44);
        case 3:
          return clamp(((nx + ny) * 0.5) * 0.44 + rand() * 0.14, 0, 0.44);
        case 4:
          return clamp(((nx + (1 - ny)) * 0.5) * 0.44 + rand() * 0.14, 0, 0.44);
        case 5:
          return clamp((1 - Math.abs(nx - 0.5) * 2) * 0.38 + rand() * 0.14, 0, 0.44);
        default: {
          const dMin = Math.min(
            Math.hypot(nx - hubs[0].x, ny - hubs[0].y),
            Math.hypot(nx - hubs[1].x, ny - hubs[1].y),
            Math.hypot(nx - hubs[2].x, ny - hubs[2].y),
          );
          return clamp(dMin * 0.56 + rand() * 0.14, 0, 0.44);
        }
      }
    };

    const makeHarmonics = (): [number, number, number, number] => [
      2 + Math.floor(rand() * 3),
      4 + Math.floor(rand() * 4),
      7 + Math.floor(rand() * 3),
      10 + Math.floor(rand() * 3),
    ];

    const cols = 4;
    const rows = 5;
    const nextBlots: BlotSeed[] = [];

    for (let gy = 0; gy < rows; gy++) {
      for (let gx = 0; gx < cols; gx++) {
        const nx = (gx + 0.14 + rand() * 0.72) / cols;
        const ny = (gy + 0.13 + rand() * 0.74) / rows;
        const aspectRatio = 0.8 + rand() * 0.4;
        nextBlots.push({
          x: nx * w,
          y: ny * h,
          r: shortEdge * (0.24 + rand() * 0.11) + diag * 0.025,
          delay: delayForPoint(nx, ny),
          phases: [
            rand() * 6.2832,
            rand() * 6.2832,
            rand() * 6.2832,
            rand() * 6.2832,
          ],
          amps: [
            0.12 + rand() * 0.08,
            0.07 + rand() * 0.06,
            0.04 + rand() * 0.035,
            0.015 + rand() * 0.02,
          ],
          freqs: makeHarmonics(),
          stretchX: aspectRatio,
          stretchY: 1 / Math.sqrt(aspectRatio),
          rot: rand() * 3.1416,
          driftDir: rand() > 0.5 ? 1 : -1,
        });
      }
    }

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

      const aspectRatio = 0.8 + rand() * 0.42;
      nextBlots.push({
        x: nx * w,
        y: ny * h,
        r: shortEdge * (0.26 + rand() * 0.11),
        delay: rand() * 0.06,
        phases: [
          rand() * 6.2832,
          rand() * 6.2832,
          rand() * 6.2832,
          rand() * 6.2832,
        ],
        amps: [
          0.13 + rand() * 0.08,
          0.08 + rand() * 0.06,
          0.04 + rand() * 0.035,
          0.015 + rand() * 0.02,
        ],
        freqs: makeHarmonics(),
        stretchX: aspectRatio,
        stretchY: 1 / Math.sqrt(aspectRatio),
        rot: rand() * 3.1416,
        driftDir: rand() > 0.5 ? 1 : -1,
      });
    }

    blots = nextBlots;

    // 44 fine directional ink splatter droplets flung ahead of spreading watercolor blots
    const nextDrops: DropSeed[] = [];
    for (let i = 0; i < 44; i++) {
      const blot = nextBlots[Math.floor(rand() * nextBlots.length)];
      const baseSize = 1.6 + rand() * 4.4;
      nextDrops.push({
        blot,
        angle: rand() * 6.2832,
        distFactor: 1.18 + rand() * 0.44,
        rx: baseSize * (1.08 + rand() * 0.42),
        ry: baseSize * (0.78 + rand() * 0.26),
        delay: clamp(blot.delay * 0.58 + rand() * 0.12, 0, 0.46),
      });
    }
    drops = nextDrops;
  };

  const traceBlotPath = (
    targetCtx: CanvasRenderingContext2D,
    blot: BlotSeed,
    progress: number,
  ) => {
    const t = clamp((progress - blot.delay) / (1 - blot.delay));
    const g = easeOutQuad(t);
    if (g <= 0.002) return;

    const R = blot.r * g;
    const swirl = g * 0.3 * blot.driftDir;
    const cosR = Math.cos(blot.rot);
    const sinR = Math.sin(blot.rot);
    const segments = 68;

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
    buildInkTexture(w, h, currentSeed, currentStep);
    buildSeeds(w, h, currentSeed, currentPattern);
  };

  const prepare = (seed: number, patternIndex = 0, stepIndex = 0) => {
    currentSeed = seed;
    currentPattern = patternIndex;
    currentStep = stepIndex;
    const { w, h } = computeBufferSize();
    bufW = w;
    bufH = h;
    canvas.width = w;
    canvas.height = h;
    inkMaskCanvas.width = w;
    inkMaskCanvas.height = h;
    buildInkTexture(w, h, currentSeed, currentStep);
    buildSeeds(w, h, currentSeed, currentPattern);
  };

  const clear = () => {
    if (!ctx) return;
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  };

  const render = (mRaw: number) => {
    if (!ctx || !inkMaskCtx) return;
    syncDimensions();

    const m = clamp(mRaw);
    if (m <= 0.002 || m >= 1) {
      clear();
      return;
    }

    // Zero initial flash -> swells gently to ~0.68 painterly destination ink -> slowly fades away
    const rise = smoothstep(clamp(m / 0.34));
    const fadeAway = 1 - smoothstep(clamp((m - 0.38) / 0.62));
    const envelopeAlpha = 0.68 * rise * fadeAway;
    if (envelopeAlpha <= 0.004) {
      clear();
      return;
    }

    inkMaskCtx.globalCompositeOperation = "source-over";
    inkMaskCtx.globalAlpha = 1;
    inkMaskCtx.clearRect(0, 0, bufW, bufH);

    // Paint unified ink-blot silhouette with soft wet-edge bleed + crisp pigment core
    inkMaskCtx.save();
    inkMaskCtx.fillStyle = "#000000";
    inkMaskCtx.shadowColor = "#000000";
    inkMaskCtx.shadowBlur = 14;
    inkMaskCtx.globalAlpha = 0.5;
    for (let i = 0; i < blots.length; i++) {
      traceBlotPath(inkMaskCtx, blots[i], m);
    }

    inkMaskCtx.shadowBlur = 5;
    inkMaskCtx.globalAlpha = 0.94;
    for (let i = 0; i < blots.length; i++) {
      traceBlotPath(inkMaskCtx, blots[i], m);
    }

    inkMaskCtx.shadowBlur = 2;
    for (let i = 0; i < drops.length; i++) {
      const d = drops[i];
      const dg = easeOutQuad(clamp((m - d.delay) / (1 - d.delay)));
      if (dg <= 0.02) continue;
      const blotG = easeOutQuad(clamp((m - d.blot.delay) / (1 - d.blot.delay)));
      const R = d.blot.r * blotG * d.distFactor;
      const dx = d.blot.x + Math.cos(d.angle) * R;
      const dy = d.blot.y + Math.sin(d.angle) * R;
      const alphaDrop = 0.85 * Math.min(1, dg * 2.2) * (1 - smoothstep(clamp((dg - 0.8) / 0.2)));
      if (alphaDrop <= 0.01) continue;

      inkMaskCtx.globalAlpha = alphaDrop;
      inkMaskCtx.beginPath();
      inkMaskCtx.ellipse(dx, dy, d.rx * dg, d.ry * dg, d.angle, 0, 6.283185);
      inkMaskCtx.fill();
    }
    inkMaskCtx.restore();

    if (m > 0.72) {
      inkMaskCtx.globalCompositeOperation = "source-over";
      inkMaskCtx.fillStyle = "#000000";
      inkMaskCtx.globalAlpha = smoothstep((m - 0.72) / 0.28);
      inkMaskCtx.fillRect(0, 0, bufW, bufH);
    }

    // Tint the silhouette with destination-matched watercolor washes & grain
    inkMaskCtx.globalCompositeOperation = "source-in";
    inkMaskCtx.globalAlpha = 1;
    inkMaskCtx.drawImage(inkTexCanvas, 0, 0);

    // Composite softly onto main overlay canvas
    ctx.globalCompositeOperation = "source-over";
    ctx.clearRect(0, 0, bufW, bufH);
    ctx.globalAlpha = envelopeAlpha;
    ctx.drawImage(inkMaskCanvas, 0, 0);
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
