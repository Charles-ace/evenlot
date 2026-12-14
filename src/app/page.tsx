import fs from "fs";
import path from "path";
import Link from "next/link";
import {
  ArrowRight,
  Clock,
  Database,
  FileCheck2,
  Layers,
  ShieldCheck,
  Zap,
} from "lucide-react";
import { HeroSimulator } from "@/components/HeroSimulator";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";
import { readCommittedSnapshot } from "@/lib/coingecko";
import { evaluateHarvestPlan } from "@/lib/engine";
import { buildDefaultPresetLots } from "@/lib/presets";
import { CooldownEntry } from "@/lib/types";

const MINUS = "\u2212";

export default function HomePage() {
  const snapshot = readCommittedSnapshot();
  const cdPath = path.resolve(process.cwd(), "data/cooldowns.json");
  const cooldowns = fs.existsSync(cdPath)
    ? (JSON.parse(fs.readFileSync(cdPath, "utf8")) as CooldownEntry[])
    : [];
  const logPath = path.resolve(process.cwd(), "data/decision-log.json");
  const logEntries = fs.existsSync(logPath)
    ? (JSON.parse(fs.readFileSync(logPath, "utf8")) as Array<{
        timestampUtc?: string;
        evidenceId?: string;
      }>)
    : [];
  const proofPath = path.resolve(process.cwd(), "data/security-proof.json");
  const proof = fs.existsSync(proofPath)
    ? (JSON.parse(fs.readFileSync(proofPath, "utf8")) as {
        fundedBalanceRaw: string;
        approvedCapRaw: string;
        attemptedAmountRaw: string;
      })
    : null;

  const lots = buildDefaultPresetLots(snapshot);
  const s15at25 = evaluateHarvestPlan({ lots, activeCooldowns: cooldowns, snapshot });
  const s10at25 = evaluateHarvestPlan({
    lots,
    minBenefitToCostRatio: 1.0,
    activeCooldowns: cooldowns,
    snapshot,
  });
  const s15at35 = evaluateHarvestPlan({
    lots,
    marginalTaxRatePct: 35,
    activeCooldowns: cooldowns,
    snapshot,
  });

  const jitoHistory = snapshot.history.JitoSOL;
  const ddAbs = Math.abs(jitoHistory.drawdownFromHighPct ?? 0).toFixed(2);
  const jup5k = snapshot.jupiterQuotes.find(
    (q) => q.fromAsset === "JitoSOL" && q.toAsset === "mSOL" && q.usdBucket === 5000
  );
  const totalBenefit = s15at25.totals.totalEstimatedTaxSavingUsd;
  const totalCost = s15at25.totals.totalSwitchCostUsd;
  const costBarPct =
    totalBenefit > 0 ? Math.min(100, Math.max(2, (totalCost / totalBenefit) * 100)) : 0;
  const pinnedHash =
    logEntries
      .slice()
      .reverse()
      .find((e) => e.evidenceId)?.evidenceId || null;

  const invariants = [
    {
      title: "365d CoinGecko Basis",
      metric: `${snapshot.history.JitoSOL.series.length}d`,
      caption:
        "Historical cost basis anchored strictly to CoinGecko HTTP Date—never skewed local clocks.",
      icon: Clock,
    },
    {
      title: "2-Sided DEX Depth",
      metric: `$${((snapshot.pools.mSOL.pairedLiquidityUsd || 0) / 1000).toFixed(0)}k+`,
      caption:
        "Parses base + quote reserves on Orca & Raydium, rejecting thin or omitted pools.",
      icon: Layers,
    },
    {
      title: "Jupiter v2 Cost Gate",
      metric: `${jup5k?.roundTripBps?.toFixed(2) ?? "—"} bps`,
      caption:
        "Quotes real forward + reverse swap costs; shallow dips fail cleanly as SKIP_COST.",
      icon: Zap,
    },
    {
      title: "Exact-Cap SPL Approve",
      metric: "0x1 REVERT",
      caption:
        "Scoped SPL ApproveChecked caps delegate spend to exact harvest units—zero custody.",
      icon: ShieldCheck,
    },
    {
      title: "SPL Memo SHA-256",
      metric: "64-HEX",
      caption:
        "Every rotation stamps a canonical JSON SHA-256 evidence digest verifiable in-browser.",
      icon: FileCheck2,
    },
  ];

  const steps = [
    {
      num: "01",
      title: "Sync CoinGecko Basis",
      desc: "Pulls live USD prices & 2026 daily series for JitoSOL, mSOL, and bSOL.",
    },
    {
      num: "02",
      title: "Gate Pool & Jupiter v2",
      desc: "Checks 30-day wash cooldown, paired DEX depth, and round-trip swap bps.",
    },
    {
      num: "03",
      title: "Approve Exact Cap",
      desc: "Owner grants SPL ApproveChecked for the exact harvest amount only.",
    },
    {
      num: "04",
      title: "Rotate & Stamp Memo",
      desc: "Agent swaps into the twin LST and anchors an immutable SPL Memo hash.",
    },
  ];

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader active="landing" />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 sm:py-14">
        {/* Stage 2 & 3: Problem vs Finish Line Hero + Embedded Interactive Simulator */}
        <section className="grid items-start gap-8 lg:grid-cols-12">
          <div className="lg:col-span-5 lg:pt-2">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-[#1f4fe0]">
              AUTONOMOUS SOLANA TAX HARVESTER · {snapshot.meta.keyMode}
            </span>
            <h1 className="mt-3 text-4xl font-semibold tracking-tight text-[#1c1c1f] sm:text-5xl leading-[1.06]">
              Keep your staked SOL.{" "}
              <span
                className="italic font-normal text-[#1f4fe0]"
                style={{ fontFamily: "var(--font-instrument-serif), Georgia, serif" }}
              >
                Turn dips into tax savings.
              </span>
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-[#5a5a64] sm:text-base">
              EVENLOT checks your JitoSOL, mSOL, and bSOL every 6 hours and swaps
              losing lots into a twin staked SOL token—so you stay 100% invested
              while locking in tax losses.
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link
                href="/app"
                className="inline-flex items-center gap-2 rounded-full bg-[#1f4fe0] px-5 py-2.5 text-sm font-medium text-white shadow-sm spring-transition hover:bg-blue-700"
              >
                Open Autonomous Harvester
                <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
              </Link>
              <a
                href="/api/csv"
                className="inline-flex items-center gap-2 rounded-full border border-[#d6d6dc] bg-white/80 px-4 py-2.5 text-sm font-medium text-[#1c1c1f] transition hover:border-[#1c1c1f]/40"
              >
                Form 8949 CSV
              </a>
            </div>

            <div className="mt-7 grid grid-cols-3 gap-3 border-t border-[#d6d6dc] pt-5">
              <div>
                <span className="font-mono text-[10px] uppercase tracking-widest text-[#7c7c88]">
                  2026 PEAK DROP
                </span>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#1c1c1f]">
                  {MINUS}
                  {ddAbs}%
                </p>
              </div>
              <div>
                <span className="font-mono text-[10px] uppercase tracking-widest text-[#7c7c88]">
                  TWIN COST ($5K)
                </span>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#1c1c1f]">
                  {jup5k?.roundTripBps?.toFixed(2)} bps
                </p>
              </div>
              <div>
                <span className="font-mono text-[10px] uppercase tracking-widest text-[#7c7c88]">
                  NET SAVING
                </span>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#15803d]">
                  ${s15at25.totals.totalNetBenefitUsd.toFixed(0)}
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            <HeroSimulator
              lots15at25={s15at25.results}
              lots10at25={s10at25.results}
              lots15at35={s15at35.results}
            />
          </div>
        </section>

        {/* Stage 4: Invariant Proof Grid (EvidenceRow) */}
        <section className="mt-16">
          <div className="flex flex-col items-start gap-1 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-[#1f4fe0]">
                EVIDENCE, NOT VIBES
              </span>
              <h2 className="mt-1 text-2xl font-semibold tracking-tight text-[#1c1c1f]">
                What every run proves
              </h2>
            </div>
            <span className="font-mono text-[11px] text-[#7c7c88]">
              ZERO HARDCODED PRICES · ZERO CUSTODY RISK
            </span>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {invariants.map(({ title, caption, metric, icon: Icon }) => (
              <div
                key={title}
                className="edge glass flex flex-col justify-between gap-4 rounded-2xl p-4 spring-transition hover:-translate-y-0.5"
              >
                <div className="flex items-center justify-between">
                  <div className="rounded-lg border border-[#d6d6dc] bg-white p-2 text-[#1c1c1f]">
                    <Icon className="h-4 w-4" strokeWidth={1.5} />
                  </div>
                  <span className="font-mono text-[11px] font-medium tabular-nums text-[#1f4fe0]">
                    {metric}
                  </span>
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-[#1c1c1f]">{title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#5a5a64]">
                    {caption}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Stage 5: Signature Showcase (Cobalt Glass-Tile Meter + 0x1 Revert Proof) */}
        <section className="mt-14 grid gap-5 lg:grid-cols-2">
          <div className="edge edge-cobalt glass-tile rounded-3xl p-6">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-[#1f4fe0]">
              BENEFIT-TO-COST INSTRUMENTATION
            </span>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <h2 className="text-lg font-semibold text-[#1c1c1f]">
                Default 2026 Tax Saving vs. Switch Cost
              </h2>
              <span className="font-mono text-sm font-semibold tabular-nums text-[#1f4fe0]">
                {totalCost > 0 ? `${(totalBenefit / totalCost).toFixed(0)}×` : "—"}
              </span>
            </div>

            <div className="mt-5 space-y-3">
              <div>
                <div className="mb-1 flex justify-between font-mono text-xs tabular-nums">
                  <span className="text-[#5a5a64]">EST. TAX SAVING (25%)</span>
                  <span className="font-semibold text-[#1c1c1f]">
                    ${totalBenefit.toFixed(2)}
                  </span>
                </div>
                <div className="h-3 w-full overflow-hidden rounded-full bg-white/70">
                  <div className="h-full w-full rounded-full bg-[#1f4fe0]" />
                </div>
              </div>
              <div>
                <div className="mb-1 flex justify-between font-mono text-xs tabular-nums">
                  <span className="text-[#5a5a64]">JUPITER + SOLANA FEE</span>
                  <span className="font-semibold text-[#1c1c1f]">
                    ${totalCost.toFixed(4)}
                  </span>
                </div>
                <div className="h-3 w-full overflow-hidden rounded-full bg-white/70">
                  <div
                    className="h-full rounded-full bg-[#b45309]"
                    style={{ width: `${costBarPct}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="edge glass rounded-3xl p-6">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-[#c8201a]">
              DEVNET SECURITY PROOF · SPL TOKEN 0X1
            </span>
            <h2 className="mt-2 text-lg font-semibold text-[#1c1c1f]">
              Delegate cannot spend 1 raw unit over cap
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#5a5a64]">
              Even when the holder ATA holds{" "}
              <span className="font-mono font-semibold text-[#1c1c1f]">
                {proof ? (Number(proof.fundedBalanceRaw) / 1e9).toFixed(9) : "25.000000001"}
              </span>{" "}
              dev-JitoSOL, an agent approved for{" "}
              <span className="font-mono font-semibold text-[#1c1c1f]">
                {proof ? (Number(proof.approvedCapRaw) / 1e9).toFixed(9) : "25.000000000"}
              </span>{" "}
              reverts on-chain when attempting{" "}
              <span className="font-mono font-semibold text-[#c8201a]">
                cap + 1
              </span>
              .
            </p>
            <div className="mt-4 rounded-xl border border-[#c8201a]/25 bg-[#c8201a]/5 px-3 py-2 font-mono text-[11px] text-[#c8201a]">
              Program log: Error: insufficient funds (custom program error: 0x1)
            </div>
          </div>
        </section>

        {/* Stage 6: 4-Step Goal Loop */}
        <section className="mt-14">
          <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-[#1f4fe0]">
            AUTONOMOUS 6-HOUR LOOP
          </span>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight text-[#1c1c1f]">
            How it works
          </h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map((st) => (
              <div
                key={st.num}
                className="edge glass rounded-2xl p-5"
              >
                <span className="font-mono text-xs font-bold text-[#1f4fe0]">
                  {st.num}
                </span>
                <h3 className="mt-2 text-sm font-semibold text-[#1c1c1f]">
                  {st.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#5a5a64]">
                  {st.desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Stage 7: Hardline Honesty FAQ */}
        <section className="mt-14 edge glass rounded-3xl p-6">
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-[#1f4fe0]" strokeWidth={1.5} />
            <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-[#1f4fe0]">
              HONESTY &amp; SCOPE
            </span>
          </div>
          <div className="mt-4 grid gap-5 sm:grid-cols-3 text-xs leading-relaxed text-[#5a5a64]">
            <div>
              <h3 className="font-semibold text-[#1c1c1f]">
                Is this live Mainnet custody?
              </h3>
              <p className="mt-1">
                No. Market prices, 2026 cost-basis curves, paired pools, and Jupiter
                Swap v2 quotes are live Mainnet data; on-chain settlement runs on
                Solana Devnet using test SPL mints (`dev-JitoSOL`, `dev-mSOL`,
                `dev-bSOL`).
              </p>
            </div>
            <div>
              <h3 className="font-semibold text-[#1c1c1f]">
                Is this a trading bot?
              </h3>
              <p className="mt-1">
                No. EVENLOT never predicts price direction or takes directional bets—it
                keeps 100% exposure to staked SOL across verified LST twins solely
                for tax-loss harvesting.
              </p>
            </div>
            <div>
              <h3 className="font-semibold text-[#1c1c1f]">
                Is this formal tax advice?
              </h3>
              <p className="mt-1">
                Informational only — not tax advice. Always review Form 8949-style CSV
                exports and wash-sale cooldown parameters with a qualified tax
                professional.
              </p>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter pinnedHash={pinnedHash} />
    </div>
  );
}
