import fs from "fs";
import path from "path";
import crypto from "crypto";
import {
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";
import {
  createApproveCheckedInstruction,
  createAssociatedTokenAccountIdempotentInstruction,
  createTransferCheckedInstruction,
  getAssociatedTokenAddressSync,
  TOKEN_PROGRAM_ID,
} from "@solana/spl-token";
import bs58 from "bs58";

const MEMO_PROGRAM_ID = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");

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
  if (!raw) throw new Error("Missing SPONSOR_WALLET_SECRET");
  if (raw.startsWith("[")) return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(raw)));
  return Keypair.fromSecretKey(bs58.decode(raw));
}

function readDevnetConfig() {
  const txt = fs.readFileSync(path.resolve(process.cwd(), "src/lib/devnet-config.ts"), "utf8");
  const idx = txt.indexOf("= {");
  const jsonStr = txt.slice(idx + 2).trim().replace(/;$/, "");
  return JSON.parse(jsonStr);
}

function sortKeysDeep(value) {
  if (Array.isArray(value)) return value.map(sortKeysDeep);
  if (value !== null && typeof value === "object") {
    const sorted = {};
    for (const k of Object.keys(value).sort()) {
      if (value[k] !== undefined) sorted[k] = sortKeysDeep(value[k]);
    }
    return sorted;
  }
  return value;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function sendAndPollConfirmed(conn, tx, signers) {
  const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash("confirmed");
  tx.recentBlockhash = blockhash;
  tx.feePayer = signers[0].publicKey;
  tx.sign(...signers);
  const sig = await conn.sendRawTransaction(tx.serialize(), { skipPreflight: false });

  const deadline = Date.now() + 30_000;
  let confirmed = false;
  while (Date.now() < deadline) {
    const statuses = await conn.getSignatureStatuses([sig], { searchTransactionHistory: true });
    const val = statuses.value[0];
    if (val) {
      if (val.err) throw new Error(`Tx ${sig} failed: ${JSON.stringify(val.err)}`);
      if (val.confirmationStatus === "confirmed" || val.confirmationStatus === "finalized") {
        confirmed = true;
        break;
      }
    }
    if ((await conn.getBlockHeight("confirmed")) > lastValidBlockHeight) break;
    await sleep(800);
  }
  if (!confirmed) throw new Error(`Tx ${sig} did not confirm before timeout`);
  return sig;
}

async function main() {
  const snapshot = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), "data/snapshots/latest.json"), "utf8")
  );
  const devnetCfg = readDevnetConfig();

  // #1 preset HARVEST lot: 25 JitoSOL acquired on 2026 max date
  const jitoMax = snapshot.history.JitoSOL.max2026;
  const fromAsset = "JitoSOL";
  const quantity = 25;
  const acquiredDateUtc = jitoMax.dateUtc;
  const acquiredPriceUsd = jitoMax.priceUsd;
  const livePriceUsd = snapshot.assets.JitoSOL.priceUsd;
  const costBasisUsd = Number((quantity * acquiredPriceUsd).toFixed(4));
  const currentValueUsd = Number((quantity * livePriceUsd).toFixed(4));
  const realizedLossUsd = Number(Math.abs(currentValueUsd - costBasisUsd).toFixed(4));
  const estimatedTaxSavingUsd = Number((realizedLossUsd * 0.25).toFixed(4));

  // Choose deepest & lowest-bps valid twin at conservative bucket
  const buckets = [500, 1000, 2500, 5000, 10000, 20000];
  const bucketUsd = buckets.find((b) => currentValueUsd <= b);
  const candidates = ["mSOL", "bSOL"].map((twin) => {
    const q = snapshot.jupiterQuotes.find(
      (jq) => jq.fromAsset === fromAsset && jq.toAsset === twin && jq.usdBucket === bucketUsd && jq.routeValid
    );
    return { twin, q };
  }).filter((x) => x.q);
  candidates.sort((a, b) => a.q.roundTripBps - b.q.roundTripBps);
  const best = candidates[0];
  const toAsset = best.twin;
  const q = best.q;
  const pool = snapshot.pools[toAsset];
  const networkFeeUsd = Number(((10_000 / 1_000_000_000) * snapshot.assets.SOL.priceUsd).toFixed(6));
  const totalSwitchCostUsd = Number((currentValueUsd * (q.roundTripBps / 10000) + networkFeeUsd).toFixed(4));
  const netBenefitUsd = Number((estimatedTaxSavingUsd - totalSwitchCostUsd).toFixed(4));

  const harvestRawBig = BigInt(Math.round(quantity * 1_000_000_000));
  const twinOutRawBig = (harvestRawBig * BigInt(q.leg1OutAmount)) / BigInt(q.inAmount);

  const rpcUrl = (process.env.SOLANA_DEVNET_RPC_URL || "https://api.devnet.solana.com").trim();
  const conn = new Connection(rpcUrl, "confirmed");
  const sponsorKp = parseSponsor();
  const ownerKp = Keypair.generate();
  const agentKp = Keypair.generate();

  const fromCfg = devnetCfg[fromAsset];
  const toCfg = devnetCfg[toAsset];
  const fromMintPk = new PublicKey(fromCfg.mint);
  const toMintPk = new PublicKey(toCfg.mint);
  const sponsorFromAta = new PublicKey(fromCfg.sponsorAta);
  const sponsorToAta = new PublicKey(toCfg.sponsorAta);
  const ownerFromAta = getAssociatedTokenAddressSync(fromMintPk, ownerKp.publicKey);
  const ownerToAta = getAssociatedTokenAddressSync(toMintPk, ownerKp.publicKey);

  // Tx A: ApproveChecked
  const txA = new Transaction().add(
    createAssociatedTokenAccountIdempotentInstruction(
      sponsorKp.publicKey,
      ownerFromAta,
      ownerKp.publicKey,
      fromMintPk,
      TOKEN_PROGRAM_ID
    ),
    createTransferCheckedInstruction(
      sponsorFromAta,
      fromMintPk,
      ownerFromAta,
      sponsorKp.publicKey,
      harvestRawBig,
      fromCfg.decimals,
      [],
      TOKEN_PROGRAM_ID
    ),
    createApproveCheckedInstruction(
      ownerFromAta,
      fromMintPk,
      agentKp.publicKey,
      ownerKp.publicKey,
      harvestRawBig,
      fromCfg.decimals,
      [],
      TOKEN_PROGRAM_ID
    )
  );
  const approveSignature = await sendAndPollConfirmed(conn, txA, [sponsorKp, ownerKp]);

  const evidencePayload = {
    mode: "DEVNET_DELEGATED_REHEARSAL",
    disclaimer: "Informational only - not tax advice",
    lotId: "lot-jito-peak",
    fromAsset,
    toAsset,
    quantity,
    acquiredDateUtc,
    costBasisUsd,
    currentValueUsd,
    realizedLossUsd,
    estimatedTaxSavingUsd,
    totalSwitchCostUsd,
    netBenefitUsd,
    harvestRawAmount: harvestRawBig.toString(),
    twinOutRawAmount: twinOutRawBig.toString(),
    ownerPubkey: ownerKp.publicKey.toBase58(),
    agentPubkey: agentKp.publicKey.toBase58(),
    approveSignature,
    citations: {
      coingeckoAttribution: "Data by Coingecko API",
      coingeckoEndpoint: "/coins/jito-staked-sol/market_chart/range",
      acquiredDateUtc,
      acquiredPriceUsd,
      livePriceUsd,
      twinTopPool: pool.topPoolAddress,
      twinPairedLiquidityUsd: pool.pairedLiquidityUsd,
      jupiterBucketUsd: bucketUsd,
      roundTripBps: q.roundTripBps,
      leg1Router: q.leg1Router,
      quotedAtUtc: q.quotedAtUtc,
    },
  };

  const canonicalJson = JSON.stringify(sortKeysDeep(evidencePayload));
  const sha256 = crypto.createHash("sha256").update(canonicalJson, "utf8").digest("hex");

  // Tx B: Autonomous delegated harvest + Memo
  const txB = new Transaction().add(
    createAssociatedTokenAccountIdempotentInstruction(
      sponsorKp.publicKey,
      ownerToAta,
      ownerKp.publicKey,
      toMintPk,
      TOKEN_PROGRAM_ID
    ),
    createTransferCheckedInstruction(
      ownerFromAta,
      fromMintPk,
      sponsorFromAta,
      agentKp.publicKey,
      harvestRawBig,
      fromCfg.decimals,
      [],
      TOKEN_PROGRAM_ID
    ),
    createTransferCheckedInstruction(
      sponsorToAta,
      toMintPk,
      ownerToAta,
      sponsorKp.publicKey,
      twinOutRawBig,
      toCfg.decimals,
      [],
      TOKEN_PROGRAM_ID
    ),
    new TransactionInstruction({
      keys: [{ pubkey: agentKp.publicKey, isSigner: true, isWritable: false }],
      programId: MEMO_PROGRAM_ID,
      data: Buffer.from(sha256, "utf8"),
    })
  );
  const harvestSignature = await sendAndPollConfirmed(conn, txB, [sponsorKp, agentKp]);

  // Verify Tx B on-chain via raw JSON-RPC (avoids web3.js superstruct innerInstructions quirk)
  let txInfo = null;
  for (let i = 0; i < 6; i++) {
    const rpcRes = await fetch(rpcUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "getTransaction",
        params: [harvestSignature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 0 }],
      }),
    });
    const rpcJson = await rpcRes.json();
    if (rpcJson.result) {
      txInfo = rpcJson.result;
      break;
    }
    await sleep(1000);
  }
  let memoText = null;
  for (const ix of txInfo?.transaction?.message?.instructions || []) {
    const pid = typeof ix.programId === "string" ? ix.programId : ix.programId?.toBase58?.();
    if (pid === MEMO_PROGRAM_ID.toBase58()) {
      memoText = typeof ix.parsed === "string" ? ix.parsed : Buffer.from(bs58.decode(ix.data)).toString("utf8");
    }
  }
  const blockTimeUtc =
    txInfo?.blockTime != null ? new Date(txInfo.blockTime * 1000).toISOString() : null;

  const evidenceDir = path.resolve(process.cwd(), "data/evidence");
  fs.mkdirSync(evidenceDir, { recursive: true });
  const evidenceFile = {
    sha256,
    canonicalJson,
    payload: evidencePayload,
    approveSignature,
    harvestSignature,
    approveExplorerUrl: `https://explorer.solana.com/tx/${approveSignature}?cluster=devnet`,
    harvestExplorerUrl: `https://explorer.solana.com/tx/${harvestSignature}?cluster=devnet`,
    onchainVerification: {
      slot: txInfo?.slot ?? null,
      blockTimeUtc,
      memoText,
      memoMatchesSha256: memoText === sha256,
    },
  };
  fs.writeFileSync(
    path.join(evidenceDir, `${sha256}.json`),
    JSON.stringify(evidenceFile, null, 2) + "\n",
    "utf8"
  );

  // Append to decision-log.json using onchain blockTimeUtc
  const logPath = path.resolve(process.cwd(), "data/decision-log.json");
  const logEntries = JSON.parse(fs.readFileSync(logPath, "utf8"));
  logEntries.push({
    id: sha256,
    type: "DELEGATED_HARVEST_REHEARSAL",
    timestampUtc: blockTimeUtc || snapshot.meta.serverUtcIso,
    lotId: "lot-jito-peak",
    fromAsset,
    toAsset,
    realizedLossUsd,
    estimatedTaxSavingUsd,
    netBenefitUsd,
    approveSignature,
    harvestSignature,
    evidenceId: sha256,
    coingeckoAttribution: "Data by Coingecko API",
  });
  fs.writeFileSync(logPath, JSON.stringify(logEntries, null, 2) + "\n", "utf8");

  const remSol = (await conn.getBalance(sponsorKp.publicKey, "confirmed")) / LAMPORTS_PER_SOL;
  console.log(
    JSON.stringify(
      {
        approveSignature,
        harvestSignature,
        approveExplorerUrl: evidenceFile.approveExplorerUrl,
        harvestExplorerUrl: evidenceFile.harvestExplorerUrl,
        sha256,
        slot: txInfo?.slot ?? null,
        blockTimeUtc,
        memoMatchesSha256: memoText === sha256,
        remainingSponsorSol: Number(remSol.toFixed(6)),
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error("REHEARSAL_ERR:", err.message);
  process.exit(1);
});
