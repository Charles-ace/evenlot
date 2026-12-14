import fs from "fs";
import path from "path";
import Link from "next/link";
import { ArrowRight, Database, ShieldAlert, Zap } from "lucide-react";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";
import { readCommittedSnapshot } from "@/lib/coingecko";
import { evaluateHarvestPlan } from "@/lib/engine";
import { buildDefaultPresetLots } from "@/lib/presets";
import { CooldownEntry } from "@/lib/types";

export default function HomePage() {
  const snapshot = readCommittedSnapshot();
  const cdPath = path.resolve(process.cwd(), "data/cooldowns.json");
  const cooldowns = fs.existsSync(cdPath)
    ? (JSON.parse(fs.readFileSync(cdPath, "utf8")) as CooldownEntry[])
    : [];
  const logPath = path.resolve(process.cwd(), "data/decision-log.json");
  const logEntries = fs.existsSync(logPath)
    ? (JSON.parse(fs.readFileSync(logPath, "utf8")) as Array<{ timestampUtc?: string }>)
    : [];

  const summary = evaluateHarvestPlan({
    lots: buildDefaultPresetLots(snapshot),
    activeCooldowns: cooldowns,
    snapshot,
  });

  const jitoHistory = snapshot.history.JitoSOL;
  const jup5k = snapshot.jupiterQuotes.find(
    (q) => q.fromAsset === "JitoSOL" && q.toAsset === "mSOL" && q.usdBucket === 5000
  );
  const latestLogTs =
    logEntries[logEntries.length - 1]?.timestampUtc || snapshot.meta.serverUtcIso;

  const totalBenefit = summary.totals.totalEstimatedTaxSavingUsd;
  const totalCost = summary.totals.totalSwitchCostUsd;
  const costBarPct =
    totalBenefit > 0 ? Math.min(100, Math.max(2, (totalCost / totalBenefit) * 100)) : 0;

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader active="landing" />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-12 sm:px-6 sm:py-16">
        <section className="max-w-3xl">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700">
            <span className="h-1.5 w-1.5 rounded-full bg-[#1D4ED8]" />
            <span>Autonomous Solana LST Tax-Loss Harvester</span>
            <span className="text-slate-300">·</span>
            <span className="sm:hidden text-[#1D4ED8]">Devnet rehearsal</span>
          </div>

          <h1 className="text-4xl font-semibold tracking-tight text-slate-950 sm:text-5xl leading-[1.1]">
            Harvest Solana staking losses before Dec 31 —{" "}
            <span
              className="italic font-normal text-[#1D4ED8]"
              style={{ fontFamily: "var(--font-serif), Georgia, serif" }}
            >
              stay 100% invested in staked SOL.
            </span>
          </h1>

          <p className="mt-5 max-w-2xl text-base leading-relaxed text-slate-600">
            GUSSET continuously audits your JitoSOL, mSOL, and bSOL tax lots against live
            CoinGecko 2026 cost-basis curves, paired DEX pool depth, and Jupiter Swap v2
            round-trip quotes—then rotates qualifying lots via scoped{" "}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-800">
              SPL ApproveChecked
            </code>{" "}
            delegation without taking token custody.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href="/app"
              className="inline-flex items-center gap-2 rounded-full bg-[#1D4ED8] px-6 py-3 text-sm font-medium text-white shadow-sm transition hover:bg-blue-800"
            >
              Open Autonomous Harvester
              <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
            </Link>
            <a
              href="/api/csv"
              className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-5 py-3 text-sm font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
            >
              Download Form 8949-Ready CSV
            </a>
          </div>
        </section>

        {/* Live Snapshot Metric Strip */}
        <section className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
              2026 JitoSOL Drawdown
            </p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-slate-950">
              {jitoHistory.drawdownFromHighPct?.toFixed(2)}%
            </p>
            <p className="mt-1 text-xs tabular-nums text-slate-500">
              Peak ${jitoHistory.max2026?.priceUsd.toFixed(2)} ({jitoHistory.max2026?.dateUtc}) →
              Live ${snapshot.assets.JitoSOL.priceUsd.toFixed(2)}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Jupiter v2 Twin Cost ($5k)
            </p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-slate-950">
              {jup5k?.roundTripBps?.toFixed(2)} bps
            </p>
            <p className="mt-1 text-xs text-slate-500">
              JitoSOL → mSOL → JitoSOL via {jup5k?.leg1Router || "Jupiter"}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Default 2026 Net Benefit
            </p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-[#1D4ED8]">
              ${summary.totals.totalNetBenefitUsd.toFixed(2)}
            </p>
            <p className="mt-1 text-xs tabular-nums text-slate-500">
              {summary.totals.harvestableLots} HARVEST lots · ${totalCost.toFixed(2)} switch cost
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Latest Autonomous Run
            </p>
            <p className="mt-2 text-sm font-semibold tabular-nums text-slate-950">
              {latestLogTs.slice(0, 19).replace("T", " ")} UTC
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Anchored to CoinGecko HTTP Date ({snapshot.meta.keyMode})
            </p>
          </div>
        </section>

        {/* Visual Tax Saving vs Switch Cost Comparison Bar */}
        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Tax-Saving vs. Switch-Cost Instrumentation (Default 2026 Portfolio)
              </h2>
              <p className="text-xs text-slate-500">
                Every HARVEST verdict requires estimated tax savings &gt; 1.5× round-trip swap + Solana network cost.
              </p>
            </div>
            <span className="text-xs font-medium tabular-nums text-[#1D4ED8]">
              Ratio:{" "}
              {totalCost > 0 ? `${(totalBenefit / totalCost).toFixed(1)}×` : "—"}
            </span>
          </div>

          <div className="mt-5 space-y-3">
            <div>
              <div className="mb-1 flex justify-between text-xs tabular-nums">
                <span className="font-medium text-slate-700">
                  Est. Tax Saving ({summary.params.marginalTaxRatePct}% rate)
                </span>
                <span className="font-semibold text-slate-950">
                  ${totalBenefit.toFixed(2)}
                </span>
              </div>
              <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100">
                <div className="h-full w-full rounded-full bg-[#1D4ED8]" />
              </div>
            </div>
            <div>
              <div className="mb-1 flex justify-between text-xs tabular-nums">
                <span className="font-medium text-slate-700">
                  Total Jupiter Round-Trip + Solana Base Fee
                </span>
                <span className="font-semibold text-slate-950">${totalCost.toFixed(4)}</span>
              </div>
              <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-amber-500"
                  style={{ width: `${costBarPct}%` }}
                />
              </div>
            </div>
          </div>
        </section>

        {/* 3-Card Mechanism Breakdown */}
        <section className="mt-10 grid gap-5 md:grid-cols-3">
          <article className="rounded-2xl border border-slate-200 bg-white p-6">
            <div className="mb-3 inline-flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-[#1D4ED8]">
              <Database className="h-4 w-4" strokeWidth={1.5} />
            </div>
            <h3 className="text-base font-semibold text-slate-950">
              1. CoinGecko 2026 Cost Basis &amp; Paired Pool Depth
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Resolves historical acquisition prices from 365-day daily series anchored to
              CoinGecko&apos;s HTTP <code className="text-xs">Date</code> header, and
              verifies two-sided{" "}
              <code className="text-xs">base + quote</code> DEX liquidity across Orca and
              Raydium before considering any twin LST.
            </p>
          </article>

          <article className="rounded-2xl border border-slate-200 bg-white p-6">
            <div className="mb-3 inline-flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-[#1D4ED8]">
              <Zap className="h-4 w-4" strokeWidth={1.5} />
            </div>
            <h3 className="text-base font-semibold text-slate-950">
              2. Jupiter Swap v2 Round-Trip Cost Gate
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Quotes exact 9-decimal forward + reverse routes across discrete USD buckets
              ($500–$20,000). Shallow dips where swap slippage + fees fail the{" "}
              {summary.params.minBenefitToCostRatio}× multiple automatically return{" "}
              <span className="font-medium text-slate-900">SKIP_COST</span>.
            </p>
          </article>

          <article className="rounded-2xl border border-slate-200 bg-white p-6">
            <div className="mb-3 inline-flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-[#1D4ED8]">
              <ShieldAlert className="h-4 w-4" strokeWidth={1.5} />
            </div>
            <h3 className="text-base font-semibold text-slate-950">
              3. Scoped SPL ApproveChecked + Over-Cap Revert Proof
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              The agent receives allowance for the exact harvest amount only—never open
              custody. Every rehearsal writes an immutable{" "}
              <code className="text-xs">SPL Memo</code> SHA-256 digest and is backed by an
              on-chain Devnet <code className="text-xs">0x1</code> over-cap revert proof.
            </p>
          </article>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
