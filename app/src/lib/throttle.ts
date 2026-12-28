import "server-only";

/*
 * A small in-memory counter of recent events per key, e.g. sign-in links per address per hour.
 * One app process runs on the server, so memory is enough; a restart forgets the counts, which only
 * ever lets a little more through.
 */
const seen = new Map<string, number[]>();

/** Records an event for `key` and says whether it is within `max` per `windowMs`. */
export function allow(key: string, max: number, windowMs: number, now = Date.now()): boolean {
  const recent = (seen.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    seen.set(key, recent);
    return false;
  }
  recent.push(now);
  seen.set(key, recent);
  if (seen.size > 10_000) {
    for (const [k, ts] of seen) if (!ts.some((t) => now - t < windowMs)) seen.delete(k);
  }
  return true;
}
