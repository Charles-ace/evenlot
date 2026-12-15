import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { getActiveSnapshot } from "@/lib/coingecko";
import { buildDefaultPresetLots } from "@/lib/presets";
import { evaluateHarvestPlan } from "@/lib/engine";
import {
  readCommittedJson,
  type DecisionLogEntry,
  type SecurityProof,
} from "@/lib/data-loader";
import type { CooldownEntry } from "@/lib/types";
import { SiteHeader, SiteFooter } from "@/components/SiteChrome";
import { GlobeCanvas } from "@/components/GlobeCanvas";
import { HeroSimulator } from "@/components/HeroSimulator";
import { ScrollReveal } from "@/components/ScrollReveal";

export const dynamic = "force-dynamic";

function fmtUsd(value: number) {
  const abs = Math.abs(value).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return value < 0 ? `\u2212$${abs}` : `$${abs}`;
}

const PROTOCOL_LOGOS = [
  "CoinGecko API",
  "Solana",
  "Jupiter Swap v2",
  "JitoSOL",
  "Marinade mSOL",
  "BlazeStake bSOL",
  "SPL ApproveChecked",
  "SPL Memo",
];

export default async function LandingPage() {
  const { snapshot } = await getActiveSnapshot();
  const cooldowns = readCommittedJson<CooldownEntry[]>("data/cooldowns.json");
  const logs = readCommittedJson<DecisionLogEntry[]>("data/decision-log.json");
  const proof = readCommittedJson<SecurityProof>("data/security-proof.json");

  const defaultLots = buildDefaultPresetLots(snapshot);
  const scenarios = [
    {
      id: "default",
      label: "25% · 1.5×",
      sublabel: "Default Policy",
      summary: evaluateHarvestPlan({
        lots: defaultLots,
        marginalTaxRatePct: 25,
        minBenefitToCostRatio: 1.5,
        washCooldownDays: 30,
        minPoolDepthMultiple: 5,
        activeCooldowns: cooldowns,
        snapshot,
      }),
    },
    {
      id: "aggressive",
      label: "25% · 1.0×",
      sublabel: "Cost Gate 1.0×",
      summary: evaluateHarvestPlan({
        lots: defaultLots,
        marginalTaxRatePct: 25,
        minBenefitToCostRatio: 1.0,
        washCooldownDays: 30,
        minPoolDepthMultiple: 5,
        activeCooldowns: cooldowns,
        snapshot,
      }),
    },
    {
      id: "high-bracket",
      label: "35% · 1.5×",
      sublabel: "High Bracket",
      summary: evaluateHarvestPlan({
        lots: defaultLots,
        marginalTaxRatePct: 35,
        minBenefitToCostRatio: 1.5,
        washCooldownDays: 30,
        minPoolDepthMultiple: 5,
        activeCooldowns: cooldowns,
        snapshot,
      }),
    },
  ];

  const primaryEval = scenarios[0].summary;
  const jitoHistory = snapshot.history.JitoSOL;
  const jitoToMsol5k = snapshot.jupiterQuotes.find(
    (q) =>
      q.fromAsset === "JitoSOL" &&
      q.toAsset === "mSOL" &&
      q.usdBucket === 5000 &&
      q.routeValid
  );
  const committedRun = [...logs]
    .reverse()
    .find((entry) => entry.evidenceId && entry.harvestSignature);

  return (
    <div className="min-h-screen bg-[#fefefc] text-[#0c1424]">
      <SiteHeader darkHero />

      {/* 1. HERO SECTION (#090b11) */}
      <section className="relative overflow-hidden bg-[#090b11] text-white">
        <div className="mx-auto grid max-w-[1200px] items-center gap-10 px-5 pt-14 pb-16 sm:px-8 lg:grid-cols-[1.05fr_0.95fr] lg:pt-20 lg:pb-24">
          <div className="space-y-7">
            <div className="inline-flex items-center gap-2.5">
              <span className="h-2 w-2 bg-[#c7175f]" />
              <span className="font-mono text-[11px] font-medium tracking-[0.1em] text-[#c7175f] uppercase">
                Solana LST Tax-Loss Harvesting
              </span>
            </div>

            <h1 className="text-[42px] leading-[1.08] font-medium tracking-[-0.025em] sm:text-[54px]">
              <span className="block text-white">Keep your staked SOL.</span>
              <span className="block text-[#c7175f]">
                Turn dips into tax savings.
              </span>
            </h1>

            <p className="max-w-xl text-[17px] leading-[1.55] text-[#8c9bb5]">
              EVENLOT evaluates 2026 liquid staking lots against live CoinGecko
              paired liquidity and Jupiter Swap v2 quotes, then executes scoped
              Devnet harvests without wallet custody.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/app"
                className="btn-tactile inline-flex items-center gap-2 rounded-[4px] bg-[#c7175f] px-5 py-3 text-[14px] font-medium text-white hover:bg-[#ad1252]"
              >
                Open Harvester Console
                <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
              </Link>
              <Link
                href="/proofs"
                className="btn-tactile inline-flex items-center gap-2 rounded-[4px] border border-white/15 bg-white/[0.04] px-5 py-3 text-[14px] font-medium text-white hover:border-white/30 hover:bg-white/[0.08]"
              >
                Inspect Security Proofs
              </Link>
            </div>
          </div>

          <div className="relative">
            <GlobeCanvas />
          </div>
        </div>

        {/* Protocol Marquee */}
        <div className="border-t border-white/10 bg-[#090b11] py-5">
          <div className="mx-auto max-w-[1200px] overflow-hidden px-5 sm:px-8">
            <div className="animate-marquee-x items-center gap-12 text-[13px] font-semibold tracking-[0.06em] text-[#6b7a92] uppercase">
              {[...PROTOCOL_LOGOS, ...PROTOCOL_LOGOS].map((logo, idx) => (
                <span key={`${logo}-${idx}`} className="shrink-0 select-none">
                  {logo}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 2. 01 / 02 / 03 DETERMINISTIC PIPELINE (#fefefc) */}
      <section className="arch-grid border-b border-[#e3e8ef] bg-[#fefefc]">
        <div className="mx-auto max-w-[1200px] px-5 py-20 sm:px-8">
          <ScrollReveal>
            <div className="max-w-3xl space-y-4">
              <div className="inline-flex items-center gap-2">
                <span className="h-1.5 w-1.5 bg-[#c7175f]" />
                <span className="font-mono text-[11px] font-semibold tracking-[0.08em] text-[#c7175f] uppercase">
                  How EVENLOT Works
                </span>
              </div>
              <h2 className="text-[32px] leading-[1.12] font-medium tracking-[-0.025em] text-[#0c1424] sm:text-[44px]">
                Three deterministic checks before a single token moves.
              </h2>
            </div>

            <div className="mt-12 grid divide-y divide-[#e3e8ef] overflow-hidden rounded-[5px] border border-[#e3e8ef] bg-white md:grid-cols-3 md:divide-x md:divide-y-0">
              <div className="flex flex-col justify-between p-7">
                <div className="space-y-3">
                  <span className="font-mono text-[13px] font-semibold text-[#c7175f]">
                    01
                  </span>
                  <h3 className="text-[20px] font-medium tracking-[-0.015em] text-[#0c1424]">
                    CoinGecko 2026 USD Basis
                  </h3>
                  <p className="text-[14px] leading-relaxed text-[#4f5d75]">
                    Resolves acquisition cost from 365-day CoinGecko history and
                    verifies two-sided paired DEX reserves are at least 5× lot
                    notional.
                  </p>
                </div>
                <div className="mt-7 flex h-32 items-center justify-center rounded-[5px] bg-[#f1f3f7] p-4">
                  <svg viewBox="0 0 220 100" className="h-full w-full" aria-hidden="true">
                    <path
                      d="M15 74 L58 46 L98 58 L142 26 L204 42"
                      fill="none"
                      stroke="#c7175f"
                      strokeWidth="2"
                    />
                    <path
                      d="M15 74 L58 46 L98 58 L142 26 L204 42 L204 88 L15 88 Z"
                      fill="rgba(199,23,95,0.08)"
                    />
                    <circle cx="142" cy="26" r="4" fill="#c7175f" />
                    <circle cx="204" cy="42" r="4" fill="#0c1424" />
                  </svg>
                </div>
              </div>

              <div className="flex flex-col justify-between p-7">
                <div className="space-y-3">
                  <span className="font-mono text-[13px] font-semibold text-[#c7175f]">
                    02
                  </span>
                  <h3 className="text-[20px] font-medium tracking-[-0.015em] text-[#0c1424]">
                    Jupiter v2 Cost Gate
                  </h3>
                  <p className="text-[14px] leading-relaxed text-[#4f5d75]">
                    Quotes round-trip slippage in bps across JitoSOL, mSOL, and
                    bSOL, blocking shallow dips when swap fees erode tax
                    savings.
                  </p>
                </div>
                <div className="mt-7 flex h-32 items-center justify-center rounded-[5px] bg-[#f1f3f7] p-4">
                  <svg viewBox="0 0 220 100" className="h-full w-full" aria-hidden="true">
                    <rect
                      x="22"
                      y="24"
                      width="68"
                      height="52"
                      rx="4"
                      fill="#ffffff"
                      stroke="#c7175f"
                      strokeWidth="1.5"
                    />
                    <rect
                      x="130"
                      y="24"
                      width="68"
                      height="52"
                      rx="4"
                      fill="#ffffff"
                      stroke="#0c1424"
                      strokeWidth="1.5"
                    />
                    <path
                      d="M90 44 L130 44 M124 39 L130 44 L124 49"
                      fill="none"
                      stroke="#c7175f"
                      strokeWidth="1.75"
                    />
                    <path
                      d="M130 58 L90 58 M96 53 L90 58 L96 63"
                      fill="none"
                      stroke="#4f5d75"
                      strokeWidth="1.5"
                    />
                  </svg>
                </div>
              </div>

              <div className="flex flex-col justify-between p-7">
                <div className="space-y-3">
                  <span className="font-mono text-[13px] font-semibold text-[#c7175f]">
                    03
                  </span>
                  <h3 className="text-[20px] font-medium tracking-[-0.015em] text-[#0c1424]">
                    Scoped SPL Delegation
                  </h3>
                  <p className="text-[14px] leading-relaxed text-[#4f5d75]">
                    {proof
                      ? `ApproveChecked caps authority to exact harvestRawAmount (${proof.approvedCapRaw} approved; +1 reverts 0x1) and seals SPL Memo.`
                      : "ApproveChecked caps delegate spending to exact harvestRawAmount and seals SHA-256 to SPL Memo."}
                  </p>
                </div>
                <div className="mt-7 flex h-32 items-center justify-center rounded-[5px] bg-[#f1f3f7] p-4">
                  <svg viewBox="0 0 220 100" className="h-full w-full" aria-hidden="true">
                    <circle
                      cx="110"
                      cy="50"
                      r="34"
                      fill="rgba(199,23,95,0.08)"
                      stroke="#c7175f"
                      strokeWidth="1.5"
                    />
                    <rect
                      x="92"
                      y="43"
                      width="36"
                      height="24"
                      rx="4"
                      fill="#ffffff"
                      stroke="#0c1424"
                      strokeWidth="1.5"
                    />
                    <path
                      d="M101 43 V35 A9 9 0 0 1 119 35 V43"
                      fill="none"
                      stroke="#c7175f"
                      strokeWidth="1.75"
                    />
                  </svg>
                </div>
              </div>
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* 3. INTERACTIVE POLICY PREVIEW (#07090f) */}
      <section className="bg-[#07090f] py-20 text-white">
        <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
          <ScrollReveal>
            <div className="mb-10 flex flex-col justify-between gap-6 md:flex-row md:items-end">
              <div className="max-w-2xl space-y-4">
                <div className="inline-flex items-center gap-2">
                  <span className="h-1.5 w-1.5 bg-[#c7175f]" />
                  <span className="font-mono text-[11px] font-medium tracking-[0.08em] text-[#c7175f] uppercase">
                    Live Policy Simulator
                  </span>
                </div>
                <h2 className="text-[32px] leading-[1.12] font-medium tracking-[-0.025em] text-white sm:text-[42px]">
                  Test thresholds on real 2026 Solana LST lots.
                </h2>
              </div>
              <Link
                href="/app"
                className="btn-tactile inline-flex shrink-0 items-center gap-2 rounded-[4px] bg-[#c7175f] px-5 py-3 text-[14px] font-medium text-white hover:bg-[#ad1252]"
              >
                Open Full Console
                <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
              </Link>
            </div>
          </ScrollReveal>

          <ScrollReveal delayMs={80}>
            <HeroSimulator scenarios={scenarios} />
          </ScrollReveal>
        </div>
      </section>

      {/* 4. LIVE METRICS BAND (#090b11) */}
      <section className="border-t border-white/10 bg-[#090b11] py-16 text-white">
        <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
          <div className="grid grid-cols-2 gap-8 md:grid-cols-4">
            <div>
              <div className="tabular-nums text-[36px] font-medium tracking-[-0.02em] text-white sm:text-[42px]">
                {jitoHistory?.drawdownFromHighPct != null
                  ? `${jitoHistory.drawdownFromHighPct.toFixed(1)}%`
                  : "—"}
              </div>
              <div className="mt-1 text-[13px] text-[#8c9bb5]">
                JitoSOL 2026 drawdown from peak
              </div>
            </div>
            <div>
              <div className="tabular-nums text-[36px] font-medium tracking-[-0.02em] text-white sm:text-[42px]">
                {jitoToMsol5k?.roundTripBps != null
                  ? `${jitoToMsol5k.roundTripBps.toFixed(2)}`
                  : "—"}
                <span className="ml-1 text-[18px] text-[#33e9da]">bps</span>
              </div>
              <div className="mt-1 text-[13px] text-[#8c9bb5]">
                $5,000 JitoSOL↔mSOL round-trip quote
              </div>
            </div>
            <div>
              <div className="tabular-nums text-[36px] font-medium tracking-[-0.02em] text-white sm:text-[42px]">
                {fmtUsd(primaryEval.totals.totalNetBenefitUsd)}
              </div>
              <div className="mt-1 text-[13px] text-[#8c9bb5]">
                Net harvest benefit across preset lots
              </div>
            </div>
            <div>
              <div className="tabular-nums text-[36px] font-medium tracking-[-0.02em] text-[#33e9da] sm:text-[42px]">
                0x1
              </div>
              <div className="mt-1 text-[13px] text-[#8c9bb5]">
                SPL Token revert proven on approved + 1
              </div>
            </div>
          </div>
        </div>
      </section>

      <SiteFooter pinnedHash={committedRun?.evidenceId} />
    </div>
  );
}
