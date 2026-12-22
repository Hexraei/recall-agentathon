// Per-visitor and overall limits, held in memory. A restarted or second server
// instance starts counting again, so the free Groq quota is the hard ceiling.

export function makeCap({ perVisitor = 5, total = 100, windowMs = 3600_000, now = Date.now } = {}) {
  let start = now();
  let used = 0;
  const seen = new Map();
  return function take(visitor) {
    if (now() - start >= windowMs) {
      start = now();
      used = 0;
      seen.clear();
    }
    const mine = seen.get(visitor) || 0;
    if (mine >= perVisitor || used >= total) return false;
    seen.set(visitor, mine + 1);
    used += 1;
    return true;
  };
}
