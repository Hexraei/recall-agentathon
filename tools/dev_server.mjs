// Serves the demo page and the live report endpoint on one local address.
// Reads GROQ_API_KEY from .env. Usage: node tools/dev_server.mjs [port]
import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";
import handler from "../server/api/report.js";

const root = fileURLToPath(new URL("../", import.meta.url));
const env = join(root, ".env");
if (!process.env.GROQ_API_KEY && existsSync(env)) process.loadEnvFile(env);
const port = Number(process.argv[2] || 8123);
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".woff2": "font/woff2" };
const site = join(root, "site");

createServer(async (req, res) => {
  const path = new URL(req.url, "http://x").pathname;
  if (path === "/api/report") {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    req.headers.origin ??= `http://localhost:${port}`;
    try { req.body = JSON.parse(raw || "{}"); } catch { req.body = {}; }
    res.status = (c) => ((res.statusCode = c), res);
    res.json = (b) => { res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(b)); };
    return handler(req, res);
  }
  if (path === "/config.js") {
    res.setHeader("Content-Type", TYPES[".js"]);
    return res.end(`window.RECALL_LIVE_API = "http://localhost:${port}/api/report";`);
  }
  const file = normalize(join(site, path === "/" ? "index.html" : path));
  if (!file.startsWith(site + sep) || !existsSync(file)) return void res.writeHead(404).end();
  res.setHeader("Content-Type", `${TYPES[extname(file)] || "application/octet-stream"}; charset=utf-8`);
  res.end(readFileSync(file));
}).listen(port, "127.0.0.1", () => console.log(`http://localhost:${port}`));
