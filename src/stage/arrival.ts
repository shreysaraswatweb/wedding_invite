export type ArrivalHandler = (ctx: { first: boolean }) => Promise<void> | void;

const handlers = new Map<string, Set<ArrivalHandler>>();
const beforeHandlers = new Map<string, Set<() => void>>();
const played = new Set<string>();
const inflight = new Map<string, Promise<void>>();

export function onBeforeArrive(id: string, handler: () => void) {
  let set = beforeHandlers.get(id);
  if (!set) {
    set = new Set();
    beforeHandlers.set(id, set);
  }
  set.add(handler);
  return () => {
    set.delete(handler);
    if (set.size === 0) beforeHandlers.delete(id);
  };
}

export function beforeArrive(id: string) {
  const set = beforeHandlers.get(id);
  if (!set || set.size === 0) return;
  for (const handler of Array.from(set)) {
    try {
      handler();
    } catch (err) {
      console.error("Before-arrive handler error:", err);
    }
  }
}

export function onArrival(id: string, handler: ArrivalHandler) {
  let set = handlers.get(id);
  if (!set) {
    set = new Set();
    handlers.set(id, set);
  }
  set.add(handler);
  return () => {
    set.delete(handler);
    if (set.size === 0) handlers.delete(id);
  };
}

export async function arriveAt(id: string) {
  const pending = inflight.get(id);
  if (pending) return pending;

  const set = handlers.get(id);
  if (!set || set.size === 0) return;

  const first = !played.has(id);
  const run = (async () => {
    const list = Array.from(set);
    for (const handler of list) {
      try {
        await handler({ first });
      } catch (err) {
        console.error("Arrival handler error:", err);
      }
    }
    played.add(id);
  })();

  inflight.set(id, run);
  try {
    await run;
  } finally {
    inflight.delete(id);
  }
}
