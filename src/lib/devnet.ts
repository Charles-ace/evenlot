import {
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  Signer,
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
import { canonicalizeJson, sha256Hex } from "./canonical";
import { SupportedLst, TAX_DISCLAIMER } from "./config";
import { DEVNET_MINTS } from "./devnet-config";
import { loadRepoEnv } from "./env";
import { EvaluatedLot } from "./types";

export const MEMO_PROGRAM_ID = new PublicKey(
  "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr"
);

export function getDevnetConnection(): Connection {
  loadRepoEnv();
  const rpcUrl = (
    process.env.SOLANA_DEVNET_RPC_URL || "https://api.devnet.solana.com"
  ).trim();
  return new Connection(rpcUrl, "confirmed");
}

export function parseSponsorKeypair(secretOverride?: string): Keypair {
  loadRepoEnv();
  const raw = (secretOverride ?? process.env.SPONSOR_WALLET_SECRET ?? "").trim();
  if (!raw) {
    throw new Error("Missing sponsor wallet secret in environment.");
  }
  if (raw.startsWith("[")) {
    const arr = JSON.parse(raw) as number[];
    return Keypair.fromSecretKey(Uint8Array.from(arr));
  }
  const bytes = bs58.decode(raw);
  return Keypair.fromSecretKey(bytes);
}

export async function assertSponsorMinBalance(
  conn: Connection,
  sponsorPubkey: PublicKey,
  minSol = 0.1
): Promise<number> {
  const lamports = await conn.getBalance(sponsorPubkey, "confirmed");
  const sol = lamports / LAMPORTS_PER_SOL;
  if (sol < minSol) {
    throw new Error(
      `Sponsor wallet balance (${sol.toFixed(4)} SOL) is below required minimum ${minSol} SOL.`
    );
  }
  return sol;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function sendAndPollConfirmed(
  conn: Connection,
  tx: Transaction,
  signers: Signer[]
): Promise<string> {
  const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash("confirmed");
  tx.recentBlockhash = blockhash;
  tx.feePayer = signers[0].publicKey;
  tx.sign(...signers);

  const sig = await conn.sendRawTransaction(tx.serialize(), {
    skipPreflight: false,
  });

  const deadline = Date.now() + 30_000;
  let confirmed = false;

  while (Date.now() < deadline) {
    const statuses = await conn.getSignatureStatuses([sig], {
      searchTransactionHistory: true,
    });
    const val = statuses.value[0];
    if (val) {
      if (val.err) {
        throw new Error(
          `Devnet transaction ${sig} failed onchain: ${JSON.stringify(val.err)}`
        );
      }
      if (
        val.confirmationStatus === "confirmed" ||
        val.confirmationStatus === "finalized"
      ) {
        confirmed = true;
        break;
      }
    }

    const currentHeight = await conn.getBlockHeight("confirmed");
    if (currentHeight > lastValidBlockHeight) {
      break;
    }
    await sleep(800);
  }

  if (!confirmed) {
    throw new Error(
      `Devnet transaction ${sig} did not confirm before timeout or blockhash expiry.`
    );
  }

  return sig;
}

export interface RehearsalExecutionResult {
  approveSignature: string;
  harvestSignature: string;
  approveExplorerUrl: string;
  harvestExplorerUrl: string;
  ownerPubkey: string;
  agentPubkey: string;
  fromAsset: SupportedLst;
  toAsset: SupportedLst;
  harvestRawAmount: string;
  twinOutRawAmount: string;
  canonicalJson: string;
  sha256: string;
  remainingSponsorSol: number;
}

export async function executeDelegatedHarvestRehearsal(
  planLot: EvaluatedLot
): Promise<RehearsalExecutionResult> {
  if (
    planLot.verdict !== "HARVEST" ||
    !planLot.toAsset ||
    !planLot.harvestRawAmount ||
    !planLot.twinOutRawAmount ||
    !planLot.citations
  ) {
    throw new Error(`Lot ${planLot.id} is not eligible for HARVEST execution.`);
  }

  const fromCfg = DEVNET_MINTS[planLot.fromAsset];
  const toCfg = DEVNET_MINTS[planLot.toAsset];
  if (!fromCfg?.mint || !toCfg?.mint) {
    throw new Error("Devnet rehearsal mints are not configured.");
  }

  const conn = getDevnetConnection();
  const sponsorKp = parseSponsorKeypair();
  await assertSponsorMinBalance(conn, sponsorKp.publicKey, 0.1);

  const ownerKp = Keypair.generate();
  const agentKp = Keypair.generate();

  const fromMintPk = new PublicKey(fromCfg.mint);
  const toMintPk = new PublicKey(toCfg.mint);
  const sponsorFromAta = new PublicKey(fromCfg.sponsorAta);
  const sponsorToAta = new PublicKey(toCfg.sponsorAta);
  const ownerFromAta = getAssociatedTokenAddressSync(fromMintPk, ownerKp.publicKey);
  const ownerToAta = getAssociatedTokenAddressSync(toMintPk, ownerKp.publicKey);

  const harvestRaw = BigInt(planLot.harvestRawAmount);
  const twinOutRaw = BigInt(planLot.twinOutRawAmount);

  // Tx A: Fund ephemeral ownerKp and ApproveChecked exact harvestRawAmount to agentKp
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
      harvestRaw,
      fromCfg.decimals,
      [],
      TOKEN_PROGRAM_ID
    ),
    createApproveCheckedInstruction(
      ownerFromAta,
      fromMintPk,
      agentKp.publicKey,
      ownerKp.publicKey,
      harvestRaw,
      fromCfg.decimals,
      [],
      TOKEN_PROGRAM_ID
    )
  );

  const approveSignature = await sendAndPollConfirmed(conn, txA, [sponsorKp, ownerKp]);

  const evidencePayload = {
    mode: "DEVNET_DELEGATED_REHEARSAL",
    disclaimer: TAX_DISCLAIMER,
    lotId: planLot.id,
    fromAsset: planLot.fromAsset,
    toAsset: planLot.toAsset,
    quantity: planLot.quantity,
    acquiredDateUtc: planLot.acquiredDateUtc,
    costBasisUsd: planLot.costBasisUsd,
    currentValueUsd: planLot.currentValueUsd,
    realizedLossUsd: planLot.realizedLossUsd,
    estimatedTaxSavingUsd: planLot.estimatedTaxSavingUsd,
    totalSwitchCostUsd: planLot.totalSwitchCostUsd,
    netBenefitUsd: planLot.netBenefitUsd,
    harvestRawAmount: planLot.harvestRawAmount,
    twinOutRawAmount: planLot.twinOutRawAmount,
    ownerPubkey: ownerKp.publicKey.toBase58(),
    agentPubkey: agentKp.publicKey.toBase58(),
    approveSignature,
    citations: planLot.citations,
  };

  const canonicalJson = canonicalizeJson(evidencePayload);
  const sha256 = sha256Hex(canonicalJson);

  // Tx B: Autonomous delegated harvest signed by [sponsorKp, agentKp] — NOT ownerKp!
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
      harvestRaw,
      fromCfg.decimals,
      [],
      TOKEN_PROGRAM_ID
    ),
    createTransferCheckedInstruction(
      sponsorToAta,
      toMintPk,
      ownerToAta,
      sponsorKp.publicKey,
      twinOutRaw,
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
  const remainingLamports = await conn.getBalance(sponsorKp.publicKey, "confirmed");

  return {
    approveSignature,
    harvestSignature,
    approveExplorerUrl: `https://explorer.solana.com/tx/${approveSignature}?cluster=devnet`,
    harvestExplorerUrl: `https://explorer.solana.com/tx/${harvestSignature}?cluster=devnet`,
    ownerPubkey: ownerKp.publicKey.toBase58(),
    agentPubkey: agentKp.publicKey.toBase58(),
    fromAsset: planLot.fromAsset,
    toAsset: planLot.toAsset,
    harvestRawAmount: planLot.harvestRawAmount,
    twinOutRawAmount: planLot.twinOutRawAmount,
    canonicalJson,
    sha256,
    remainingSponsorSol: Number((remainingLamports / LAMPORTS_PER_SOL).toFixed(6)),
  };
}

