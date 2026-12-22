// Turns one simulated timeline into the facts the report step is allowed to use.
// The sorting into recurring / changed / first / fixed happens here, in code.

const correctKey = (q) => q.options.find((o) => o.correct).key;

export function buildFacts(example, bank) {
  const block = bank[example.department];
  const sittings = example.sittings;
  const last = sittings.length - 1;
  const items = { recurring: [], changed: [], first: [], fixed: [] };

  for (const q of block.questions) {
    const right = correctKey(q);
    const keys = sittings.map((s) => s[q.id]);
    const now = keys[last];
    if (now === undefined) continue;
    const earlier = keys.slice(0, last);
    const wrongBefore = earlier.some((k) => k !== undefined && k !== right);
    let kind = null;
    if (now !== right) {
      kind = earlier.includes(now) ? "recurring" : wrongBefore ? "changed" : "first";
    } else if (wrongBefore) kind = "fixed";
    if (!kind) continue;

    const option = (k) => q.options.find((o) => o.key === k);
    const item = {
      question_id: q.id,
      concept: q.concept,
      prompt: q.prompt,
      history: keys.map((k, i) => ({
        sitting: i + 1,
        key: k,
        text: option(k).text,
        correct: k === right,
        misconception: option(k).misconception,
      })),
    };
    if (kind === "recurring") {
      item.cites = keys.flatMap((k, i) => (i < last && k === now ? [i + 1] : []));
    }
    items[kind].push(item);
  }

  return { subject: block.label, sittings: sittings.length, simulated: true, ...items };
}
