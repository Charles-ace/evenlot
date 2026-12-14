"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Download,
  ExternalLink,
  FileCheck2,
  Play,
  RefreshCw,
  ShieldAlert,
  Upload,
} from "lucide-react";
import { SUPPORTED_LSTS, SupportedLst, TAX_DISCLAIMER } from "@/lib/config";
import { EvaluationSummary, LotInput } from "@/lib/types";

export interface CommittedEvidence {
  sha256: string;
  canonicalJson: string;
  approveSignature: string;
  harvestSignature: string;
  approveExplorerUrl: string;
  harvestExplorerUrl: string;
  payload?: {
    ownerPubkey?: string;
    agentPubkey?: string;
    fromAsset?: string;
    toAsset?: string;
    harvestRawAmount?: string;
    twinOutRawAmount?: string;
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

export interface DecisionLogItem {
  id: string;
  type: string;
  timestampUtc: string;
  summary?: string;
  fromAsset?: string;
  toAsset?: string;
  realizedLossUsd?: number;
  estimatedTaxSavingUsd?: number;
  netBenefitUsd?: number;
  approveSignature?: string;
  harvestSignature?: string;
  evidenceId?: string;
  counts?: Record<string, number>;
  totalNetBenefitUsd?: number;
}

interface ActiveRunState {
  source: "committed" | "live";
  ownerPubkey: string;
  agentPubkey: string;
  approveSignature: string;
  harvestSignature: string;
  approveExplorerUrl: string;
  harvestExplorerUrl: string;
  canonicalJson: string;
  sha256: string;
  fromAsset: string;
  toAsset: string;
}

interface Props {
  initialServerDate: string;
  initialLiveUnavailable: boolean;
  initialBanner: string | null;
  initialSummary: EvaluationSummary;
  initialSecurityProof: SecurityProof | null;
  initialDecisionLog: DecisionLogItem[];
  initialCommittedEvidence: CommittedEvidence | null;
}

async function browserSha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function parseCsvLots(raw: string): { lots: LotInput[]; error: string | null } {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) {
    return { lots: [], error: "Paste at least one CSV row: asset,acquiredDateUtc,quantity" };
  }
  const lots: LotInput[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (i === 0 && line.toLowerCase().startsWith("asset,")) continue;
    const parts = line.split(",").map((s) => s.trim());
    if (parts.length < 3) {
      return {
        lots: [],
        error: `Line ${i + 1} invalid: expected asset,acquiredDateUtc,quantity`,
      };
    }
    const [assetRaw, dateStr, qtyStr, basisStr] = parts;
    const asset = SUPPORTED_LSTS.find(
      (s) => s.toLowerCase() === assetRaw.toLowerCase()
    ) as SupportedLst | undefined;
    if (!asset) {
      return {
        lots: [],
        error: `Line ${i + 1}: unsupported asset "${assetRaw}". Use JitoSOL, mSOL, or bSOL.`,
      };
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      return {
        lots: [],
        error: `Line ${i + 1}: invalid date "${dateStr}". Expected YYYY-MM-DD.`,
      };
    }
    const quantity = Number(qtyStr);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      return { lots: [], error: `Line ${i + 1}: quantity must be > 0.` };
    }
    const overrideCostBasisUsd =
      basisStr && Number.isFinite(Number(basisStr)) ? Number(basisStr) : undefined;
    lots.push({
      id: `csv-lot-${i + 1}`,
      asset,
      acquiredDateUtc: dateStr,
      quantity,
      overrideCostBasisUsd,
    });
  }
  if (lots.length === 0) {
    return { lots: [], error: "No data rows found after CSV header." };
  }
  return { lots, error: null };
}

function verdictStyle(verdict: string): string {
  switch (verdict) {
    case "HARVEST":
      return "border-blue-200 bg-blue-50 text-[#1D4ED8]";
    case "SKIP_COST":
      return "border-amber-200 bg-amber-50 text-amber-800";
    case "SKIP_COOLDOWN":
      return "border-purple-200 bg-purple-50 text-purple-800";
    case "HOLD_GAIN":
      return "border-emerald-200 bg-emerald-50 text-emerald-800";
    default:
      return "border-slate-200 bg-slate-100 text-slate-700";
  }
}

