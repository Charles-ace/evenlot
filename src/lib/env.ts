import fs from "fs";
import path from "path";

let loaded = false;

export function loadRepoEnv(): void {
  if (loaded) return;
  loaded = true;
  for (const fname of [".env.local", ".env"]) {
    const fpath = path.resolve(process.cwd(), fname);
    if (!fs.existsSync(fpath)) continue;
    const lines = fs.readFileSync(fpath, "utf8").split(/\r?\n/);
    for (const raw of lines) {
      const line = raw.trim();
      if (!line || line.startsWith("#")) continue;
      const eq = line.indexOf("=");
      if (eq <= 0) continue;
      const key = line.slice(0, eq).trim();
      let val = line.slice(eq + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (process.env[key] === undefined || process.env[key] === "") {
        process.env[key] = val;
      }
    }
  }
}

export function validateCoinGeckoHostHeaderPairing(
  baseUrl: string,
  keyHeader: string
): boolean {
  if (!baseUrl || !keyHeader) return false;
  let host = "";
  try {
    host = new URL(baseUrl).hostname.toLowerCase();
  } catch {
    return false;
  }
  const hdr = keyHeader.toLowerCase();
  if (host.startsWith("pro-api.")) {
    return hdr.includes("-pro-");
  }
  if (host.startsWith("api.")) {
    return hdr.includes("-demo-");
  }
  return false;
}
