// Writes the facts for each simulated timeline, for the live server and the page.
import { readFileSync, writeFileSync } from "node:fs";
import { buildFacts } from "../server/lib/facts.js";

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const bank = read("../site/data/bank.json");
const sim = read("../site/data/sim.json");
const out = JSON.stringify(sim.examples.map((e) => buildFacts(e, bank)), null, 1);
for (const p of ["../server/data/examples.json", "../site/data/examples.json"]) {
  writeFileSync(new URL(p, import.meta.url), out);
}
console.log(JSON.parse(out).map((f) => `${f.subject}: ${f.recurring.length} recurring, ${f.changed.length} changed, ${f.first.length} first, ${f.fixed.length} fixed`).join("\n"));