export function HarvesterConsole({
  initialServerDate,
  initialLiveUnavailable,
  initialBanner,
  initialSummary,
  initialSecurityProof,
  initialDecisionLog,
  initialCommittedEvidence,
}: Props) {
  const [serverDate, setServerDate] = useState(initialServerDate);
  const [liveUnavailable, setLiveUnavailable] = useState(initialLiveUnavailable);
  const [banner, setBanner] = useState<string | null>(initialBanner);
  const [refreshing, setRefreshing] = useState(false);

  const [taxRate, setTaxRate] = useState(initialSummary.params.marginalTaxRatePct);
  const [minRatio, setMinRatio] = useState(initialSummary.params.minBenefitToCostRatio);
  const [cooldownDays, setCooldownDays] = useState(initialSummary.params.washCooldownDays);

  const [portfolioMode, setPortfolioMode] = useState<"default" | "csv">("default");
  const [csvInput, setCsvInput] = useState(
    "asset,acquiredDateUtc,quantity\nJitoSOL,2026-01-18,15\nmSOL,2026-12-13,200"
  );
  const [csvError, setCsvError] = useState<string | null>(null);
  const [customLots, setCustomLots] = useState<LotInput[] | null>(null);

  const [summary, setSummary] = useState<EvaluationSummary>(initialSummary);
  const [evaluating, setEvaluating] = useState(false);

  const [executingLotId, setExecutingLotId] = useState<string | null>(null);
  const [harvestError, setHarvestError] = useState<string | null>(null);

  const [activeRun, setActiveRun] = useState<ActiveRunState | null>(() => {
    if (!initialCommittedEvidence) return null;
    return {
      source: "committed",
      ownerPubkey: initialCommittedEvidence.payload?.ownerPubkey || "Committed Ephemeral Owner",
      agentPubkey: initialCommittedEvidence.payload?.agentPubkey || "Committed Delegate",
      approveSignature: initialCommittedEvidence.approveSignature,
      harvestSignature: initialCommittedEvidence.harvestSignature,
      approveExplorerUrl: initialCommittedEvidence.approveExplorerUrl,
      harvestExplorerUrl: initialCommittedEvidence.harvestExplorerUrl,
      canonicalJson: initialCommittedEvidence.canonicalJson,
      sha256: initialCommittedEvidence.sha256,
      fromAsset: initialCommittedEvidence.payload?.fromAsset || "JitoSOL",
      toAsset: initialCommittedEvidence.payload?.toAsset || "mSOL",
    };
  });

  const [verifyingHash, setVerifyingHash] = useState(false);
  const [hashVerifyResult, setHashVerifyResult] = useState<{
    match: boolean;
    browser: string;
    memo: string | null;
    slot: number | null;
    blockTimeUtc: string | null;
    error?: string;
  } | null>(null);

  const [mcpLoading, setMcpLoading] = useState(false);
  const [mcpResult, setMcpResult] = useState<string | null>(null);

  const runEvaluate = useCallback(
    async (
      nextTax: number,
      nextRatio: number,
      nextCooldown: number,
      lotsOverride: LotInput[] | null
    ) => {
      setEvaluating(true);
      try {
        const res = await fetch("/api/evaluate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            lots: lotsOverride ?? undefined,
            marginalTaxRatePct: nextTax,
            minBenefitToCostRatio: nextRatio,
            washCooldownDays: nextCooldown,
          }),
        });
        const data = await res.json();
        if (res.ok && data.summary) {
          setSummary(data.summary);
          setLiveUnavailable(Boolean(data.liveUnavailable));
          setBanner(data.banner || null);
        }
      } finally {
        setEvaluating(false);
      }
    },
    []
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      runEvaluate(
        taxRate,
        minRatio,
        cooldownDays,
        portfolioMode === "csv" ? customLots : null
      );
    }, 120);
    return () => clearTimeout(timer);
  }, [taxRate, minRatio, cooldownDays, portfolioMode, customLots, runEvaluate]);

  async function handleRefreshSnapshot() {
    setRefreshing(true);
    try {
      const res = await fetch("/api/snapshot?refresh=1");
      const data = await res.json();
      if (data.snapshot?.meta?.serverDate) {
        setServerDate(data.snapshot.meta.serverDate);
      }
      setLiveUnavailable(Boolean(data.liveUnavailable));
      setBanner(data.banner || null);
      await runEvaluate(
        taxRate,
        minRatio,
        cooldownDays,
        portfolioMode === "csv" ? customLots : null
      );
    } finally {
      setRefreshing(false);
    }
  }

  function handleApplyCsv() {
    const parsed = parseCsvLots(csvInput);
    if (parsed.error) {
      setCsvError(parsed.error);
      return;
    }
    setCsvError(null);
    setCustomLots(parsed.lots);
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsvInput(text);
    const parsed = parseCsvLots(text);
    if (parsed.error) {
      setCsvError(parsed.error);
    } else {
      setCsvError(null);
      setCustomLots(parsed.lots);
    }
  }

  async function handleExecuteHarvest(lotId: string) {
    setExecutingLotId(lotId);
    setHarvestError(null);
    setHashVerifyResult(null);
    try {
      const res = await fetch("/api/harvest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lotId,
          lots: portfolioMode === "csv" ? customLots ?? undefined : undefined,
          marginalTaxRatePct: taxRate,
          minBenefitToCostRatio: minRatio,
          washCooldownDays: cooldownDays,
        }),
      });
      const data = await res.json();
      if (res.status === 429) {
        setHarvestError(
          data.error || "Rate limit hit (5/min). Wait a few seconds and retry."
        );
        return;
      }
      if (!res.ok) {
        setHarvestError(data.error || "Delegated harvest rehearsal failed.");
        return;
      }
      const ex = data.execution;
      setActiveRun({
        source: "live",
        ownerPubkey: ex.ownerPubkey,
        agentPubkey: ex.agentPubkey,
        approveSignature: ex.approveSignature,
        harvestSignature: ex.harvestSignature,
        approveExplorerUrl: ex.approveExplorerUrl,
        harvestExplorerUrl: ex.harvestExplorerUrl,
        canonicalJson: ex.canonicalJson,
        sha256: ex.sha256,
        fromAsset: ex.fromAsset,
        toAsset: ex.toAsset,
      });
    } catch {
      setHarvestError("Network error submitting Devnet rehearsal.");
    } finally {
      setExecutingLotId(null);
    }
  }

  async function handleVerifyHashInBrowser(targetRun?: ActiveRunState | null) {
    const run = targetRun || activeRun;
    if (!run) return;
    setVerifyingHash(true);
    setHashVerifyResult(null);
    try {
      const browserDigest = await browserSha256Hex(run.canonicalJson);
      const res = await fetch(`/api/verify?tx=${encodeURIComponent(run.harvestSignature)}`);
      const txData = await res.json();
      if (!res.ok) {
        setHashVerifyResult({
          match: false,
          browser: browserDigest,
          memo: null,
          slot: null,
          blockTimeUtc: null,
          error: txData.error || "Transaction verification failed",
        });
        return;
      }
      const memo = txData.memoText ?? null;
      setHashVerifyResult({
        match: Boolean(memo && memo === browserDigest),
        browser: browserDigest,
        memo,
        slot: txData.slot ?? null,
        blockTimeUtc: txData.blockTimeUtc ?? null,
      });
    } finally {
      setVerifyingHash(false);
    }
  }

  async function handleVerifyCommittedFromLog(evidenceId: string) {
    setVerifyingHash(true);
    setHashVerifyResult(null);
    try {
      const evRes = await fetch(`/api/evidence/${evidenceId}`);
      if (!evRes.ok) return;
      const ev = (await evRes.json()) as CommittedEvidence;
      const loaded: ActiveRunState = {
        source: "committed",
        ownerPubkey: ev.payload?.ownerPubkey || "Committed Ephemeral Owner",
        agentPubkey: ev.payload?.agentPubkey || "Committed Delegate",
        approveSignature: ev.approveSignature,
        harvestSignature: ev.harvestSignature,
        approveExplorerUrl: ev.approveExplorerUrl,
        harvestExplorerUrl: ev.harvestExplorerUrl,
        canonicalJson: ev.canonicalJson,
        sha256: ev.sha256,
        fromAsset: ev.payload?.fromAsset || "JitoSOL",
        toAsset: ev.payload?.toAsset || "mSOL",
      };
      setActiveRun(loaded);
      await handleVerifyHashInBrowser(loaded);
    } finally {
      setVerifyingHash(false);
    }
  }

  function handleDownloadReceiptJson() {
    if (!activeRun) return;
    const blob = new Blob([activeRun.canonicalJson], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `gusset-receipt-${activeRun.sha256.slice(0, 12)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleTestMcp() {
    setMcpLoading(true);
    setMcpResult(null);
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
              marginalTaxRatePct: taxRate,
              minBenefitToCostRatio: minRatio,
              washCooldownDays: cooldownDays,
            },
          },
        }),
      });
      const json = await res.json();
      const textPayload = json?.result?.content?.[0]?.text;
      if (textPayload) {
        const parsed = JSON.parse(textPayload) as EvaluationSummary;
        setMcpResult(
          JSON.stringify(
            {
              jsonrpc: json.jsonrpc,
              tool: "evaluate_lst_harvest",
              serverUtcIso: parsed.serverUtcIso,
              totals: parsed.totals,
              verdicts: parsed.results.map((r) => ({ id: r.id, verdict: r.verdict })),
            },
            null,
            2
          )
        );
      } else {
        setMcpResult(JSON.stringify(json, null, 2));
      }
    } finally {
      setMcpLoading(false);
    }
  }

  const counts = useMemo(() => {
    const m = { HARVEST: 0, SKIP_COST: 0, SKIP_COOLDOWN: 0, HOLD_GAIN: 0 };
    for (const r of summary.results) {
      if (r.verdict in m) m[r.verdict as keyof typeof m] += 1;
    }
    return m;
  }, [summary]);

  const totalSaving = summary.totals.totalEstimatedTaxSavingUsd;
  const totalCost = summary.totals.totalSwitchCostUsd;
  const costRatioPct =
    totalSaving > 0 ? Math.min(100, Math.max(2, (totalCost / totalSaving) * 100)) : 0;

  const csvUrl = `/api/csv?marginalTaxRatePct=${taxRate}&minBenefitToCostRatio=${minRatio}&washCooldownDays=${cooldownDays}`;

  return (
    <div className="space-y-6">
      {/* Persistent Top Snapshot Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
          <span className="inline-flex h-2 w-2 rounded-full bg-emerald-500" />
          <span className="font-medium text-slate-900">CoinGecko Server Clock:</span>
          <span className="tabular-nums font-mono">{serverDate}</span>
          {evaluating && <span className="text-[#1D4ED8]">Updating triage…</span>}
        </div>
        <button
          type="button"
          onClick={handleRefreshSnapshot}
          disabled={refreshing}
          className="inline-flex items-center justify-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-60"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
            strokeWidth={1.5}
          />
          {refreshing ? "Refreshing…" : "Refresh Snapshot"}
        </button>
      </div>

      {liveUnavailable && banner && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" strokeWidth={1.5} />
          <span>{banner}</span>
        </div>
      )}

      {/* Policy Controls & Portfolio Mode */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="grid flex-1 gap-5 sm:grid-cols-3">
            <div>
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="tax-rate" className="font-medium text-slate-700">
                  Marginal Tax Rate
                </label>
                <span className="font-semibold tabular-nums text-[#1D4ED8]">
                  {taxRate}%
                </span>
              </div>
              <input
                id="tax-rate"
                type="range"
                min={5}
                max={50}
                step={1}
                value={taxRate}
                onChange={(e) => setTaxRate(Number(e.target.value))}
                className="mt-2 w-full accent-[#1D4ED8]"
              />
              <div className="mt-1 flex justify-between text-[11px] tabular-nums text-slate-400">
                <span>5%</span>
                <span>25%</span>
                <span>50%</span>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="min-ratio" className="font-medium text-slate-700">
                  Min Benefit / Cost Multiple
                </label>
                <span className="font-semibold tabular-nums text-[#1D4ED8]">
                  {minRatio.toFixed(1)}×
                </span>
              </div>
              <input
                id="min-ratio"
                type="range"
                min={1.0}
                max={5.0}
                step={0.1}
                value={minRatio}
                onChange={(e) => setMinRatio(Number(e.target.value))}
                className="mt-2 w-full accent-[#1D4ED8]"
              />
              <div className="mt-1 flex justify-between text-[11px] tabular-nums text-slate-400">
                <span>1.0×</span>
                <span>1.5×</span>
                <span>5.0×</span>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="cooldown-days" className="font-medium text-slate-700">
                  Wash-Sale Cooldown
                </label>
                <span className="font-semibold tabular-nums text-[#1D4ED8]">
                  {cooldownDays}d
                </span>
              </div>
              <input
                id="cooldown-days"
                type="range"
                min={0}
                max={60}
                step={1}
                value={cooldownDays}
                onChange={(e) => setCooldownDays(Number(e.target.value))}
                className="mt-2 w-full accent-[#1D4ED8]"
              />
              <div className="mt-1 flex justify-between text-[11px] tabular-nums text-slate-400">
                <span>0d</span>
                <span>30d</span>
                <span>60d</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 lg:pl-4">
            <div className="inline-flex rounded-full border border-slate-200 bg-slate-100 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setPortfolioMode("default")}
                className={`rounded-full px-3 py-1 font-medium transition ${
                  portfolioMode === "default"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600"
                }`}
              >
                Default 2026 Lots
              </button>
              <button
                type="button"
                onClick={() => setPortfolioMode("csv")}
                className={`rounded-full px-3 py-1 font-medium transition ${
                  portfolioMode === "csv"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600"
                }`}
              >
                Paste / Upload CSV
              </button>
            </div>

            <a
              href={csvUrl}
              className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-4 py-1.5 text-xs font-medium text-white transition hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" strokeWidth={1.5} />
              Download Form 8949-Ready CSV
            </a>
          </div>
        </div>

        <p className="mt-3 text-[11px] text-slate-500">
          {TAX_DISCLAIMER}. Adjust sliders to see borderline shallow dips (e.g.{" "}
          <code className="text-slate-700">lot-msol-shallow</code>) flip between{" "}
          <span className="font-medium">SKIP_COST</span> and{" "}
          <span className="font-medium">HARVEST</span> in real time.
        </p>

        {portfolioMode === "csv" && (
          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="csv-textarea" className="text-xs font-medium text-slate-700">
                CSV Lots (<code>asset,acquiredDateUtc,quantity</code>)
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100">
                <Upload className="h-3.5 w-3.5" strokeWidth={1.5} />
                Upload .csv
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleFileUpload}
                  className="sr-only"
                />
              </label>
            </div>
            <textarea
              id="csv-textarea"
              rows={3}
              value={csvInput}
              onChange={(e) => setCsvInput(e.target.value)}
              className="mt-2 w-full rounded-lg border border-slate-200 bg-white p-2.5 font-mono text-xs text-slate-800"
            />
            {csvError && (
              <p className="mt-1.5 text-xs font-medium text-red-600">{csvError}</p>
            )}
            <div className="mt-2 flex justify-end">
              <button
                type="button"
                onClick={handleApplyCsv}
                className="rounded-full bg-[#1D4ED8] px-4 py-1.5 text-xs font-medium text-white hover:bg-blue-800"
              >
                Evaluate CSV Lots
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Summary Instrumentation Strip */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 font-medium tabular-nums text-[#1D4ED8]">
              HARVEST: {counts.HARVEST}
            </span>
            <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 font-medium tabular-nums text-amber-800">
              SKIP_COST: {counts.SKIP_COST}
            </span>
            <span className="rounded-full border border-purple-200 bg-purple-50 px-2.5 py-0.5 font-medium tabular-nums text-purple-800">
              SKIP_COOLDOWN: {counts.SKIP_COOLDOWN}
            </span>
            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-medium tabular-nums text-emerald-800">
              HOLD_GAIN: {counts.HOLD_GAIN}
            </span>
          </div>

          <div className="flex flex-wrap gap-6 text-xs tabular-nums">
            <div>
              <span className="text-slate-500">Est. Tax Saving: </span>
              <span className="font-semibold text-slate-950">
                ${totalSaving.toFixed(2)}
              </span>
            </div>
            <div>
              <span className="text-slate-500">Switch Cost: </span>
              <span className="font-semibold text-slate-950">
                ${totalCost.toFixed(4)}
              </span>
            </div>
            <div>
              <span className="text-slate-500">Net Benefit: </span>
              <span className="font-semibold text-[#1D4ED8]">
                ${summary.totals.totalNetBenefitUsd.toFixed(2)}
              </span>
            </div>
          </div>
        </div>

        <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-[#1D4ED8] transition-all"
            style={{ width: totalSaving > 0 ? "100%" : "0%" }}
          />
        </div>
        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-amber-500 transition-all"
            style={{ width: `${costRatioPct}%` }}
          />
        </div>
      </section>

      {harvestError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800"
        >
          {harvestError}
        </div>
      )}

      {/* Lot Triage Ledger */}
      <section className="rounded-2xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-sm font-semibold text-slate-950">
            LST Lot Triage Ledger
          </h2>
          <p className="text-xs text-slate-500">
            Every verdict cites exact CoinGecko 2026 cost-basis prices, paired pool reserves, and Jupiter Swap v2 round-trip bps.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-medium uppercase tracking-wider text-slate-500">
                <th className="px-4 py-3">Lot / Asset</th>
                <th className="px-4 py-3">Acquired (UTC)</th>
                <th className="px-4 py-3 text-right">CG Basis</th>
                <th className="px-4 py-3 text-right">Live Value</th>
                <th className="px-4 py-3 text-right">Unrealized</th>
                <th className="px-4 py-3 text-right">Est. Saving</th>
                <th className="px-4 py-3">Twin Route &amp; Skipped Twins</th>
                <th className="px-4 py-3">Verdict &amp; Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {summary.results.map((lot) => (
                <tr key={lot.id} className="align-top hover:bg-slate-50/70">
                  <td className="px-4 py-3.5">
                    <div className="font-semibold text-slate-950">{lot.asset}</div>
                    <div className="tabular-nums text-[11px] text-slate-500">
                      {lot.quantity} · {lot.id}
                    </div>
                  </td>
                  <td className="px-4 py-3.5 tabular-nums text-slate-700">
                    {lot.acquiredDateUtc}
                    {lot.acquiredPriceUsd != null && (
                      <div className="text-[11px] text-slate-400">
                        @${lot.acquiredPriceUsd.toFixed(2)}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3.5 text-right tabular-nums text-slate-700">
                    {lot.costBasisUsd != null ? `$${lot.costBasisUsd.toFixed(2)}` : "—"}
                  </td>
                  <td className="px-4 py-3.5 text-right tabular-nums text-slate-900 font-medium">
                    ${lot.currentValueUsd.toFixed(2)}
                  </td>
                  <td
                    className={`px-4 py-3.5 text-right tabular-nums font-medium ${
                      (lot.unrealizedPnlUsd ?? 0) < 0
                        ? "text-rose-700"
                        : "text-emerald-700"
                    }`}
                  >
                    {lot.unrealizedPnlUsd != null
                      ? `${lot.unrealizedPnlUsd < 0 ? "-" : "+"}$${Math.abs(
                          lot.unrealizedPnlUsd
                        ).toFixed(2)}`
                      : "—"}
                  </td>
                  <td className="px-4 py-3.5 text-right tabular-nums font-semibold text-slate-950">
                    {lot.estimatedTaxSavingUsd != null
                      ? `$${lot.estimatedTaxSavingUsd.toFixed(2)}`
                      : "—"}
                  </td>
                  <td className="px-4 py-3.5 max-w-[270px]">
                    {lot.toAsset ? (
                      <div className="text-slate-800">
                        <span className="font-medium">→ {lot.toAsset}</span>{" "}
                        <span className="tabular-nums text-[11px] text-slate-500">
                          ({lot.citations?.roundTripBps} bps @ $
                          {lot.citations?.jupiterBucketUsd?.toLocaleString()})
                        </span>
                      </div>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                    {lot.skippedTwins.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {lot.skippedTwins.map((st) => (
                          <span
                            key={`${lot.id}-${st.asset}`}
                            className="inline-flex rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] text-slate-600"
                          >
                            {st.asset} skipped: {st.reason}
                          </span>
                        ))}
                      </div>
                    )}
                    <p className="mt-1 text-[11px] leading-snug text-slate-500">
                      {lot.reason}
                    </p>
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${verdictStyle(
                        lot.verdict
                      )}`}
                    >
                      {lot.verdict}
                    </span>
                    {lot.verdict === "HARVEST" && (
                      <div className="mt-2">
                        <button
                          type="button"
                          onClick={() => handleExecuteHarvest(lot.id)}
                          disabled={executingLotId !== null}
                          className="inline-flex items-center gap-1 rounded-full bg-[#1D4ED8] px-3 py-1 text-[11px] font-medium text-white transition hover:bg-blue-800 disabled:opacity-60"
                        >
                          <Play className="h-3 w-3" strokeWidth={1.5} />
                          {executingLotId === lot.id
                            ? "Confirming on Solana Devnet…"
                            : "Run Delegated Harvest (Devnet)"}
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Live Execution & Browser Hash Verification Card + Security Proof */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-950">
              Delegated Harvest Execution &amp; Browser Hash Verification
            </h2>
            <span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-medium text-[#1D4ED8]">
              Devnet rehearsal · Test tokens (MOCKED)
            </span>
          </div>

          {activeRun ? (
            <div className="mt-4 space-y-3 text-xs">
              <div className="grid gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-[11px]">
                <div className="truncate">
                  <span className="text-slate-500">owner: </span>
                  {activeRun.ownerPubkey}
                </div>
                <div className="truncate">
                  <span className="text-slate-500">agent delegate: </span>
                  {activeRun.agentPubkey}
                </div>
                <div>
                  <span className="text-slate-500">rotation: </span>
                  {activeRun.fromAsset} → {activeRun.toAsset} ({activeRun.source})
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <a
                  href={activeRun.approveExplorerUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Tx A (ApproveChecked)
                  <ExternalLink className="h-3 w-3" strokeWidth={1.5} />
                </a>
                <a
                  href={activeRun.harvestExplorerUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Tx B (Delegated Transfer + Memo)
                  <ExternalLink className="h-3 w-3" strokeWidth={1.5} />
                </a>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleVerifyHashInBrowser()}
                  disabled={verifyingHash}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#1D4ED8] px-4 py-1.5 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-60"
                >
                  <FileCheck2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                  {verifyingHash ? "Verifying…" : "Verify Hash in Browser"}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadReceiptJson}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5" strokeWidth={1.5} />
                  Download Receipt JSON
                </button>
              </div>

              {hashVerifyResult && (
                <div
                  aria-live="polite"
                  className={`rounded-xl border p-3 font-mono text-[11px] ${
                    hashVerifyResult.match
                      ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                      : "border-rose-200 bg-rose-50 text-rose-900"
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-sans text-xs font-semibold">
                    <CheckCircle2 className="h-4 w-4" strokeWidth={1.5} />
                    <span>
                      match={String(hashVerifyResult.match)}
                      {hashVerifyResult.slot != null
                        ? ` · slot=${hashVerifyResult.slot}`
                        : ""}
                    </span>
                  </div>
                  <div className="mt-1 break-all">browser={hashVerifyResult.browser}</div>
                  <div className="break-all">
                    memo={hashVerifyResult.memo ?? hashVerifyResult.error ?? "null"}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <p className="mt-4 text-xs text-slate-500">
              Click &ldquo;Run Delegated Harvest (Devnet)&rdquo; on any HARVEST row to execute an on-chain rehearsal.
            </p>
          )}
        </section>

        {/* Negative Allowance-Cap Security Proof */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-950">
              On-Chain Allowance-Cap Security Proof
            </h2>
            <ShieldAlert className="h-4 w-4 text-[#1D4ED8]" strokeWidth={1.5} />
          </div>

          {initialSecurityProof ? (
            <div className="mt-4 space-y-3 text-xs">
              <div className="grid grid-cols-3 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 tabular-nums">
                <div>
                  <div className="text-[11px] text-slate-500">Funded Balance</div>
                  <div className="font-semibold text-slate-900">
                    {(Number(initialSecurityProof.fundedBalanceRaw) / 1e9).toFixed(9)}{" "}
                    dev-JitoSOL
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">Approved Cap</div>
                  <div className="font-semibold text-slate-900">
                    {(Number(initialSecurityProof.approvedCapRaw) / 1e9).toFixed(9)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">Agent Attempted</div>
                  <div className="font-semibold text-rose-700">
                    {(Number(initialSecurityProof.attemptedAmountRaw) / 1e9).toFixed(9)}
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 font-mono text-[11px] text-rose-900">
                REJECTED (SPL Token 0x1: insufficient funds) — delegate cannot spend 1 raw
                unit above approved cap even when the owner ATA holds the tokens.
              </div>

              <pre className="overflow-x-auto rounded-xl bg-slate-950 p-3 font-mono text-[11px] text-slate-200">
                {initialSecurityProof.logs.join("\n")}
              </pre>

              <a
                href={initialSecurityProof.setupExplorerUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:underline"
              >
                Inspect setup ApproveChecked tx on Solana Explorer
                <ExternalLink className="h-3 w-3" strokeWidth={1.5} />
              </a>
            </div>
          ) : (
            <p className="mt-4 text-xs text-slate-500">
              No security proof artifact found.
            </p>
          )}
        </section>
      </div>

      {/* Autonomous Decision Log & MCP Tool Panel */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <h2 className="text-sm font-semibold text-slate-950">
            Autonomous Decision Log
          </h2>
          <p className="text-xs text-slate-500">
            Chronological log of snapshot refreshes, 6h autonomous sweeps, and Devnet rehearsals.
          </p>

          <div className="mt-4 space-y-2.5">
            {initialDecisionLog
              .slice()
              .reverse()
              .map((entry) => (
                <div
                  key={entry.id}
                  className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-800">
                        {entry.type}
                      </span>
                      <span className="tabular-nums text-[11px] text-slate-500">
                        {entry.timestampUtc}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-slate-700">
                      {entry.summary ||
                        (entry.fromAsset
                          ? `${entry.fromAsset} → ${entry.toAsset} · Est. Saving $${entry.estimatedTaxSavingUsd?.toFixed(
                              2
                            )}`
                          : `Net Benefit $${entry.totalNetBenefitUsd?.toFixed(2)}`)}
                    </p>
                  </div>
                  {entry.evidenceId && (
                    <button
                      type="button"
                      onClick={() => handleVerifyCommittedFromLog(entry.evidenceId!)}
                      className="shrink-0 rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-medium text-[#1D4ED8] hover:bg-blue-50"
                    >
                      Verify Hash
                    </button>
                  )}
                </div>
              ))}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-950">
                MCP Endpoint (<code className="text-xs">/api/mcp</code>)
              </h2>
              <p className="text-xs text-slate-500">
                JSON-RPC 2.0 read-only tools:{" "}
                <code>evaluate_lst_harvest</code>, <code>get_harvest_log</code>
              </p>
            </div>
            <Cpu className="h-4 w-4 text-[#1D4ED8]" strokeWidth={1.5} />
          </div>

          <div className="mt-4">
            <button
              type="button"
              onClick={handleTestMcp}
              disabled={mcpLoading}
              className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-4 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60"
            >
              <Play className="h-3 w-3" strokeWidth={1.5} />
              {mcpLoading ? "Calling /api/mcp…" : "Test evaluate_lst_harvest via MCP"}
            </button>
          </div>

          {mcpResult && (
            <pre
              aria-live="polite"
              className="mt-3 max-h-56 overflow-auto rounded-xl bg-slate-950 p-3 font-mono text-[11px] text-slate-200"
            >
              {mcpResult}
            </pre>
          )}
        </section>
      </div>
    </div>
  );
}
