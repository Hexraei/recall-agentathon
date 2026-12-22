// The demo's report step: one model call writes the wording, code checks it.
// The model never decides what is recurring and never writes a citation.

export const MODELS = [
  { id: "qwen/qwen3.8-27b", extra: {} },
  { id: "openai/gpt-oss-20b", extra: { reasoning_effort: "low" } },
];
const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
export const KINDS = ["recurring", "changed", "first", "fixed"];
// words that claim something about every sitting
const EVERY_SITTING = /\b(consistently|always|(each|every) (sitting|time|attempt)|all (three )?(sittings|attempts))\b/i;
const MAX_DRAFTS = 2;

const SYSTEM = `You write a short report for a student who has sat the same quiz several times. Call each time an "attempt". Never use the word "sitting".
Code has already sorted every question into one of four lists. Never move one.
- recurring: the same wrong answer came back in a separate sitting. Say plainly what the mistaken idea is.
- changed: wrong before and wrong now, with different wrong answers. Make no claim of a pattern.
- first: wrong now for the first time. It may be a slip. Make no claim about the student.
- fixed: wrong before, right now. Say it is fixed.
Write plain English, short sentences, addressed to "you". Describe the work, never the person.
Do not compare with other students. Do not use numbers in the headline.
Read each history carefully. Do not say "consistently", "always", "each time" or "every sitting" unless all attempts in that history have the same key. In a changed entry, earlier answers may match each other: only the latest one is new.
In changed, first and fixed entries, do not use the words pattern, recurring, repeated or keeps.
Reply with one JSON object of exactly this shape:
{"headline": str, "recurring": [{"question_id": str, "text": str}], "changed": [...], "first": [...], "fixed": [...], "next_step": str, "uncertainty": str}
Include every question_id from the recurring list. In the other three lists include at most three entries each, using only ids from that list.
Each text is one or two sentences. next_step is one concrete thing to do. uncertainty says what a short multiple-choice quiz cannot tell.`;

const CHARACTER = /\b(lazy|careless|stupid|sloppy|unmotivated|weak student|strong student|not trying|gave up)\b|does(n't| not) (care|understand)/i;
const COMPARISON = /compared (to|with)|(below|above) average|class average|than (your peers|the rest|average)|percentile|most students|other students/i;
const PATTERN_WORDS = /\b(pattern|recurr\w*|repeated(ly)?|keeps?|still making)\b/i;

export function checkReport(report, facts) {
  const str = (v, max) => typeof v === "string" && v.trim().length > 0 && v.length <= max;
  if (!report || typeof report !== "object") return "The reply is not a JSON object.";
  if (!str(report.headline, 200)) return "headline is missing or too long.";
  if (!str(report.next_step, 400)) return "next_step is missing or too long.";
  if (!str(report.uncertainty, 500)) return "uncertainty is missing or too long.";
  if (/\d/.test(report.headline)) return "The headline must not contain numbers.";

  const prose = [report.headline, report.next_step, report.uncertainty];
  for (const kind of KINDS) {
    const rows = report[kind];
    if (!Array.isArray(rows)) return `${kind} must be a list.`;
    const allowed = new Set(facts[kind].map((x) => x.question_id));
    const seen = new Set();
    for (const row of rows) {
      if (!row || !allowed.has(row.question_id)) {
        return `${kind} cites ${row?.question_id}, which the stored answers do not put in that list.`;
      }
      if (seen.has(row.question_id)) return `${kind} lists ${row.question_id} twice.`;
      seen.add(row.question_id);
      if (!str(row.text, 400)) return `${kind} ${row.question_id} has no text or too much text.`;
      if (kind !== "recurring" && PATTERN_WORDS.test(row.text)) {
        return `The ${kind} entry ${row.question_id} claims a pattern that the answers do not show.`;
      }
      const item = facts[kind].find((x) => x.question_id === row.question_id);
      const oneAnswer = new Set(item.history.map((h) => h.key)).size === 1;
      if (EVERY_SITTING.test(row.text) && !(kind === "recurring" && oneAnswer)) {
        return `The ${kind} entry ${row.question_id} says something about every sitting that the history does not show.`;
      }
      prose.push(row.text);
    }
    if (kind === "recurring" && seen.size !== allowed.size) {
      return "Every recurring question must be reported.";
    }
  }
  if (EVERY_SITTING.test(`${report.headline} ${report.next_step}`)) {
    return "The headline and next step must not claim something about every sitting.";
  }
  if (!facts.recurring.length && PATTERN_WORDS.test(report.headline)) {
    return "The headline claims a pattern but nothing is recurring.";
  }
  if (prose.some((t) => CHARACTER.test(t))) return "Describe the work, not the person.";
  if (prose.some((t) => COMPARISON.test(t))) return "Do not compare with other students.";
  return null;
}

function parse(text) {
  try {
    return JSON.parse(String(text).replace(/^\s*```(json)?|```\s*$/g, ""));
  } catch {
    return null;
  }
}

async function ask(model, messages, apiKey, fetchImpl, timeoutMs) {
  const res = await fetchImpl(GROQ_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: model.id,
      messages,
      temperature: 0,
      max_completion_tokens: 2000,
      response_format: { type: "json_object" },
      ...model.extra,
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`${model.id} returned HTTP ${res.status}`);
  const data = await res.json();
  return data.choices[0].message.content || "";
}

// Draft, check, redraft once with the reason. Only a report that passes is returned.
export async function writeReport(facts, { apiKey, fetchImpl = fetch, timeoutMs = 9000 }) {
  let lastError = "no model answered";
  for (const model of MODELS) {
    const messages = [
      { role: "system", content: SYSTEM },
      { role: "user", content: JSON.stringify(facts) },
    ];
    try {
      for (let draft = 1; draft <= MAX_DRAFTS; draft++) {
        const text = await ask(model, messages, apiKey, fetchImpl, timeoutMs);
        const report = parse(text);
        const problem = checkReport(report, facts);
        if (!problem) return { report, model: model.id, drafts: draft };
        lastError = problem;
        messages.push(
          { role: "assistant", content: text },
          { role: "user", content: `Rejected: ${problem} Write the JSON again.` });
      }
    } catch (e) {
      lastError = e.message;
    }
  }
  throw new Error(lastError);
}
