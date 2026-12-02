import { STAGE_STEPS } from "./stageSteps";

const STEP_STORAGE_KEY = "vs_invite_step";
const MAP_RETURN_HASH_PREFIX = "#return=";
const MAP_EXIT_MAX_AGE_MS = 30 * 60 * 1000;

type StoredStageState = {
  step: number;
  updatedAt: number;
  mapExitAt?: number;
};

function isValidStep(step: number): boolean {
  return Number.isInteger(step) && step >= 0 && step < STAGE_STEPS.length;
}

function readStoredState(): StoredStageState | null {
  try {
    const raw = window.sessionStorage.getItem(STEP_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredStageState>;
    if (typeof parsed.step === "number" && isValidStep(parsed.step)) {
      return {
        step: parsed.step,
        updatedAt: typeof parsed.updatedAt === "number" ? parsed.updatedAt : 0,
        mapExitAt: typeof parsed.mapExitAt === "number" ? parsed.mapExitAt : undefined,
      };
    }
  } catch {
    /* sessionStorage can be restricted in private or embedded WebViews */
  }
  return null;
}

function writeStoredState(state: StoredStageState) {
  try {
    window.sessionStorage.setItem(STEP_STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* Ignore storage errors */
  }
}

function clearReturnHash() {
  if (typeof window === "undefined") return;
  if (window.location.hash.startsWith(MAP_RETURN_HASH_PREFIX)) {
    window.history.replaceState(
      window.history.state,
      "",
      `${window.location.pathname}${window.location.search}`,
    );
  }
}

export function saveCurrentStep(step: number) {
  if (!isValidStep(step)) return;
  const prev = readStoredState();
  writeStoredState({
    step,
    updatedAt: Date.now(),
    mapExitAt: prev?.mapExitAt,
  });
}

export function markExternalReturnStep(step: number) {
  if (!isValidStep(step)) return;
  const now = Date.now();
  writeStoredState({
    step,
    updatedAt: now,
    mapExitAt: now,
  });
  const baseState =
    typeof window.history.state === "object" && window.history.state ? window.history.state : {};
  window.history.replaceState(
    { ...baseState, returnStep: step },
    "",
    `${window.location.pathname}${window.location.search}${MAP_RETURN_HASH_PREFIX}${step}`,
  );
}

/**
 * Resumes the exact stage step when returning from external links (e.g. Google Maps)
 * or after an OS-discarded background tab / back-forward WebView reload.
 * Manual refreshes without a pending map exit start cleanly from step 0.
 */
export function resolveRestoredStep(): number {
  if (typeof window === "undefined") return 0;

  const navEntry = performance.getEntriesByType("navigation")[0] as
    | PerformanceNavigationTiming
    | undefined;
  const navType = navEntry?.type;
  const wasDiscarded = (document as Document & { wasDiscarded?: boolean }).wasDiscarded === true;

  if (window.location.hash.startsWith(MAP_RETURN_HASH_PREFIX)) {
    const hashStep = Number.parseInt(window.location.hash.slice(MAP_RETURN_HASH_PREFIX.length), 10);
    if (isValidStep(hashStep) && hashStep > 0) {
      return hashStep;
    }
  }

  const stored = readStoredState();
  const hasRecentMapExit =
    typeof stored?.mapExitAt === "number" && Date.now() - stored.mapExitAt <= MAP_EXIT_MAX_AGE_MS;

  if (stored && stored.step > 0 && (hasRecentMapExit || wasDiscarded || navType === "back_forward")) {
    return stored.step;
  }

  const histStep = (window.history.state as { returnStep?: unknown } | null)?.returnStep;
  if (
    typeof histStep === "number" &&
    isValidStep(histStep) &&
    histStep > 0 &&
    (navType !== "reload" || wasDiscarded)
  ) {
    return histStep;
  }

  if (navType === "reload") {
    writeStoredState({ step: 0, updatedAt: Date.now() });
  }
  return 0;
}

export function consumePendingExternalReturn() {
  clearReturnHash();
  const stored = readStoredState();
  if (stored?.mapExitAt) {
    writeStoredState({
      step: stored.step,
      updatedAt: Date.now(),
    });
  }
}
