import fs from "node:fs";
import path from "node:path";

export interface DecisionLogEntry {
  id: string;
  type: string;
  timestampUtc: string;
  keyMode?: string;
  coingeckoAttribution?: string;
  summary?: string;
  lotId?: string;
  fromAsset?: string;
  toAsset?: string;
  realizedLossUsd?: number;
  estimatedTaxSavingUsd?: number;
  netBenefitUsd?: number;
  approveSignature?: string;
  harvestSignature?: string;
  evidenceId?: string;
  totals?: {
    harvestableLots?: number;
    totalNetBenefitUsd?: number;
  };
}

export interface SecurityProof {
  testName: string;
  asset: string;
  mint: string;
  ownerPubkey: string;
  agentPubkey: string;
  setupApproveSignature: string;
  setupExplorerUrl: string;
  fundedBalanceRaw: string;
  approvedCapRaw: string;
  attemptedAmountRaw: string;
  simulationErr: unknown;
  logs: string[];
}

export function readCommittedJson<T>(relativePath: string): T {
  const fullPath = path.resolve(process.cwd(), relativePath);
  const raw = fs.readFileSync(fullPath, "utf8");
  return JSON.parse(raw) as T;
}
