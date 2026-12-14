import fs from "fs";
import path from "path";
import {
  Connection,
  Keypair,
  Transaction,
} from "@solana/web3.js";
import {
  createApproveCheckedInstruction,
  createAssociatedTokenAccountIdempotentInstruction,
  createTransferCheckedInstruction,
  getAssociatedTokenAddressSync,
  TOKEN_PROGRAM_ID,
} from "@solana/spl-token";
import bs58 from "bs58";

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
  const rpcUrl = (process.env.SOLANA_DEVNET_RPC_URL || "https://api.devnet.solana.com").trim();
  const conn = new Connection(rpcUrl, "confirmed");
  const sponsorKp = parseSponsor();
  const devnetCfg = readDevnetConfig();
  const jitoCfg = devnetCfg.JitoSOL;
  const mintPk = new (await import("@solana/web3.js")).PublicKey(jitoCfg.mint);
  const sponsorAta = new (await import("@solana/web3.js")).PublicKey(jitoCfg.sponsorAta);

  const ownerKp = Keypair.generate();
  const agentKp = Keypair.generate();
  const ownerAta = getAssociatedTokenAddressSync(mintPk, ownerKp.publicKey);

  const approvedCap = 25_000_000_000n; // 25 dev-JitoSOL
  const fundedBalance = approvedCap + 1n;
  const attemptedOverCap = approvedCap + 1n;

  // Setup: fund ownerAta with approvedCap + 1n, but approve ONLY approvedCap to agentKp
  const setupTx = new Transaction().add(
    createAssociatedTokenAccountIdempotentInstruction(
      sponsorKp.publicKey,
      ownerAta,
      ownerKp.publicKey,
      mintPk,
      TOKEN_PROGRAM_ID
    ),
    createTransferCheckedInstruction(
      sponsorAta,
      mintPk,
      ownerAta,
      sponsorKp.publicKey,
      fundedBalance,
      jitoCfg.decimals,
      [],
      TOKEN_PROGRAM_ID
    ),
    createApproveCheckedInstruction(
      ownerAta,
      mintPk,
      agentKp.publicKey,
      ownerKp.publicKey,
      approvedCap,
      jitoCfg.decimals,
      [],
      TOKEN_PROGRAM_ID
    )
  );

  const setupApproveSignature = await sendAndPollConfirmed(conn, setupTx, [sponsorKp, ownerKp]);

  // Attempt transfer of approvedCap + 1n signed by [sponsorKp, agentKp]
  const attackTx = new Transaction().add(
    createTransferCheckedInstruction(
      ownerAta,
      mintPk,
      sponsorAta,
      agentKp.publicKey,
      attemptedOverCap,
      jitoCfg.decimals,
      [],
      TOKEN_PROGRAM_ID
    )
  );
  const { blockhash } = await conn.getLatestBlockhash("confirmed");
  attackTx.recentBlockhash = blockhash;
  attackTx.feePayer = sponsorKp.publicKey;
  attackTx.sign(sponsorKp, agentKp);

  const sim = await conn.simulateTransaction(attackTx);
  if (!sim.value.err) {
    throw new Error("SECURITY_PROOF_FAILED: Over-cap delegated transfer unexpectedly succeeded!");
  }

  const proof = {
    testName: "SPL_DELEGATE_ALLOWANCE_CAP_NEGATIVE_PROOF",
    asset: "dev-JitoSOL",
    mint: jitoCfg.mint,
    ownerPubkey: ownerKp.publicKey.toBase58(),
    agentPubkey: agentKp.publicKey.toBase58(),
    setupApproveSignature,
    setupExplorerUrl: `https://explorer.solana.com/tx/${setupApproveSignature}?cluster=devnet`,
    fundedBalanceRaw: fundedBalance.toString(),
    approvedCapRaw: approvedCap.toString(),
    attemptedAmountRaw: attemptedOverCap.toString(),
    simulationErr: sim.value.err,
    logs: sim.value.logs || [],
  };

  fs.writeFileSync(
    path.resolve(process.cwd(), "data/security-proof.json"),
    JSON.stringify(proof, null, 2) + "\n",
    "utf8"
  );
  console.log(JSON.stringify(proof, null, 2));
}

main().catch((err) => {
  console.error("DELEGATE_CAP_ERR:", err.message);
  process.exit(1);
});
