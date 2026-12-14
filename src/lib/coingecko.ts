import fs from "fs";
import path from "path";
import { loadRepoEnv, validateCoinGeckoHostHeaderPairing } from "./env";
import { SnapshotData } from "./types";

export interface SnapshotResponse {
  mode: "live" | "snapshot";
  liveUnavailable: boolean;
  banner: string | null;
  snapshot: SnapshotData;
}

export function readCommittedSnapshot(): SnapshotData {
  const snapPath = path.resolve(process.cwd(), "data/snapshots/latest.json");
  return JSON.parse(fs.readFileSync(snapPath, "utf8")) as SnapshotData;
}

export async function getActiveSnapshot(options?: {
  refresh?: boolean;
}): Promise<SnapshotResponse> {
  loadRepoEnv();
  const committed = readCommittedSnapshot();
  const snapshotOnly = (process.env.SNAPSHOT_ONLY || "").toLowerCase() === "true";
  const baseUrl = (process.env.COINGECKO_BASE_URL || "").trim().replace(/\/+$/, "");
  const keyHeader = (process.env.COINGECKO_KEY_HEADER || "").trim();
  const apiKey = (process.env.COINGECKO_API_KEY || "").trim();

  const snapshotBanner = `Showing a snapshot from ${committed.meta.serverDate}. Live data unavailable.`;

  if (
    snapshotOnly ||
    !baseUrl ||
    !keyHeader ||
    !apiKey ||
    !validateCoinGeckoHostHeaderPairing(baseUrl, keyHeader)
  ) {
    return {
      mode: "snapshot",
      liveUnavailable: true,
      banner: snapshotBanner,
      snapshot: committed,
    };
  }

  if (!options?.refresh) {
    return {
      mode: "live",
      liveUnavailable: false,
      banner: null,
      snapshot: committed,
    };
  }

  try {
    const pingRes = await fetch(`${baseUrl}/ping`, {
      headers: { Accept: "application/json", [keyHeader]: apiKey },
    });
    if (!pingRes.ok) {
      return {
        mode: "snapshot",
        liveUnavailable: true,
        banner: snapshotBanner,
        snapshot: committed,
      };
    }

    const serverDate = pingRes.headers.get("date") || committed.meta.serverDate;
    const serverUtcIso = new Date(Date.parse(serverDate)).toISOString();

    const priceRes = await fetch(
      `${baseUrl}/simple/price?ids=solana,jito-staked-sol,msol,blazestake-staked-sol&vs_currencies=usd&include_24hr_change=true`,
      { headers: { Accept: "application/json", [keyHeader]: apiKey } }
    );
    if (!priceRes.ok) {
      return {
        mode: "snapshot",
        liveUnavailable: true,
        banner: snapshotBanner,
        snapshot: committed,
      };
    }
    const px = (await priceRes.json()) as Record<string, { usd?: number; usd_24h_change?: number }>;
    const updated: SnapshotData = structuredClone(committed);
    updated.meta.serverDate = serverDate;
    updated.meta.serverUtcIso = serverUtcIso;
    updated.meta.localClockUtc = new Date().toISOString();
    if (px.solana?.usd) updated.assets.SOL.priceUsd = px.solana.usd;
    if (px["jito-staked-sol"]?.usd) updated.assets.JitoSOL.priceUsd = px["jito-staked-sol"].usd;
    if (px.msol?.usd) updated.assets.mSOL.priceUsd = px.msol.usd;
    if (px["blazestake-staked-sol"]?.usd) updated.assets.bSOL.priceUsd = px["blazestake-staked-sol"].usd;

    return {
      mode: "live",
      liveUnavailable: false,
      banner: null,
      snapshot: updated,
    };
  } catch {
    return {
      mode: "snapshot",
      liveUnavailable: true,
      banner: snapshotBanner,
      snapshot: committed,
    };
  }
}
