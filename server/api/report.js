// POST {"example": 0}  ->  a fresh AI report on that simulated timeline.
// The visitor picks only an example number, so no text of theirs reaches the model.
import { readFileSync } from "node:fs";
import { makeCap } from "../lib/cap.js";
import { writeReport } from "../lib/report.js";

export const config = { maxDuration: 30 };

const EXAMPLES = JSON.parse(readFileSync(new URL("../data/examples.json", import.meta.url), "utf8"));
const take = makeCap({ perVisitor: 5, total: 100 });
const ORIGINS = /^(https:\/\/hexraei\.github\.io|http:\/\/localhost(:\d+)?)$/;

export default async function handler(req, res) {
  const origin = req.headers.origin || "";
  if (ORIGINS.test(origin)) res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Vary", "Origin");
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "OPTIONS") {
    res.setHeader("Access-Control-Allow-Methods", "POST");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    return res.status(204).end();
  }
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  if (!ORIGINS.test(origin)) return res.status(403).json({ error: "Not allowed from this page" });

  let index;
  try {
    index = req.body?.example;
  } catch {
    return res.status(400).json({ error: "Bad request" });
  }
  if (!Number.isInteger(index) || !EXAMPLES[index]) return res.status(400).json({ error: "Unknown example" });

  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) return res.status(503).json({ error: "The live model is not set up" });

  const visitor = String(req.headers["x-forwarded-for"] || "unknown").split(",")[0].trim();
  if (!take(visitor)) return res.status(429).json({ error: "Live limit reached, try again later" });

  try {
    const result = await writeReport(EXAMPLES[index], { apiKey });
    return res.status(200).json({ ...result, simulated: true });
  } catch (e) {
    console.error("report failed:", e.message);
    return res.status(502).json({ error: "The model did not return a report that passed the checks" });
  }
}
