import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Database,
  ShieldCheck,
  SlidersHorizontal,
  Cpu,
  Lock,
  Layers,
  CheckCircle2,
  Terminal,
  Coins,
  Building2,
  FileSpreadsheet,
  Bot,
  SearchCheck,
} from "lucide-react";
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

const PARTNER_LOGOS = [
  "CoinGecko API",
  "Solana",
  "Jupiter Swap v2",
  "JitoSOL",
  "Marinade mSOL",
  "BlazeStake bSOL",
  "SPL ApproveChecked",
  "SPL Memo",
];

const GUARDRAIL_TICKER = [
  "FORM 8949",
  "30-DAY WASH",
  "SPL APPROVE",
  "SPL MEMO",
  "PAIRED POOLS",
  "JUPITER V2",
  "SHA-256",
  "COINGECKO PRO",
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
                Solana LST Tax Compliance
              </span>
            </div>

            <h1 className="text-[42px] leading-[1.08] font-medium tracking-[-0.025em] sm:text-[54px]">
              <span className="block text-white">Keep your staked SOL.</span>
              <span className="block text-[#c7175f]">
                Turn dips into tax savings.
              </span>
            </h1>

            <p className="max-w-xl text-[17px] leading-[1.55] text-[#8c9bb5]">
              EVENLOT monitors your 2026 liquid staking lots, prices every
              candidate swap against CoinGecko paired liquidity and Jupiter v2
              quotes, and executes scoped Devnet harvests without custody risk.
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

        {/* 2. PARTNER / PROTOCOL MARQUEE BAR (#090b11) */}
        <div className="border-t border-white/10 bg-[#090b11] py-6">
          <div className="mx-auto max-w-[1200px] overflow-hidden px-5 sm:px-8">
            <div className="animate-marquee-x items-center gap-12 text-[14px] font-semibold tracking-[0.06em] text-[#6b7a92] uppercase">
              {[...PARTNER_LOGOS, ...PARTNER_LOGOS].map((logo, idx) => (
                <span key={`${logo}-${idx}`} className="shrink-0 select-none">
                  {logo}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 3. GLOBAL STANDARD INTRO (#fefefc + faint 4-column grid) */}
      <section className="arch-grid border-b border-[#e3e8ef] bg-[#fefefc]">
        <div className="mx-auto max-w-[1200px] px-5 pt-20 pb-14 sm:px-8">
          <ScrollReveal>
            <div className="max-w-3xl space-y-5">
              <div className="inline-flex items-center gap-2">
                <span className="h-1.5 w-1.5 bg-[#c7175f]" />
                <span className="font-mono text-[11px] font-semibold tracking-[0.08em] text-[#c7175f] uppercase">
                  Deterministic Engine
                </span>
              </div>
              <h2 className="text-[34px] leading-[1.12] font-medium tracking-[-0.025em] text-[#0c1424] sm:text-[48px]">
                The verifiable standard for Solana staking tax harvests.
              </h2>
              <p className="max-w-2xl text-[16px] leading-[1.6] text-[#4f5d75]">
                Every lot decision is computed deterministically off-chain from
                live CoinGecko 2026 cost-basis bars, paired DEX pool reserves,
                and real Jupiter Swap v2 round-trip quotes—never LLM guesswork.
              </p>
            </div>
          </ScrollReveal>

          {/* 4. 01 / 02 / 03 VALUE PILLARS */}
          <ScrollReveal delayMs={80}>
            <div className="mt-14 grid divide-y divide-[#e3e8ef] overflow-hidden rounded-[5px] border border-[#e3e8ef] bg-white md:grid-cols-3 md:divide-x md:divide-y-0">
              <div className="flex flex-col justify-between p-7">
                <div className="space-y-3">
                  <span className="font-mono text-[13px] font-semibold text-[#c7175f]">
                    01
                  </span>
                  <h3 className="text-[20px] font-medium tracking-[-0.015em] text-[#0c1424]">
                    CoinGecko 2026 USD Basis
                  </h3>
                  <p className="text-[14px] leading-relaxed text-[#4f5d75]">
                    Resolves exact acquisition cost from 365-day CoinGecko daily
                    history and verifies two-sided paired DEX liquidity before
                    any rotation.
                  </p>
                </div>
                <div className="mt-8 flex h-36 items-center justify-center rounded-[5px] bg-[#f1f3f7] p-4">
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
                    Quotes discrete round-trip slippage in basis points across
                    twins and blocks shallow dips automatically when swap fees
                    erode tax savings.
                  </p>
                </div>
                <div className="mt-8 flex h-36 items-center justify-center rounded-[5px] bg-[#f1f3f7] p-4">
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
                    Grants exact-amount SPL ApproveChecked allowance to the
                    agent—never wallet custody—and seals every run with a
                    SHA-256 SPL Memo.
                  </p>
                </div>
                <div className="mt-8 flex h-36 items-center justify-center rounded-[5px] bg-[#f1f3f7] p-4">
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

      {/* 5. AUTONOMOUS ENGINE SPOTLIGHT (#07090f) */}
      <section className="bg-[#07090f] py-20 text-white">
        <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
          <ScrollReveal>
            <div className="mb-10 flex flex-col justify-between gap-6 md:flex-row md:items-end">
              <div className="max-w-2xl space-y-4">
                <div className="inline-flex items-center gap-2">
                  <span className="h-1.5 w-1.5 bg-[#c7175f]" />
                  <span className="font-mono text-[11px] font-medium tracking-[0.08em] text-[#c7175f] uppercase">
                    Interactive Policy Preview
                  </span>
                </div>
                <h2 className="text-[34px] leading-[1.12] font-medium tracking-[-0.025em] text-white sm:text-[46px]">
                  Meet EVENLOT. Autonomy with cryptographic guardrails.
                </h2>
                <p className="text-[16px] leading-relaxed text-[#8c9bb5]">
                  Toggle policy thresholds below to see live CoinGecko &amp;
                  Jupiter verdicts update across all 5 preset 2026 Solana LST
                  lots.
                </p>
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

      {/* 6. GUARDRAILS VERTICAL MARQUEE (#fefefc) */}
      <section className="arch-grid border-b border-[#e3e8ef] bg-[#fefefc] py-20">
        <div className="mx-auto grid max-w-[1200px] items-center gap-12 px-5 sm:px-8 lg:grid-cols-[1.1fr_0.9fr]">
          <ScrollReveal>
            <div className="space-y-5">
              <div className="inline-flex items-center gap-2">
                <span className="h-1.5 w-1.5 bg-[#c7175f]" />
                <span className="font-mono text-[11px] font-semibold tracking-[0.08em] text-[#c7175f] uppercase">
                  Compliance Guardrails
                </span>
              </div>
              <h2 className="text-[32px] leading-[1.14] font-medium tracking-[-0.025em] text-[#0c1424] sm:text-[44px]">
                Built-in tax discipline, pool depth checks, and Form 8949
                exports.
              </h2>
              <p className="max-w-xl text-[15px] leading-[1.6] text-[#4f5d75]">
                Every rotation enforces a 30-day twin wash-sale cooldown,
                requires paired DEX liquidity at least 5× lot size, and exports
                RFC-4180 CSV schedules ready for CPA review.
              </p>
              <div className="pt-2">
                <Link
                  href="/compliance"
                  className="btn-tactile inline-flex items-center gap-2 rounded-[4px] border border-[#e3e8ef] bg-[#f6f4ee] px-5 py-2.5 text-[14px] font-medium text-[#0c1424] hover:border-[#0c1424]/30"
                >
                  Explore Tax Methodology
                </Link>
              </div>
            </div>
          </ScrollReveal>

          <div className="relative h-[260px] overflow-hidden rounded-[5px] border border-[#e3e8ef] bg-white px-6">
            <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-16 bg-gradient-to-b from-white to-transparent" />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-16 bg-gradient-to-t from-white to-transparent" />
            <div className="animate-marquee-y divide-y divide-[#e3e8ef]">
              {[...GUARDRAIL_TICKER, ...GUARDRAIL_TICKER].map((item, idx) => (
                <div
                  key={`${item}-${idx}`}
                  className="flex h-[56px] items-center justify-between text-[20px] font-medium tracking-[-0.015em] text-[#0c1424]"
                >
                  <span>{item}</span>
                  <span className="font-mono text-[11px] text-[#c7175f]">
                    ENFORCED
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 7. PRODUCT ARCHITECTURE — EVENLOT HUB */}
      <section className="arch-grid bg-[#fefefc] py-20">
        <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
          <ScrollReveal>
            <div className="rounded-[6px] border border-[#e3e8ef] bg-[#f1f3f7] p-7 sm:p-10">
              <div className="max-w-2xl space-y-3">
                <span className="font-mono text-[11px] font-semibold tracking-[0.08em] text-[#c7175f] uppercase">
                  EVENLOT Intelligence Hub
                </span>
                <h2 className="text-[30px] leading-[1.14] font-medium tracking-[-0.02em] text-[#0c1424] sm:text-[40px]">
                  One pipeline from market dip to verified on-chain receipt.
                </h2>
                <p className="text-[15px] text-[#4f5d75]">
                  Four deterministic stages connect live CoinGecko Pro data to
                  scoped Solana settlement.
                </p>
              </div>

              <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  {
                    icon: Database,
                    title: "Ingest",
                    desc: "Fetch live prices, 365d USD bars, and paired DEX pool reserves from CoinGecko.",
                  },
                  {
                    icon: ShieldCheck,
                    title: "Verify",
                    desc: "Exclude cooled-down twins and pools thinner than 5× lot notional.",
                  },
                  {
                    icon: SlidersHorizontal,
                    title: "Determine",
                    desc: "Compare estimated tax saving against Jupiter v2 round-trip bps + fee.",
                  },
                  {
                    icon: Cpu,
                    title: "Settle",
                    desc: "Execute exact-amount SPL ApproveChecked transfer + SHA-256 SPL Memo.",
                  },
                ].map((step) => {
                  const Icon = step.icon;
                  return (
                    <div
                      key={step.title}
                      className="card-lift flex flex-col justify-between rounded-[5px] border border-[#e3e8ef] bg-white p-6"
                    >
                      <div>
                        <div className="mb-4 inline-flex h-9 w-9 items-center justify-center rounded-[4px] bg-[#c7175f]/10 text-[#c7175f]">
                          <Icon className="h-4.5 w-4.5" strokeWidth={1.6} />
                        </div>
                        <h3 className="text-[17px] font-semibold text-[#0c1424]">
                          {step.title}
                        </h3>
                        <p className="mt-2 text-[13px] leading-relaxed text-[#4f5d75]">
                          {step.desc}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-8">
                <Link
                  href="/platform"
                  className="btn-tactile inline-flex items-center gap-2 rounded-[4px] bg-[#c7175f] px-5 py-2.5 text-[14px] font-medium text-white hover:bg-[#ad1252]"
                >
                  See the platform
                  <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
                </Link>
              </div>
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* 8. ECOSYSTEM SEGMENTS (5-Column Joined Strip) */}
      <section className="border-y border-[#e3e8ef] bg-white py-20">
        <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
          <ScrollReveal>
            <div className="mb-10 max-w-2xl space-y-3">
              <div className="inline-flex items-center gap-2">
                <span className="h-1.5 w-1.5 bg-[#c7175f]" />
                <span className="font-mono text-[11px] font-semibold tracking-[0.08em] text-[#c7175f] uppercase">
                  Who EVENLOT Serves
                </span>
              </div>
              <h2 className="text-[30px] leading-[1.14] font-medium tracking-[-0.02em] text-[#0c1424] sm:text-[40px]">
                Purpose-built for every participant in Solana staking.
              </h2>
            </div>

            <div className="grid divide-y divide-[#e3e8ef] overflow-hidden rounded-[5px] border border-[#e3e8ef] bg-white sm:grid-cols-2 lg:grid-cols-5 lg:divide-x lg:divide-y-0">
              {[
                {
                  icon: Coins,
                  title: "LST Holders",
                  desc: "Harvest 2026 drawdowns across JitoSOL, mSOL, and bSOL while staying staked.",
                  href: "/solutions#holders",
                },
                {
                  icon: Building2,
                  title: "DAO Treasuries",
                  desc: "Enforce policy multiples and 30-day cooldowns without surrendering keys.",
                  href: "/solutions#treasuries",
                },
                {
                  icon: FileSpreadsheet,
                  title: "DeFi Tax Analysts",
                  desc: "Export Form 8949-ready CSV schedules with CoinGecko date & price citations.",
                  href: "/solutions#analysts",
                },
                {
                  icon: Bot,
                  title: "AI Agent Builders",
                  desc: "Call deterministic evaluate_lst_harvest tools over JSON-RPC /api/mcp.",
                  href: "/solutions#agents",
                },
                {
                  icon: SearchCheck,
                  title: "Security Auditors",
                  desc: "Verify SPL Token 0x1 over-cap revert proofs and SHA-256 memo hashes.",
                  href: "/proofs",
                },
              ].map((seg) => {
                const Icon = seg.icon;
                return (
                  <div
                    key={seg.title}
                    className="flex flex-col justify-between p-6"
                  >
                    <div>
                      <Icon
                        className="mb-4 h-5 w-5 text-[#c7175f]"
                        strokeWidth={1.6}
                      />
                      <h3 className="text-[16px] font-semibold text-[#0c1424]">
                        {seg.title}
                      </h3>
                      <p className="mt-2 text-[13px] leading-relaxed text-[#4f5d75]">
                        {seg.desc}
                      </p>
                    </div>
                    <Link
                      href={seg.href}
                      className="mt-6 inline-flex items-center gap-1 text-[13px] font-medium text-[#c7175f] hover:underline"
                    >
                      Explore
                      <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </Link>
                  </div>
                );
              })}
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* 9. EVIDENCE STATEMENT & 4-COLUMN LIVE METRICS (#090b11) */}
      <section className="bg-[#090b11] py-20 text-white">
        <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
          <ScrollReveal>
            <div className="mx-auto max-w-3xl text-center">
              <p className="text-[24px] leading-[1.35] font-normal tracking-[-0.015em] text-white sm:text-[32px]">
                “Autonomous finance shouldn’t ask for unlimited wallet custody.
                EVENLOT proves every dollar of tax benefit before signing, and
                caps on-chain authority to the exact raw token amount.”
              </p>
              <div className="mt-6 inline-flex items-center gap-3">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-[#c7175f] to-[#3b2149] font-mono text-[11px] font-bold text-white">
                  E//
                </span>
                <span className="text-[13px] text-[#8c9bb5]">
                  EVENLOT Deterministic Architecture · Solana Devnet Rehearsal
                </span>
              </div>
            </div>

            <div className="mt-14 grid grid-cols-2 gap-8 border-t border-white/12 pt-12 md:grid-cols-4">
              <div>
                <div className="tabular-nums text-[38px] font-medium tracking-[-0.02em] text-white sm:text-[44px]">
                  {jitoHistory?.drawdownFromHighPct != null
                    ? `${jitoHistory.drawdownFromHighPct.toFixed(1)}%`
                    : "—"}
                </div>
                <div className="mt-1 text-[13px] text-[#8c9bb5]">
                  JitoSOL 2026 drawdown from peak (CoinGecko)
                </div>
              </div>
              <div>
                <div className="tabular-nums text-[38px] font-medium tracking-[-0.02em] text-white sm:text-[44px]">
                  {jitoToMsol5k?.roundTripBps != null
                    ? `${jitoToMsol5k.roundTripBps.toFixed(2)}`
                    : "—"}
                  <span className="ml-1 text-[20px] text-[#33e9da]">bps</span>
                </div>
                <div className="mt-1 text-[13px] text-[#8c9bb5]">
                  Live $5,000 JitoSOL↔mSOL round-trip quote
                </div>
              </div>
              <div>
                <div className="tabular-nums text-[38px] font-medium tracking-[-0.02em] text-white sm:text-[44px]">
                  {fmtUsd(primaryEval.totals.totalNetBenefitUsd)}
                </div>
                <div className="mt-1 text-[13px] text-[#8c9bb5]">
                  Net harvest benefit across default 2026 lots
                </div>
              </div>
              <div>
                <div className="tabular-nums text-[38px] font-medium tracking-[-0.02em] text-[#33e9da] sm:text-[44px]">
                  0x1
                </div>
                <div className="mt-1 text-[13px] text-[#8c9bb5]">
                  SPL Token revert proven on approved + 1 attempt
                </div>
              </div>
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* 10. SECURITY, ENCODED */}
      <section className="arch-grid border-b border-[#e3e8ef] bg-[#fefefc] py-20">
        <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
          <ScrollReveal>
            <div className="max-w-2xl space-y-4">
              <div className="inline-flex items-center gap-2">
                <span className="h-1.5 w-1.5 bg-[#c7175f]" />
                <span className="font-mono text-[11px] font-semibold tracking-[0.08em] text-[#c7175f] uppercase">
                  Security, Encoded
                </span>
              </div>
              <h2 className="text-[30px] leading-[1.14] font-medium tracking-[-0.02em] text-[#0c1424] sm:text-[40px]">
                Cryptographic enforcement instead of interface promises.
              </h2>
            </div>

            <div className="mt-10 grid divide-y divide-[#e3e8ef] overflow-hidden rounded-[5px] border border-[#e3e8ef] bg-white md:grid-cols-3 md:divide-x md:divide-y-0">
              <div className="p-7">
                <Lock className="mb-4 h-5 w-5 text-[#c7175f]" strokeWidth={1.6} />
                <h3 className="text-[17px] font-semibold text-[#0c1424]">
                  Exact-Amount Cap
                </h3>
                <p className="mt-2 text-[14px] leading-relaxed text-[#4f5d75]">
                  {proof
                    ? `Funded ${proof.fundedBalanceRaw} raw units, approved ${proof.approvedCapRaw}, and proved attempting +1 raw unit fails on-chain.`
                    : "SPL ApproveChecked caps delegate spending to exact harvestRawAmount."}
                </p>
              </div>
              <div className="p-7">
                <Layers className="mb-4 h-5 w-5 text-[#c7175f]" strokeWidth={1.6} />
                <h3 className="text-[17px] font-semibold text-[#0c1424]">
                  Two-Sided Pool Depth
                </h3>
                <p className="mt-2 text-[14px] leading-relaxed text-[#4f5d75]">
                  Inspects CoinGecko base + quote USD reserves separately—never
                  trusting one-sided TVL totals on thin pools.
                </p>
              </div>
              <div className="p-7">
                <CheckCircle2
                  className="mb-4 h-5 w-5 text-[#c7175f]"
                  strokeWidth={1.6}
                />
                <h3 className="text-[17px] font-semibold text-[#0c1424]">
                  Browser SHA-256 Audit
                </h3>
                <p className="mt-2 text-[14px] leading-relaxed text-[#4f5d75]">
                  Every Devnet harvest writes a canonical JSON SHA-256 digest to
                  SPL Memo so your browser can verify receipts independently.
                </p>
              </div>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                href="/proofs"
                className="btn-tactile inline-flex items-center gap-2 rounded-[4px] bg-[#c7175f] px-5 py-2.5 text-[14px] font-medium text-white hover:bg-[#ad1252]"
              >
                Inspect Devnet Proofs
                <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
              </Link>
              <Link
                href="/app"
                className="btn-tactile inline-flex items-center gap-2 rounded-[4px] border border-[#e3e8ef] bg-[#f6f4ee] px-5 py-2.5 text-[14px] font-medium text-[#0c1424] hover:border-[#0c1424]/30"
              >
                Run Live Rehearsal
              </Link>
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* 11. GUIDES, RESEARCH & PROOFS (#f6f7fa) */}
      <section className="bg-[#f6f7fa] py-20">
        <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
          <ScrollReveal>
            <div className="mb-10 max-w-2xl space-y-2">
              <span className="font-mono text-[11px] font-semibold tracking-[0.08em] text-[#c7175f] uppercase">
                Documentation &amp; Artifacts
              </span>
              <h2 className="text-[30px] leading-[1.14] font-medium tracking-[-0.02em] text-[#0c1424] sm:text-[38px]">
                Guides, proofs, and agent interfaces.
              </h2>
            </div>

            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {[
                {
                  tag: "ARCHITECTURE",
                  title: "CoinGecko + Jupiter Pipeline",
                  desc: "Explore live paired pool reserves and Jupiter Swap v2 bps across $500–$20k buckets.",
                  href: "/platform",
                  cta: "Read Architecture",
                },
                {
                  tag: "COMPLIANCE",
                  title: "Form 8949 & Wash Discipline",
                  desc: "How 30-day twin cooldowns and 365-day historical USD bars map to tax reporting.",
                  href: "/compliance",
                  cta: "Read Methodology",
                },
                {
                  tag: "SECURITY PROOF",
                  title: "SPL Token 0x1 Revert Test",
                  desc: "Inspect the signed Devnet ApproveChecked allowance cap and negative over-cap proof.",
                  href: "/proofs",
                  cta: "Inspect Proof",
                },
                {
                  tag: "AGENT API",
                  title: "Model Context Protocol (/api/mcp)",
                  desc: "Test evaluate_lst_harvest and get_harvest_log live via JSON-RPC 2.0.",
                  href: "/app#mcp-panel",
                  cta: "Test MCP Live",
                },
              ].map((card, i) => (
                <div
                  key={card.title}
                  className="card-lift flex flex-col justify-between overflow-hidden rounded-[5px] border border-[#e3e8ef] bg-white"
                >
                  <div>
                    <div className="relative flex h-32 items-end bg-gradient-to-br from-[#090b11] via-[#17182b] to-[#3b2149] p-4">
                      <Terminal
                        className="absolute top-4 right-4 h-5 w-5 text-[#33e9da]/70"
                        strokeWidth={1.5}
                      />
                      <span className="font-mono text-[10px] tracking-[0.08em] text-[#33e9da] uppercase">
                        0{i + 1} · {card.tag}
                      </span>
                    </div>
                    <div className="p-5">
                      <h3 className="text-[16px] font-semibold text-[#0c1424]">
                        {card.title}
                      </h3>
                      <p className="mt-2 text-[13px] leading-relaxed text-[#4f5d75]">
                        {card.desc}
                      </p>
                    </div>
                  </div>
                  <div className="px-5 pb-5">
                    <Link
                      href={card.href}
                      className="inline-flex items-center gap-1 text-[13px] font-medium text-[#c7175f] hover:underline"
                    >
                      {card.cta}
                      <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* 12. FINAL CTA BANNER (#07090f) */}
      <section className="border-b border-white/10 bg-[#07090f] py-20 text-center text-white">
        <div className="mx-auto max-w-2xl space-y-6 px-5 sm:px-8">
          <h2 className="text-[34px] leading-[1.12] font-medium tracking-[-0.025em] text-white sm:text-[46px]">
            Ready to verify your 2026 LST tax harvest?
          </h2>
          <p className="text-[16px] text-[#8c9bb5]">
            No wallet connect required. Adjust policy thresholds, run a Devnet
            delegated swap, and verify the SHA-256 memo in your browser.
          </p>
          <div className="pt-2">
            <Link
              href="/app"
              className="btn-tactile inline-flex items-center gap-2 rounded-[4px] bg-[#c7175f] px-6 py-3 text-[14px] font-medium text-white hover:bg-[#ad1252]"
            >
              Launch Harvester Console
              <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
            </Link>
          </div>
        </div>
      </section>

      <SiteFooter pinnedHash={committedRun?.evidenceId} />
    </div>
  );
}
