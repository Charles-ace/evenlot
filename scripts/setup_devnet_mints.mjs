import fs from "fs";
import path from "path";
import {
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  SystemProgram,
  Transaction,
} from "@solana/web3.js";
import {
  createAssociatedTokenAccountIdempotentInstruction,
  createInitializeMintInstruction,
  createMintToCheckedInstruction,
  getAssociatedTokenAddressSync,
  MINT_SIZE,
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
      if (
        (v.startsWith('"') && v.endsWith('"')) ||
        (v.startsWith("'") && v.endsWith("'"))
      ) {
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
    const statuses = await conn.getSignatureStatuses([sig], {
      searchTransactionHistory: true,
    });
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
  const rpcUrl = (
    process.env.SOLANA_DEVNET_RPC_URL || "https://api.devnet.solana.com"
  ).trim();
  const conn = new Connection(rpcUrl, "confirmed");
  const sponsorKp = parseSponsor();
  const lamports = await conn.getBalance(sponsorKp.publicKey, "confirmed");
  const sol = lamports / LAMPORTS_PER_SOL;
  if (sol < 0.2) {
    throw new Error(`Sponsor SOL (${sol}) < 0.2 SOL`);
  }

  const mintRent = await conn.getMinimumBalanceForRentExemption(MINT_SIZE);
  const assets = ["JitoSOL", "mSOL", "bSOL"];
  const cfg = {};

  for (const asset of assets) {
    const mintKp = Keypair.generate();
    const sponsorAta = getAssociatedTokenAddressSync(
      mintKp.publicKey,
      sponsorKp.publicKey
    );

    const tx = new Transaction().add(
      SystemProgram.createAccount({
        fromPubkey: sponsorKp.publicKey,
        newAccountPubkey: mintKp.publicKey,
        space: MINT_SIZE,
        lamports: mintRent,
        programId: TOKEN_PROGRAM_ID,
      }),
      createInitializeMintInstruction(
        mintKp.publicKey,
        9,
        sponsorKp.publicKey,
        null,
        TOKEN_PROGRAM_ID
      ),
      createAssociatedTokenAccountIdempotentInstruction(
        sponsorKp.publicKey,
        sponsorAta,
        sponsorKp.publicKey,
        mintKp.publicKey,
        TOKEN_PROGRAM_ID
      ),
      createMintToCheckedInstruction(
        mintKp.publicKey,
        sponsorAta,
        sponsorKp.publicKey,
        1_000_000_000_000_000n,
        9,
        [],
        TOKEN_PROGRAM_ID
      )
    );

    const sig = await sendAndPollConfirmed(conn, tx, [sponsorKp, mintKp]);
    cfg[asset] = {
      mint: mintKp.publicKey.toBase58(),
      sponsorAta: sponsorAta.toBase58(),
      decimals: 9,
    };
    console.log(`Created dev-${asset}: mint=${cfg[asset].mint} (9 dec) tx=${sig}`);
  }

  const tsContent = `import { SupportedLst } from "./config";

export interface DevnetLstConfig {
  mint: string;
  sponsorAta: string;
  decimals: number;
}

export const DEVNET_MINTS: Record<SupportedLst, DevnetLstConfig> = ${JSON.stringify(
    cfg,
    null,
    2
  )};
`;

  fs.writeFileSync(
    path.resolve(process.cwd(), "src/lib/devnet-config.ts"),
    tsContent,
    "utf8"
  );
  const rem = await conn.getBalance(sponsorKp.publicKey, "confirmed");
  console.log(`Remaining sponsor SOL: ${(rem / LAMPORTS_PER_SOL).toFixed(6)}`);
}

main().catch((err) => {
  console.error("SETUP_DEVNET_ERR:", err.message);
  process.exit(1);
});
