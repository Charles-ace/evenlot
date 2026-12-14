"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, CheckCircle2, ShieldAlert, PauseCircle } from "lucide-react";
import type { EvaluationSummary, HarvestVerdict } from "@/lib/types";

interface PresetScenario {
  id: string;
  label: string;
  sublabel: string;
  summary: EvaluationSummary;
}

interface HeroSimulatorProps {
  scenarios: PresetScenario[];
}

function fmtUsd(value: number | null | undefined) {
  if (value == null || !Number.isFinite(value)) return "—";
  const abs = Math.abs(value).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return value < 0 ? `\u2212$${abs}` : `$${abs}`;
}

function verdictStyle(verdict: HarvestVerdict) {
  switch (verdict) {
    case "HARVEST":
      return {
        badge: "bg-[#15803d]/20 text-[#33e9da] border-[#33e9da]/30",
        label: "HARVEST",
      };
    case "SKIP_COST":
      return {
        badge: "bg-[#c7175f]/20 text-[#ff7ab0] border-[#c7175f]/40",
        label: "SKIP_COST",
      };
    case "SKIP_COOLDOWN":
      return {
        badge: "bg-[#6d4fd8]/25 text-[#c4b5fd] border-[#6d4fd8]/40",
        label: "SKIP_COOLDOWN",
      };
    case "HOLD_GAIN":
      return {
        badge: "bg-white/10 text-[#cfd6e3] border-white/15",
        label: "HOLD_GAIN",
      };
    default:
      return {
        badge: "bg-white/10 text-[#cfd6e3] border-white/15",
        label: verdict,
      };
  }
}

export function HeroSimulator({ scenarios }: HeroSimulatorProps) {
  const [scenarioIdx, setScenarioIdx] = useState(0);
  const current = scenarios[scenarioIdx] ?? scenarios[0];
  const [selectedLotId, setSelectedLotId] = useState(
    current?.summary.results[0]?.id ?? ""
  );

  if (!current) return null;

  const activeLot =
    current.summary.results.find((l) => l.id === selectedLotId) ??
    current.summary.results[0];

  return (
    <div className="overflow-hidden rounded-[6px] border border-white/12 bg-[#0c1424] text-white shadow-2xl">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 bg-[#090b11] px-5 py-4 sm:px-6">
        <div className="flex items-center gap-2.5">
          <span className="h-2 w-2 rounded-full bg-[#33e9da]" />
          <span className="font-mono text-[11px] font-medium tracking-[0.06em] text-[#8c9bb5] uppercase">
            Live Deterministic Evaluator ·{" "}
            {current.summary.serverUtcIso.slice(0, 10)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {scenarios.map((s, idx) => {
            const active = idx === scenarioIdx;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setScenarioIdx(idx)}
                className={`btn-tactile rounded-[4px] border px-3 py-1.5 font-mono text-[11px] font-medium transition-colors ${
                  active
                    ? "border-[#c7175f] bg-[#c7175f] text-white"
                    : "border-white/15 bg-white/5 text-[#cfd6e3] hover:border-white/30 hover:text-white"
                }`}
              >
                {s.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid gap-0 lg:grid-cols-[1.2fr_1fr]">
        <div className="divide-y divide-white/10 border-b border-white/10 lg:border-r lg:border-b-0">
          {current.summary.results.map((lot) => {
            const selected = activeLot?.id === lot.id;
            const style = verdictStyle(lot.verdict);
            const bps = lot.citations?.roundTripBps;
            return (
              <button
                key={lot.id}
                type="button"
                onClick={() => setSelectedLotId(lot.id)}
                className={`flex w-full items-center justify-between gap-4 px-5 py-3.5 text-left transition-colors sm:px-6 ${
                  selected ? "bg-white/[0.06]" : "hover:bg-white/[0.03]"
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2.5">
                    <span className="text-[14px] font-medium text-white">
                      {lot.quantity} {lot.asset}
                    </span>
                    <span className="font-mono text-[11px] text-[#8c9bb5]">
                      {lot.acquiredDateUtc}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[12px] text-[#8c9bb5]">
                    {lot.toAsset && bps != null
                      ? `Twin: ${lot.toAsset} (${bps.toFixed(2)} bps)`
                      : lot.skippedTwins[0]?.reason ?? lot.reason}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-3">
                  <span
                    className={`tabular-nums font-mono text-[13px] font-medium ${
                      (lot.unrealizedPnlUsd ?? 0) < 0
                        ? "text-[#ff7ab0]"
                        : "text-[#33e9da]"
                    }`}
                  >
                    {fmtUsd(lot.unrealizedPnlUsd)}
                  </span>
                  <span
                    className={`rounded-[4px] border px-2 py-0.5 font-mono text-[10px] font-medium ${style.badge}`}
                  >
                    {style.label}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex flex-col justify-between gap-6 bg-[#07090f] p-5 sm:p-6">
          {activeLot && (
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] tracking-[0.06em] text-[#8c9bb5] uppercase">
                  Lot Inspection · {activeLot.id}
                </span>
                <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#33e9da]">
                  {activeLot.verdict === "HARVEST" ? (
                    <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                  ) : activeLot.verdict === "SKIP_COOLDOWN" ? (
                    <PauseCircle className="h-3.5 w-3.5" strokeWidth={1.75} />
                  ) : (
                    <ShieldAlert className="h-3.5 w-3.5" strokeWidth={1.75} />
                  )}
                  {activeLot.verdict}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-[4px] border border-white/10 bg-white/[0.03] p-3">
                  <div className="text-[11px] text-[#8c9bb5]">Est. Tax Saving</div>
                  <div className="mt-1 tabular-nums text-[20px] font-semibold text-white">
                    {fmtUsd(activeLot.estimatedTaxSavingUsd)}
                  </div>
                </div>
                <div className="rounded-[4px] border border-white/10 bg-white/[0.03] p-3">
                  <div className="text-[11px] text-[#8c9bb5]">Switch Cost</div>
                  <div className="mt-1 tabular-nums text-[20px] font-semibold text-[#cfd6e3]">
                    {fmtUsd(activeLot.totalSwitchCostUsd)}
                  </div>
                </div>
              </div>

              <p className="text-[13px] leading-relaxed text-[#cfd6e3]">
                {activeLot.reason}
              </p>

              {activeLot.skippedTwins.length > 0 && (
                <div className="rounded-[4px] border border-[#6d4fd8]/35 bg-[#6d4fd8]/10 px-3 py-2 font-mono text-[11px] text-[#d8ccff]">
                  Guardrail: {activeLot.skippedTwins[0].asset} excluded —{" "}
                  {activeLot.skippedTwins[0].reason}
                </div>
              )}
            </div>
          )}

          <div className="flex items-center justify-between border-t border-white/10 pt-4">
            <div>
              <div className="font-mono text-[10px] tracking-[0.06em] text-[#8c9bb5] uppercase">
                Total Net Harvest Benefit
              </div>
              <div className="tabular-nums text-[18px] font-bold text-[#33e9da]">
                {fmtUsd(current.summary.totals.totalNetBenefitUsd)}
              </div>
            </div>
            <Link
              href="/app"
              className="btn-tactile inline-flex items-center gap-1.5 rounded-[4px] bg-[#c7175f] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#ad1252]"
            >
              Execute on Devnet
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
