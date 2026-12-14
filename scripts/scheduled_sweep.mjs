import fs from "fs";
import path from "path";
import { execFileSync } from "child_process";
import { Connection, Keypair, LAMPORTS_PER_SOL } from "@solana/web3.js";
import bs58 from "bs58";
import { createServer } from "vite";

function loadEnv() {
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
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
        v = v.slice(1, -1);
      }
      if (!process.env[k]) process.env[k] = v;
    }
  }
}

loadEnv();

function parseSponsor() {
  const raw = (process.env.SPONSOR_WALLET_SECRET || "").trim();
  if (!raw) return null;
  if (raw.startsWith("[")) return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(raw)));
  return Keypair.fromSecretKey(bs58.decode(raw));
}

async function main() {
  const logPath = path.resolve(process.cwd(), "data/decision-log.json");
  const priorLog = fs.existsSync(logPath)
    ? JSON.parse(fs.readFileSync(logPath, "utf8"))
    : [];

  // 1. Refresh live CoinGecko + Jupiter Swap v2 snapshot
  execFileSync("node", ["scripts/refresh_snapshot.mjs"], { stdio: "inherit" });

  // Restore prior log entries (refresh_snapshot resets decision-log.json)
  const snapshot = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), "data/snapshots/latest.json"), "utf8")
  );
  const cooldowns = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), "data/cooldowns.json"), "utf8")
  );

  // 2. Evaluate default preset portfolio via src/lib/engine.ts
  const vite = await createServer({
    server: { middlewareMode: true },
    appType: "custom",
    logLevel: "silent",
  });

  try {
    const { evaluateHarvestPlan } = await vite.ssrLoadModule("/src/lib/engine.ts");
    const { buildDefaultPresetLots } = await vite.ssrLoadModule("/src/lib/presets.ts");
    const { executeDelegatedHarvestRehearsal, verifyDevnetTransaction } =
      await vite.ssrLoadModule("/src/lib/devnet.ts");

    const lots = buildDefaultPresetLots(snapshot);
    const summary = evaluateHarvestPlan({
      lots,
      activeCooldowns: cooldowns,
      snapshot,
    });

    const counts = {
      HARVEST: summary.results.filter((r) => r.verdict === "HARVEST").length,
      SKIP_COST: summary.results.filter((r) => r.verdict === "SKIP_COST").length,
      SKIP_COOLDOWN: summary.results.filter((r) => r.verdict === "SKIP_COOLDOWN").length,
      HOLD_GAIN: summary.results.filter((r) => r.verdict === "HOLD_GAIN").length,
    };

    const topLot = summary.results.find((r) => r.verdict === "HARVEST") || null;

    const entry = {
      id: `sweep-${Math.floor(Date.parse(snapshot.meta.serverUtcIso) / 1000)}`,
      type: "AUTONOMOUS_SWEEP",
      timestampUtc: snapshot.meta.serverUtcIso,
      counts,
      totalNetBenefitUsd: summary.totals.totalNetBenefitUsd,
      topEligibleLot: topLot
        ? {
            id: topLot.id,
            fromAsset: topLot.fromAsset,
            toAsset: topLot.toAsset,
            realizedLossUsd: topLot.realizedLossUsd,
            estimatedTaxSavingUsd: topLot.estimatedTaxSavingUsd,
            netBenefitUsd: topLot.netBenefitUsd,
          }
        : null,
      coingeckoAttribution: "Data by Coingecko API",
    };

    // 3. Optional Devnet delegated sweep if enabled + sponsor SOL >= 0.5
    const execEnabled = (process.env.EXECUTE_DEVNET_SWEEP || "").toLowerCase() === "true";
    const sponsorKp = parseSponsor();
    if (execEnabled && sponsorKp && topLot) {
      const rpcUrl = (process.env.SOLANA_DEVNET_RPC_URL || "https://api.devnet.solana.com").trim();
      const conn = new Connection(rpcUrl, "confirmed");
      const sol = (await conn.getBalance(sponsorKp.publicKey, "confirmed")) / LAMPORTS_PER_SOL;

      if (sol >= 0.5) {
        const exec = await executeDelegatedHarvestRehearsal(topLot);
        const verified = await verifyDevnetTransaction(exec.harvestSignature);

        const evidenceDir = path.resolve(process.cwd(), "data/evidence");
        fs.mkdirSync(evidenceDir, { recursive: true });
        fs.writeFileSync(
          path.join(evidenceDir, `${exec.sha256}.json`),
          JSON.stringify(
            {
              sha256: exec.sha256,
              canonicalJson: exec.canonicalJson,
              approveSignature: exec.approveSignature,
              harvestSignature: exec.harvestSignature,
              approveExplorerUrl: exec.approveExplorerUrl,
              harvestExplorerUrl: exec.harvestExplorerUrl,
              onchainVerification: {
                slot: verified.slot,
                blockTimeUtc: verified.blockTimeUtc,
                memoText: verified.memoText,
                memoMatchesSha256: verified.memoText === exec.sha256,
              },
            },
            null,
            2
          ) + "\n",
          "utf8"
        );

        entry.approveSignature = exec.approveSignature;
        entry.harvestSignature = exec.harvestSignature;
        entry.blockTimeUtc = verified.blockTimeUtc;
        entry.evidenceId = exec.sha256;
      }
    }

    const updatedLog = [...priorLog, entry].slice(-30);
    fs.writeFileSync(logPath, JSON.stringify(updatedLog, null, 2) + "\n", "utf8");
    console.log("SWEEP_OK", JSON.stringify(entry));
  } finally {
    await vite.close();
  }
}

main().catch((err) => {
  console.error("SWEEP_ERR:", err.message);
  process.exit(1);
});
