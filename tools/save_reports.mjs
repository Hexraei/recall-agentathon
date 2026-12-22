// Runs the model once on each simulated timeline and saves the checked reports.
// Reads GROQ_API_KEY from the environment or .env. The key is never written out.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { writeReport } from "../server/lib/report.js";

const env = fileURLToPath(new URL("../.env", import.meta.url));
if (!process.env.GROQ_API_KEY && existsSync(env)) process.loadEnvFile(env);
const apiKey = process.env.GROQ_API_KEY;
if (!apiKey) throw new Error("Put GROQ_API_KEY in .env first.");

const facts = JSON.parse(readFileSync(new URL("../server/data/examples.json", import.meta.url), "utf8"));
const reports = [];
for (const [i, f] of facts.entries()) {
  const r = await writeReport(f, { apiKey, timeoutMs: 60000 });
  console.log(`example ${i}: ${r.model}, draft ${r.drafts}`);
  reports.push(r);
  if (i < facts.length - 1) await new Promise((ok) => setTimeout(ok, 20000)); // free-tier rate limit
}
writeFileSync(new URL("../site/data/reports.json", import.meta.url),
  JSON.stringify({ simulated: true, generated: new Date().toISOString().slice(0, 10), reports }, null, 1));
