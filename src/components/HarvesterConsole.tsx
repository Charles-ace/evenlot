"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Cpu,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Lock,
  RefreshCw,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import type { SnapshotResponse } from "@/lib/coingecko";
import type { EvaluationSummary, LotInput } from "@/lib/types";
import type { DecisionLogEntry, SecurityProof } from "@/lib/data-loader";
import { canonicalizeJson } from "@/lib/canonical";

interface HarvesterConsoleProps {
  initialSnapshot: SnapshotResponse;
  initialEvaluation: EvaluationSummary;
  initialLogs: DecisionLogEntry[];
  securityProof: SecurityProof;
  defaultLots: LotInput[];
}

interface HarvestResultState {
  lotId: string;
  fromAsset: string;
  toAsset: string;
  harvestRawAmount: string;
  twinOutRawAmount: string;
  ownerPubkey: string;
  agentPubkey: string;
  approveSignature: string;
  harvestSignature: string;
  approveExplorerUrl: string;
  harvestExplorerUrl: string;
  canonicalJson: string;
  sha256: string;
  remainingSponsorSol: number;
}

interface VerifyDisplayState {
  loading: boolean;
  error?: string;
  match?: boolean;
  browserSha256?: string;
  memoText?: string | null;
  slot?: number;
  blockTimeUtc?: string | null;
  explorerUrl?: string;
}

const SAMPLE_CSV = `asset,acquiredDateUtc,quantity
JitoSOL,2026-08-15,18
mSOL,2026-12-13,200
bSOL,2026-10-01,25`;

function fmtUsd(value: number | null | undefined) {
  if (value == null || !Number.isFinite(value)) return "—";
  const abs = Math.abs(value).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return value < 0 ? `\u2212$${abs}` : `$${abs}`;
}

function verdictPill(verdict: string) {
  switch (verdict) {
    case "HARVEST":
      return "border-[#15803d]/25 bg-[#15803d]/10 text-[#15803d]";
    case "SKIP_COST":
      return "border-[#c7175f]/25 bg-[#c7175f]/10 text-[#c7175f]";
    case "SKIP_COOLDOWN":
      return "border-[#6d4fd8]/25 bg-[#6d4fd8]/10 text-[#6d4fd8]";
    case "HOLD_GAIN":
      return "border-[#e3e8ef] bg-[#f6f7fa] text-[#4f5d75]";
    default:
      return "border-[#c8201a]/25 bg-[#c8201a]/10 text-[#c8201a]";
  }
}

async function sha256BrowserHex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function parseCsvLots(raw: string): { lots: LotInput[]; error?: string } {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) {
    return { lots: [], error: "Paste at least one CSV row." };
  }
  const startIdx = lines[0].toLowerCase().startsWith("asset,") ? 1 : 0;
  const lots: LotInput[] = [];

  for (let i = startIdx; i < lines.length; i += 1) {
    const parts = lines[i].split(",").map((p) => p.trim());
    if (parts.length < 3) {
      return {
        lots: [],
        error: `Line ${i + 1} must be: asset,acquiredDateUtc,quantity`,
      };
    }
    const [asset, acquiredDateUtc, qtyStr] = parts;
    if (asset !== "JitoSOL" && asset !== "mSOL" && asset !== "bSOL") {
      return {
        lots: [],
        error: `Line ${i + 1}: unsupported asset "${asset}" (use JitoSOL, mSOL, or bSOL).`,
      };
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(acquiredDateUtc)) {
      return {
        lots: [],
        error: `Line ${i + 1}: acquiredDateUtc must be YYYY-MM-DD.`,
      };
    }
    const quantity = Number(qtyStr);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      return {
        lots: [],
        error: `Line ${i + 1}: quantity must be > 0.`,
      };
    }
    lots.push({
      id: `custom-${i + 1}`,
      asset,
      acquiredDateUtc,
      quantity,
    });
  }

  if (lots.length === 0) {
    return { lots: [], error: "No valid lot rows found after header." };
  }
  return { lots };
}

