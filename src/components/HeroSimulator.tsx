"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { EvaluatedLot } from "@/lib/types";

const MINUS = "\u2212";

function fmtUsd(val: number, signed = false): string {
  const abs = Math.abs(val).toFixed(2);
  if (val < 0) return `${MINUS}$${abs}`;
  if (signed && val > 0) return `+$${abs}`;
  return `$${abs}`;
}

function badgeClass(verdict: string): string {
  switch (verdict) {
    case "HARVEST":
      return "border-[#15803d]/25 bg-[#15803d]/10 text-[#15803d]";
    case "SKIP_COST":
      return "border-[#b45309]/25 bg-[#b45309]/10 text-[#b45309]";
    case "SKIP_COOLDOWN":
      return "border-[#6d4fd8]/25 bg-[#6d4fd8]/10 text-[#6d4fd8]";
    default:
      return "border-[#d6d6dc] bg-[#f1f1f3] text-[#5a5a64]";
  }
}

export function HeroSimulator({
  lots15at25,
  lots10at25,
  lots15at35,
}: {
  lots15at25: EvaluatedLot[];
  lots10at25: EvaluatedLot[];
  lots15at35: EvaluatedLot[];
}) {
  const [preset, setPreset] = useState<"default" | "flip10" | "tax35">("default");
  const [selectedId, setSelectedId] = useState<string>("lot-jito-peak");

  const activeLots =
    preset === "flip10" ? lots10at25 : preset === "tax35" ? lots15at35 : lots15at25;
  const selected =
    activeLots.find((l) => l.id === selectedId) || activeLots[0];

  return (
    <div className="edge edge-cobalt glass rounded-3xl p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#d6d6dc]/70 pb-4">
        <div>
          <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-[#1f4fe0]">
            LIVE LOT SIMULATOR · REAL 2026 COINGECKO DATA
          </span>
          <h2 className="mt-0.5 text-sm font-semibold text-[#1c1c1f]">
            Test how policy rules gate real Solana LST lots
          </h2>
        </div>

        <div className="inline-flex rounded-full border border-[#d6d6dc] bg-[#f1f1f3] p-0.5 font-mono text-[11px]">
          <button
            type="button"
            onClick={() => setPreset("default")}
            className={`rounded-full px-2.5 py-1 transition ${
              preset === "default"
                ? "bg-[#1c1c1f] text-white"
                : "text-[#5a5a64] hover:text-[#1c1c1f]"
            }`}
          >
            25% · 1.5×
          </button>
          <button
            type="button"
            onClick={() => setPreset("flip10")}
            className={`rounded-full px-2.5 py-1 transition ${
              preset === "flip10"
                ? "bg-[#1f4fe0] text-white"
                : "text-[#5a5a64] hover:text-[#1c1c1f]"
            }`}
          >
            25% · 1.0×
          </button>
          <button
            type="button"
            onClick={() => setPreset("tax35")}
            className={`rounded-full px-2.5 py-1 transition ${
              preset === "tax35"
                ? "bg-[#1f4fe0] text-white"
                : "text-[#5a5a64] hover:text-[#1c1c1f]"
            }`}
          >
            35% · 1.5×
          </button>
        </div>
      </div>

      {/* Lot selector pills */}
      <div className="mt-4 grid gap-2 sm:grid-cols-3">
        {activeLots.slice(0, 4).filter((l) => l.id !== "lot-jito-mid").map((lot) => {
          const isSel = selected?.id === lot.id;
          return (
            <button
              key={lot.id}
              type="button"
              onClick={() => setSelectedId(lot.id)}
              className={`rounded-2xl border p-3 text-left spring-transition ${
                isSel
                  ? "border-[#1f4fe0] bg-[#eaf0fd]/80"
                  : "border-[#d6d6dc] bg-white/75 hover:border-[#1c1c1f]/30"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#1c1c1f]">
                  {lot.quantity} {lot.asset}
                </span>
                <span
                  className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${badgeClass(
                    lot.verdict
                  )}`}
                >
                  {lot.verdict}
                </span>
              </div>
              <div className="mt-1.5 font-mono text-[11px] tabular-nums text-[#5a5a64]">
                {lot.acquiredDateUtc} · {fmtUsd(lot.unrealizedPnlUsd ?? 0)}
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Lot Readout */}
      {selected && (
        <div className="mt-4 rounded-2xl border border-[#d6d6dc] bg-white/90 p-4">
          <div className="grid gap-3 sm:grid-cols-4">
            <div>
              <span className="font-mono text-[10px] uppercase tracking-widest text-[#7c7c88]">
                CG BASIS
              </span>
              <div className="mt-1 font-mono text-sm font-semibold tabular-nums text-[#1c1c1f]">
                {selected.costBasisUsd != null ? fmtUsd(selected.costBasisUsd) : "—"}
              </div>
            </div>
            <div>
              <span className="font-mono text-[10px] uppercase tracking-widest text-[#7c7c88]">
                EST. TAX SAVING
              </span>
              <div className="mt-1 font-mono text-sm font-semibold tabular-nums text-[#15803d]">
                {selected.estimatedTaxSavingUsd != null
                  ? fmtUsd(selected.estimatedTaxSavingUsd)
                  : "—"}
              </div>
            </div>
            <div>
              <span className="font-mono text-[10px] uppercase tracking-widest text-[#7c7c88]">
                JUPITER COST
              </span>
              <div className="mt-1 font-mono text-sm font-semibold tabular-nums text-[#1c1c1f]">
                {selected.totalSwitchCostUsd != null
                  ? `$${selected.totalSwitchCostUsd.toFixed(4)}`
                  : "—"}
              </div>
            </div>
            <div>
              <span className="font-mono text-[10px] uppercase tracking-widest text-[#7c7c88]">
                REPLACEMENT TWIN
              </span>
              <div className="mt-1 font-mono text-sm font-semibold text-[#1f4fe0]">
                {selected.toAsset ? `${selected.fromAsset} → ${selected.toAsset}` : "HELD / BLOCKED"}
              </div>
            </div>
          </div>

          <p className="mt-3 border-t border-[#d6d6dc]/60 pt-2.5 text-xs leading-relaxed text-[#5a5a64]">
            {selected.reason}
          </p>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <span className="font-mono text-[11px] text-[#7c7c88]">
          Informational only — not tax advice
        </span>
        <Link
          href="/app"
          className="inline-flex items-center gap-1.5 rounded-full bg-[#1f4fe0] px-4 py-2 text-xs font-medium text-white shadow-sm spring-transition hover:bg-blue-700"
        >
          Open Full Agent Console
          <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
        </Link>
      </div>
    </div>
  );
}
