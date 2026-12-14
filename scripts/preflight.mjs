import fs from "fs";
import path from "path";

for (const fname of [".env.local", ".env"]) {
  const fpath = path.resolve(process.cwd(), fname);
  if (!fs.existsSync(fpath)) continue;
  for (const raw of fs.readFileSync(fpath, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const k = line.slice(0, eq).trim();
    let v = line.slice(eq + 1).trim();
    if (
      (v.startsWith('"') && v.endsWith('"')) ||
      (v.startsWith("'") && v.endsWith("'"))
    ) {
      v = v.slice(1, -1);
    }
    if (!process.env[k]) process.env[k] = v;
  }
}

const baseUrl = (process.env.COINGECKO_BASE_URL || "").trim();
const keyHeader = (process.env.COINGECKO_KEY_HEADER || "").trim();
const apiKey = (process.env.COINGECKO_API_KEY || "").trim();
const sponsorSecret = (process.env.SPONSOR_WALLET_SECRET || "").trim();
const jupKey = (process.env.JUPITER_API_KEY || "").trim();

let host = "";
try {
  host = new URL(baseUrl).hostname.toLowerCase();
} catch {
  host = "";
}
const hdr = keyHeader.toLowerCase();
const paired =
  (host.startsWith("pro-api.") && hdr.includes("-pro-")) ||
  (host.startsWith("api.") && hdr.includes("-demo-"));

const ok = Boolean(baseUrl && keyHeader && apiKey && sponsorSecret && paired);
console.log(
  JSON.stringify(
    {
      status: ok ? "OK" : "MISSING_ENV",
      COINGECKO_BASE_URL: Boolean(baseUrl),
      baseUrlValue: baseUrl || null,
      COINGECKO_KEY_HEADER: Boolean(keyHeader),
      keyHeaderName: keyHeader || null,
      COINGECKO_API_KEY: Boolean(apiKey),
      SPONSOR_WALLET_SECRET: Boolean(sponsorSecret),
      JUPITER_API_KEY: Boolean(jupKey),
      hostHeaderPaired: paired,
    },
    null,
    2
  )
);
if (!ok) process.exit(2);