export function HarvesterConsole({
  initialSnapshot,
  initialEvaluation,
  initialLogs,
  securityProof,
  defaultLots,
}: HarvesterConsoleProps) {
  const [snapshotInfo, setSnapshotInfo] =
    useState<SnapshotResponse>(initialSnapshot);
  const [evaluation, setEvaluation] =
    useState<EvaluationSummary>(initialEvaluation);
  const [logs] = useState<DecisionLogEntry[]>(initialLogs);

  const [marginalTaxRatePct, setMarginalTaxRatePct] = useState(25);
  const [minBenefitToCostRatio, setMinBenefitToCostRatio] = useState(1.5);
  const [washCooldownDays, setWashCooldownDays] = useState(30);
  const [portfolioMode, setPortfolioMode] = useState<"default" | "csv">(
    "default"
  );
  const [csvText, setCsvText] = useState(SAMPLE_CSV);
  const [csvError, setCsvError] = useState<string | null>(null);
  const [evaluating, setEvaluating] = useState(false);

  const [harvestLoadingLotId, setHarvestLoadingLotId] = useState<string | null>(
    null
  );
  const [harvestError, setHarvestError] = useState<string | null>(null);
  const [activeHarvest, setActiveHarvest] = useState<HarvestResultState | null>(
    null
  );
  const [verifyState, setVerifyState] = useState<VerifyDisplayState>({
    loading: false,
  });

  const [mcpLoading, setMcpLoading] = useState(false);
  const [mcpOutput, setMcpOutput] = useState<string | null>(null);

  const customParsed = useMemo(() => {
    if (portfolioMode === "default") return { lots: defaultLots };
    return parseCsvLots(csvText);
  }, [portfolioMode, csvText, defaultLots]);

  useEffect(() => {
    if (portfolioMode === "csv" && customParsed.error) {
      setCsvError(customParsed.error);
      return;
    }
    setCsvError(null);

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        setEvaluating(true);
        const res = await fetch("/api/evaluate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            lots: portfolioMode === "csv" ? customParsed.lots : undefined,
            marginalTaxRatePct,
            minBenefitToCostRatio,
            washCooldownDays,
          }),
        });
        const data = await res.json();
        if (res.ok && data.results) {
          setEvaluation(data);
        }
      } catch {
        // Ignore aborted requests
      } finally {
        setEvaluating(false);
      }
    }, 120);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [
    marginalTaxRatePct,
    minBenefitToCostRatio,
    washCooldownDays,
    portfolioMode,
    customParsed,
  ]);

  async function refreshSnapshotNow() {
    try {
      const res = await fetch("/api/snapshot?refresh=1");
      if (res.ok) {
        const data = await res.json();
        setSnapshotInfo(data);
      }
    } catch {
      // keep active snapshot
    }
  }

  async function runDelegatedHarvest(lotId: string) {
    setHarvestLoadingLotId(lotId);
    setHarvestError(null);
    setVerifyState({ loading: false });

    try {
      const res = await fetch("/api/harvest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lotId,
          lots: portfolioMode === "csv" ? customParsed.lots : undefined,
          marginalTaxRatePct,
          minBenefitToCostRatio,
          washCooldownDays,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setHarvestError(
          res.status === 429
            ? "Rate limit reached (max 5 rehearsals/min). Wait a few seconds and retry."
            : data.error ?? "Devnet rehearsal failed."
        );
        return;
      }
      setActiveHarvest(data);
    } catch (err) {
      setHarvestError(
        err instanceof Error ? err.message : "Network error during harvest."
      );
    } finally {
      setHarvestLoadingLotId(null);
    }
  }

  async function verifyInBrowser(
    canonicalJson: string,
    txSig: string,
    explorerUrl: string
  ) {
    setVerifyState({ loading: true, explorerUrl });
    try {
      const [browserSha256, res] = await Promise.all([
        sha256BrowserHex(canonicalJson),
        fetch(`/api/verify?tx=${encodeURIComponent(txSig)}`),
      ]);
      const data = await res.json();
      if (!res.ok) {
        setVerifyState({
          loading: false,
          error: data.error ?? "On-chain verification failed.",
          explorerUrl,
        });
        return;
      }
      setVerifyState({
        loading: false,
        browserSha256,
        memoText: data.memoText,
        match: Boolean(data.memoText && data.memoText === browserSha256),
        slot: data.slot,
        blockTimeUtc: data.blockTimeUtc,
        explorerUrl,
      });
    } catch (err) {
      setVerifyState({
        loading: false,
        error: err instanceof Error ? err.message : "Verification error.",
        explorerUrl,
      });
    }
  }

  async function verifyCommittedLogRun(entry: DecisionLogEntry) {
    const hash = entry.evidenceId;
    const txSig = entry.harvestSignature;
    if (!hash || !txSig) return;
    setVerifyState({ loading: true });
    try {
      const evRes = await fetch(`/api/evidence/${hash}`);
      const evData = await evRes.json();
      if (!evRes.ok || !evData.canonicalJson) {
        setVerifyState({
          loading: false,
          error: evData.error ?? "Evidence JSON unavailable.",
        });
        return;
      }
      const canonical =
        typeof evData.canonicalJson === "string"
          ? evData.canonicalJson
          : canonicalizeJson(evData.canonicalJson);
      await verifyInBrowser(
        canonical,
        txSig,
        `https://explorer.solana.com/tx/${txSig}?cluster=devnet`
      );
    } catch (err) {
      setVerifyState({
        loading: false,
        error: err instanceof Error ? err.message : "Could not load evidence.",
      });
    }
  }

  function downloadReceiptBlob() {
    if (!activeHarvest) return;
    const blob = new Blob([activeHarvest.canonicalJson], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `evenlot-receipt-${activeHarvest.sha256.slice(0, 12)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function testMcpTool() {
    setMcpLoading(true);
    try {
      const res = await fetch("/api/mcp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: {
            name: "evaluate_lst_harvest",
            arguments: {
              marginalTaxRatePct,
              minBenefitToCostRatio,
              washCooldownDays,
            },
          },
        }),
      });
      const data = await res.json();
      setMcpOutput(
        JSON.stringify(data.result?.structuredContent ?? data, null, 2)
      );
    } catch (err) {
      setMcpOutput(
        err instanceof Error ? err.message : "Failed to call /api/mcp"
      );
    } finally {
      setMcpLoading(false);
    }
  }

  const csvUrl = `/api/csv?taxRate=${marginalTaxRatePct}&minRatio=${minBenefitToCostRatio}&cooldown=${washCooldownDays}`;
  const benefitTotal = Math.max(evaluation.totals.totalEstimatedTaxSavingUsd, 0.01);
  const costRatioPct = Math.min(
    100,
    Math.round((evaluation.totals.totalSwitchCostUsd / benefitTotal) * 100)
  );

  return (
    <div className="space-y-8">
      {snapshotInfo.liveUnavailable && (
        <div
          role="status"
          className="flex items-center justify-between gap-4 rounded-[5px] border border-[#b45309]/30 bg-[#b45309]/10 px-4 py-3 text-[13px] text-[#0c1424]"
        >
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-4 w-4 text-[#b45309]" strokeWidth={1.75} />
            <span>{snapshotInfo.banner}</span>
          </div>
          <button
            type="button"
            onClick={refreshSnapshotNow}
            className="btn-tactile inline-flex items-center gap-1.5 rounded-[4px] border border-[#e3e8ef] bg-white px-3 py-1 font-mono text-[11px] font-medium text-[#0c1424]"
          >
            <RefreshCw className="h-3 w-3" />
            Retry Live
          </button>
        </div>
      )}

      {/* Top Instrumentation Strip */}
      <section className="grid divide-y divide-[#e3e8ef] overflow-hidden rounded-[5px] border border-[#e3e8ef] bg-white md:grid-cols-4 md:divide-x md:divide-y-0">
        <div className="p-6">
          <div className="font-mono text-[10px] font-semibold tracking-[0.08em] text-[#6b7a92] uppercase">
            Est. Tax Saving
          </div>
          <div className="mt-2 tabular-nums text-[30px] font-medium tracking-[-0.02em] text-[#0c1424]">
            {fmtUsd(evaluation.totals.totalEstimatedTaxSavingUsd)}
          </div>
          <div className="mt-1 text-[12px] text-[#4f5d75]">
            {evaluation.totals.harvestableLots} harvestable lot(s) at{" "}
            {marginalTaxRatePct}% bracket
          </div>
        </div>

        <div className="p-6">
          <div className="font-mono text-[10px] font-semibold tracking-[0.08em] text-[#6b7a92] uppercase">
            Jupiter Switch Cost
          </div>
          <div className="mt-2 tabular-nums text-[30px] font-medium tracking-[-0.02em] text-[#0c1424]">
            {fmtUsd(evaluation.totals.totalSwitchCostUsd)}
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#f1f3f7]">
            <div
              className="h-full bg-[#c7175f] transition-all duration-300"
              style={{ width: `${Math.max(3, costRatioPct)}%` }}
            />
          </div>
        </div>

        <div className="p-6">
          <div className="font-mono text-[10px] font-semibold tracking-[0.08em] text-[#6b7a92] uppercase">
            Net Harvest Benefit
          </div>
          <div className="mt-2 tabular-nums text-[30px] font-medium tracking-[-0.02em] text-[#15803d]">
            {fmtUsd(evaluation.totals.totalNetBenefitUsd)}
          </div>
          <div className="mt-1 text-[12px] text-[#4f5d75]">
            Server clock: {snapshotInfo.snapshot.meta.serverUtcIso.slice(0, 10)} UTC
          </div>
        </div>

        <div className="flex flex-col justify-between bg-[#f6f7fa] p-6">
          <div className="font-mono text-[10px] font-semibold tracking-[0.08em] text-[#6b7a92] uppercase">
            Form 8949 Export
          </div>
          <a
            href={csvUrl}
            className="btn-tactile mt-3 inline-flex items-center justify-center gap-2 rounded-[4px] border border-[#e3e8ef] bg-[#f6f4ee] px-4 py-2.5 text-[13px] font-medium text-[#0c1424] hover:border-[#0c1424]/30"
          >
            <FileSpreadsheet className="h-4 w-4 text-[#c7175f]" strokeWidth={1.75} />
            Download Form 8949-Ready CSV
          </a>
          <p className="mt-2 text-[11px] text-[#6b7a92]">
            Informational only — not tax advice.
          </p>
        </div>
      </section>

      {/* Policy Controls */}
      <section className="rounded-[5px] border border-[#e3e8ef] bg-white p-6 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#e3e8ef] pb-5">
          <div>
            <span className="font-mono text-[11px] font-semibold tracking-[0.08em] text-[#c7175f] uppercase">
              Policy Controls
            </span>
            <h2 className="mt-1 text-[20px] font-medium tracking-[-0.015em] text-[#0c1424]">
              Configure tax bracket, cost multiple, and portfolio lots
            </h2>
          </div>

          <div className="inline-flex rounded-[4px] border border-[#e3e8ef] bg-[#f6f7fa] p-1">
            <button
              type="button"
              onClick={() => setPortfolioMode("default")}
              className={`btn-tactile rounded-[3px] px-3 py-1.5 text-[12px] font-medium ${
                portfolioMode === "default"
                  ? "bg-white text-[#0c1424] shadow-xs"
                  : "text-[#4f5d75] hover:text-[#0c1424]"
              }`}
            >
              Default 2026 Lots
            </button>
            <button
              type="button"
              onClick={() => setPortfolioMode("csv")}
              className={`btn-tactile rounded-[3px] px-3 py-1.5 text-[12px] font-medium ${
                portfolioMode === "csv"
                  ? "bg-white text-[#0c1424] shadow-xs"
                  : "text-[#4f5d75] hover:text-[#0c1424]"
              }`}
            >
              Paste CSV Lots
            </button>
          </div>
        </div>

        <div className="mt-6 grid gap-6 md:grid-cols-3">
          <label className="block space-y-2.5">
            <div className="flex items-center justify-between text-[13px]">
              <span className="font-medium text-[#0c1424]">
                Marginal Tax Rate
              </span>
              <span className="tabular-nums font-mono font-semibold text-[#c7175f]">
                {marginalTaxRatePct}%
              </span>
            </div>
            <input
              type="range"
              min={5}
              max={50}
              step={1}
              value={marginalTaxRatePct}
              onChange={(e) => setMarginalTaxRatePct(Number(e.target.value))}
              className="apple-range w-full"
            />
          </label>

          <label className="block space-y-2.5">
            <div className="flex items-center justify-between text-[13px]">
              <span className="font-medium text-[#0c1424]">
                Min Benefit-to-Cost Multiple
              </span>
              <span className="tabular-nums font-mono font-semibold text-[#c7175f]">
                {minBenefitToCostRatio.toFixed(1)}×
              </span>
            </div>
            <input
              type="range"
              min={1.0}
              max={5.0}
              step={0.1}
              value={minBenefitToCostRatio}
              onChange={(e) => setMinBenefitToCostRatio(Number(e.target.value))}
              className="apple-range w-full"
            />
          </label>

          <label className="block space-y-2.5">
            <div className="flex items-center justify-between text-[13px]">
              <span className="font-medium text-[#0c1424]">
                Wash-Sale Cooldown
              </span>
              <span className="tabular-nums font-mono font-semibold text-[#c7175f]">
                {washCooldownDays} days
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={60}
              step={1}
              value={washCooldownDays}
              onChange={(e) => setWashCooldownDays(Number(e.target.value))}
              className="apple-range w-full"
            />
          </label>
        </div>

        {portfolioMode === "csv" && (
          <div className="mt-6 space-y-2">
            <label
              htmlFor="csv-lots-input"
              className="block font-mono text-[11px] font-semibold tracking-[0.06em] text-[#4f5d75] uppercase"
            >
              CSV Lots (asset,acquiredDateUtc,quantity)
            </label>
            <textarea
              id="csv-lots-input"
              rows={4}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              className="w-full rounded-[4px] border border-[#e3e8ef] bg-[#f6f7fa] p-3 font-mono text-[12px] text-[#0c1424] focus:border-[#c7175f] focus:outline-none"
            />
            {csvError && (
              <p className="text-[12px] font-medium text-[#c8201a]">
                {csvError}
              </p>
            )}
          </div>
        )}
      </section>

      {/* Lot Triage Ledger */}
      <section className="overflow-hidden rounded-[5px] border border-[#e3e8ef] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e3e8ef] px-6 py-4">
          <div>
            <span className="font-mono text-[11px] font-semibold tracking-[0.08em] text-[#c7175f] uppercase">
              Deterministic Lot Triage Ledger
            </span>
            <p className="text-[13px] text-[#4f5d75]">
              Evaluating {evaluation.results.length} lots against live CoinGecko
              paired pools and Jupiter Swap v2 quotes{" "}
              {evaluating ? "· updating…" : ""}
            </p>
          </div>
          <span className="rounded-[4px] border border-[#e3e8ef] bg-[#f6f7fa] px-2.5 py-1 font-mono text-[11px] text-[#4f5d75]">
            Devnet rehearsal · Test tokens (MOCKED)
          </span>
        </div>

        {harvestError && (
          <div className="border-b border-[#c8201a]/20 bg-[#c8201a]/5 px-6 py-3 text-[13px] text-[#c8201a]">
            {harvestError}
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-[#e3e8ef] bg-[#f6f7fa] font-mono text-[10px] tracking-[0.06em] text-[#6b7a92] uppercase">
                <th className="px-5 py-3 font-semibold">Lot</th>
                <th className="px-4 py-3 font-semibold">Basis → Live</th>
                <th className="px-4 py-3 font-semibold">Unrealized P&amp;L</th>
                <th className="px-4 py-3 font-semibold">Tax Saving</th>
                <th className="px-4 py-3 font-semibold">Twin &amp; Cost</th>
                <th className="px-4 py-3 font-semibold">Verdict</th>
                <th className="px-5 py-3 text-right font-semibold">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e3e8ef]">
              {evaluation.results.map((lot) => {
                const bps = lot.citations?.roundTripBps;
                return (
                  <tr key={lot.id} className="align-top hover:bg-[#f6f7fa]/60">
                    <td className="px-5 py-4">
                      <div className="font-semibold text-[#0c1424]">
                        {lot.quantity} {lot.asset}
                      </div>
                      <div className="font-mono text-[11px] text-[#6b7a92]">
                        {lot.id} · {lot.acquiredDateUtc}
                      </div>
                      {lot.skippedTwins.map((skip) => (
                        <div
                          key={skip.asset}
                          className="mt-1.5 inline-block rounded-[4px] border border-[#6d4fd8]/25 bg-[#6d4fd8]/8 px-2 py-0.5 font-mono text-[10px] text-[#6d4fd8]"
                        >
                          {skip.asset} skipped: {skip.reason}
                        </div>
                      ))}
                    </td>
                    <td className="px-4 py-4 tabular-nums">
                      <div className="text-[#4f5d75]">
                        {fmtUsd(lot.costBasisUsd)}
                      </div>
                      <div className="font-medium text-[#0c1424]">
                        → {fmtUsd(lot.currentValueUsd)}
                      </div>
                    </td>
                    <td
                      className={`px-4 py-4 tabular-nums font-medium ${
                        (lot.unrealizedPnlUsd ?? 0) < 0
                          ? "text-[#c7175f]"
                          : "text-[#15803d]"
                      }`}
                    >
                      {fmtUsd(lot.unrealizedPnlUsd)}
                    </td>
                    <td className="px-4 py-4 tabular-nums font-medium text-[#0c1424]">
                      {fmtUsd(lot.estimatedTaxSavingUsd)}
                    </td>
                    <td className="px-4 py-4">
                      {lot.toAsset ? (
                        <div>
                          <div className="font-medium text-[#0c1424]">
                            {lot.toAsset}{" "}
                            {bps != null && (
                              <span className="tabular-nums font-mono text-[12px]">
                                · {bps.toFixed(2)} bps
                              </span>
                            )}
                          </div>
                          <div className="tabular-nums text-[12px] text-[#6b7a92]">
                            Cost {fmtUsd(lot.totalSwitchCostUsd)}
                          </div>
                        </div>
                      ) : (
                        <span className="text-[12px] text-[#6b7a92]">—</span>
                      )}
                      <p className="mt-1 max-w-xs text-[11px] leading-relaxed text-[#4f5d75]">
                        {lot.reason}
                      </p>
                    </td>
                    <td className="px-4 py-4">
                      <span
                        className={`inline-block rounded-[4px] border px-2 py-0.5 font-mono text-[10px] font-semibold ${verdictPill(
                          lot.verdict
                        )}`}
                      >
                        {lot.verdict}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-right">
                      {lot.verdict === "HARVEST" ? (
                        <button
                          type="button"
                          disabled={harvestLoadingLotId !== null}
                          onClick={() => runDelegatedHarvest(lot.id)}
                          className="btn-tactile inline-flex items-center gap-1.5 rounded-[4px] bg-[#c7175f] px-3.5 py-2 text-[12px] font-medium text-white hover:bg-[#ad1252] disabled:opacity-50"
                        >
                          {harvestLoadingLotId === lot.id
                            ? "Confirming on Solana Devnet..."
                            : "Run Delegated Harvest (Devnet)"}
                          <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                        </button>
                      ) : (
                        <span className="font-mono text-[11px] text-[#6b7a92]">
                          Blocked by rule
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Execution & Browser Verification + Security Proof Grid */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-[5px] border border-[#e3e8ef] bg-white p-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <span className="font-mono text-[11px] font-semibold tracking-[0.08em] text-[#c7175f] uppercase">
                On-Chain Audit &amp; Browser Hash Verification
              </span>
              <h3 className="mt-1 text-[18px] font-semibold text-[#0c1424]">
                Verify SPL Memo SHA-256 in Browser
              </h3>
            </div>
            <ShieldCheck className="h-5 w-5 text-[#c7175f]" strokeWidth={1.6} />
          </div>

          {activeHarvest ? (
            <div className="mt-5 space-y-4">
              <div className="rounded-[4px] border border-[#e3e8ef] bg-[#f6f7fa] p-4 font-mono text-[12px] text-[#0c1424]">
                <div>
                  {activeHarvest.fromAsset} → {activeHarvest.toAsset} ·{" "}
                  <span className="text-[#c7175f]">
                    Devnet rehearsal · Test tokens (MOCKED)
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap gap-3 text-[11px]">
                  <a
                    href={activeHarvest.approveExplorerUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[#c7175f] hover:underline"
                  >
                    Tx A (ApproveChecked) <ExternalLink className="h-3 w-3" />
                  </a>
                  <a
                    href={activeHarvest.harvestExplorerUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[#c7175f] hover:underline"
                  >
                    Tx B (TransferChecked + Memo){" "}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    verifyInBrowser(
                      activeHarvest.canonicalJson,
                      activeHarvest.harvestSignature,
                      activeHarvest.harvestExplorerUrl
                    )
                  }
                  className="btn-tactile inline-flex items-center gap-1.5 rounded-[4px] bg-[#0c1424] px-4 py-2 text-[12px] font-medium text-white hover:bg-[#1a253a]"
                >
                  Verify Hash in Browser
                </button>
                <button
                  type="button"
                  onClick={downloadReceiptBlob}
                  className="btn-tactile inline-flex items-center gap-1.5 rounded-[4px] border border-[#e3e8ef] bg-[#f6f4ee] px-4 py-2 text-[12px] font-medium text-[#0c1424]"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download Receipt JSON
                </button>
              </div>
            </div>
          ) : (
            <p className="mt-4 text-[13px] leading-relaxed text-[#4f5d75]">
              Click <strong>Run Delegated Harvest (Devnet)</strong> on any
              HARVEST row above, or click <strong>Verify Hash</strong> on a
              committed Devnet run in the Decision Log below.
            </p>
          )}

          {verifyState.loading && (
            <div className="mt-4 rounded-[4px] border border-[#e3e8ef] bg-[#f6f7fa] p-3 font-mono text-[12px] text-[#4f5d75]">
              Verifying SHA-256 against Solana Devnet RPC…
            </div>
          )}

          {verifyState.error && (
            <div className="mt-4 rounded-[4px] border border-[#c8201a]/30 bg-[#c8201a]/5 p-3 font-mono text-[12px] text-[#c8201a]">
              {verifyState.error}
            </div>
          )}

          {verifyState.browserSha256 && (
            <div className="mt-4 space-y-1.5 rounded-[4px] border border-[#15803d]/30 bg-[#15803d]/5 p-4 font-mono text-[11px] text-[#0c1424]">
              <div className="flex items-center gap-2 font-semibold text-[#15803d]">
                <CheckCircle2 className="h-4 w-4" />
                <span>
                  match={String(verifyState.match)} · slot={verifyState.slot}
                </span>
              </div>
              <div className="break-all text-[#4f5d75]">
                browser={verifyState.browserSha256}
              </div>
              <div className="break-all text-[#4f5d75]">
                memo={verifyState.memoText}
              </div>
            </div>
          )}
        </section>

        <section className="rounded-[5px] border border-[#e3e8ef] bg-white p-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <span className="font-mono text-[11px] font-semibold tracking-[0.08em] text-[#c7175f] uppercase">
                Negative Security Proof
              </span>
              <h3 className="mt-1 text-[18px] font-semibold text-[#0c1424]">
                SPL ApproveChecked Over-Cap Revert
              </h3>
            </div>
            <Lock className="h-5 w-5 text-[#c7175f]" strokeWidth={1.6} />
          </div>

          <div className="mt-5 grid grid-cols-3 gap-3 text-[12px]">
            <div className="rounded-[4px] border border-[#e3e8ef] bg-[#f6f7fa] p-3">
              <div className="text-[#6b7a92]">Funded Balance</div>
              <div className="mt-1 tabular-nums font-mono font-semibold text-[#0c1424]">
                {securityProof.fundedBalanceRaw}
              </div>
            </div>
            <div className="rounded-[4px] border border-[#e3e8ef] bg-[#f6f7fa] p-3">
              <div className="text-[#6b7a92]">Approved Cap</div>
              <div className="mt-1 tabular-nums font-mono font-semibold text-[#0c1424]">
                {securityProof.approvedCapRaw}
              </div>
            </div>
            <div className="rounded-[4px] border border-[#c7175f]/25 bg-[#c7175f]/8 p-3">
              <div className="text-[#c7175f]">Attempted (+1)</div>
              <div className="mt-1 tabular-nums font-mono font-semibold text-[#c7175f]">
                {securityProof.attemptedAmountRaw}
              </div>
            </div>
          </div>

          <div className="mt-4 rounded-[4px] border border-[#e3e8ef] bg-[#090b11] p-3.5 font-mono text-[11px] text-[#33e9da]">
            <div>REJECTED: SPL Token Error 0x1 (insufficient funds)</div>
            <div className="mt-1 truncate text-[#8c9bb5]">
              {securityProof.logs.find((l) => l.includes("Error:")) ??
                JSON.stringify(securityProof.simulationErr)}
            </div>
          </div>

          <div className="mt-3">
            <a
              href={securityProof.setupExplorerUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[12px] font-medium text-[#c7175f] hover:underline"
            >
              View Setup ApproveChecked on Solana Explorer{" "}
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </section>
      </div>

      {/* Decision Log & MCP Panel */}
      <div className="grid gap-6 lg:grid-cols-2" id="decision-log">
        <section className="rounded-[5px] border border-[#e3e8ef] bg-white p-6">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <span className="font-mono text-[11px] font-semibold tracking-[0.08em] text-[#c7175f] uppercase">
                Autonomous Decision Log
              </span>
              <h3 className="mt-1 text-[18px] font-semibold text-[#0c1424]">
                Committed Snapshots &amp; Devnet Runs
              </h3>
            </div>
            <Cpu className="h-5 w-5 text-[#c7175f]" strokeWidth={1.6} />
          </div>

          <div className="divide-y divide-[#e3e8ef]">
            {logs.slice(0, 6).map((entry) => (
              <div
                key={`${entry.timestampUtc}-${entry.id}`}
                className="flex items-center justify-between gap-4 py-3 text-[12px]"
              >
                <div className="min-w-0">
                  <div className="font-mono font-semibold text-[#0c1424]">
                    {entry.type}
                  </div>
                  <div className="truncate text-[#4f5d75]">
                    {entry.summary ??
                      `${entry.fromAsset ?? ""} → ${entry.toAsset ?? ""}`}
                  </div>
                  <div className="font-mono text-[10px] text-[#6b7a92]">
                    {entry.timestampUtc}
                  </div>
                </div>
                {entry.evidenceId && entry.harvestSignature && (
                  <button
                    type="button"
                    onClick={() => verifyCommittedLogRun(entry)}
                    className="btn-tactile shrink-0 rounded-[4px] border border-[#e3e8ef] bg-[#f6f4ee] px-3 py-1.5 font-mono text-[11px] font-medium text-[#0c1424] hover:border-[#c7175f]"
                  >
                    Verify Hash
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>

        <section
          id="mcp-panel"
          className="rounded-[5px] border border-[#e3e8ef] bg-white p-6"
        >
          <div className="mb-4 flex items-center justify-between">
            <div>
              <span className="font-mono text-[11px] font-semibold tracking-[0.08em] text-[#c7175f] uppercase">
                Model Context Protocol
              </span>
              <h3 className="mt-1 text-[18px] font-semibold text-[#0c1424]">
                Live JSON-RPC Endpoint (/api/mcp)
              </h3>
            </div>
            <Terminal className="h-5 w-5 text-[#c7175f]" strokeWidth={1.6} />
          </div>

          <p className="text-[13px] text-[#4f5d75]">
            Exposes{" "}
            <code className="font-mono text-[12px] text-[#0c1424]">
              evaluate_lst_harvest
            </code>{" "}
            and{" "}
            <code className="font-mono text-[12px] text-[#0c1424]">
              get_harvest_log
            </code>{" "}
            for external AI agents.
          </p>

          <button
            type="button"
            onClick={testMcpTool}
            disabled={mcpLoading}
            className="btn-tactile mt-4 inline-flex items-center gap-2 rounded-[4px] bg-[#c7175f] px-4 py-2 text-[12px] font-medium text-white hover:bg-[#ad1252] disabled:opacity-50"
          >
            {mcpLoading
              ? "Calling /api/mcp..."
              : "Test evaluate_lst_harvest via MCP"}
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
          </button>

          {mcpOutput && (
            <pre className="mt-4 max-h-56 overflow-auto rounded-[4px] border border-[#e3e8ef] bg-[#090b11] p-3.5 font-mono text-[11px] text-[#33e9da]">
              {mcpOutput}
            </pre>
          )}
        </section>
      </div>
    </div>
  );
}