export interface VerifiedDevnetTx {
  signature: string;
  slot: number;
  blockTime: number | null;
  blockTimeUtc: string | null;
  err: unknown;
  delegateTransfers: Array<{
    source: string;
    destination: string;
    authority: string;
    mint: string;
    amount: string;
  }>;
  memoText: string | null;
}

export async function verifyDevnetTransaction(
  sig: string
): Promise<VerifiedDevnetTx> {
  const decoded = bs58.decode(sig);
  if (decoded.length !== 64) {
    throw new Error("Invalid Solana transaction signature (expected 64 bytes).");
  }

  loadRepoEnv();
  const rpcUrl = (
    process.env.SOLANA_DEVNET_RPC_URL || "https://api.devnet.solana.com"
  ).trim();
  const rpcRes = await fetch(rpcUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "getTransaction",
      params: [sig, { encoding: "jsonParsed", maxSupportedTransactionVersion: 0 }],
    }),
  });
  const rpcJson = (await rpcRes.json()) as { result?: any };
  const tx = rpcJson.result;

  if (!tx) {
    throw new Error(`Devnet transaction ${sig} not found.`);
  }

  const delegateTransfers: VerifiedDevnetTx["delegateTransfers"] = [];
  let memoText: string | null = null;

  const instructions = tx.transaction.message.instructions || [];
  for (const ix of instructions) {
    const pid =
      typeof ix.programId === "string"
        ? ix.programId
        : ix.programId?.toBase58?.() || "";
    if ("parsed" in ix && ix.parsed && typeof ix.parsed === "object") {
      const p = ix.parsed as { type?: string; info?: Record<string, unknown> };
      if (
        (p.type === "transferChecked" || p.type === "transfer") &&
        p.info
      ) {
        const tokenAmt = p.info.tokenAmount as { amount?: string } | undefined;
        delegateTransfers.push({
          source: String(p.info.source || ""),
          destination: String(p.info.destination || ""),
          authority: String(p.info.authority || ""),
          mint: String(p.info.mint || ""),
          amount: String(tokenAmt?.amount ?? p.info.amount ?? ""),
        });
      }
    }
    if (pid === MEMO_PROGRAM_ID.toBase58()) {
      if ("parsed" in ix && typeof ix.parsed === "string") {
        memoText = ix.parsed;
      } else if ("data" in ix && typeof ix.data === "string") {
        memoText = Buffer.from(bs58.decode(ix.data)).toString("utf8");
      }
    }
  }

  return {
    signature: sig,
    slot: tx.slot,
    blockTime: tx.blockTime ?? null,
    blockTimeUtc:
      tx.blockTime != null
        ? new Date(tx.blockTime * 1000).toISOString()
        : null,
    err: tx.meta?.err ?? null,
    delegateTransfers,
    memoText,
  };
}
